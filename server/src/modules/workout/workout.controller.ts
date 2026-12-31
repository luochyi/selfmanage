import { Body, Controller, Delete, Get, Param, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { CreateWorkoutDto, MonthQuery, UpdateWorkoutDto, WeekQuery, WorkoutId, WorkoutQuery } from './dto/workout.dto';
import { WorkoutService } from './workout.service';

@Controller('workouts')
@UseGuards(JwtAuthGuard)
export class WorkoutController {
  constructor(private readonly workouts: WorkoutService) {}

  @Get()
  async getMonthlyWorkouts(@Request() req, @Query() query: WorkoutQuery) {
    const data = await this.workouts.getMonthlyWorkouts(req.user.userId, query);
    return { code: 0, message: 'success', data };
  }

  @Get('stats/weekly')
  async getWeeklyStats(@Request() req, @Query() query: WeekQuery) {
    const data = await this.workouts.getWeeklyStats(req.user.userId, query.date);
    return { code: 0, message: 'success', data };
  }

  @Get('stats/monthly')
  async getMonthlyStats(@Request() req, @Query() query: MonthQuery) {
    const data = await this.workouts.getMonthlyStats(req.user.userId, query.month);
    return { code: 0, message: 'success', data };
  }

  @Get(':id')
  async getWorkoutDetail(@Request() req, @Param() params: WorkoutId) {
    const data = await this.workouts.getWorkoutDetail(req.user.userId, params.id);
    return { code: 0, message: 'success', data };
  }

  @Post()
  async createWorkout(@Request() req, @Body() dto: CreateWorkoutDto) {
    const data = await this.workouts.createWorkout(req.user.userId, dto);
    return { code: 0, message: '创建成功', data };
  }

  @Put(':id')
  async updateWorkout(@Request() req, @Param() params: WorkoutId, @Body() dto: UpdateWorkoutDto) {
    const data = await this.workouts.updateWorkout(req.user.userId, params.id, dto);
    return { code: 0, message: '更新成功', data };
  }

  @Delete(':id')
  async deleteWorkout(@Request() req, @Param() params: WorkoutId) {
    await this.workouts.deleteWorkout(req.user.userId, params.id);
    return { code: 0, message: '删除成功' };
  }
}
