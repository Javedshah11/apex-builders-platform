import Link from 'next/link';
import type { ReactNode } from 'react';

export function Arrow({
  diagonal = false,
  className = '',
}: {
  diagonal?: boolean;
  className?: string;
}) {
  return (
    <svg
      className={`arrow ${className}`}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={diagonal ? 'M6 18 18 6M6 6h12v12' : 'M4 12h15m-6-6 6 6-6 6'}
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="APEX Builders & Developers home"
      className={`brand ${light ? 'brand-light' : ''}`}
    >
      <svg
        viewBox="0 0 42 45"
        width="39"
        height="42"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 39 21 5l18 34M11 39l10-19 10 19M15 31h12"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
      <span>
        <strong>APEX</strong>
        <small>BUILDERS & DEVELOPERS</small>
      </span>
    </Link>
  );
}
export function ButtonLink({
  href,
  children,
  variant = 'gold',
  className = '',
}: {
  href: string;
  children: ReactNode;
  variant?: 'gold' | 'outline' | 'navy';
  className?: string;
}) {
  return (
    <Link href={href} className={`button button-${variant} ${className}`}>
      {children}
      <Arrow />
    </Link>
  );
}
export function Eyebrow({
  children,
  light = false,
}: {
  children: ReactNode;
  light?: boolean;
}) {
  return (
    <p className={`eyebrow ${light ? 'eyebrow-light' : ''}`}>
      <span />
      {children}
    </p>
  );
}
export function DemoNote({ children }: { children?: ReactNode }) {
  return (
    <p className="demo-note">
      <span aria-hidden="true">◇</span>
      {children ??
        'Fictional demonstration projects. All imagery is illustrative; figures and locations are samples.'}
    </p>
  );
}
