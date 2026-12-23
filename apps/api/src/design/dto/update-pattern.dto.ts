import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PatternFileInputDto, toOptionalNumber } from './create-pattern.dto';

export class UpdatePatternDto {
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
