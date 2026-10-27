'use client';
import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { useApp } from './provider';
import { SectionTitle, MiniArt, Loading, ErrorBox, Empty } from './ui';
import { api, json, type Lesson } from '@/lib/api';
import { LearningGate } from './learning-gate';
export function Learning() {
  const { t, user, lessons, locale, progress, loading, offline, refresh } = useApp();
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
  return (
    <>
      <SectionTitle
        eyebrow={t('МАЛЕНЬКИЕ ШАГИ. БОЛЬШОЕ ПОНИМАНИЕ.', 'ШАҒЫН ҚАДАМДАР. ҮЛКЕН ТҮСІНІСТІК.')}
        title={t('Учитесь в своём темпе', 'Өз қарқыныңызбен үйреніңіз')}
        subtitle={t(
          'Короткие уроки, понятный маршрут и место для вашего прогресса.',
          'Қысқа сабақтар, түсінікті бағыт және ілгерілеуіңізге орын.',
        )}
      >
        <span className="pill pale">
          <Star size={16} />
          {progress.xp} XP
        </span>
      </SectionTitle>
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
          </div>
          {loading ? (
            <Loading />
          ) : (
            <div className="lesson-path">
              {lessons.map((l, i) => {
                const complete = progress.completed.includes(l.id);
                return (
                  <div key={l.id} className={`lesson-row ${!l.published ? 'locked' : ''}`}>
                    <div
                      className={`lesson-node ${complete ? 'completed' : ''} ${i === progress.completed.length && l.published ? 'current' : ''}`}
                    >
                      {complete ? (
                        <Check size={24} />
                      ) : l.published ? (
                        <span>{l.position}</span>
                      ) : (
                        <LockKeyhole size={20} />
                      )}
                    </div>
                    <div className="lesson-row-card">
                      <div>
                        <span className="eyebrow">
                          {l.published
                            ? t('ВВОДНЫЙ УРОК', 'КІРІСПЕ САБАҚ')
                            : t('СЛЕДУЮЩИЙ ЭТАП', 'КЕЛЕСІ КЕЗЕҢ')}
                        </span>
                        <h3>{l.title[locale]}</h3>
                        <p>{l.description[locale]}</p>
                        <div className="lesson-meta">
                          <span>
                            <Clock3 size={14} />
                            {l.duration} {t('мин', 'мин')}
                          </span>
                          {l.published && <span>✦ 20 XP</span>}
                        </div>
                      </div>
                      {l.published ? (
                        <Link
                          href={`/learn/${l.id}`}
                          className={`button ${i === progress.completed.length ? 'button-primary' : 'button-outline'}`}
                        >
                          {complete ? t('Повторить', 'Қайталау') : t('Начать', 'Бастау')}
                          {complete ? <RotateCcw size={16} /> : <ArrowRight size={16} />}
                        </Link>
                      ) : (
                        <span className="pill">{t('Готовится', 'Дайындалуда')}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        <aside>
          <div className="panel learning-note">
            <MiniArt variant={2} />
            <h2>{t('Каждый шаг считается', 'Әр қадам маңызды')}</h2>
            <p>
              {t(
                'Вводные уроки уже доступны. Практика жестов появится вместе с проверенными видео и моделью.',
                'Кіріспе сабақтар қазір қолжетімді. Ым тәжірибесі тексерілген бейнелермен және модельмен бірге пайда болады.',
              )}
            </p>
            <div className="notice">
              <Info size={18} />
              <p>
                {t(
                  'XP отражает прохождение вводных уроков, а не владение жестовым языком.',
                  'XP кіріспе сабақтарды аяқтауды көрсетеді, ым тілін меңгеруді емес.',
                )}
              </p>
            </div>
          </div>
          <Link href="/dictionary" className="learning-dictionary">
            <BookOpen size={23} />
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
            <div className="answer-options">
              {current.options.map((option, i) => (
                <button
                  key={i}
                  className={answers[step] === i ? 'selected' : ''}
                  aria-pressed={answers[step] === i}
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
            </div>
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
