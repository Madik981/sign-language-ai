import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="empty">
      <h1>404</h1>
      <h2>Кажется, мы свернули с пути</h2>
      <p>Такой страницы нет, но можно вернуться в своё пространство.</p>
      <Link href="/" className="button button-primary">
        На главную
      </Link>
    </div>
  );
}
