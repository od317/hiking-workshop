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

export enum AccessoryPrepStatus {
  NOT_SENT = 'NOT_SENT',
  SENT = 'SENT',
  COMPLETED = 'COMPLETED',
}

export class AccessoryPrepVariantDto {
  @IsString()
  @MinLength(1)
  color!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  quantity!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  unitCostMinor?: number | null;

  @IsOptional()
  @IsUUID('4')
  attachmentId?: string | null;

  @IsEnum(AccessoryPrepStatus)
  status!: AccessoryPrepStatus;
}

export class CreateAccessoryPrepDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @MinLength(1)
  unit!: string;

  @IsOptional()
  @IsString()
  processName?: string | null;

  @IsOptional()
  @IsString()
  supplier?: string | null;

  @IsOptional()
  @IsString()
  note?: string | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AccessoryPrepVariantDto)
  variants!: AccessoryPrepVariantDto[];
}
