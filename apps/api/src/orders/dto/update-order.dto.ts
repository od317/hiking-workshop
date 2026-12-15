import { IsOptional, IsString } from 'class-validator';

export class UpdateOrderDto {
  @IsOptional()
  @IsString()
  title?: string | null;

  @IsOptional()
  @IsString()
  season?: string | null;

  @IsOptional()
  @IsString()
  note?: string | null;
}
