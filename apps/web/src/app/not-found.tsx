import { ButtonLink, Eyebrow } from '@/components/ui';
export default function NotFound() {
  return (
    <main id="main-content" className="container not-found">
      <Eyebrow>A DIFFERENT DIRECTION</Eyebrow>
      <span className="error-code">404</span>
      <h1>
        This place is still
        <br />
        <em>on the drawing board.</em>
      </h1>
      <p>
        The page you’re looking for could not be found. Explore our
        demonstration portfolio instead.
      </p>
      <ButtonLink href="/projects" variant="navy">
        Discover our developments
      </ButtonLink>
    </main>
  );
}
