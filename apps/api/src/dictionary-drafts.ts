import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Db } from './db';
import { AuthGuard, EditorGuard } from './identity';
import { parse, referenceVideo, signRevision, track } from './validation';

function bilingual(max: number) {
  const text = z.string().trim().min(1).max(max);
  return z.object({ ru: text, kk: text }).strict();
}

const draft = z
  .object({
    sign_language: track,
    category: z.enum(['greetings', 'introductions', 'daily', 'alphabet']),
    kind: z.enum(['word', 'letter', 'phrase']),
    labels: bilingual(100),
    description: bilingual(2000),
    video_url: referenceVideo.nullable().optional(),
  })
  .strict();
const changed = () => new ConflictException('Черновик изменён или удалён. Обновите список.');

@Controller('editor/drafts')
@UseGuards(AuthGuard, EditorGuard)
export class DictionaryDraftsController {
  constructor(private readonly db: Db) {}

  @Get()
  async list() {
    const { rows } = await this.db.query(
      "SELECT * FROM app.signs WHERE status='draft' ORDER BY labels->>'ru', id",
    );
    return { items: rows };
  }

  @Post()
  async create(@Body() body: unknown) {
    const d = parse(draft, body);
    const { rows } = await this.db.query(
      `INSERT INTO app.signs(id,sign_language,category,kind,labels,description,version,status,video_url)
       VALUES($1,$2,$3,$4,$5,$6,'catalog-draft-1','draft',$7) RETURNING *`,
      [
        randomUUID(),
        d.sign_language,
        d.category,
        d.kind,
        d.labels,
        d.description,
        d.video_url ?? null,
      ],
    );
    return rows[0];
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() body: unknown) {
    const d = parse(draft.extend({ revision: signRevision }), body);
    const { rows } = await this.db.query(
      `UPDATE app.signs SET sign_language=$2, category=$3, kind=$4, labels=$5, description=$6,
       video_url=CASE WHEN $8 THEN $9 ELSE video_url END,
       review_note=NULL, reviewed_by=NULL, reviewed_at=NULL, revision=revision+1
       WHERE id=$1 AND status='draft' AND revision=$7 RETURNING *`,
      [
        id,
        d.sign_language,
        d.category,
        d.kind,
        d.labels,
        d.description,
        d.revision,
        d.video_url !== undefined,
        d.video_url ?? null,
      ],
    );
    if (!rows.length) throw changed();
    return rows[0];
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Body() body: unknown) {
    const input = parse(z.object({ revision: signRevision }).strict(), body);
    const result = await this.db.query(
      "DELETE FROM app.signs WHERE id=$1 AND status='draft' AND revision=$2",
      [id, input.revision],
    );
    if (!result.rowCount) throw changed();
    return { ok: true };
  }
}
