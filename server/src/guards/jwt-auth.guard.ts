import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err, user, info) {
    if (err) throw err;
    if (!user) {
      if (info?.name === 'TokenExpiredError') throw new UnauthorizedException('登录已过期，请重新登录');
      if (info?.name === 'JsonWebTokenError') throw new UnauthorizedException('登录凭证无效，请重新登录');
      throw new UnauthorizedException('请先登录');
    }
    return user;
  }
}