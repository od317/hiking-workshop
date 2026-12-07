import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { OrderMaterialBreakdownItemDto } from './order-material-breakdown.dto';
import { OrderVariantUsageDto } from './order-variant-usage.dto';

export class UpdateOrderMaterialDto {
  @IsOptional()
  @IsString()
  customName?: string | null;

  @IsOptional()
  @IsString()
  customColor?: string | null;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity?: number;

  @IsOptional()
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderMaterialBreakdownItemDto)
  breakdowns?: OrderMaterialBreakdownItemDto[];

  @IsOptional()
  @IsUUID()
  clothMaterialId?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderVariantUsageDto)
  variantUsages?: OrderVariantUsageDto[];

  @IsOptional()
  @IsUUID()
  materialId?: string | null;
}
