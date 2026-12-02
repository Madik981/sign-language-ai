import { mlHealth, mlTicket } from './ml';
import {
  Controller,
  Get,
  Post,
  HttpCode,
  HttpStatus,
  Body,
  Query,
  Param,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { Db } from './db';
import { parse, locale, track } from './validation';
const publicSign = `id, sign_language, kind, category, labels, description, version, status,
  CASE WHEN status='published' THEN video_url END AS video_url, reviewed_by, reviewed_at`;
@Controller()
export class CatalogController {
  constructor(private readonly db: Db) {}
  @Get('signs')
  async signs(@Query() query: unknown) {
    const q = parse(
      z.object({
        q: z.string().max(100).default(''),
        locale: locale.default('ru'),
        sign_language: track.default('rsl'),
        category: z.enum(['all', 'greetings', 'introductions', 'daily', 'alphabet']).default('all'),
        kind: z.enum(['all', 'word', 'letter', 'phrase']).default('all'),
      }),
      query,
    );
    const { rows } = await this.db.query(
      `SELECT ${publicSign} FROM app.signs WHERE sign_language=$1 AND ($2='all' OR category=$2) AND ($3='all' OR kind=$3) AND (labels->>'ru' ILIKE $4 OR labels->>'kk' ILIKE $4) ORDER BY id LIMIT 100`,
      [q.sign_language, q.category, q.kind, `%${q.q.replace(/[\\%_]/g, '\\$&')}%`],
    );
    return {
      items: rows,
      version: 'catalog-draft-1',
      published: rows.filter((x) => x.status === 'published').length,
    };
  }
  @Get('signs/:id')
  async sign(@Param('id') id: string) {
    const { rows } = await this.db.query(`SELECT ${publicSign} FROM app.signs WHERE id=$1`, [id]);
    if (!rows[0]) throw new NotFoundException('Карточка не найдена');
    return rows[0];
  }
  @Post('phrasebook/search')
  @HttpCode(HttpStatus.OK)
  async search(@Body() body: unknown) {
    const q = parse(
      z.object({ text: z.string().trim().min(1).max(200), locale, sign_language: track }).strict(),
      body,
    );
    const { rows } = await this.db.query(
      `SELECT ${publicSign} FROM app.signs WHERE sign_language=$1 AND kind='phrase' AND status='published' AND labels->>$2 ILIKE $3`,
      [q.sign_language, q.locale, q.text],
    );
    return {
      status: rows.length ? 'available' : 'unsupported',
      items: rows,
      reason: rows.length ? null : 'no_reviewed_phrase',
    };
  }
  @Get('models/manifest')
  async manifest() {
    const model = await mlHealth();
    return {
      contract_version: '1.0',
      status: model ? 'available' : 'unavailable',
      reason: model ? null : 'model_not_connected',
      models: model ? [model] : [],
      dictionary_version: model?.dictionary ?? null,
      tracks: [
        { id: 'rsl', status: model ? 'available' : 'unavailable' },
        { id: 'krsl', status: model ? 'available' : 'unavailable' },
      ],
      camera_upload_enabled: Boolean(model),
      camera_consent_required: true,
      training_upload_enabled: false,
    };
  }
  @Post('recognition/attempts')
  @HttpCode(HttpStatus.OK)
  async recognition(@Body() body: unknown) {
    const input = parse(
      z
        .object({
          mode: z.enum(['letter', 'word', 'sentence']),
          sign_language: track,
          output_locale: locale,
          camera_consent: z.boolean().default(false),
        })
        .strict(),
      body,
    );
    const supported = input.mode !== 'sentence';
    const session = supported && input.camera_consent ? await mlTicket(input.output_locale) : null;
    return {
      status: session ? 'ready' : 'unavailable',
      reason: session
        ? null
        : !supported
          ? 'unsupported_mode'
          : !input.camera_consent
            ? 'consent_required'
            : 'model_not_connected',
      ...(session ? { ticket: session.ticket } : {}),
      hypothesis: null,
      committed: [],
      alternatives: [],
      model_version: session?.modelVersion ?? null,
    };
  }
}
