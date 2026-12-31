import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, FindOptionsWhere, In, Repository } from 'typeorm';
import { BodyPart } from '../../entities/body-part.entity';
import { Exercise } from '../../entities/exercise.entity';
import { User } from '../../entities/user.entity';
import { WorkoutDetail } from '../../entities/workout-detail.entity';
import { WorkoutSession } from '../../entities/workout-session.entity';
import { CreateWorkoutDto, UpdateWorkoutDto, WorkoutQuery } from './dto/workout.dto';

interface StatRow {
  day: string;
  partId: number;
  name: string;
  color: string;
  sets: string;
}

function monthRange(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { start: month + '-01', end: month + '-' + days, days };
}

@Injectable()
export class WorkoutService {
  constructor(@InjectRepository(WorkoutSession) private readonly sessions: Repository<WorkoutSession>) {}

  async getMonthlyWorkouts(userId: number, { month, date, view }: WorkoutQuery) {
    if (date && !date.startsWith(month + '-')) {
      throw new BadRequestException('查询日期必须位于当前月份');
    }
    const { start, end } = monthRange(month);
    const where = { user_id: userId, workout_date: date || Between(start, end) };
    if (view === 'calendar') {
      // 日历仅需日期和部位，避免每次切换月份都读取整月动作明细。
      return this.sessions.find({
        select: { id: true, workout_date: true, body_part_id: true, bodyPart: { id: true, name: true, color: true } },
        where,
        relations: { bodyPart: true },
        order: { workout_date: 'ASC', id: 'ASC' },
      });
    }
    return this.loadDetails(this.sessions.manager, where);
  }

  private loadDetails(manager: EntityManager, where: FindOptionsWhere<WorkoutSession>) {
    return manager.find(WorkoutSession, {
      where,
      select: {
        id: true, workout_date: true, body_part_id: true, note: true,
        bodyPart: { id: true, name: true, color: true },
        details: {
          id: true, exercise_id: true, weight: true, sets_count: true, reps: true, sort_order: true,
          exercise: { id: true, name: true },
        },
      },
      relations: { bodyPart: true, details: { exercise: true } },
      order: { workout_date: 'ASC', id: 'ASC', details: { sort_order: 'ASC', id: 'ASC' } },
    });
  }

  async getWorkoutDetail(userId: number, id: number, manager = this.sessions.manager) {
    const [session] = await this.loadDetails(manager, { user_id: userId, id });
    if (!session) throw new NotFoundException('训练记录不存在');
    return session;
  }

