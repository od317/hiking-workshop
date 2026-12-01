import { IsOptional, IsString } from 'class-validator';

export class UpdateSampleDto {
  @IsOptional()
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsString()
  decisionNote?: string | null;
}
