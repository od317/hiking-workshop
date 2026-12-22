import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { GeminiFormReaderService } from './gemini-form-reader.service';

const supportedImageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Controller('forms')
export class FormsController {
  constructor(private readonly formReader: GeminiFormReaderService) {}

  @Post('fabric-accessories/read')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, callback) => {
        if (!supportedImageTypes.has(file.mimetype)) {
          callback(
            new BadRequestException(
              'Upload a JPEG, PNG, or WebP image in the "file" field',
            ),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  readFabricAccessoriesForm(
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException(
        'A JPEG, PNG, or WebP image is required in the "file" field',
      );
    }

    return this.formReader.read(file);
  }
}
