import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateMaterialAdjustmentDto {
  /** Negative fraction/value to deduct from rollsCount (e.g. -0.25, -0.5, -0.333) */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  rollsDelta?: number;

  /** Display label for the fraction (e.g. "-1/4", "-1/2", "-1/3") */
  @IsOptional()
  @IsString()
  rollsDeltaLabel?: string;

  /** Direct manual override for rollsCount (used if rollsDelta is not passed) */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rollsCountAfter?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  metersAfter?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  weightAfter?: number;

  @IsOptional()
  @IsString()
  note?: string;
}
