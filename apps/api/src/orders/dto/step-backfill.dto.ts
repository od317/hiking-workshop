import { OrderStepType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class StepBackfillDto {
  @IsEnum(OrderStepType)
  targetStep!: OrderStepType;

  /** Only relevant when targetStep === IRONING */
  @IsOptional()
  @IsIn(['IRONING', 'PACKAGING'])
  ironingSubStage?: 'IRONING' | 'PACKAGING';

  /** Provide either orderLineId OR (color + size) to create/match a line */
  @IsOptional()
  @IsUUID('4')
  orderLineId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  color?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  size?: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  /** Optional workshop to assign (for WORKSHOP target or prior WORKSHOP backfill) */
  @IsOptional()
  @IsUUID('4')
  workshopId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  workshopRatePerPieceMinor?: number;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  note?: string;

  /**
   * Defaults to false: backfills prior steps and leaves the target step uncompleted/unreceived.
   * For WORKSHOP, pieces are only sent (never marked received) unless this is explicitly true.
   */
  @IsOptional()
  @IsBoolean()
  completeTargetStep?: boolean;
}
