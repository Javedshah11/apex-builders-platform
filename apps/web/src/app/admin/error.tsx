'use client';

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="admin-main">
      <h1>Workspace unavailable.</h1>
      <p role="alert">
        We could not verify staff access or load administrative records. Please
        try again.
      </p>
      <button className="button button-navy" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
