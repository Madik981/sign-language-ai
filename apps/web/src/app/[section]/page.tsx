import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Translator } from '@/components/translator';
import { Dictionary } from '@/components/dictionary';
import { Learning } from '@/components/learning';
import { History } from '@/components/history';
import { Profile } from '@/components/profile';
import { Quests } from '@/components/quests';
export default async function Section({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  switch (section) {
    case 'translate':
      return <Translator />;
    case 'dictionary':
      return (
        <Suspense>
          <Dictionary />
        </Suspense>
      );
    case 'learn':
      return <Learning />;
    case 'quests':
      return <Quests />;
    case 'history':
      return <History />;
    case 'profile':
      return <Profile />;
    case 'settings':
      return <Profile settings />;
    default:
      notFound();
  }
}
