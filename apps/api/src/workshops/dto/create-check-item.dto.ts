import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateWorkshopCheckItemDto {
  @IsString()
  @IsNotEmpty({ message: 'يرجى إدخال اسم بند الفحص' })
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsUUID('4')
  orderLineId?: string;

  @IsOptional()
  @IsBoolean()
  applyToAllLines?: boolean;
}
