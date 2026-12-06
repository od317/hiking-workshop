import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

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
}
