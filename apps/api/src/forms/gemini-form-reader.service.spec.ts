import { ConfigService } from '@nestjs/config';
import {
  BadGatewayException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GeminiFormReaderService } from './gemini-form-reader.service';

describe('GeminiFormReaderService', () => {
  const config = {
    get: jest.fn().mockReturnValue('server-only-test-key'),
  } as unknown as ConfigService;
  const service = new GeminiFormReaderService(config);
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('sends the image with the server key and returns validated form rows', async () => {
    const extractedForm = {
      orderNumber: 'A-1024',
      orderName: 'قميص',
      date: null,
      writerName: null,
      fabrics: [
        {
          name: 'قطن',
          color: 'أبيض',
          size: 'M',
          quantity: '10',
          unit: 'متر',
          note: null,
        },
      ],
      accessories: [],
    };
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(extractedForm) }] } },
          ],
        }),
        { status: 200 },
      ),
    );

    await expect(
      service.read({
        buffer: Buffer.from('image-bytes'),
        mimetype: 'image/png',
      }),
    ).resolves.toEqual(extractedForm);

    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toContain('gemini-3.1-flash-lite:generateContent');
    expect(options.headers).toEqual(
      expect.objectContaining({ 'x-goog-api-key': 'server-only-test-key' }),
    );
    expect(options.body).toContain(
      Buffer.from('image-bytes').toString('base64'),
    );
  });

  it('rejects invalid extracted form data instead of returning it', async () => {
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      orderNumber: null,
                      orderName: null,
                      date: null,
                      writerName: null,
                      fabrics: Array(9).fill({
                        name: 'قماش',
                        color: null,
                        size: null,
                        quantity: null,
                        unit: null,
                        note: null,
                      }),
                      accessories: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    await expect(
      service.read({
        buffer: Buffer.from('image-bytes'),
        mimetype: 'image/jpeg',
      }),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('requires server configuration before making a provider request', async () => {
    config.get = jest.fn().mockReturnValue('');

    await expect(
      service.read({
        buffer: Buffer.from('image-bytes'),
        mimetype: 'image/png',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
