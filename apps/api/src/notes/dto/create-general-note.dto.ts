import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateGeneralNoteDto {
  @IsString()
  @IsNotEmpty({ message: 'يرجى كتابة نص الملاحظة' })
  @MaxLength(500)
  content!: string;
}
