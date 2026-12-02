import { OrderStepType } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateHoldDto {
  @IsUUID()
  orderLineId: string;

  @IsOptional()
  @IsEnum(OrderStepType)
  fromStage?: OrderStepType;

  @IsEnum(OrderStepType)
  stage: OrderStepType;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsString()
  @IsNotEmpty()
  reason: string;
}
