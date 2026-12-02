import {
  Injectable,
  Controller,
  Get,
  Post,
  HttpCode,
  HttpStatus,
  Patch,
  Delete,
  Body,
  Req,
  Res,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  UseGuards,
  CanActivate,
  ExecutionContext,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { Db } from './db';
import { parse, locale, track } from './validation';
import { motivation } from './motivation';
import { questReadKeys, uiNotifications } from './ui-notifications';
const derive = promisify(scrypt);
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const credentials = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((v) => v.trim().toLowerCase()),
  password: z.string().min(10).max(128),
});
const preferences = z
  .object({
    ui_locale: locale.optional(),
    output_locale: locale.optional(),
    sign_language: track.optional(),
    daily_goal: z.number().int().min(1).max(3).optional(),
    save_history: z.boolean().optional(),
    gesture_auto_retry: z.boolean().optional(),
  })
  .strict();
const readItem = z.union([
  z.enum([
    'section:learn',
    'section:translate',
    'section:dictionary',
    'section:quests',
    'banner:learning',
    'topic:greetings',
    'topic:alphabet',
    'topic:daily',
  ]),
  z.string().regex(/^sign:[a-z0-9-]{1,100}$/),
  z.string().regex(/^quests:(daily|weekly):\d{4}-\d{2}-\d{2}$/),
]);
export const adminAccess = Reflector.createDecorator<'shared' | 'exclusive'>();
type SessionUser = { id: string; role: 'learner' | 'editor' | 'reviewer' | 'admin' };
export type UserRequest = Request & { userId: string; role: SessionUser['role'] };
@Injectable()
export class Identity {
  constructor(private readonly db: Db) {}
  async identify(req: Request): Promise<SessionUser | null> {
    const token = req.cookies?.signa_session;
    if (typeof token !== 'string' || token.length !== 64) return null;
    const { rows } = await this.db.query(
      'SELECT u.id,u.role FROM app.auth_sessions s JOIN app.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',
      [hashToken(token)],
    );
    return (rows[0] as SessionUser) ?? null;
  }
  async profile(id: string) {
    const { rows } = await this.db.query(
      'SELECT u.id,u.role,u.email,u.display_name,u.created_at,p.ui_locale,p.output_locale,p.sign_language,p.save_history,p.daily_goal,p.rsl_alphabet_familiar,p.gesture_auto_retry FROM app.users u JOIN app.user_preferences p ON p.user_id=u.id WHERE u.id=$1',
      [id],
    );
    if (!rows[0]) throw new UnauthorizedException('Войдите в аккаунт');
    return { ...rows[0], ...(await this.uiState(id)) };
  }
  async uiState(id: string, db: Pick<Db, 'query'> = this.db, now = new Date()) {
    const [read, catalog] = await Promise.all([
      db.query('SELECT item_key FROM app.ui_read_items WHERE user_id=$1 ORDER BY item_key', [id]),
      db.query('SELECT id,category FROM app.signs'),
    ]);
    const read_items = read.rows.map((row) => row.item_key as string);
    return {
      read_items,
      notifications: uiNotifications(read_items, catalog.rows, motivation([], now)),
    };
  }
  async session(id: string, res: Response) {
    const token = randomBytes(32).toString('hex');
    await this.db.query('DELETE FROM app.auth_sessions WHERE expires_at < now()');
    await this.db.query(
      "INSERT INTO app.auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",
      [hashToken(token), id],
    );
    res.cookie('signa_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 3600 * 1000,
    });
  }
}
@Injectable()
export class SessionAccessGuard implements CanActivate {
  constructor(
    private readonly identity: Identity,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<UserRequest>();
    const user = await this.identity.identify(req);
    const access = this.reflector.getAllAndOverride(adminAccess, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (access === 'exclusive' && !user) throw new UnauthorizedException('Войдите в аккаунт');
    if (access === 'exclusive' && user?.role !== 'admin')
      throw new ForbiddenException('Нужна роль администратора');
    if (!access && user?.role === 'admin')
      throw new ForbiddenException({
        code: 'admin_only_session',
        message: 'Администратору доступно только управление аккаунтами',
      });
    if (user) {
      req.userId = user.id;
      req.role = user.role;
    }
    return true;
  }
}
@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (!context.switchToHttp().getRequest<UserRequest>().userId)
      throw new UnauthorizedException('Войдите в аккаунт');
    return true;
  }
}
@Injectable()
export class EditorGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest<UserRequest>().role !== 'editor')
      throw new ForbiddenException('Для работы с черновиками нужна роль редактора');
    return true;
  }
}
@Injectable()
export class ReviewerGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest<UserRequest>().role !== 'reviewer')
      throw new ForbiddenException('Для языковой проверки нужна роль проверяющего');
    return true;
  }
}
@Controller()
export class IdentityController {
  constructor(
    private readonly db: Db,
    private readonly identity: Identity,
  ) {}
  @Post('auth/register')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async register(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parse(
      credentials.extend({ display_name: z.string().trim().min(2).max(60) }).strict(),
      body,
    );
    const salt = randomBytes(16).toString('hex');
    const key = (await derive(input.password, salt, 64)) as Buffer;
    const id = randomUUID();
    try {
      await this.db.transaction(async (c) => {
        await c.query(
          'INSERT INTO app.users(id,email,password_hash,display_name) VALUES($1,$2,$3,$4)',
          [id, input.email, `${salt}:${key.toString('hex')}`, input.display_name],
        );
        await c.query('INSERT INTO app.user_preferences(user_id) VALUES($1)', [id]);
      });
    } catch (e) {
      if ((e as { code: string }).code === '23505')
        throw new ConflictException('Не удалось создать аккаунт. Попробуйте войти.');
      throw e;
    }
    await this.identity.session(id, res);
    return this.identity.profile(id);
  }
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parse(credentials.strict(), body);
    const { rows } = await this.db.query('SELECT id,password_hash FROM app.users WHERE email=$1', [
      input.email,
    ]);
    const [salt, expected] = (
      rows[0]?.password_hash || `${'0'.repeat(32)}:${'0'.repeat(128)}`
    ).split(':');
    const actual = (await derive(input.password, salt, 64)) as Buffer;
    if (!timingSafeEqual(actual, Buffer.from(expected, 'hex')) || !rows[0])
      throw new UnauthorizedException('Неверная почта или пароль');
    await this.identity.session(rows[0].id, res);
    return this.identity.profile(rows[0].id);
  }
  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @adminAccess('shared')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (typeof req.cookies?.signa_session === 'string')
      await this.db.query('DELETE FROM app.auth_sessions WHERE token_hash=$1', [
        hashToken(req.cookies.signa_session),
      ]);
    res.clearCookie('signa_session', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return { ok: true };
  }
  @Get('auth/me')
  @adminAccess('shared')
  @UseGuards(AuthGuard)
  me(@Req() req: UserRequest) {
    return this.identity.profile(req.userId);
  }
  @Post('ui/read-items')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  async readItems(@Req() req: UserRequest, @Body() body: unknown) {
    const input = parse(z.object({ items: z.array(readItem).min(1).max(20) }).strict(), body);
    const now = new Date();
    const currentQuestKeys = questReadKeys(motivation([], now));
    if (input.items.some((item) => item.startsWith('quests:') && !currentQuestKeys.includes(item)))
      throw new ConflictException('Задания обновились. Откройте их ещё раз.');
    const items = [
      ...new Set(
        input.items.flatMap((item) => (item === 'section:quests' ? currentQuestKeys : [item])),
      ),
    ];
    return this.db.transaction(async (c) => {
      await c.query('SELECT id FROM app.users WHERE id=$1 FOR UPDATE', [req.userId]);
      const signs = items.filter((item) => item.startsWith('sign:')).map((item) => item.slice(5));
      if (signs.length) {
        const found = await c.query('SELECT id FROM app.signs WHERE id=ANY($1::text[])', [signs]);
        if (found.rowCount !== signs.length) throw new NotFoundException('Карточка не найдена');
      }
      await c.query(
        'INSERT INTO app.ui_read_items(user_id,item_key) SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING',
        [req.userId, items],
      );
      return this.identity.uiState(req.userId, c, now);
    });
  }
  @Patch('preferences')
  @UseGuards(AuthGuard)
  async update(@Req() req: UserRequest, @Body() body: unknown) {
    const input = parse(preferences, body);
    await this.db.transaction(async (c) => {
      await c.query('SELECT user_id FROM app.user_preferences WHERE user_id=$1 FOR UPDATE', [
        req.userId,
      ]);
      if (input.save_history === true)
        await c.query(
          "INSERT INTO app.consent_records(id,user_id,purpose,policy_version) VALUES($1,$2,'history','history-v1') ON CONFLICT(user_id,purpose) WHERE revoked_at IS NULL DO NOTHING",
          [randomUUID(), req.userId],
        );
      if (input.save_history === false)
        await c.query(
          "UPDATE app.consent_records SET revoked_at=now() WHERE user_id=$1 AND purpose='history' AND revoked_at IS NULL",
          [req.userId],
        );
      for (const [key, value] of Object.entries(input))
        await c.query(`UPDATE app.user_preferences SET ${key}=$1 WHERE user_id=$2`, [
          value,
          req.userId,
        ]); // keys strictly validated by Zod
    });
    return this.identity.profile(req.userId);
  }
  @Patch('profile')
  @UseGuards(AuthGuard)
  async rename(@Req() req: UserRequest, @Body() body: unknown) {
    const input = parse(
      z.object({ display_name: z.string().trim().min(2).max(60) }).strict(),
      body,
    );
    await this.db.query('UPDATE app.users SET display_name=$1 WHERE id=$2', [
      input.display_name,
      req.userId,
    ]);
    return this.identity.profile(req.userId);
  }
  @Get('account/export')
  @UseGuards(AuthGuard)
  async export(@Req() req: UserRequest) {
    const profile = await this.identity.profile(req.userId);
    const history = await this.db.query(
      'SELECT * FROM app.translation_utterances WHERE user_id=$1 ORDER BY created_at DESC',
      [req.userId],
    );
    const progress = await this.db.query('SELECT * FROM app.lesson_progress WHERE user_id=$1', [
      req.userId,
    ]);
    const consents = await this.db.query(
      'SELECT purpose,policy_version,granted_at,revoked_at FROM app.consent_records WHERE user_id=$1',
      [req.userId],
    );
    const attempts = await this.db.query(
      'SELECT lesson_id,score,total,passed,created_at FROM app.learning_attempts WHERE user_id=$1',
      [req.userId],
    );
    const rewards = await this.db.query(
      'SELECT period,starts_on,reward_id,xp,earned_at FROM app.quest_rewards WHERE user_id=$1 ORDER BY earned_at',
      [req.userId],
    );
    const readItems = await this.db.query(
      'SELECT item_key,read_at FROM app.ui_read_items WHERE user_id=$1 ORDER BY item_key',
      [req.userId],
    );
    const corrections = await this.db.query(
      'SELECT c.* FROM app.translation_corrections c JOIN app.translation_utterances t ON t.id=c.utterance_id WHERE t.user_id=$1',
      [req.userId],
    );
    return {
      profile,
      history: history.rows,
      progress: progress.rows,
      consents: consents.rows,
      attempts: attempts.rows,
      quest_rewards: rewards.rows,
      ui_read_items: readItems.rows,
      corrections: corrections.rows,
    };
  }
  @Delete('account')
  @UseGuards(AuthGuard)
  async remove(@Req() req: UserRequest, @Res({ passthrough: true }) res: Response) {
    await this.db.query('DELETE FROM app.users WHERE id=$1', [req.userId]);
    res.clearCookie('signa_session', { path: '/' });
    return { ok: true };
  }
}
