import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { AccessoryPrepSourcePool } from '@prisma/client';

export class CreateAccessoryPrepBatchDto {
  @IsUUID()
  orderMaterialId: string;

  @IsString()
  @IsNotEmpty()
  accessoryColor: string;

  @IsOptional()
  @IsString()
  clothColor?: string;

  @IsUUID()
  workshopId: string;

  @IsString()
  @IsNotEmpty()
  processName: string;

  @IsNumber()
  @Min(0.001)
  sentQty: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  ratePerPieceMinor?: number;

  @IsOptional()
  @IsEnum(AccessoryPrepSourcePool)
  sourcePool?: AccessoryPrepSourcePool;

  @IsOptional()
  @IsString()
  note?: string;
}
