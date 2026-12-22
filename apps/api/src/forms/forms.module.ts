import { Module } from '@nestjs/common';
import { FormsController } from './forms.controller';
import { GeminiFormReaderService } from './gemini-form-reader.service';

@Module({
  controllers: [FormsController],
  providers: [GeminiFormReaderService],
})
export class FormsModule {}
