import { BadRequestException, ConflictException, Injectable, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { Exercise } from '../../entities/exercise.entity';
import { WorkoutSession } from '../../entities/workout-session.entity';
import { WorkoutService } from '../workout/workout.service';
import { MessageDto, ParsedExercise, ResultDto } from './assistant.dto';

export interface Group {
  date: string;
  part: string;
  partId: number;
  details: (ParsedExercise & { exerciseId: number })[];
  duplicate: boolean;
  note: string;
}

interface Draft {
  userId: number;
  id: string;
  day: string;
  messages: string[];
  status: 'queued' | 'working' | 'ready' | 'failed' | 'saving';
  attempts: number;
  lease?: string;
  until?: number;
  groups: Group[];
  unresolved: string[];
}

function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
}

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return [minutes && minutes + ' 分钟', seconds % 60 && seconds % 60 + ' 秒'].filter(Boolean).join(' ');
}

function conflict() {
  return new ConflictException('草稿状态已变化，请重新查看');
}

@Injectable()
export class AssistantService implements OnModuleDestroy {
  // 单实例、单一用户、仅一份活动草稿。绝不将原话写入训练表或服务日志。
  private draft?: Draft;
  private last?: { userId: number; id: string; receipt: { created: number[]; skipped: number } };
  private expiry?: NodeJS.Timeout;
  private wake?: () => void;
  private lastSeen = 0;

  constructor(
    @InjectRepository(Exercise) private readonly exercises: Repository<Exercise>,
    @InjectRepository(WorkoutSession) private readonly sessions: Repository<WorkoutSession>,
    private readonly workouts: WorkoutService,
  ) {}

  onModuleDestroy() {
    this.clear();
  }

  private clear() {
    clearTimeout(this.expiry);
    this.draft = undefined;
    this.wake?.();
  }

  private current() {
    const d = this.draft;
    if (d?.status === 'working' && d.until <= Date.now()) {
      d.status = d.attempts >= 2 ? 'failed' : 'queued';
      d.lease = undefined;
    }
    return d;
  }

  view(userId: number) {
    const d = this.current();
    if (!d || d.userId !== userId) return null;
    const { id, day, messages, status, groups, unresolved } = d;
    return {
      id, day, messages, status, groups, unresolved,
      online: Date.now() - this.lastSeen < 45000 || status === 'working',
    };
  }

  send(userId: number, { previousId, text }: MessageDto) {
    const prior = this.current();
    if (prior?.id !== previousId || (prior && (prior.userId !== userId || prior.status === 'saving'))) throw conflict();
    const messages = [...(prior?.messages || []), text.trim()];
    if (messages.length > 10) throw new BadRequestException('已连续发送 10 条，请保存或清空后重新记录');
    this.draft = {
      userId, id: randomUUID(), day: prior?.day || today(), messages,
      status: 'queued', groups: [], unresolved: [], attempts: 0,
    };
    clearTimeout(this.expiry);
    this.expiry = setTimeout(() => this.clear(), 24 * 60 * 60 * 1000).unref();
    this.wake?.();
    return this.view(userId);
  }

  discard(userId: number, id: string) {
    const d = this.draft;
    if (!d || d.id !== id || d.userId !== userId || d.status === 'saving') throw conflict();
    this.clear();
  }

  private async dictionary() {
    return this.exercises.find({
      select: { id: true, name: true, body_part_id: true, bodyPart: { id: true, name: true } },
      relations: { bodyPart: true }, order: { id: 'ASC' },
    });
  }

