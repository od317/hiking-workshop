import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class OrderMaterialBreakdownItemDto {
  @IsString()
  color: string;

  @IsOptional()
  @IsString()
  size?: string | null;

  @IsOptional()
  @IsString()
  clothColor?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  clothColors?: string[] | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  qtyPerPiece?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity?: number;

  @IsOptional()
  @IsUUID()
  attachmentId?: string | null;

  @IsOptional()
  @IsUUID()
  materialVariantId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  stockUsedQty?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  width?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  height?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  edgeSpace?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pieceCount?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  colorNum?: number | null;
}
