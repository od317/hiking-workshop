import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { PatternFileInputDto } from './create-pattern.dto';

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
}
