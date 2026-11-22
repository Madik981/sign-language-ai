'use client';
import { ArrowRight, Check } from './icons';
import { useApp } from './provider';
import { SectionIcon } from './section-icon';

export function LearningGate({ compact = false }: { compact?: boolean }) {
  const { t, openAuth, openRegistration } = useApp();
  const Heading = compact ? 'h2' : 'h1';
  return (
    <section className={`learning-gate ${compact ? 'compact' : ''}`}>
      <div className="gate-art" aria-hidden="true">
        <SectionIcon name="learn" size={64} />
      </div>
      <div className="eyebrow">{t('ВАШЕ НОВОЕ НАЧАЛО', 'ЖАҢА БАСТАМАҢЫЗ')}</div>
      <Heading>{t('Первый шаг — ваш аккаунт', 'Алғашқы қадам — тіркелгіңіз')}</Heading>
      <p>
        {t(
          'Создайте аккаунт Qolym, чтобы открыть уроки, сохранять прогресс и продолжать с того места, где остановились.',
          'Сабақтарды ашу, ілгерілеуді сақтау және тоқтаған жерден жалғастыру үшін Qolym тіркелгісін жасаңыз.',
        )}
      </p>
      <div className="gate-benefits">
        <span>
          <Check size={19} />
          {t('Личный прогресс', 'Жеке ілгерілеу')}
        </span>
        <span>
          <Check size={19} />
          {t('Ваш темп обучения', 'Өз оқу қарқыныңыз')}
        </span>
      </div>
      <button className="button button-primary" onClick={openRegistration}>
        {t('Создать аккаунт', 'Тіркелгі жасау')}
        <ArrowRight size={19} />
      </button>
      <div className="gate-login">
        {t('Уже зарегистрированы?', 'Тіркеліп қойдыңыз ба?')}{' '}
        <button className="text-button" onClick={openAuth}>
          {t('Войти', 'Кіру')}
        </button>
      </div>
    </section>
  );
}