  async claim(wait: boolean) {
    this.lastSeen = Date.now();
    // 空闲时至多保留一个等待请求，避免频繁轮询和空闲数据库连接。
    if (wait && !this.wake && this.current()?.status !== 'queued') {
      await new Promise<void>(resolve => {
        const timer = setTimeout(() => this.wake?.(), 18000);
        this.wake = () => {
          clearTimeout(timer);
          this.wake = undefined;
          resolve();
        };
      });
    }
    this.lastSeen = Date.now();
    const d = this.current();
    if (d?.status !== 'queued') return null;
    const choices = await this.dictionary();
    if (d !== this.draft || d.status !== 'queued') return null;
    d.lease = randomUUID();
    d.until = Date.now() + 150000;
    d.attempts++;
    d.status = 'working';
    const catalog = new Map<string, string[]>();
    for (const row of choices) {
      const key = row.bodyPart.name;
      if (!catalog.has(key)) catalog.set(key, []);
      catalog.get(key).push(row.name);
    }
    return {
      id: d.id, lease: d.lease, day: d.day, messages: d.messages,
      catalog: Array.from(catalog, ([part, exercises]) => ({ part, exercises })),
    };
  }

  private leased(input: ResultDto) {
    const d = this.current();
    if (d?.status !== 'working' || d.id !== input.id || d.lease !== input.lease) throw conflict();
    return d;
  }

  async complete(input: ResultDto) {
    const draft = this.leased(input);
    this.lastSeen = Date.now();
    if (input.failed) {
      draft.status = 'failed';
      draft.lease = undefined;
      return;
    }
    const choices = await this.dictionary();
    const groups = new Map<string, Group>();
    const unresolved = new Set(input.unresolved.map(s => s.trim()).filter(Boolean));
    for (const item of input.items) {
      if (item.date > draft.day) throw new BadRequestException('请仅记录已完成的运动');
      const exercise = choices.find(e => e.name === item.exercise && e.bodyPart.name === item.part);
      if (!exercise) {
        unresolved.add(item.exercise + ' 暂无对应选项');
        continue;
      }
      const key = item.date + '/' + exercise.body_part_id;
      let group = groups.get(key);
      if (!group) {
        group = { date: item.date, part: item.part, partId: exercise.body_part_id, details: [], duplicate: false, note: '' };
        groups.set(key, group);
      }
      if (item.part === '攀岩') {
        if (item.exercise !== '攀岩' || item.weight !== null || item.sets !== null || item.reps !== null || group.details.length) {
          throw new BadRequestException('攀岩每天只记一次，无需填写重量、组数或次数');
        }
      }
      group.details.push({ ...item, exerciseId: exercise.id });
      if (item.seconds) {
        const time = (item.part === '攀岩' ? '' : item.exercise + ' ') + duration(item.seconds);
        group.note = [group.note, time].filter(Boolean).join('，');
        if (group.note.length > 2000) throw new BadRequestException('训练备注过长，请分次记录');
      }
    }
    if (groups.size) {
      const rows = await this.sessions.find({
        select: { workout_date: true, body_part_id: true },
        where: { user_id: draft.userId, workout_date: In([...new Set(input.items.map(i => i.date))]) },
      });
      for (const row of rows) {
        const group = groups.get(row.workout_date + '/' + row.body_part_id);
        if (group) group.duplicate = true;
      }
    }
    // 查询期间可能已经更正或丢弃草稿，旧结果不得覆盖用户的新消息。
    this.leased(input);
    draft.groups = [...groups.values()];
    draft.unresolved = [...unresolved];
    draft.status = 'ready';
    draft.lease = undefined;
  }

  async confirm(userId: number, id: string) {
    if (this.last?.userId === userId && this.last.id === id) return this.last.receipt;
    const d = this.draft;
    if (!d || d.id !== id || d.userId !== userId || d.status !== 'ready') throw conflict();
    const pending = d.groups.filter(g => !g.duplicate);
    if (!pending.length) throw new ConflictException('没有可新增的训练，请先补充或更正');
    d.status = 'saving';
    try {
      const created = await this.workouts.createFromDraft(userId, pending.map(group => ({
        body_part_id: group.partId, workout_date: group.date, note: group.note || undefined,
        details: group.details.map((item, sort_order) => ({
          exercise_id: item.exerciseId, weight: item.weight, sets_count: item.sets, reps: item.reps, sort_order,
        })),
      })));
      const receipt = { created, skipped: d.groups.length - created.length };
      this.last = { id, userId, receipt };
      if (this.draft === d) this.clear();
      return receipt;
    } catch (error) {
      d.status = 'ready';
      throw error;
    }
  }
}
