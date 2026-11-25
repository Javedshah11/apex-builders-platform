'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { useTransition } from 'react';
import type { ProjectCategory } from '@/lib/projects';

export function ProjectFilters({
  items,
}: {
  items: {
    slug: string;
    category: ProjectCategory;
    status: string;
    card: ReactNode;
  }[];
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const requested = params.get('category');
  const active =
    requested &&
    ['residential', 'commercial', 'mixed-use', 'construction'].includes(
      requested,
    )
      ? requested
      : 'all';
  const filtered = items.filter(
    (item) =>
      (active === 'all' || item.category.toLowerCase() === active) &&
      (!params.get('status') || item.status === params.get('status')),
  );
  return (
    <>
      <div className="filter-bar">
        <label>
          Status{' '}
          <select
            value={params.get('status') ?? ''}
            onChange={(event) => {
              const query = new URLSearchParams(params.toString());
              if (event.target.value) query.set('status', event.target.value);
              else query.delete('status');
              startTransition(() =>
                router.replace(`${pathname}?${query}`, { scroll: false }),
              );
            }}
          >
            <option value="">All statuses</option>
            {[...new Set(items.map((item) => item.status))].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <div
          className="filter-options"
          role="group"
          aria-label="Filter projects by category"
        >
          {[
            'all',
            'residential',
            'commercial',
            'mixed-use',
            'construction',
          ].map((category) => (
            <button
              key={category}
              aria-pressed={active === category}
              onClick={() => {
                const query = new URLSearchParams(params.toString());
                if (category === 'all') query.delete('category');
                else query.set('category', category);
                startTransition(() =>
                  router.replace(
                    `${pathname}${query.size ? `?${query}` : ''}`,
                    { scroll: false },
                  ),
                );
              }}
            >
              {category === 'all' ? 'All developments' : category}
              <span>
                {String(
                  category === 'all'
                    ? items.length
                    : items.filter(
                        (item) => item.category.toLowerCase() === category,
                      ).length,
                ).padStart(2, '0')}
              </span>
            </button>
          ))}
        </div>
        <p role="status" aria-live="polite">
          {pending
            ? 'Updating projects…'
            : `${filtered.length} concepts to discover`}
        </p>
      </div>
      <div className="project-grid" aria-busy={pending}>
        {!filtered.length && (
          <p role="status">No developments match these filters.</p>
        )}
        {filtered.map((item) => (
          <div className="filtered-project" key={item.slug}>
            {item.card}
          </div>
        ))}
      </div>
    </>
  );
}
