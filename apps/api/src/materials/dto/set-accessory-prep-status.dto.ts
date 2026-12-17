import { Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class SetAccessoryPrepStatusDto {
  @IsUUID()
  orderMaterialId: string;

  @IsString()
  @IsNotEmpty()
  accessoryColor: string;

  @IsOptional()
  @IsString()
  clothColor?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  notSentQty: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  inPrepQty: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  readyQty: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  needsFixQty: number;

  @IsOptional()
  @IsString()
  note?: string;
}
