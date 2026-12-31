import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../user/user.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly userService: UserService, config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['HS256'],
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: { sub: number; exp: number }) {
    if (!Number.isSafeInteger(payload.sub) || payload.sub < 1 || !Number.isSafeInteger(payload.exp)) {
      throw new UnauthorizedException('登录凭证无效，请重新登录');
    }
    if (!(await this.userService.exists(payload.sub))) {
      throw new UnauthorizedException('账号已失效，请重新登录');
    }
    return { userId: payload.sub };
  }
}
