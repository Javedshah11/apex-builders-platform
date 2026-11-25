'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="section container">
      <h1>Temporarily unavailable.</h1>
      <p>We could not load this page. Your request has not been submitted.</p>
      <button className="button button-navy" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