  private async lockSession(manager: EntityManager, userId: number, id: number) {
    const session = await manager.findOne(WorkoutSession, {
      where: { user_id: userId, id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!session) throw new NotFoundException('训练记录不存在');
    return session;
  }

  private async checkExercises(manager: EntityManager, partId: number, details: CreateWorkoutDto['details']) {
    if (!(await manager.existsBy(BodyPart, { id: partId }))) {
      throw new BadRequestException('训练部位不存在，请重新选择');
    }
    const ids = [...new Set(details.map(d => d.exercise_id))];
    if (ids.length && await manager.countBy(Exercise, { id: In(ids), body_part_id: partId }) !== ids.length) {
      throw new BadRequestException('训练动作不存在或与部位不匹配，请重新选择');
    }
  }

  private async insertDetails(manager: EntityManager, id: number, details: CreateWorkoutDto['details']) {
    if (details.length === 0) return;
    await manager.insert(WorkoutDetail, details.map((d, index) => ({
      session_id: id,
      exercise_id: d.exercise_id,
      weight: d.weight,
      sets_count: d.sets_count,
      reps: d.reps,
      sort_order: d.sort_order ?? index,
    })));
  }

  private async insertSession(manager: EntityManager, userId: number, dto: CreateWorkoutDto) {
    const { details, ...data } = dto;
    await this.checkExercises(manager, data.body_part_id, details);
    const session = await manager.save(WorkoutSession, { ...data, user_id: userId });
    await this.insertDetails(manager, session.id, details);
    return session.id;
  }

  createWorkout(userId: number, dto: CreateWorkoutDto) {
    return this.sessions.manager.transaction(async manager => {
      const id = await this.insertSession(manager, userId, dto);
      return this.getWorkoutDetail(userId, id, manager);
    });
  }

  // 仅保存服务端核对过的草稿，同日同类已存在则跳过。整批写入共用一个事务。
  createFromDraft(userId: number, records: CreateWorkoutDto[]) {
    return this.sessions.manager.transaction(async manager => {
      await manager.findOneOrFail(User, {
        where: { id: userId }, select: { id: true }, lock: { mode: 'pessimistic_write' },
      });
      const created: number[] = [];
      for (const record of records) {
        const existing = await manager.findOne(WorkoutSession, {
          where: { user_id: userId, workout_date: record.workout_date, body_part_id: record.body_part_id },
          select: { id: true }, lock: { mode: 'pessimistic_write' },
        });
        if (!existing) created.push(await this.insertSession(manager, userId, record));
      }
      return created;
    });
  }

  updateWorkout(userId: number, id: number, dto: UpdateWorkoutDto) {
    return this.sessions.manager.transaction(async manager => {
      const session = await this.lockSession(manager, userId, id);
      const { details, ...changes } = dto;
      if (details === undefined && dto.body_part_id !== undefined && dto.body_part_id !== session.body_part_id) {
        throw new BadRequestException('变更训练部位时请同时提交该部位的动作明细');
      }
      if (details !== undefined) {
        await this.checkExercises(manager, dto.body_part_id ?? session.body_part_id, details);
        await manager.delete(WorkoutDetail, { session_id: id });
        await this.insertDetails(manager, id, details);
      }
      if (Object.keys(changes).length) {
        await manager.update(WorkoutSession, { id, user_id: userId }, changes);
      }
      return this.getWorkoutDetail(userId, id, manager);
    });
  }

  deleteWorkout(userId: number, id: number) {
    return this.sessions.manager.transaction(async manager => {
      await this.lockSession(manager, userId, id);
      await manager.delete(WorkoutDetail, { session_id: id });
      await manager.delete(WorkoutSession, { id, user_id: userId });
    });
  }

  // 按训练会话聚合组数，保留没有明细的会话，不读取动作、备注等无关内容。
  private async summarize(userId: number, start: string, end: string) {
    const rows = await this.sessions.createQueryBuilder('s')
      .innerJoin('s.bodyPart', 'p')
      .leftJoin('s.details', 'd')
      .select("DATE_FORMAT(s.workout_date, '%Y-%m-%d')", 'day')
      .addSelect('p.id', 'partId')
      .addSelect('p.name', 'name')
      .addSelect('p.color', 'color')
      .addSelect('COALESCE(SUM(d.sets_count), 0)', 'sets')
      .where('s.user_id = :userId AND s.workout_date BETWEEN :start AND :end', { userId, start, end })
      .groupBy('s.id, s.workout_date, p.id, p.name, p.color')
      .orderBy('s.workout_date', 'ASC')
      .addOrderBy('s.id', 'ASC')
      .getRawMany<StatRow>();

    const days = new Map<string, string[]>();
    const parts = new Map<number, { name: string; color: string; count: number }>();
    let totalSets = 0;
    for (const row of rows) {
      if (!days.has(row.day)) days.set(row.day, []);
      days.get(row.day).push(row.name);
      if (!parts.has(row.partId)) parts.set(row.partId, { name: row.name, color: row.color, count: 0 });
      parts.get(row.partId).count++;
      totalSets += Number(row.sets);
    }
    return {
      days,
      totals: { totalWorkouts: rows.length, trainingDays: days.size, totalSets, bodyPartStats: [...parts.values()] },
    };
  }

  async getWeeklyStats(userId: number, date: string) {
    const day = new Date(date + 'T00:00:00Z');
    const monday = day.getTime() - ((day.getUTCDay() + 6) % 7) * 86400000;
    const dateAt = (offset: number) => new Date(monday + offset * 86400000).toISOString().slice(0, 10);
    const weekStart = dateAt(0);
    const weekEnd = dateAt(6);
    const { days, totals } = await this.summarize(userId, weekStart, weekEnd);
    const dailyWorkouts = Array.from({ length: 7 }, (_, index) => {
      const date = dateAt(index);
      const parts = days.get(date) ?? [];
      return { date, count: parts.length, parts };
    });
    return { weekStart, weekEnd, ...totals, dailyWorkouts };
  }

  async getMonthlyStats(userId: number, month: string) {
    const range = monthRange(month);
    const { days, totals } = await this.summarize(userId, range.start, range.end);
    const weeklyStats = Array.from({ length: Math.ceil(range.days / 7) }, (_, index) => ({
      week: (index * 7 + 1) + '-' + Math.min((index + 1) * 7, range.days) + '日',
      count: 0,
    }));
    for (const [date, parts] of days) {
      weeklyStats[Math.floor((Number(date.slice(-2)) - 1) / 7)].count += parts.length;
    }
    return { month, ...totals, weeklyStats };
  }
}
