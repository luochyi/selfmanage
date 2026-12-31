import { BadRequestException, Body, Controller, Put, Request, UseGuards } from '@nestjs/common';
import { IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { UserService } from './user.service';

class UpdateProfileDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/, { message: '昵称不能为空' })
  @MaxLength(50, { message: '昵称不能超过 50 个字符' })
  nickname?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(500)
  @Matches(/^(?:https:\/\/(?:[a-z0-9-]+\.)*(?:qlogo\.cn|qpic\.cn)\/\S+)?$/i, { message: '请选择微信头像，其他图片仅保留在本机' })
  avatar_url?: string;
}

@Controller('user')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Put('profile')
  async updateProfile(@Request() req, @Body() body: UpdateProfileDto) {
    const changes: UpdateProfileDto = {};
    if (body.nickname !== undefined) changes.nickname = body.nickname.trim();
    if (body.avatar_url !== undefined) changes.avatar_url = body.avatar_url;
    if (!Object.keys(changes).length) throw new BadRequestException('请填写昵称或头像');
    const user = await this.userService.update(req.user.userId, changes);
    return { code: 0, message: '更新成功', data: user };
  }
}
