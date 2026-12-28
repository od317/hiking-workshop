import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @MinLength(2, { message: 'اسم المستخدم يجب أن يكون حرفين على الأقل' })
  username!: string;

  @IsString()
  @MinLength(6, { message: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' })
  password!: string;

  @IsString()
  @MinLength(2, { message: 'الاسم الكامل مطلوب' })
  fullName!: string;

  @IsOptional()
  @IsIn(['admin', 'employee'])
  role?: 'admin' | 'employee';

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
