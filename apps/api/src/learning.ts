import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Req,
  NotFoundException,
  UseGuards,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Db } from './db';
import { Identity, AuthGuard, UserRequest } from './identity';
import { parse } from './validation';
import { motivation, pendingQuestRewards, type Activity, type QuestReward } from './motivation';
type Step = {
  answer: number;
  title: Record<string, string>;
  body: Record<string, string>;
  question: Record<string, string>;
  options: Record<string, string>[];
};
@Controller()
@UseGuards(AuthGuard)
export class LearningController {
  constructor(
    private readonly db: Db,
    private readonly identity: Identity,
  ) {}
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
      version: 'intro-2',
      lessons: (
        await this.db.query(
          'SELECT id,position,title,description,duration,published,version FROM app.lessons ORDER BY position',
        )
      ).rows,
    };
  }
  @Get('lessons/:id')
  async lesson(@Param('id') id: string) {
    const { rows } = await this.db.query('SELECT * FROM app.lessons WHERE id=$1 AND published', [
      id,
    ]);
    if (!rows[0]) throw new NotFoundException('Урок ещё не опубликован');
    return { ...rows[0], content: (rows[0].content as Step[]).map(({ answer, ...step }) => step) };
  }
  @Post('lessons/:id/check')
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
    const { rows } = await this.db.query(
      'SELECT content,version FROM app.lessons WHERE id=$1 AND published',
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Урок ещё не опубликован');
    if (rows[0].version !== input.version)
      throw new ConflictException('Урок обновлён. Откройте его заново.');
    const step = (rows[0].content as Step[])[input.step];
    if (!step || input.answer >= step.options.length)
      throw new BadRequestException('Недопустимый вопрос или ответ');
    // Feedback alone never awards XP or records a completed lesson.
    return { correct: step.answer === input.answer, correct_answer: step.answer };
  }
  @Post('lessons/:id/attempts')
  async attempt(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    const input = parse(
      z
        .object({
          answers: z.array(z.number().int().min(0).max(10)).min(1).max(30),
          client_id: z.uuid(),
        })
        .strict(),
      body,
    );
    const { rows } = await this.db.query(
      'SELECT content,version FROM app.lessons WHERE id=$1 AND published',
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Урок ещё не опубликован');
    const steps = rows[0].content as Step[];
    parse(z.array(z.number()).length(steps.length), input.answers);
    const feedback = steps.map((s, i) => ({
      correct: s.answer === input.answers[i],
      correct_answer: s.answer,
    }));
    const score = feedback.filter((x) => x.correct).length;
    const passed = score === steps.length;
    const userId = await this.identity.identify(req);
    let xp = 0;
    let changes:
      | {
          before: ReturnType<typeof motivation>;
          after: ReturnType<typeof motivation>;
          first_today: boolean;
          rewards: QuestReward[];
        }
      | undefined;
    if (userId) {
      const result = await this.db.transaction(async (c) => {
        await c.query('SELECT id FROM app.users WHERE id=$1 FOR UPDATE', [userId]);
        const now = new Date();
        const before = await this.motivationFor(userId, c, now);
        const existing = await c.query(
          'SELECT * FROM app.learning_attempts WHERE user_id=$1 AND client_id=$2',
          [userId, input.client_id],
        );
        if (existing.rows[0]) {
          if (existing.rows[0].lesson_id !== id || existing.rows[0].score !== score)
            throw new ConflictException('Ключ попытки уже использован');
          return { xp: 0, changes: { before, after: before, first_today: false, rewards: [] } };
        }
        await c.query(
          'INSERT INTO app.learning_attempts(id,user_id,client_id,lesson_id,score,total,passed,lesson_version,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [
            randomUUID(),
            userId,
            input.client_id,
            id,
            score,
            steps.length,
            passed,
            rows[0].version,
            now,
          ],
        );
        let earnedXp = 0;
        if (passed) {
          const progress = await c.query(
            'INSERT INTO app.lesson_progress(user_id,lesson_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
            [userId, id],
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
      xp = result.xp;
      changes = result.changes;
    }
    return { score, total: steps.length, passed, feedback, xp, saved: !!userId, changes };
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
