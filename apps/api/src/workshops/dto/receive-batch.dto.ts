import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';

export enum ReceiveDestination {
  READY = 'READY',
  SEWING = 'SEWING',
  BUTTONHOLES = 'BUTTONHOLES',
  NEXT_STEP = 'NEXT_STEP',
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
}
