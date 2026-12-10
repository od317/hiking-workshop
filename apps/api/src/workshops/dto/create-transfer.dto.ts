import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import {
  WorkshopSection,
  WorkshopTransferPool,
  WorkshopTransferTarget,
} from '@prisma/client';

export class CreateWorkshopTransferDto {
  @IsUUID('4')
  orderLineId!: string;

  @IsEnum(WorkshopSection)
  fromSection!: WorkshopSection;

  @IsEnum(WorkshopTransferTarget)
  toTarget!: WorkshopTransferTarget;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsEnum(WorkshopTransferPool)
  fromPool?: WorkshopTransferPool;
}
