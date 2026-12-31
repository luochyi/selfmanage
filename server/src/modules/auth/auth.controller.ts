import { BadRequestException, Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Get('wx-login')
  async wxLogin(@Query('code') code: string) {
    if (typeof code !== 'string' || !code.trim()) {
      throw new BadRequestException('微信登录 code 不能为空');
    }

    const data = await this.authService.wxLogin(code);
    return { code: 0, message: '登录成功', data };
  }

  @Get('dev-login')
  async devLogin() {
    // 仅显式开发环境允许使用固定的测试账号。
    if (this.config.get('NODE_ENV') !== 'development') {
      throw new NotFoundException('当前环境未开放开发登录，请使用微信登录');
    }

    const data = await this.authService.devLogin();
    return { code: 0, message: '登录成功', data };
  }
}
