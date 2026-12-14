import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class ReceiveAccessoryPrepBatchDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  readyQty?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  needsFixQty?: number;

  @IsOptional()
  @IsString()
  note?: string;
}
