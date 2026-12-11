import Link from 'next/link';
import { buttonClass, PressMascot } from '@1press/ui';
import { Container } from '@/components/page/Container';
import s from './page.module.css';

export default function Home() {
  return (
    <Container>
      <section className={s.hero}>
        <div className={s.copy}>
          <h1 className={s.title}>Taste, in one press.</h1>
          <p className={s.lede}>
            A free library of great real-world UI. Find a screen that works, see why it works, and
            pull it into whatever your AI builds.
          </p>
          <form action="/press" className={s.press}>
            <label htmlFor="press-url" className="visually-hidden">
              Your app&apos;s link
            </label>
            <input
              id="press-url"
              name="url"
              type="url"
              inputMode="url"
              placeholder="https://your-app.com"
              className={s.input}
            />
            <button type="submit" className={buttonClass('primary')}>
              Press my app
            </button>
          </form>
          <p className={s.alt}>
            Or <Link href="/library">browse the library</Link>.
          </p>
        </div>
        <PressMascot size={240} className={s.art} />
      </section>
    </Container>
  );
}
