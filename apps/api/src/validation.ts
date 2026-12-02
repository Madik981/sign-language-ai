import {
  BadRequestException,
  Catch,
  ArgumentsHost,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { z } from 'zod';
export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success)
    throw new BadRequestException({
      message: 'Проверьте заполненные поля',
      fields: result.error.issues.map((x) => ({ path: x.path.join('.'), message: x.message })),
    });
  return result.data;
}
export const locale = z.enum(['ru', 'kk']);
export const track = z.enum(['rsl', 'krsl']);
export const signRevision = z.number().int().positive().max(2147483647);
export const referenceVideo = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (/[\\\s\x00-\x1f\x7f]/.test(value)) return false;
    if (value.startsWith('/')) return /^\/[^/]/.test(value);
    if (!value.startsWith('https://')) return false;
    try {
      const url = new URL(value);
      return Boolean(url.hostname && !url.username && !url.password);
    } catch {
      return false;
    }
  }, 'Укажите HTTPS-ссылку или путь к видео на сайте');
export function uuid(value: string) {
  return parse(z.uuid(), value);
}
@Catch()
export class SafeErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      response.status(error.getStatus()).json(typeof body === 'string' ? { message: body } : body);
      return;
    }
    const code = (error as { code?: string })?.code;
    const parserError = error as { type?: string; status?: number };
    if (parserError.type === 'entity.too.large' || parserError.type === 'entity.parse.failed') {
      response
        .status(parserError.type === 'entity.too.large' ? 413 : 400)
        .json({ message: 'Некорректное тело запроса или превышен лимит 32 КБ' });
      return;
    }
    if (code === '42501') {
      response.status(403).json({ message: 'Для сохранения включите историю в настройках' });
      return;
    }
    // Do not log request bodies, user text, database values or password hashes.
    console.error('API request failed', { code: code || 'internal' });
    response.status(500).json({ message: 'Сервис временно недоступен. Попробуйте ещё раз.' });
  }
}
