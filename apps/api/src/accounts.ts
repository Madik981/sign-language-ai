import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  Req,
} from '@nestjs/common';
import { z } from 'zod';
import { Db } from './db';
import { adminAccess, UserRequest } from './identity';
import { parse, uuid } from './validation';

const role = z.enum(['learner', 'editor', 'reviewer', 'admin']);
const change = z.object({ role }).strict();
const listQuery = z.object({
  q: z.string().trim().max(254).default(''),
  role: role.optional(),
  page: z.coerce.number().int().min(1).max(2147483647).default(1),
});
const pageSize = 10;

@Controller('admin/accounts')
@adminAccess('exclusive')
export class AccountsController {
  constructor(private readonly db: Db) {}

  @Get()
  async list(@Query() query: unknown) {
    const filters = parse(listQuery, query);
    const search = `%${filters.q.replace(/[\\%_]/g, '\\$&')}%`;
    const { rows } = await this.db.query(
      `WITH filtered AS (
         SELECT id, display_name, email, role FROM app.users
         WHERE ($1::text IS NULL OR role=$1) AND (display_name ILIKE $2 OR email ILIKE $2)
       ), totals AS (
         SELECT count(*)::int AS total,
                LEAST($3::int, GREATEST(1, ceil(count(*)::numeric / $4::int)::int)) AS page
         FROM filtered
       )
       SELECT totals.page, totals.total, COALESCE(
         (SELECT json_agg(account ORDER BY lower(account.display_name), account.id)
          FROM (
            SELECT * FROM filtered ORDER BY lower(display_name), id
            LIMIT $4 OFFSET (SELECT (page - 1) * $4 FROM totals)
          ) account), '[]'::json
       ) AS items FROM totals`,
      [filters.role ?? null, search, filters.page, pageSize],
    );
    return { ...rows[0], page_size: pageSize };
  }

  @Patch(':id')
  update(@Req() req: UserRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.manage(req.userId, uuid(id), parse(change, body).role);
  }
  @Delete(':id')
  remove(@Req() req: UserRequest, @Param('id') id: string) {
    return this.manage(req.userId, uuid(id));
  }
  private async manage(actor: string, target: string, role?: string) {
    if (actor === target.toLowerCase())
      throw new ConflictException('Собственный аккаунт защищён от изменений');
    return this.db.transaction(async (c) => {
      const { rows } = await c.query(
        'SELECT id,role FROM app.users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [[actor, target]],
      );
      if (!rows.some((u) => u.id === actor && u.role === 'admin')) throw new ForbiddenException();
      if (rows.length !== 2) throw new NotFoundException('Аккаунт не найден');
      if (role) {
        await c.query('UPDATE app.users SET role=$2 WHERE id=$1', [target, role]);
      } else {
        await c.query('DELETE FROM app.users WHERE id=$1', [target]);
      }
      return { ok: true };
    });
  }
}
