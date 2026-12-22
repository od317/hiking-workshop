import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';

const rowSchema = z
  .object({
    name: z.string().nullable(),
    color: z.string().nullable(),
    size: z.string().nullable(),
    quantity: z.string().nullable(),
    unit: z.string().nullable(),
    note: z.string().nullable(),
  })
  .strict();

const extractedFormSchema = z
  .object({
    orderNumber: z.string().nullable(),
    orderName: z.string().nullable(),
    date: z.string().nullable(),
    writerName: z.string().nullable(),
    fabrics: z.array(rowSchema).max(8),
    accessories: z.array(rowSchema).max(8),
  })
  .strict();

const geminiResponseSchema = z.object({
  candidates: z.array(
    z.object({
      content: z.object({
        parts: z.array(
          z
            .object({
              text: z.string().optional(),
            })
            .passthrough(),
        ),
      }),
    }),
  ),
});

const GEMINI_MODEL_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent';

const FORM_READING_PROMPT = `اقرأ صورة ورقة "الأقمشة والإكسسوارات" المكتوبة بخط اليد واستخرج البيانات الظاهرة فقط.
أعد JSON صالحاً فقط، دون Markdown أو شرح، وبالبنية التالية:
{
  "orderNumber": string | null,
  "orderName": string | null,
  "date": string | null,
  "writerName": string | null,
  "fabrics": [
    { "name": string | null, "color": string | null, "size": string | null, "quantity": string | null, "unit": string | null, "note": string | null }
  ],
  "accessories": [
    { "name": string | null, "color": string | null, "size": null, "quantity": string | null, "unit": string | null, "note": string | null }
  ]
}
أعد حتى 8 أسطر لكل جدول، واحذف السطر الفارغ بالكامل. استخدم null لأي خانة فارغة أو غير مقروءة. لا تخمّن ولا تصحح البيانات؛ انسخ الأرقام والكلمات كما تظهر.`;

@Injectable()
export class GeminiFormReaderService {
  constructor(private readonly config: ConfigService) {}

  async read(file: Pick<Express.Multer.File, 'buffer' | 'mimetype'>) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Form image reading is not configured on the server',
      );
    }

    let response: Response;
    try {
      response = await fetch(GEMINI_MODEL_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: FORM_READING_PROMPT },
                {
                  inlineData: {
                    mimeType: file.mimetype,
                    data: file.buffer.toString('base64'),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        throw new GatewayTimeoutException('Gemini request timed out');
      }
      if (error instanceof Error) {
        throw new BadGatewayException(`Gemini request failed: ${error.message}`);
      }
      throw error;
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: 'Gemini API request failed',
        providerStatus: response.status,
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new BadGatewayException('Gemini returned invalid response JSON');
      }
      throw error;
    }

    const parsedResponse = geminiResponseSchema.safeParse(payload);
    if (!parsedResponse.success) {
      throw new BadGatewayException('Gemini returned an unexpected response');
    }

    const text = parsedResponse.data.candidates[0]?.content.parts
      .map((part) => part.text ?? '')
      .join('')
      .trim();
    if (!text) {
      throw new BadGatewayException('Gemini returned an empty form result');
    }

    let extracted: unknown;
    try {
      extracted = JSON.parse(text);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new BadGatewayException('Gemini returned invalid form JSON');
      }
      throw error;
    }

    const validatedForm = extractedFormSchema.safeParse(extracted);
    if (!validatedForm.success) {
      throw new BadGatewayException(
        'Gemini form data did not match the expected format',
      );
    }

    return validatedForm.data;
  }
}
