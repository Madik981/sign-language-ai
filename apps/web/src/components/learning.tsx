'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Clock3,
  LockKeyhole,
  Star,
  BookOpen,
  RotateCcw,
  CheckCircle2,
  Target,
  Trophy,
  Info,
  X,
} from 'lucide-react';
import { useApp } from './provider';
import { MiniArt, Loading, ErrorBox, Empty } from './ui';
import { api, json, type Lesson } from '@/lib/api';
import { LearningGate } from './learning-gate';
import { MovingHighlight } from './moving-highlight';
import { LessonTrail } from './lesson-trail';
export function Learning() {
  const { t, user, lessons, locale, progress, loading, offline, refresh } = useApp();
  const [expandedLesson, setExpandedLesson] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!closing) return;
    // Also finish when motion preferences change during the closing animation.
    const timer = window.setTimeout(() => {
      setExpandedLesson(null);
      setClosing(false);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [closing]);
  useEffect(() => {
    setExpandedLesson(null);
    setClosing(false);
  }, [user?.id]);
  if (loading) return <Loading />;
  if (!user) return <LearningGate />;
  if (offline)
    return (
      <ErrorBox
        message={t(
          'Не удалось загрузить уроки. Попробуйте ещё раз.',
          'Сабақтар жүктелмеді. Қайталап көріңіз.',
        )}
        retry={() => void refresh()}
      />
    );
  const selectedLesson = lessons.find((lesson) => lesson.id === expandedLesson);
  function closePreview() {
    document.getElementById('lesson-trigger-' + expandedLesson)?.focus();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setExpandedLesson(null);
    else setClosing(true);
  }
  const selectedIndex = lessons.findIndex((lesson) => lesson.id === expandedLesson);
  return (
    <>
      <h1 className="sr-only">{t('Обучение', 'Оқу')}</h1>
      <div className="learning-layout">
        <section>
          <div className="course-header">
            <div>
              <span className="eyebrow">{t('МОДУЛЬ 01 · ВВЕДЕНИЕ', 'МОДУЛЬ 01 · КІРІСПЕ')}</span>
              <h2>{t('Начинаем понимать', 'Түсіне бастаймыз')}</h2>
              <p>
                {t(
                  'Познакомьтесь с приложением и подготовьтесь к общению',
                  'Қолданбамен танысып, қарым-қатынасқа дайындалыңыз',
                )}
              </p>
            </div>
            <BookOpen size={40} strokeWidth={1.3} />
            <div className="course-progress">
              <div style={{ width: `${(progress.completed.length / 3) * 100}%` }} />
            </div>
            <small>
              {progress.completed.length} / 3{' '}
              {t('вводных урока пройдено', 'кіріспе сабақ аяқталды')}
            </small>
            <span className="pill pale course-xp">
              <Star size={16} />
              {progress.xp} XP
            </span>
          </div>
          <div
            ref={grid}
            className="lesson-grid lesson-board"
            aria-label={t('Выберите урок', 'Сабақты таңдаңыз')}
          >
            <LessonTrail
              container={grid}
              layoutKey={expandedLesson ?? 'closed'}
              completed={progress.completed}
            />
            {lessons.map((lesson, i) => {
              const complete = progress.completed.includes(lesson.id);
              return (
                <div
                  key={lesson.id}
                  className={
                    'lesson-tile' + (expandedLesson === lesson.id && !closing ? ' selected' : '')
                  }
                  style={
                    {
                      '--tile-column': Math.floor(i / 3) % 2 ? 3 - (i % 3) : (i % 3) + 1,
                      '--tile-column-mobile': Math.floor(i / 2) % 2 ? 2 - (i % 2) : (i % 2) + 1,
                      '--tile-row':
                        Math.floor(i / 3) +
                        1 +
                        (selectedLesson && Math.floor(i / 3) > Math.floor(selectedIndex / 3)
                          ? 1
                          : 0),
                      '--tile-row-mobile':
                        Math.floor(i / 2) +
                        1 +
                        (selectedLesson && Math.floor(i / 2) > Math.floor(selectedIndex / 2)
                          ? 1
                          : 0),
                    } as CSSProperties
                  }
                >
                  <button
                    type="button"
                    className={[
                      'lesson-node lesson-launch',
                      complete ? 'completed' : '',
                      i === progress.completed.length && lesson.published ? 'current' : '',
                    ].join(' ')}
                    aria-label={
                      t('Подробнее об уроке', 'Сабақ туралы толығырақ') +
                      ': ' +
                      lesson.title[locale]
                    }
                    id={'lesson-trigger-' + lesson.id}
                    aria-controls={
                      expandedLesson === lesson.id ? 'lesson-inline-preview' : undefined
                    }
                    aria-expanded={expandedLesson === lesson.id && !closing}
                    onClick={() => {
                      if (expandedLesson === lesson.id && !closing) closePreview();
                      else {
                        setClosing(false);
                        setExpandedLesson(lesson.id);
                      }
                    }}
                  >
                    {complete ? (
                      <Check size={24} />
                    ) : lesson.published ? (
                      <span>{lesson.position}</span>
                    ) : (
                      <LockKeyhole size={20} />
                    )}
                  </button>
                  <strong>
                    {t('Урок', 'Сабақ')} {String(lesson.position).padStart(2, '0')}
                  </strong>
                  <span>
                    {complete
                      ? t('Пройден', 'Аяқталды')
                      : lesson.published
                        ? t('Можно начать', 'Бастауға болады')
                        : t('Готовится', 'Дайындалуда')}
                  </span>
                </div>
              );
            })}
            {selectedLesson && (
              <div
                className={'lesson-inline-reveal' + (closing ? ' is-closing' : '')}
                inert={closing}
                aria-hidden={closing || undefined}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget && closing) {
                    setExpandedLesson(null);
                    setClosing(false);
                  }
                }}
                key={selectedLesson.id}
                style={
                  {
                    '--preview-row': Math.floor(selectedIndex / 3) + 2,
                    '--preview-row-mobile': Math.floor(selectedIndex / 2) + 2,
                  } as CSSProperties
                }
              >
                <div className="lesson-inline-clip">
                  <section
                    id="lesson-inline-preview"
                    className="lesson-inline-panel"
                    aria-labelledby="lesson-preview-title"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.stopPropagation();
                        closePreview();
                      }
                    }}
                  >
                    <div className="lesson-inline-heading">
                      <h2 id="lesson-preview-title">{selectedLesson.title[locale]}</h2>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={closePreview}
                        aria-label={t('Свернуть описание урока', 'Сабақ сипаттамасын жабу')}
                      >
                        <X size={20} />
                      </button>
                    </div>
                    <div className="lesson-preview">
                      <span className="pill pale">
                        {selectedLesson.published
                          ? t('Вводный урок', 'Кіріспе сабақ')
                          : t('Следующий этап', 'Келесі кезең')}
                      </span>
                      <p>{selectedLesson.description[locale]}</p>
                      {selectedLesson.published ? (
                        <>
                          <div className="lesson-meta">
                            <span>
                              <Clock3 size={16} />
                              {selectedLesson.duration} {t('мин', 'мин')}
                            </span>
                            <span>✦ 20 XP</span>
                          </div>
                          <Link
                            href={'/learn/' + selectedLesson.id}
                            className="button button-primary full"
                          >
                            {progress.completed.includes(selectedLesson.id)
                              ? t('Повторить', 'Қайталау')
                              : t('Начать', 'Бастау')}
                            <ArrowRight size={18} />
                          </Link>
                        </>
                      ) : (
                        <p className="notice">
                          {t(
                            'Этот урок пока готовится. Вернитесь к доступным шагам.',
                            'Бұл сабақ дайындалуда. Қолжетімді қадамдарға оралыңыз.',
                          )}
                        </p>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        </section>
        <aside>
          <div className="panel learning-note">
            <MiniArt variant={2} accent={false} />
            <h2>{t('Каждый шаг считается', 'Әр қадам маңызды')}</h2>
            <p>
              {t(
                'Вводные уроки уже доступны. Практика жестов появится вместе с проверенными видео и моделью.',
                'Кіріспе сабақтар қазір қолжетімді. Ым тәжірибесі тексерілген бейнелермен және модельмен бірге пайда болады.',
              )}
            </p>
          </div>
          <Link href="/dictionary" className="learning-dictionary">
            <span className="icon-tile lavender">
              <BookOpen size={23} />
            </span>
            <div>
              <strong>{t('Загляните в словарь', 'Сөздікке қараңыз')}</strong>
              <p>{t('Посмотрите будущие темы', 'Болашақ тақырыптарды қараңыз')}</p>
            </div>
            <ArrowRight size={18} />
          </Link>
        </aside>
      </div>
    </>
  );
}
type Result = {
  score: number;
  total: number;
  passed: boolean;
  feedback: { correct: boolean; correct_answer: number }[];
  xp: number;
  saved: boolean;
};
export function LessonPlayer({ id }: { id: string }) {
  const { user, loading } = useApp();
  if (loading) return <Loading />;
  if (!user) return <LearningGate />;
  return <AuthenticatedLesson key={`${user.id}:${id}`} id={id} />;
}
function AuthenticatedLesson({ id }: { id: string }) {
  const { t, locale, refresh, openAuth } = useApp();
  const [lesson, setLesson] = useState<Lesson | null>(null),
    [step, setStep] = useState(0),
    [answers, setAnswers] = useState<number[]>([]),
    [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [attemptId, setAttemptId] = useState(''),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setAttemptId(crypto.randomUUID());
    setError('');
    api<Lesson>(`lessons/${id}`)
      .then((l) => {
        if (!cancelled) setLesson(l);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [id, retry]);
  async function finish() {
    setBusy(true);
    setError('');
    try {
      const r = await api<Result>(`lessons/${id}/attempts`, {
        method: 'POST',
        body: json({ answers, client_id: attemptId }),
      });
      setResult(r);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!lesson)
    return error ? <ErrorBox message={error} retry={() => setRetry((x) => x + 1)} /> : <Loading />;
  if (!lesson.content?.length)
    return (
      <Empty
        icon={<LockKeyhole />}
        heading={t('Урок готовится', 'Сабақ дайындалуда')}
        body={t(
          'Проверенный материал ещё не опубликован.',
          'Тексерілген материал әлі жарияланбаған.',
        )}
      />
    );
  const current = lesson.content[step];
  return (
    <div className="lesson-player">
      <Link href="/learn" className="text-link back-link">
        <ArrowLeft size={17} />
        {t('К маршруту обучения', 'Оқу бағытына оралу')}
      </Link>
      <div className="player-top">
        <span>{lesson.title[locale]}</span>
        <span>
          {result ? lesson.content.length : step + 1} / {lesson.content.length}
        </span>
      </div>
      <div className="player-progress">
        <div style={{ width: `${(result ? 1 : (step + 1) / lesson.content.length) * 100}%` }} />
      </div>
      {result ? (
        <section className="lesson-result panel">
          <div className={`result-medal ${result.passed ? 'success' : ''}`}>
            {result.passed ? <Trophy size={44} /> : <RotateCcw size={44} />}
          </div>
          <div className="eyebrow">{t('ЕЩЁ ОДИН ШАГ', 'ТАҒЫ БІР ҚАДАМ')}</div>
          <h1>
            {result.passed
              ? t('Хорошее начало!', 'Жақсы бастама!')
              : t('Давайте закрепим', 'Бекітіп алайық')}
          </h1>
          <p>
            {result.passed
              ? t(
                  'Вы стали чуть ближе к уверенному общению.',
                  'Сенімді қарым-қатынасқа бір қадам жақындадыңыз.',
                )
              : t(
                  'Ошибки помогают учиться. Посмотрите ответы и попробуйте ещё раз.',
                  'Қателер үйренуге көмектеседі. Жауаптарды қарап, қайта көріңіз.',
                )}
          </p>
          <div className="result-stats">
            <div>
              <Target size={22} />
              <strong>
                {result.score}/{result.total}
              </strong>
              <span>{t('верных ответов', 'дұрыс жауап')}</span>
            </div>
            <div>
              <Star size={22} />
              <strong>+{result.xp} XP</strong>
              <span>
                {result.saved
                  ? t('сохранено в профиле', 'профильде сақталды')
                  : t('гостевой режим', 'қонақ режимі')}
              </span>
            </div>
          </div>
          {!result.saved && (
            <div className="notice">
              <Info size={20} />
              <p>
                {t(
                  'Результат гостя не сохранён. Войдите и пройдите урок снова, чтобы добавить его в профиль.',
                  'Қонақ нәтижесі сақталмады. Профильге қосу үшін кіріп, сабақты қайта өтіңіз.',
                )}{' '}
                <button onClick={openAuth} className="text-button">
                  {t('Войти', 'Кіру')}
                </button>
              </p>
            </div>
          )}
          {!result.passed && (
            <div className="review-answers">
              {lesson.content.map((s, i) => (
                <div key={i}>
                  <span>{result.feedback[i].correct ? '✓' : '↻'}</span>
                  <div>
                    <strong>{s.question[locale]}</strong>
                    <p>{s.options[result.feedback[i].correct_answer][locale]}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="result-actions">
            <button
              className="button button-outline"
              onClick={() => {
                setResult(null);
                setStep(0);
                setAnswers([]);
                setAttemptId(crypto.randomUUID());
              }}
            >
              <RotateCcw size={16} />
              {t('Ещё раз', 'Тағы бір рет')}
            </button>
            <Link href="/learn" className="button button-primary">
              {t('Продолжить путь', 'Жолды жалғастыру')}
              <ArrowRight size={17} />
            </Link>
          </div>
        </section>
      ) : (
        <section className="panel exercise-panel">
          <div className="exercise-intro">
            <span className="icon-tile mint">
              <BookOpen size={25} />
            </span>
            <span className="eyebrow">{t('ПОЛЕЗНО ЗНАТЬ', 'БІЛГЕН ПАЙДАЛЫ')}</span>
          </div>
          <h1>{current.title[locale]}</h1>
          <p className="lesson-body">{current.body[locale]}</p>
          <div className="question-area">
            <h2>{current.question[locale]}</h2>
            <MovingHighlight
              className="answer-options"
              activeKey={`${step}:${answers[step] ?? 'none'}`}
              label={t('Варианты ответа', 'Жауап нұсқалары')}
            >
              {current.options.map((option, i) => (
                <button
                  key={i}
                  className={answers[step] === i ? 'selected' : ''}
                  aria-pressed={answers[step] === i}
                  data-active={answers[step] === i}
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[step] = i;
                      return next;
                    })
                  }
                >
                  <span>{String.fromCharCode(65 + i)}</span>
                  {option[locale]}
                  {answers[step] === i && <CheckCircle2 size={20} />}
                </button>
              ))}
            </MovingHighlight>
          </div>
          {error && <ErrorBox message={error} />}
          <div className="exercise-footer">
            <button
              className="text-button"
              disabled={step === 0}
              onClick={() => setStep((s) => s - 1)}
            >
              <ArrowLeft size={17} />
              {t('Назад', 'Артқа')}
            </button>
            <button
              className="button button-primary"
              disabled={answers[step] === undefined || busy}
              onClick={() =>
                step === lesson.content!.length - 1 ? void finish() : setStep((s) => s + 1)
              }
            >
              {busy
                ? t('Проверяем…', 'Тексерілуде…')
                : step === lesson.content.length - 1
                  ? t('Проверить ответы', 'Жауаптарды тексеру')
                  : t('Продолжить', 'Жалғастыру')}
              <ArrowRight size={17} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
