import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { Db } from './db';
import { AuthGuard, ReviewerGuard, UserRequest } from './identity';
import { parse, referenceVideo, signRevision } from './validation';

const decision = z.discriminatedUnion('action', [
  z
    .object({ action: z.literal('publish'), revision: signRevision, confirmed: z.literal(true) })
    .strict(),
  z
    .object({
      action: z.literal('return'),
      revision: signRevision,
      note: z.string().trim().min(1).max(1000),
    })
    .strict(),
]);

@Controller('reviewer/drafts')
@UseGuards(AuthGuard, ReviewerGuard)
export class DictionaryReviewController {
  constructor(private readonly db: Db) {}

  @Get()
  async list() {
    const { rows } = await this.db.query(
      "SELECT * FROM app.signs WHERE status='draft' AND review_note IS NULL ORDER BY video_url IS NULL, labels->>'ru', id",
    );
    return { items: rows };
  }

  @Post(':id/decision')
  @HttpCode(HttpStatus.OK)
  async decide(@Req() req: UserRequest, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(decision, body);
    return this.db.transaction(async (client) => {
      const actor = await client.query('SELECT role FROM app.users WHERE id=$1 FOR SHARE', [
        req.userId,
      ]);
      if (actor.rows[0]?.role !== 'reviewer') throw new ForbiddenException();
      const draft = await client.query(
        "SELECT video_url FROM app.signs WHERE id=$1 AND revision=$2 AND status='draft' AND review_note IS NULL FOR UPDATE",
        [id, input.revision],
      );
      if (!draft.rowCount) throw new ConflictException('Карточка изменилась. Обновите список.');
      if (input.action === 'publish') {
        if (!referenceVideo.safeParse(draft.rows[0].video_url).success)
          throw new ConflictException('Для публикации требуется эталонное видео');
        await client.query(
          "UPDATE app.signs SET status='published', reviewed_by=$2, reviewed_at=now(), revision=revision+1 WHERE id=$1",
          [id, req.userId],
        );
      } else {
        await client.query('UPDATE app.signs SET review_note=$2, revision=revision+1 WHERE id=$1', [
          id,
          input.note,
        ]);
      }
      return { ok: true };
    });
  }
}
