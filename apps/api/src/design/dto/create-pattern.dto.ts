import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export function toOptionalNumber(value: unknown): unknown {
  if (value === undefined || value === null) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : Number(trimmed);
  }
  return value;
}

export class PatternFileInputDto {
  @IsUUID('4')
  attachmentId!: string;

  @IsOptional()
  @IsString()
  note?: string | null;
}

export class CreatePatternDto {
  @IsOptional()
  @IsString()
  designerName?: string | null;

  @IsOptional()
  @IsDateString()
  receivedAt?: string | null;

  @IsOptional()
  @IsDateString()
  stepDate?: string | null;

  @IsOptional()
  @IsString()
  spreadingLocation?: string | null;

  @IsOptional()
  @IsDateString()
  spreadingDate?: string | null;

  @IsOptional()
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PatternFileInputDto)
  files?: PatternFileInputDto[];

  @IsOptional()
  @Transform(({ value }) => toOptionalNumber(value))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  length?: number | null;

  @IsOptional()
  @Transform(({ value }) => toOptionalNumber(value))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  width?: number | null;

  @IsOptional()
  @IsString()
  size?: string | null;
}
