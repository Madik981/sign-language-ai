import type { Metadata } from 'next';
import { Welcome } from '@/components/welcome';

export const metadata: Metadata = { title: 'Добро пожаловать · Qolym' };

export default function WelcomePage() {
  return <Welcome />;
}
