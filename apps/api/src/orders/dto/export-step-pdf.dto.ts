import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';

export class ExportStepPdfDto {
  // ── Multi-select entity / dimension filters (omit or leave undefined = all) ──
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  colors?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sizes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  workshopIds?: string[];

  @IsOptional()
  @IsArray()
  @IsIn(['SEWING', 'BUTTONHOLES'], { each: true })
  sections?: Array<'SEWING' | 'BUTTONHOLES'>;

  @IsOptional()
  @IsIn(['ALL', 'OPEN', 'COMPLETED'])
  batchStatus?: 'ALL' | 'OPEN' | 'COMPLETED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  fabricIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  accessoryIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  patternIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sampleIds?: string[];

  @IsOptional()
  @IsArray()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED'], { each: true })
  sampleStatuses?: Array<'PENDING' | 'APPROVED' | 'REJECTED'>;

  @IsOptional()
  @IsArray()
  @IsIn(['IRONING', 'PACKAGING'], { each: true })
  ironingStages?: Array<'IRONING' | 'PACKAGING'>;

  // ── Display toggles (all default to true unless noted) ──
  @IsOptional()
  @IsBoolean()
  includeStepNote?: boolean;

  @IsOptional()
  @IsBoolean()
  includeHolds?: boolean;

  @IsOptional()
  @IsBoolean()
  includePhotos?: boolean;

  @IsOptional()
  @IsBoolean()
  includeFiles?: boolean;

  @IsOptional()
  @IsBoolean()
  includeDimensions?: boolean;

  @IsOptional()
  @IsBoolean()
  includeNotes?: boolean;

  @IsOptional()
  @IsBoolean()
  includeRollColumns?: boolean;

  @IsOptional()
  @IsBoolean()
  includeCompleted?: boolean;

  @IsOptional()
  @IsBoolean()
  includeDoneSummary?: boolean;

  @IsOptional()
  @IsBoolean()
  includeDates?: boolean;

  @IsOptional()
  @IsBoolean()
  includeWorkshopSummary?: boolean;

  @IsOptional()
  @IsBoolean()
  includeRejected?: boolean;

  @IsOptional()
  @IsBoolean()
  includeDeliverySummary?: boolean;

  @IsOptional()
  @IsBoolean()
  includeDeliveryLogs?: boolean;

  @IsOptional()
  @IsBoolean()
  includeReturnLogs?: boolean;

  @IsOptional()
  @IsBoolean()
  includeOnlyIncomplete?: boolean;
}
