import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Req,
  Param,
  Query,
  UseGuards,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Db } from './db';
import { AuthGuard, UserRequest } from './identity';
import { parse, locale, track, uuid } from './validation';
const resultSchema = z
  .object({
    client_id: z.uuid(),
    final_text: z.string().trim().min(1).max(4000),
    source: z.enum(['manual', 'recognition']),
    output_locale: locale,
    sign_language: track,
  })
  .strict()
  .refine(
    (value) =>
      value.source !== 'recognition' ||
      (value.sign_language === 'rsl' && value.output_locale === 'kk'),
    { message: 'Recognition supports RSL to Kazakh' },
  );
@Controller('translation-results')
@UseGuards(AuthGuard)
export class TranslationController {
  constructor(private readonly db: Db) {}
  @Get()
  async list(@Req() req: UserRequest, @Query() query: unknown) {
    const q = parse(
      z.object({ page: z.coerce.number().int().min(1).max(10000).default(1) }),
      query,
    );
    const { rows } = await this.db.query(
      'SELECT * FROM app.translation_utterances WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET $2',
      [req.userId, (q.page - 1) * 20],
    );
    const count = await this.db.query(
      'SELECT count(*)::int AS total FROM app.translation_utterances WHERE user_id=$1',
      [req.userId],
    );
    return { items: rows, total: count.rows[0].total, page: q.page };
  }
  @Post()
  async save(@Req() req: UserRequest, @Body() body: unknown) {
    const input = parse(resultSchema, body);
    return this.db.transaction(async (c) => {
      const prefs = await c.query(
        'SELECT save_history FROM app.user_preferences WHERE user_id=$1 FOR UPDATE',
        [req.userId],
      );
      if (!prefs.rows[0]?.save_history)
        throw new ForbiddenException('Включите историю в настройках');
      const existing = await c.query(
        'SELECT * FROM app.translation_utterances WHERE user_id=$1 AND client_id=$2',
        [req.userId, input.client_id],
      );
      if (existing.rows[0]) {
        if (
          existing.rows[0].final_text !== input.final_text ||
          existing.rows[0].output_locale !== input.output_locale ||
          existing.rows[0].sign_language !== input.sign_language ||
          existing.rows[0].source !== input.source
        )
          throw new ConflictException('Ключ сохранения уже использован');
        return existing.rows[0];
      }
      const { rows } = await c.query(
        'INSERT INTO app.translation_utterances(id,user_id,client_id,final_text,source,output_locale,sign_language,dictionary_version,model_version) VALUES($1,$2,$3,$4,$7,$5,$6,$8,$9) RETURNING *',
        [
          randomUUID(),
          req.userId,
          input.client_id,
          input.final_text,
          input.output_locale,
          input.sign_language,
          input.source,
          input.source === 'recognition' ? 'rsl-kk-128-v1' : 'catalog-draft-1',
          input.source === 'recognition' ? 'qolym-rsl-128-v1' : null,
        ],
      );
      return rows[0];
    });
  }
  @Patch(':id')
  async edit(@Req() req: UserRequest, @Param('id') id: string, @Body() body: unknown) {
    uuid(id);
    const input = parse(
      z.object({ final_text: z.string().trim().min(1).max(4000) }).strict(),
      body,
    );
    return this.db.transaction(async (c) => {
      // Match lock order used by consent changes and insertions.
      await c.query('SELECT user_id FROM app.user_preferences WHERE user_id=$1 FOR UPDATE', [
        req.userId,
      ]);
      const { rows } = await c.query(
        'SELECT * FROM app.translation_utterances WHERE id=$1 AND user_id=$2 FOR UPDATE',
        [id, req.userId],
      );
      if (!rows[0]) throw new NotFoundException('Сообщение не найдено');
      await c.query(
        'INSERT INTO app.translation_corrections(id,utterance_id,previous_text,corrected_text) VALUES($1,$2,$3,$4)',
        [randomUUID(), id, rows[0].final_text, input.final_text],
      );
      return (
        await c.query(
          'UPDATE app.translation_utterances SET final_text=$1,updated_at=now() WHERE id=$2 RETURNING *',
          [input.final_text, id],
        )
      ).rows[0];
    });
  }
  @Delete()
  async clear(@Req() req: UserRequest) {
    await this.db.query('DELETE FROM app.translation_utterances WHERE user_id=$1', [req.userId]);
    return { ok: true };
  }
  @Delete(':id')
  async remove(@Req() req: UserRequest, @Param('id') id: string) {
    uuid(id);
    const result = await this.db.query(
      'DELETE FROM app.translation_utterances WHERE id=$1 AND user_id=$2',
      [id, req.userId],
    );
    if (!result.rowCount) throw new NotFoundException('Сообщение не найдено');
    return { ok: true };
  }
}
