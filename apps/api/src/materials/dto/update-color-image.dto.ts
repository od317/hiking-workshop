import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateColorImageDto {
  @IsString()
  color: string;

  @IsOptional()
  @IsUUID()
  attachmentId?: string | null;
}
