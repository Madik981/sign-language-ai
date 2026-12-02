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
  Req,
} from '@nestjs/common';
import { z } from 'zod';
import { Db } from './db';
import { adminAccess, UserRequest } from './identity';
import { parse, uuid } from './validation';

const change = z.object({ role: z.enum(['learner', 'editor', 'reviewer', 'admin']) }).strict();

@Controller('admin/accounts')
@adminAccess('exclusive')
export class AccountsController {
  constructor(private readonly db: Db) {}

  @Get()
  async list() {
    const { rows } = await this.db.query(
      'SELECT id, display_name, email, role FROM app.users ORDER BY lower(display_name), id',
    );
    return { items: rows };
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
        await c.query(
          "UPDATE app.signs SET status='draft',reviewed_by=NULL,revision=revision+1 WHERE reviewed_by=$1",
          [target],
        );
        await c.query('DELETE FROM app.users WHERE id=$1', [target]);
      }
      return { ok: true };
    });
  }
}
