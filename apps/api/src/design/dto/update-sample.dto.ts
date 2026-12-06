import { IsDateString, IsOptional, IsString } from 'class-validator';

export class UpdateSampleDto {
  @IsOptional()
  @IsString()
  performedBy?: string | null;

  @IsOptional()
  @IsDateString()
  sampleDate?: string | null;

  @IsOptional()
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsString()
  decisionNote?: string | null;
}
