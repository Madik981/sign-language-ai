'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, BookOpen, X } from './icons';
import { useApp } from './provider';
import { ErrorBox } from './ui';
import { LearningGate } from './learning-gate';
import { api, json, type Lesson, type LessonResult } from '@/lib/api';
import { LessonActionBar, LessonExit, LessonFinish, LessonSessionHeader } from './lesson-session';
import { GestureLesson } from './gesture-lesson';
import { useLessonSounds } from './use-lesson-sounds';

type Feedback = { correct: boolean; correct_answer: number };

export function LessonLoading() {
  const { t } = useApp();
  return (
    <div className="lesson-loading" role="status">
      <span className="lesson-loading-mark">
        <BookOpen size={34} />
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
  const [result, setResult] = useState<LessonResult | null>(null);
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
  }, [step, result, lesson]);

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
      const completed = await api<LessonResult>(`lessons/${id}/attempts`, {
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
  if (lesson.practice)
    return (
      <GestureLesson
        id={id}
        title={lesson.title}
        version={lesson.version}
        practice={lesson.practice}
      />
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
        <LessonSessionHeader
          title={lesson.title[locale]}
          completed={completedCount}
          total={lesson.content.length}
        />
      )}
      {result ? (
        <LessonFinish
          result={result}
          onRepeat={() => {
            setResult(null);
            setStep(0);
            setAnswers([]);
            setFeedback(null);
            setError('');
            attemptId.current = crypto.randomUUID();
          }}
        />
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
                {t('Проверяем ответ...', 'Жауап тексерілуде...')}
              </span>
            )}
            {error && !feedback && (
              <ErrorBox message={error} retry={() => void answer(answers[step])} />
            )}
          </section>
          <LessonActionBar
            feedback={
              feedback
                ? {
                    correct: feedback.correct,
                    title: feedback.correct
                      ? step % 2
                        ? t('Так держать!', 'Осылай жалғастырыңыз!')
                        : t('Верно! Отлично!', 'Дұрыс! Жарайсыз!')
                      : t('Пока неверно - ничего страшного', 'Қате жауап - ештеңе етпейді'),
                    detail: feedback.correct
                      ? undefined
                      : t('Правильный ответ: ', 'Дұрыс жауап: ') +
                        current.options[feedback.correct_answer][locale],
                  }
                : undefined
            }
            action={
              busy
                ? t('Сохраняем...', 'Сақталуда...')
                : step === lesson.content.length - 1
                  ? t('Завершить', 'Аяқтау')
                  : t('Дальше', 'Келесі')
            }
            busy={busy}
            error={error}
            onAction={() => void next()}
            reserve={{
              title: t('Пока неверно - ничего страшного', 'Қате жауап - ештеңе етпейді'),
              details: current.options.map(
                (option) => t('Правильный ответ: ', 'Дұрыс жауап: ') + option[locale],
              ),
              action: t('Завершить', 'Аяқтау'),
            }}
          />
        </>
      )}
    </>
  );
}
