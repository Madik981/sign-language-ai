import type { Metadata } from 'next';
import { Provider } from '@/components/provider';
import { Shell } from '@/components/shell';
import '@fontsource-variable/noto-sans';
import './globals.css';
export const metadata: Metadata = {
  title: 'Qolym — пространство понимания',
  description:
    'Общайтесь, знакомьтесь с жестовым языком и учитесь в своём темпе. Переводчик, словарь и обучение.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <Provider>
          <Shell>{children}</Shell>
        </Provider>
      </body>
    </html>
  );
}
