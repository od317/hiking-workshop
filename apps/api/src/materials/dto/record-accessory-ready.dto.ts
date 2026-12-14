import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { AccessoryPrepSourcePool } from '@prisma/client';

export class RecordAccessoryReadyDto {
  @IsUUID()
  orderMaterialId: string;

  @IsString()
  @IsNotEmpty()
  accessoryColor: string;

  @IsOptional()
  @IsString()
  clothColor?: string;

  @IsNumber()
  @Min(0.001)
  quantity: number;

  @IsString()
  @IsNotEmpty()
  processName: string;

  @IsOptional()
  @IsEnum(AccessoryPrepSourcePool)
  sourcePool?: AccessoryPrepSourcePool;

  @IsOptional()
  @IsString()
  note?: string;
}
