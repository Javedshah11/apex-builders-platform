'use client';
import { useEffect, useState } from 'react';
import { InquiryForm } from '@/components/shared/inquiry-form';
type Unit = {
  id: string;
  identifier: string;
  type: string;
  floor: number | null;
  area: number;
  measurement: string;
  status: string;
  price: number | null;
  currency: string | null;
  floorPlanUrl: string | null;
};
export function UnitExplorer({ slug, name }: { slug: string; name: string }) {
  const [units, setUnits] = useState<Unit[]>([]),
    [filter, setFilter] = useState('All'),
    [error, setError] = useState(''),
    [selected, setSelected] = useState<Unit | null>(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/public/projects/${slug}/units?limit=100`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((data) => setUnits(data.items))
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Units are temporarily unavailable. Reload to retry.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug]);
  return (
    <section className="section container" id="units">
      <h2>
        Explore the <em>possibilities.</em>
      </h2>
      <p className="demo-note">
        Demonstration units only. Statuses and areas are sample data, not live
        inventory.
      </p>
      <label>
        Property type{' '}
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option>All</option>
          {[...new Set(units.map((unit) => unit.type))].map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      {loading && <p role="status">Loading units…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="project-grid" style={{ marginTop: 30 }}>
        {units
          .filter((unit) => filter === 'All' || unit.type === filter)
          .map((unit) => (
            <article
              key={unit.id}
              style={{ padding: 25, border: '1px solid var(--line)' }}
            >
              <h3>{unit.type}</h3>
              <p>
                {unit.identifier} · Floor {unit.floor ?? 'Not specified'}
              </p>
              <p>
                {unit.area} {unit.measurement} · {unit.status}
              </p>
              <p>
                {unit.price !== null
                  ? `${unit.currency} ${unit.price.toLocaleString()}`
                  : 'Price on request.'}
              </p>
              {unit.floorPlanUrl ? (
                <a href={unit.floorPlanUrl}>View floor plan</a>
              ) : (
                <p>Floor plan not yet supplied.</p>
              )}
              <button
                className="button button-navy"
                onClick={() => setSelected(unit)}
              >
                Request unit information
              </button>
            </article>
          ))}
      </div>
      {!loading && !error && !units.length && (
        <p>No units published for this concept.</p>
      )}
      {selected && (
        <div style={{ marginTop: 40 }}>
          <h3>Inquiry for {selected.identifier}</h3>
          <button onClick={() => setSelected(null)}>Close unit inquiry</button>
          <InquiryForm
            projectNames={[name]}
            selectedProject={name}
            unitId={selected.id}
          />
        </div>
      )}
    </section>
  );
}
