import { Body, Controller, Get, HttpCode, Post, Request, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { ClaimDto, DraftDto, MessageDto, ResultDto } from './assistant.dto';
import { AssistantAccess, OwnerGuard, WorkerGuard } from './assistant.guard';
import { AssistantService } from './assistant.service';

const ok = <T>(data: T) => ({ code: 0, message: 'success', data });

@Controller('assistant')
@UseGuards(JwtAuthGuard)
export class AssistantAccessController {
  constructor(private readonly access: AssistantAccess) {}

  @Get('access')
  async accessForUser(@Request() req) {
    return ok({ enabled: await this.access.enabled(req.user.userId) });
  }
}

@Controller('assistant')
@UseGuards(JwtAuthGuard, OwnerGuard)
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get('draft')
  view(@Request() req) {
    return ok(this.assistant.view(req.user.userId));
  }

  @Post('messages')
  @HttpCode(200)
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  send(@Request() req, @Body() input: MessageDto) {
    return ok(this.assistant.send(req.user.userId, input));
  }

  @Post('discard')
  @HttpCode(200)
  discard(@Request() req, @Body() input: DraftDto) {
    this.assistant.discard(req.user.userId, input.id);
    return ok(null);
  }

  @Post('confirm')
  @HttpCode(200)
  async confirm(@Request() req, @Body() input: DraftDto) {
    return ok(await this.assistant.confirm(req.user.userId, input.id));
  }
}

// 解析端没有微信登录权限，只能领取一份短期任务并提交相应的结构化结果。
@Controller('assistant-worker')
@UseGuards(WorkerGuard)
@Throttle({ default: { limit: 30, ttl: 60000 } })
export class AssistantWorkerController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('claim')
  @HttpCode(200)
  async claim(@Body() input: ClaimDto) {
    return ok(await this.assistant.claim(Boolean(input.wait)));
  }

  @Post('result')
  @HttpCode(200)
  async result(@Body() input: ResultDto) {
    await this.assistant.complete(input);
    return ok(null);
  }
}
