import { Type } from 'class-transformer';
import { IsNumber, IsUUID, Min } from 'class-validator';

export class OrderVariantUsageDto {
  @IsUUID()
  variantId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity!: number;
}
