import { IsOptional, IsString } from 'class-validator';

export class ReportQueryDto {
  /** Inclusive start date (YYYY-MM-DD or ISO). Defaults to 30 days ago. */
  @IsOptional()
  @IsString()
  from?: string;

  /** Inclusive end date (YYYY-MM-DD or ISO). Defaults to today. */
  @IsOptional()
  @IsString()
  to?: string;

  /** Comma-separated OrderStepType list, e.g. "CUTTING,WORKSHOP,DELIVERY". */
  @IsOptional()
  @IsString()
  steps?: string;

  /** Optional search text (order number, model title, fabric name, workshop name). */
  @IsOptional()
  @IsString()
  search?: string;

  /** Optional workshop filter for single-workshop drill-down. */
  @IsOptional()
  @IsString()
  workshopId?: string;

  /** Optional fabricKey filter ("mat:<uuid>" or "custom:<name>") for drill-down. */
  @IsOptional()
  @IsString()
  fabricKey?: string;
}
