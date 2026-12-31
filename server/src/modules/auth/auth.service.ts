import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';

interface WechatSession {
  openid?: string;
  errcode?: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async wxLogin(code: string) {
    return this.login(await this.code2Session(code), '健身用户');
  }

  async devLogin() {
    return this.login('dev_user_test', '开发测试用户');
  }

  private async login(openid: string, nickname: string) {
    const user = await this.userService.findOrCreate(openid, nickname);
    return {
      token: this.jwtService.sign({ sub: user.id }),
      user: { id: user.id, nickname: user.nickname, avatar_url: user.avatar_url },
    };
  }

  private async code2Session(code: string): Promise<string> {
    const appid = this.config.get<string>('WX_APPID');
    const secret = this.config.get<string>('WX_SECRET');
    if (!appid?.trim() || !secret?.trim()) {
      throw new ServiceUnavailableException('微信登录未配置，请联系管理员检查微信应用设置');
    }
    const endpoint = new URL('https://api.weixin.qq.com/sns/jscode2session');
    endpoint.search = new URLSearchParams({ appid, secret, js_code: code, grant_type: 'authorization_code' }).toString();

    let result: WechatSession;
    try {
      const response = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      result = await response.json() as WechatSession;
    } catch (error) {
      // 不记录请求地址、原始响应或会话信息。
      const timeout = error instanceof Error && error.name === 'TimeoutError';
      this.logger.warn('微信登录服务请求异常，类型 ' + (error instanceof Error ? error.name : 'unknown'));
      throw new ServiceUnavailableException(timeout ? '微信登录服务超时，请重试' : '微信登录服务暂时不可用，请稍后重试');
    }

    if (result?.errcode === 40013 || result?.errcode === 40125) {
      throw new ServiceUnavailableException('微信应用配置无效，请联系管理员核对应用凭证');
    }
    if (result?.errcode === 40029 || result?.errcode === 40163) {
      throw new UnauthorizedException('微信临时登录凭证已失效，请重新登录');
    }
    if (result?.errcode || typeof result?.openid !== 'string' || !result.openid || result.openid.length > 100) {
      const reason = Number.isInteger(result?.errcode) ? '微信错误码 ' + result.errcode : '微信未返回用户标识';
      throw new ServiceUnavailableException('微信登录失败（' + reason + '），请稍后重试');
    }
    return result.openid;
  }
}
