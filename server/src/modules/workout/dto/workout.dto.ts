import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional,
  IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

const DATE = /^[1-9]\d{3}-\d{2}-\d{2}$/;
const MONTH = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
const DATE_MESSAGE = { message: '请提供有效日期，格式为 YYYY-MM-DD' };
const MAX_ID = 2147483647;

export class WorkoutId {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  id: number;
}

export class WeekQuery {
  @Matches(DATE, DATE_MESSAGE)
  @IsDateString({ strict: true }, DATE_MESSAGE)
  date: string;
}

export class MonthQuery {
  @Matches(MONTH, { message: '请提供有效月份，格式为 YYYY-MM' })
  month: string;
}

export class WorkoutQuery extends MonthQuery {
  @IsOptional()
  @Matches(DATE, DATE_MESSAGE)
  @IsDateString({ strict: true }, DATE_MESSAGE)
  date?: string;

  @IsOptional()
  @IsIn(['calendar', 'full'])
  view?: 'calendar' | 'full';
}

class WorkoutDetailDto {
  @IsInt()
  @Min(1, { message: '请选择有效的训练动作' })
  @Max(MAX_ID)
  exercise_id: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 }, { message: '重量最多保留一位小数' })
  @Min(0)
  @Max(99999.9)
  weight?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  sets_count?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  reps?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  sort_order?: number;
}

export class CreateWorkoutDto {
  @Matches(DATE, DATE_MESSAGE)
  @IsDateString({ strict: true }, DATE_MESSAGE)
  workout_date: string;

  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  body_part_id: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '备注不能超过 2000 个字符' })
  note?: string;

  @IsArray()
  @ArrayMaxSize(100, { message: '每次训练最多添加 100 条动作明细' })
  @IsObject({ each: true, message: '每条动作明细必须是对象' })
  @ValidateNested({ each: true })
  @Type(() => WorkoutDetailDto)
  details: WorkoutDetailDto[];
}

export class UpdateWorkoutDto {
  @ValidateIf((_, value) => value !== undefined)
  @Matches(DATE, DATE_MESSAGE)
  @IsDateString({ strict: true }, DATE_MESSAGE)
  workout_date?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  body_part_id?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '备注不能超过 2000 个字符' })
  note?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(100, { message: '每次训练最多添加 100 条动作明细' })
  @IsObject({ each: true, message: '每条动作明细必须是对象' })
  @ValidateNested({ each: true })
  @Type(() => WorkoutDetailDto)
  details?: WorkoutDetailDto[];
}
