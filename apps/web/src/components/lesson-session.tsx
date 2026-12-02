'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, CircleAlert, RotateCcw, Star, Trophy, X } from './icons';
import { useApp } from './provider';
import type { LessonResult } from '@/lib/api';
import { LessonQuestProgress, LessonStreak } from './quests';
import { ErrorBox } from './ui';

export function LessonExit() {
  const { t } = useApp();
  return (
    <Link href="/learn" className="lesson-exit" aria-label={t('Выйти из урока', 'Сабақтан шығу')}>
      <X size={24} />
    </Link>
  );
}

export function LessonSessionHeader({
  title,
  completed,
  total,
}: {
  title: string;
  completed: number;
  total: number;
}) {
  const { t } = useApp();
  return (
    <header className="lesson-session-header">
      <div className="lesson-session-caption">
        <span>{title}</span>
        <span>
          {completed} / {total}
        </span>
      </div>
      <div
        className="lesson-session-progress"
        role="progressbar"
        aria-label={t('Прогресс урока', 'Сабақ барысы')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
      >
        <span style={{ width: `${(completed / total) * 100}%` }} />
      </div>
    </header>
  );
}

export function LessonActionBar({
  feedback,
  action,
  onAction,
  busy,
  error,
  reserve,
  actionRef,
}: {
  feedback?: { correct: boolean; title: string; detail?: ReactNode };
  action: string;
  onAction: () => void;
  busy?: boolean;
  error?: string;
  reserve?: { title: string; details?: string[]; action: string };
  actionRef?: RefObject<HTMLButtonElement | null>;
}) {
  if (!feedback && !reserve) return null;
  return (
    <footer
      className={`lesson-action-bar ${feedback ? (feedback.correct ? 'correct' : 'wrong') : 'is-pending'}`}
      aria-hidden={!feedback}
      inert={!feedback}
    >
      {reserve && (
        <div className="lesson-action-inner lesson-action-reserve" aria-hidden="true" inert>
          <div className="lesson-feedback">
            <div className="lesson-feedback-message">
              <span className="lesson-feedback-icon">
                <CircleAlert size={28} />
              </span>
              <div>
                <strong>{reserve.title}</strong>
                {reserve.details?.length ? (
                  <div className="lesson-answer-reserve">
                    {reserve.details.map((detail, index) => (
                      <p key={index}>{detail}</p>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <span className="button button-primary lesson-next">
            {reserve.action}
            <ArrowRight size={19} />
          </span>
        </div>
      )}
      {feedback && (
        <div className="lesson-action-inner">
          <div className="lesson-feedback" role="status" aria-live="polite" aria-atomic="true">
            <div className="lesson-feedback-message" key={feedback.title}>
              <span className="lesson-feedback-icon">
                {feedback.correct ? <CheckCircle2 size={28} /> : <CircleAlert size={28} />}
              </span>
              <div>
                <strong>{feedback.title}</strong>
                {feedback.detail && <p>{feedback.detail}</p>}
              </div>
            </div>
            {error && <ErrorBox message={error} />}
          </div>
          <button
            ref={actionRef}
            type="button"
            className="button button-primary lesson-next"
            disabled={busy}
            onClick={onAction}
          >
            {action}
            <ArrowRight size={19} />
          </button>
        </div>
      )}
    </footer>
  );
}

export function LessonFinish({ result, onRepeat }: { result: LessonResult; onRepeat: () => void }) {
  const { t } = useApp();
  const [finishStage, setFinishStage] = useState<'summary' | 'streak' | 'quests'>('summary');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [finishStage]);

  return (
    <section className={`lesson-finish finish-${finishStage}`} key={finishStage}>
      {finishStage === 'summary' ? (
        <>
          <div className={`lesson-finish-emblem ${result.passed ? 'passed' : ''}`}>
            {result.passed ? <Trophy size={48} /> : <RotateCcw size={44} />}
          </div>
          <h1 ref={heading} tabIndex={-1}>
            {result.passed
              ? t('Отличная работа!', 'Жарайсыз!')
              : t('Попробуем ещё раз?', 'Тағы байқап көреміз бе?')}
          </h1>
          <p>
            {result.passed
              ? t('Урок завершён. Ещё один шаг вперёд.', 'Сабақ аяқталды. Тағы бір қадам алға.')
              : t(
                  'Ошибаться - часть обучения. Теперь вы знаете больше.',
                  'Қателесу - оқудың бір бөлігі. Енді көбірек білесіз.',
                )}
          </p>
          <div className="lesson-finish-stats">
            <div>
              <CheckCircle2 size={22} />
              <strong>
                {result.score} / {result.total}
              </strong>
              <span>{t('верных ответов', 'дұрыс жауап')}</span>
            </div>
            <div>
              <Star size={22} />
              <strong>+{result.xp} XP</strong>
              <span>{t('за этот урок', 'осы сабақ үшін')}</span>
            </div>
          </div>
        </>
      ) : finishStage === 'streak' && result.changes ? (
        <>
          <LessonStreak changes={result.changes} />
          <h1 ref={heading} tabIndex={-1}>
            {t('Огонёк зажжён!', 'Жалын жанды!')}
          </h1>
          <p>{t('Сегодня вы сделали шаг вперёд.', 'Бүгін сіз алға қадам жасадыңыз.')}</p>
        </>
      ) : result.changes ? (
        <>
          <h1 ref={heading} tabIndex={-1}>
            {t('Ваши задания', 'Сіздің тапсырмаларыңыз')}
          </h1>
          <p>{t('Каждый шаг приближает к цели.', 'Әр қадам мақсатқа жақындатады.')}</p>
          <LessonQuestProgress changes={result.changes} />
        </>
      ) : null}
      <div className="lesson-finish-actions">
        {finishStage === 'quests' && (
          <button
            className={`button ${result.passed ? 'button-outline' : 'button-primary'}`}
            onClick={onRepeat}
          >
            <RotateCcw size={18} />
            {t('Повторить', 'Қайталау')}
          </button>
        )}
        {result.changes && finishStage !== 'quests' ? (
          <button
            type="button"
            className="button button-primary"
            onClick={() =>
              setFinishStage(
                finishStage === 'summary' && result.changes?.first_today ? 'streak' : 'quests',
              )
            }
          >
            {t('Далее', 'Келесі')}
            <ArrowRight size={18} />
          </button>
        ) : (
          <Link
            href="/learn"
            className={`button ${result.passed ? 'button-primary' : 'button-outline'}`}
          >
            {t('К урокам', 'Сабақтарға')}
            <ArrowRight size={18} />
          </Link>
        )}
      </div>
    </section>
  );
}
