import { LessonPlayer } from '@/components/learning';
export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LessonPlayer key={id} id={id} />;
}
