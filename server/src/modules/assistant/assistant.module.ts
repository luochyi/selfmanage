import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Exercise } from '../../entities/exercise.entity';
import { User } from '../../entities/user.entity';
import { WorkoutSession } from '../../entities/workout-session.entity';
import { WorkoutModule } from '../workout/workout.module';
import { AssistantAccessController, AssistantController, AssistantWorkerController } from './assistant.controller';
import { AssistantAccess, OwnerGuard, WorkerGuard } from './assistant.guard';
import { AssistantService } from './assistant.service';

@Module({
  imports: [WorkoutModule, TypeOrmModule.forFeature([User, Exercise, WorkoutSession])],
  controllers: [AssistantAccessController, AssistantController, AssistantWorkerController],
  providers: [AssistantAccess, OwnerGuard, WorkerGuard, AssistantService],
})
export class AssistantModule {}
