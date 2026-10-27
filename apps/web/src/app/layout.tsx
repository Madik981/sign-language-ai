import type { Metadata } from 'next';
import { Provider } from '@/components/provider';
import { Shell } from '@/components/shell';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import './globals.css';
export const metadata: Metadata = {
  title: 'Signa — пространство понимания',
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
