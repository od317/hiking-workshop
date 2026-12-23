import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export enum ReceiveDestination {
  READY = 'READY',
  SEWING = 'SEWING',
  BUTTONHOLES = 'BUTTONHOLES',
  NEXT_STEP = 'NEXT_STEP',
}

export class ReceiveBatchCheckInputDto {
  @IsUUID('4')
  checkItemId!: string;

  @IsBoolean()
  passedAll!: boolean;

  @IsInt()
  @Min(0)
  needsFixQty!: number;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  note?: string;
}

export class ReceiveBatchDto {
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsEnum(ReceiveDestination)
  destination?: ReceiveDestination;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceiveBatchCheckInputDto)
  checks?: ReceiveBatchCheckInputDto[];

  /** Optional total garments returned for fixing when multiple check items overlap. */
  @IsOptional()
  @IsInt()
  @Min(0)
  returnedForFixQty?: number;
}
