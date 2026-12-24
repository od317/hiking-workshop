import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class UpdateBatchDto {
  @IsOptional()
  @IsUUID('4')
  workshopId?: string;

  @IsOptional()
  @IsUUID('4')
  orderLineId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sentQty?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  ratePerPieceMinor?: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsBoolean()
  autoCompletePrevious?: boolean;
}
