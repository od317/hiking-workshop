import { IsArray, IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateBreakdownLinkDto {
  @IsOptional()
  @IsString()
  clothColor?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  clothColors?: string[] | null;

  @IsOptional()
  @IsUUID()
  clothMaterialId?: string | null;
}
