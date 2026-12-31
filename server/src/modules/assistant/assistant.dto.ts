import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsInt, IsNumber, IsObject, IsString,
  IsUUID, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

export class MessageDto {
  @IsString()
  @Matches(/\S/, { message: '请先填写实际完成的运动' })
  @MaxLength(600, { message: '一次最多发送 600 个字' })
  text: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('4')
  previousId?: string;
}

export class DraftDto {
  @IsUUID('4')
  id: string;
}

export class ClaimDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  wait?: boolean;
}

export class ParsedExercise {
  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  date: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(20)
  part: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(50)
  exercise: string;

  @ValidateIf((_, value) => value !== null)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(99999.9)
  weight: number | null;

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(9999)
  sets: number | null;

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(9999)
  reps: number | null;

  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(86400)
  seconds: number | null;
}

export class ResultDto extends DraftDto {
  @IsUUID('4')
  lease: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ParsedExercise)
  items: ParsedExercise[];

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  unresolved: string[];

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  failed?: boolean;
}
