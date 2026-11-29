import { IsDateString, IsOptional, IsString } from 'class-validator';

export class UpdatePatternDto {
  @IsOptional()
  @IsString()
  designerName?: string | null;

  @IsOptional()
  @IsDateString()
  receivedAt?: string | null;

  @IsOptional()
  @IsString()
  note?: string | null;
}
