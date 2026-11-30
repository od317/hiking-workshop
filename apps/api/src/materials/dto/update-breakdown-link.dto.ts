import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateBreakdownLinkDto {
  @IsOptional()
  @IsString()
  clothColor?: string | null;

  @IsOptional()
  @IsUUID()
  clothMaterialId?: string | null;
}
