import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';

@Controller('auth')
@Throttle({ default: { limit: 20, ttl: 60000 } })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('wx-login')
  @HttpCode(200)
  async wxLogin(@Body('code') code: string) {
    if (typeof code !== 'string' || !code.trim() || code.length > 256) {
      throw new BadRequestException('微信登录凭证格式有误，请重新登录');
    }
    return { code: 0, message: '登录成功', data: await this.authService.wxLogin(code) };
  }

  // 已发布的旧小程序仍走 GET，新版改用请求体传递临时凭证。
  @Get('wx-login')
  legacyLogin(@Query('code') code: string) {
    return this.wxLogin(code);
  }

  @Get('dev-login')
  async devLogin() {
    if (this.config.get('NODE_ENV') !== 'development') {
      throw new NotFoundException('当前环境未开放开发登录，请使用微信登录');
    }
    return { code: 0, message: '登录成功', data: await this.authService.devLogin() };
  }
}
