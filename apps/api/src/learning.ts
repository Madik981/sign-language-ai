import {
  Controller,
  Get,
  Patch,
  Post,
  HttpCode,
  HttpStatus,
  Param,
  Body,
  Req,
  NotFoundException,
  UseGuards,
  ConflictException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Db } from './db';
import { AuthGuard, UserRequest } from './identity';
import { parse } from './validation';
import { motivation, pendingQuestRewards, type Activity, type QuestReward } from './motivation';
import { mlLessonResult, mlLessonTicket, streamTicket } from './ml';

type Localized = Record<'ru' | 'kk', string>;
type Question = {
  answer: number;
  title: Localized;
  body: Localized;
  question: Localized;
  options: Localized[];
};
type Gesture = {
  kind: 'gesture';
  sign_language: 'rsl';
  sign_id: string;
  letter: string;
  hint: Localized;
};

const gestureAttempt = z
  .object({
    version: z.string().min(1).max(100),
    client_id: z.uuid(),
  })
  .strict();

@Controller()
@UseGuards(AuthGuard)
export class LearningController {
  constructor(private readonly db: Db) {}
  private async publishedLesson(id: string) {
    const { rows } = await this.db.query('SELECT * FROM app.lessons WHERE id=$1 AND published', [
      id,
    ]);
    if (!rows[0]) throw new NotFoundException('Урок ещё не опубликован');
    return rows[0] as {
      id: string;
      position: number;
      title: Localized;
      description: Localized;
      duration: number;
      published: boolean;
      version: string;
      content: Question[] | Gesture;
    };
  }

  private async alphabetFamiliarity(userId: string): Promise<boolean | null> {
    const { rows } = await this.db.query(
      'SELECT rsl_alphabet_familiar FROM app.user_preferences WHERE user_id=$1',
      [userId],
    );
    return rows[0]?.rsl_alphabet_familiar ?? null;
  }
  private async motivationFor(userId: string, db: Pick<Db, 'query'> = this.db, now = new Date()) {
    const { rows } = await db.query(
      "SELECT DISTINCT lesson_id, (created_at AT TIME ZONE 'Asia/Qyzylorda')::date::text AS day FROM app.learning_attempts WHERE user_id=$1 AND passed",
      [userId],
    );
    const rewards = await db.query(
      'SELECT period,starts_on::text,reward_id,xp FROM app.quest_rewards WHERE user_id=$1',
      [userId],
    );
    return motivation(rows as Activity[], now, rewards.rows as QuestReward[]);
  }
  @Get('courses')
  async courses() {
    return {
      id: 'getting-started',
      version: 'intro-3',
      lessons: (
        await this.db.query(
          'SELECT id,position,title,description,duration,published,version FROM app.lessons ORDER BY position',
        )
      ).rows,
    };
  }
  @Get('lessons/:id')
  async lesson(@Param('id') id: string, @Req() req: UserRequest) {
    const { content, ...lesson } = await this.publishedLesson(id);
    if (Array.isArray(content)) {
      return { ...lesson, content: content.map(({ answer, ...step }) => step) };
    }
    const { sign_id, ...practice } = content;
    return {
      ...lesson,
      practice: { ...practice, familiar: await this.alphabetFamiliarity(req.userId) },
    };
  }

  @Patch('lessons/:id/familiarity')
  async familiarity(@Param('id') id: string, @Req() req: UserRequest, @Body() body: unknown) {
    const { content } = await this.publishedLesson(id);
    if (Array.isArray(content)) throw new BadRequestException('Урок не проверяет жесты');
    const { familiar } = parse(z.object({ familiar: z.boolean() }).strict(), body);
    const { rows } = await this.db.query(
      `UPDATE app.user_preferences
       SET rsl_alphabet_familiar=COALESCE(rsl_alphabet_familiar,$2)
       WHERE user_id=$1 RETURNING rsl_alphabet_familiar AS familiar`,
      [req.userId, familiar],
    );
    return rows[0];
  }

  private async gestureLesson(id: string, userId: string, expectedVersion: string) {
    const { content, version } = await this.publishedLesson(id);
    if (Array.isArray(content)) throw new BadRequestException('Урок не проверяет жесты');
    if (version !== expectedVersion)
      throw new ConflictException('Урок обновлён. Откройте его заново.');
    if ((await this.alphabetFamiliarity(userId)) === null)
      throw new BadRequestException('Сначала ответьте на вопрос об алфавите');
    return content;
  }

  @Post('lessons/:id/gesture-session')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async gestureSession(@Param('id') id: string, @Req() req: UserRequest, @Body() body: unknown) {
    const input = parse(gestureAttempt.extend({ camera_consent: z.literal(true) }), body);
    await this.gestureLesson(id, req.userId, input.version);
    const ticket = await mlLessonTicket({
      user_id: req.userId,
      lesson_id: id,
      version: input.version,
      client_id: input.client_id,
    });
    if (!ticket) throw new ServiceUnavailableException('Сервис распознавания недоступен');
    return { ticket };
  }

