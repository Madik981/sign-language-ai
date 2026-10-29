'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from './provider';
import { ErrorBox } from './ui';
import { LearningGate } from './learning-gate';
import { api, json, type Lesson, type LessonChanges } from '@/lib/api';
import { LessonQuestProgress, LessonStreak } from './quests';
import { useLessonSounds } from './use-lesson-sounds';

type Feedback = { correct: boolean; correct_answer: number };
type Result = {
  score: number;
  total: number;
  passed: boolean;
  xp: number;
  saved: boolean;
  changes?: LessonChanges;
};

export function LessonLoading() {
  const { t } = useApp();
  return (
    <div className="lesson-loading" role="status">
      <span className="lesson-loading-mark">
        <Sparkles size={34} />
      </span>
      <h1>{t('Готовим ваш урок', 'Сабағыңыз дайындалуда')}</h1>
      <span className="lesson-loading-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

function LessonExit() {
  const { t } = useApp();
  return (
    <Link href="/learn" className="lesson-exit" aria-label={t('Выйти из урока', 'Сабақтан шығу')}>
      <X size={24} />
    </Link>
  );
}

export function LessonPlayer({ id }: { id: string }) {
  const { user, loading } = useApp();
  return (
    <div className="lesson-session">
      {(loading || !user) && <LessonExit />}
      {loading ? (
        <LessonLoading />
      ) : !user ? (
        <div className="lesson-gate">
          <LearningGate />
        </div>
      ) : (
        <LessonRun key={`${user.id}:${id}`} id={id} />
      )}
    </div>
  );
}

function LessonRun({ id }: { id: string }) {
  const { t, locale, refresh } = useApp();
  const sounds = useLessonSounds();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [finishStage, setFinishStage] = useState<'summary' | 'streak' | 'quests'>('summary');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const attemptId = useRef('');
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    attemptId.current = crypto.randomUUID();
    setError('');
    api<Lesson>(`lessons/${id}`, { signal: controller.signal })
      .then(setLesson)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => {
    if (lesson) heading.current?.focus({ preventScroll: true });
  }, [step, result, lesson, finishStage]);
  useEffect(() => {
    if (result) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [result, finishStage]);

  async function answer(index: number) {
    if (!lesson || feedback || inFlight.current) return;
    sounds.unlock();
    inFlight.current = true;
    setBusy(true);
    setError('');
    setAnswers((previous) => {
      const next = [...previous];
      next[step] = index;
      return next;
    });
    try {
      const checked = await api<Feedback>(`lessons/${id}/check`, {
        method: 'POST',
        body: json({ step, answer: index, version: lesson.version }),
      });
      if (mounted.current) {
        setFeedback(checked);
        void sounds.play(checked.correct ? 'correct' : 'incorrect');
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function next() {
    if (!lesson?.content || !feedback || inFlight.current) return;
    sounds.unlock();
    if (step < lesson.content.length - 1) {
      setFeedback(null);
      setError('');
      setStep((value) => value + 1);
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const completed = await api<Result>(`lessons/${id}/attempts`, {
        method: 'POST',
        body: json({ answers, client_id: attemptId.current }),
      });
      if (!completed.saved) {
        throw new Error(
          t(
            'Не удалось сохранить результат. Попробуйте ещё раз.',
            'Нәтижені сақтау мүмкін болмады. Қайталап көріңіз.',
          ),
        );
      }
      if (mounted.current) {
        setResult(completed);
        void sounds.play('results');
      }
      void refresh();
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  if (!lesson)
    return (
      <>
        <LessonExit />
        {error ? (
          <div className="lesson-loading">
            <ErrorBox message={error} retry={() => setRetry((value) => value + 1)} />
          </div>
        ) : (
          <LessonLoading />
        )}
      </>
    );
  if (!lesson.content?.length)
    return (
      <div className="lesson-loading">
        <LessonExit />
        <h1>{t('Урок готовится', 'Сабақ дайындалуда')}</h1>
        <Link href="/learn" className="button button-outline">
          {t('К урокам', 'Сабақтарға')}
        </Link>
      </div>
    );
  const current = lesson.content[step];
  const completedCount = result ? lesson.content.length : step + (feedback ? 1 : 0);

  return (
    <>
      {!result && <LessonExit />}
      {!result && (
        <header className="lesson-session-header">
          <div className="lesson-session-caption">
            <span>{lesson.title[locale]}</span>
            <span>
              {completedCount} / {lesson.content.length}
            </span>
          </div>
          <div
            className="lesson-session-progress"
            role="progressbar"
            aria-label={t('Прогресс урока', 'Сабақ барысы')}
            aria-valuemin={0}
            aria-valuemax={lesson.content.length}
            aria-valuenow={completedCount}
          >
            <span style={{ width: `${(completedCount / lesson.content.length) * 100}%` }} />
          </div>
        </header>
      )}
      {result ? (
        <section className={`lesson-finish finish-${finishStage}`} key={finishStage}>
          {finishStage === 'summary' ? (
            <>
              <div className={`lesson-finish-emblem ${result.passed ? 'passed' : ''}`}>
                {result.passed ? <Trophy size={48} /> : <RotateCcw size={44} />}
                {result.passed && (
                  <>
                    <Star className="finish-spark one" size={22} />
                    <Sparkles className="finish-spark two" size={28} />
                  </>
                )}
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
                      'Ошибаться — часть обучения. Теперь вы знаете больше.',
                      'Қателесу — оқудың бір бөлігі. Енді көбірек білесіз.',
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
                onClick={() => {
                  setResult(null);
                  setFinishStage('summary');
                  setStep(0);
                  setAnswers([]);
                  setFeedback(null);
                  setError('');
                  attemptId.current = crypto.randomUUID();
                }}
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
      ) : (
        <>
          <section className="lesson-question" key={step} aria-busy={busy && !feedback}>
            <h1 ref={heading} tabIndex={-1}>
              {current.question[locale]}
            </h1>
            <details className="lesson-hint">
              <summary>{t('Подсказка', 'Кеңес')}</summary>
              <p>{current.body[locale]}</p>
            </details>
            <div
              className="lesson-choices"
              role="group"
              aria-label={t('Варианты ответа', 'Жауап нұсқалары')}
            >
              {current.options.map((option, index) => {
                const selected = answers[step] === index;
                const correct = feedback && feedback.correct_answer === index;
                const wrong = feedback && selected && !feedback.correct;
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={busy || !!feedback}
                    aria-pressed={selected}
                    className={`lesson-choice ${selected ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrong ? 'wrong' : ''}`}
                    onClick={() => void answer(index)}
                  >
                    <span className="lesson-choice-letter">{String.fromCharCode(65 + index)}</span>
                    <span>{option[locale]}</span>
                    {correct ? (
                      <Check size={22} aria-label={t('Правильный ответ', 'Дұрыс жауап')} />
                    ) : wrong ? (
                      <X size={22} aria-label={t('Неверный ответ', 'Қате жауап')} />
                    ) : selected && busy ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
            {busy && !feedback && (
              <span className="sr-only" role="status">
                {t('Проверяем ответ…', 'Жауап тексерілуде…')}
              </span>
            )}
            {error && !feedback && (
              <ErrorBox message={error} retry={() => void answer(answers[step])} />
            )}
          </section>
          <footer
            className={`lesson-action-bar ${feedback ? (feedback.correct ? 'correct' : 'wrong') : 'is-pending'}`}
            aria-hidden={!feedback}
            inert={!feedback}
          >
            <div className="lesson-action-inner lesson-action-reserve" aria-hidden="true" inert>
              <div className="lesson-feedback">
                <div className="lesson-feedback-message">
                  <span className="lesson-feedback-icon">
                    <CircleAlert size={28} />
                  </span>
                  <div>
                    <strong>
                      {t('Пока неверно — ничего страшного', 'Қате жауап — ештеңе етпейді')}
                    </strong>
                    <div className="lesson-answer-reserve">
                      {current.options.map((option, index) => (
                        <p key={index}>
                          {t('Правильный ответ: ', 'Дұрыс жауап: ')}
                          {option[locale]}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <span className="button button-primary lesson-next">
                {t('Завершить', 'Аяқтау')}
                <ArrowRight size={19} />
              </span>
            </div>
            {feedback && (
              <div className="lesson-action-inner">
                <div
                  className="lesson-feedback"
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  {
                    <div className="lesson-feedback-message" key={`${step}:${feedback.correct}`}>
                      <span className="lesson-feedback-icon">
                        {feedback.correct ? <CheckCircle2 size={28} /> : <CircleAlert size={28} />}
                      </span>
                      <div>
                        <strong>
                          {feedback.correct
                            ? step % 2
                              ? t('Так держать!', 'Осылай жалғастырыңыз!')
                              : t('Верно! Отлично!', 'Дұрыс! Жарайсыз!')
                            : t('Пока неверно — ничего страшного', 'Қате жауап — ештеңе етпейді')}
                        </strong>
                        {!feedback.correct && (
                          <p>
                            {t('Правильный ответ: ', 'Дұрыс жауап: ')}
                            {current.options[feedback.correct_answer][locale]}
                          </p>
                        )}
                      </div>
                    </div>
                  }
                  {error && (
                    <ErrorBox
                      message={error}
                      retry={!feedback ? () => void answer(answers[step]) : undefined}
                    />
                  )}
                </div>
                <button
                  className="button button-primary lesson-next"
                  disabled={!feedback || busy}
                  onClick={() => void next()}
                >
                  {busy && feedback
                    ? t('Сохраняем…', 'Сақталуда…')
                    : step === lesson.content.length - 1 && feedback
                      ? t('Завершить', 'Аяқтау')
                      : t('Дальше', 'Келесі')}
                  <ArrowRight size={19} />
                </button>
              </div>
            )}
          </footer>
        </>
      )}
    </>
  );
}
