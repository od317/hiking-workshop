import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateSampleDto {
  @IsOptional()
  @IsString()
  performedBy?: string | null;

  @IsOptional()
  @IsDateString()
  sampleDate?: string | null;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  decisionNote?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentIds?: string[];
}
