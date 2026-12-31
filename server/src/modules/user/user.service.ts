import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';

@Injectable()
export class UserService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async findOrCreate(openid: string, nickname: string): Promise<User> {
    const existing = await this.users.findOneBy({ openid });
    if (existing) return existing;
    try {
      return await this.users.save(this.users.create({ openid, nickname }));
    } catch (error) {
      // 并发的首次登录可能同时创建同一账号，此时只复用已创建的用户。
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const created = await this.users.findOneBy({ openid });
      if (!created) throw error;
      return created;
    }
  }

  exists(id: number): Promise<boolean> {
    return this.users.existsBy({ id });
  }

  async update(id: number, changes: Pick<Partial<User>, 'nickname' | 'avatar_url'>) {
    await this.users.update(id, changes);
    const user = await this.users.findOne({ where: { id }, select: { id: true, nickname: true, avatar_url: true } });
    if (!user) throw new NotFoundException('用户不存在');
    return user;
  }
}
