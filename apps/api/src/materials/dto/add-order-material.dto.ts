import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { MaterialKind } from '@prisma/client';
import { OrderMaterialBreakdownItemDto } from './order-material-breakdown.dto';
import { OrderVariantUsageDto } from './order-variant-usage.dto';

export class AddOrderMaterialDto {
  @IsEnum(MaterialKind)
  kind: MaterialKind;

  @IsOptional()
  @IsUUID()
  materialId?: string;

  @IsOptional()
  @IsString()
  customName?: string;

  @IsOptional()
  @IsString()
  customColor?: string;

  @IsOptional()
  @IsUUID()
  customAttachmentId?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity?: number;

  @IsOptional()
  @IsBoolean()
  deductFromStock?: boolean;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderMaterialBreakdownItemDto)
  breakdowns?: OrderMaterialBreakdownItemDto[];

  @IsOptional()
  @IsUUID()
  clothMaterialId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderVariantUsageDto)
  variantUsages?: OrderVariantUsageDto[];
}
