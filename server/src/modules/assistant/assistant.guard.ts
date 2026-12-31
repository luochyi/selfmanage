import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';

function matches(value: string, digest: string) {
  return timingSafeEqual(createHash('sha256').update(value).digest(), Buffer.from(digest, 'hex'));
}

@Injectable()
export class AssistantAccess {
  private readonly owner: string;
  private readonly worker: string;

  constructor(config: ConfigService, @InjectRepository(User) private readonly users: Repository<User>) {
    this.owner = config.get<string>('AI_OWNER_OPENID_SHA256') || '';
    this.worker = config.get<string>('AI_WORKER_KEY_SHA256') || '';
  }

  private configured() {
    return [this.owner, this.worker].every(key => /^[a-f0-9]{64}$/.test(key)) && this.owner !== this.worker;
  }

  // 只信任已验签账号在数据库中的微信身份。配置缺失、开发登录和普通账号均无权限。
  async enabled(userId: number) {
    if (!this.configured() || !Number.isSafeInteger(userId) || userId < 1) return false;
    const user = await this.users.findOne({ where: { id: userId }, select: { openid: true } });
    return Boolean(user?.openid && user.openid !== 'dev_user_test' && matches(user.openid, this.owner));
  }

  validWorker(header: string | undefined) {
    return this.configured() && /^Bearer [a-f0-9]{64}$/.test(header || '') &&
      matches(header.slice(7), this.worker);
  }
}

@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(private readonly access: AssistantAccess) {}
  canActivate(context: ExecutionContext) {
    return this.access.enabled(context.switchToHttp().getRequest().user?.userId);
  }
}

@Injectable()
export class WorkerGuard implements CanActivate {
  constructor(private readonly access: AssistantAccess) {}
  canActivate(context: ExecutionContext) {
    return this.access.validWorker(context.switchToHttp().getRequest().headers.authorization);
  }
}
