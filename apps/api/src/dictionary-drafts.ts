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
import { parse, track } from './validation';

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
  })
  .strict();
const revision = z.number().int().positive().max(2147483647);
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
      `INSERT INTO app.signs(id,sign_language,category,kind,labels,description,version,status)
       VALUES($1,$2,$3,$4,$5,$6,'catalog-draft-1','draft') RETURNING *`,
      [randomUUID(), d.sign_language, d.category, d.kind, d.labels, d.description],
    );
    return rows[0];
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() body: unknown) {
    const d = parse(draft.extend({ revision }), body);
    const { rows } = await this.db.query(
      `UPDATE app.signs SET sign_language=$2, category=$3, kind=$4, labels=$5, description=$6,
       reviewed_by=NULL, revision=revision+1 WHERE id=$1 AND status='draft' AND revision=$7 RETURNING *`,
      [id, d.sign_language, d.category, d.kind, d.labels, d.description, d.revision],
    );
    if (!rows.length) throw changed();
    return rows[0];
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Body() body: unknown) {
    const input = parse(z.object({ revision }).strict(), body);
    const result = await this.db.query(
      "DELETE FROM app.signs WHERE id=$1 AND status='draft' AND revision=$2",
      [id, input.revision],
    );
    if (!result.rowCount) throw changed();
    return { ok: true };
  }
}
