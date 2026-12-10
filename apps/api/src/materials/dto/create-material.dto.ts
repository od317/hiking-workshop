import { MaterialKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class MaterialVariantInputDto {
  @IsOptional()
  @IsUUID('4')
  id?: string;

  @IsString()
  @MinLength(1)
  color!: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  initialQty?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  unitCostMinor?: number;

  @IsOptional()
  @IsUUID('4')
  attachmentId?: string | null;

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
  @IsArray()
  @Type(() => Number)
  @IsNumber({}, { each: true })
  @Min(0, { each: true })
  rolls?: number[] | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  colorNum?: number | null;
}

export class CreateMaterialDto {
  @IsEnum(MaterialKind)
  kind!: MaterialKind;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsString()
  @MinLength(1)
  unit!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  unitCostMinor?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  initialQty?: number;

  @IsOptional()
  @IsString()
  supplier?: string;

  @IsOptional()
  @IsUUID('4')
  attachmentId?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  shrinkageWidthPct?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  shrinkageLengthPct?: number | null;

  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsNumber({}, { each: true })
  @Min(0, { each: true })
  rolls?: number[] | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MaterialVariantInputDto)
  variants?: MaterialVariantInputDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  colorNum?: number | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssemblyComponentInputDto)
  components?: AssemblyComponentInputDto[] | null;
}

export class AssemblyComponentInputDto {
  @IsUUID('4')
  materialId!: string;

  @IsOptional()
  @IsUUID('4')
  variantId?: string | null;

  @IsOptional()
  @IsString()
  color?: string | null;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @IsOptional()
  @IsString()
  unit?: string | null;
}