  @Post('lessons/:id/gesture')
  @HttpCode(HttpStatus.OK)
  async checkGesture(@Param('id') id: string, @Req() req: UserRequest, @Body() body: unknown) {
    const input = parse(gestureAttempt.extend({ ticket: streamTicket }), body);
    const { sign_id } = await this.gestureLesson(id, req.userId, input.version);

    const { rows } = await this.db.query(
      'SELECT 1 FROM app.learning_attempts WHERE user_id=$1 AND client_id=$2',
      [req.userId, input.client_id],
    );
    if (!rows.length) {
      const result = await mlLessonResult(
        {
          user_id: req.userId,
          lesson_id: id,
          version: input.version,
          client_id: input.client_id,
        },
        input.ticket,
      );
      if (result.status === 'unavailable')
        throw new ServiceUnavailableException('Сервис распознавания недоступен');
      if (result.status === 'missing')
        throw new ConflictException('Результат распознавания недоступен. Повторите попытку.');
      if (result.sign_id !== sign_id) return { status: 'different', labels: result.labels };
    }
    const saved = await this.saveAttempt(req.userId, input.client_id, id, input.version, 1, 1);
    return { status: 'matched', ...saved };
  }
  @Post('lessons/:id/check')
  @HttpCode(HttpStatus.OK)
  async checkAnswer(@Param('id') id: string, @Body() body: unknown) {
    const input = parse(
      z
        .object({
          step: z.number().int().min(0),
          answer: z.number().int().min(0),
          version: z.string().min(1).max(100),
        })
        .strict(),
      body,
    );
    const { content, version } = await this.publishedLesson(id);
    if (version !== input.version)
      throw new ConflictException('Урок обновлён. Откройте его заново.');
    if (!Array.isArray(content)) throw new BadRequestException('Для этого урока нужна камера');
    const step = content[input.step];
    if (!step || input.answer >= step.options.length)
      throw new BadRequestException('Недопустимый вопрос или ответ');
    // Feedback alone never awards XP or records a completed lesson.
    return { correct: step.answer === input.answer, correct_answer: step.answer };
  }
  @Post('lessons/:id/attempts')
  async attempt(@Req() req: UserRequest, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(
      z
        .object({
          answers: z.array(z.number().int().min(0).max(10)).min(1).max(30),
          client_id: z.uuid(),
        })
        .strict(),
      body,
    );
    const { content: steps, version } = await this.publishedLesson(id);
    if (!Array.isArray(steps)) throw new BadRequestException('Для этого урока нужна камера');
    parse(z.array(z.number()).length(steps.length), input.answers);
    const feedback = steps.map((s, i) => ({
      correct: s.answer === input.answers[i],
      correct_answer: s.answer,
    }));
    const score = feedback.filter((x) => x.correct).length;
    const saved = await this.saveAttempt(
      req.userId,
      input.client_id,
      id,
      version,
      score,
      steps.length,
    );
    return { ...saved, feedback };
  }

  private async saveAttempt(
    userId: string,
    clientId: string,
    lessonId: string,
    version: string,
    score: number,
    total: number,
  ) {
    const passed = score === total;
    const { xp, changes } = await this.db.transaction(async (c) => {
      await c.query('SELECT id FROM app.users WHERE id=$1 FOR UPDATE', [userId]);
      const now = new Date();
      const before = await this.motivationFor(userId, c, now);
      const existing = await c.query(
        'SELECT * FROM app.learning_attempts WHERE user_id=$1 AND client_id=$2',
        [userId, clientId],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].lesson_id !== lessonId || existing.rows[0].score !== score)
          throw new ConflictException('Ключ попытки уже использован');
        return { xp: 0, changes: { before, after: before, first_today: false, rewards: [] } };
      }
      await c.query(
        'INSERT INTO app.learning_attempts(id,user_id,client_id,lesson_id,score,total,passed,lesson_version,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [randomUUID(), userId, clientId, lessonId, score, total, passed, version, now],
      );
      let earnedXp = 0;
      if (passed) {
        const progress = await c.query(
          'INSERT INTO app.lesson_progress(user_id,lesson_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [userId, lessonId],
        );
        earnedXp = progress.rowCount ? 20 : 0;
      }
      let after = await this.motivationFor(userId, c, now);
      const rewards: QuestReward[] = [];
      if (passed) {
        for (const reward of pendingQuestRewards(after)) {
          const inserted = await c.query(
            'INSERT INTO app.quest_rewards(user_id,period,starts_on,reward_id,xp,earned_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
            [userId, reward.period, reward.starts_on, reward.reward_id, reward.xp, now],
          );
          if (inserted.rowCount) rewards.push(reward);
        }
        if (rewards.length) after = await this.motivationFor(userId, c, now);
      }
      return {
        xp: earnedXp,
        changes: {
          before,
          after,
          first_today: passed && before.today_count === 0 && after.today_count > 0,
          rewards,
        },
      };
    });
    return { score, total, passed, xp, saved: true, changes };
  }
  @Get('progress')
  @UseGuards(AuthGuard)
  async progress(@Req() req: UserRequest) {
    const { rows } = await this.db.query(
      'SELECT lesson_id,completed_at,xp FROM app.lesson_progress WHERE user_id=$1 ORDER BY completed_at',
      [req.userId],
    );
    const motivation = await this.motivationFor(req.userId);
    return {
      completed: rows.map((x) => x.lesson_id),
      xp: rows.reduce((sum, x) => sum + x.xp, 0) + motivation.quest_xp,
      streak: motivation.streak,
      active_days: motivation.active_days,
      today_count: motivation.today_count,
      motivation,
    };
  }
}
