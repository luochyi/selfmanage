import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';
import axios from 'axios';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async wxLogin(code: string) {
    // 1. 用 code 换取 openid
    const wxResult = await this.code2Session(code);
    
    // 2. 查找或创建用户
    let user = await this.userService.findByOpenid(wxResult.openid);
    
    if (!user) {
      user = await this.userService.create({
        openid: wxResult.openid,
        nickname: `用户${wxResult.openid.slice(-6)}`,
      });
    }
    
    // 3. 生成 JWT token
    const payload = { sub: user.id, openid: user.openid };
    const token = this.jwtService.sign(payload);
    
    return {
      token,
      user: {
        id: user.id,
        nickname: user.nickname,
        avatar_url: user.avatar_url,
      },
    };
  }

  // 开发环境模拟登录（固定使用同一个用户）
  async devLogin() {
    const devOpenid = 'dev_user_test';
    
    // 查找或创建开发用户
    let user = await this.userService.findByOpenid(devOpenid);
    
    if (!user) {
      user = await this.userService.create({
        openid: devOpenid,
        nickname: '开发测试用户',
      });
    }
    
    // 生成 JWT token
    const payload = { sub: user.id, openid: user.openid };
    const token = this.jwtService.sign(payload);
    
    return {
      token,
      user: {
        id: user.id,
        nickname: user.nickname,
        avatar_url: user.avatar_url,
      },
    };
  }

  private async code2Session(code: string) {
    const appid = this.config.get<string>('WX_APPID');
    const secret = this.config.get<string>('WX_SECRET');
    if (!appid?.trim() || !secret?.trim()) {
      throw new ServiceUnavailableException('微信登录未配置，请联系管理员检查 WX_APPID 和 WX_SECRET');
    }

    // 不将含密钥的请求地址、上游响应正文或底层异常直接返回给客户端。
    const response = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
      params: { appid, secret, js_code: code, grant_type: 'authorization_code' },
      timeout: 10000,
      maxRedirects: 0,
    }).catch(() => {
      throw new ServiceUnavailableException('无法连接微信登录服务，请稍后重试');
    });

    const { errcode, openid } = response.data ?? {};
    if (errcode || !openid) {
      const reason = Number.isInteger(errcode) ? `微信错误码 ${errcode}` : '微信未返回用户标识';
      throw new UnauthorizedException(`微信登录失败（${reason}），请重新登录或联系管理员`);
    }
    return { openid };
  }
}
