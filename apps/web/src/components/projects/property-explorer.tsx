'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { InquiryForm } from '@/components/shared/inquiry-form';
import { FloorPlanViewer } from './floor-plan-viewer';
import type { ExplorerData, Mapping, VisualUnit } from './visual-types';
const VisualCanvas = dynamic(() => import('./visual-canvas'), {
  ssr: false,
  loading: () => <p role="status">Loading interactive viewer…</p>,
});
export function PropertyExplorer({
  slug,
  name,
}: {
  slug: string;
  name: string;
}) {
  const [data, setData] = useState<ExplorerData | null>(null),
    [units, setUnits] = useState<VisualUnit[]>([]),
    [building, setBuilding] = useState(''),
    [floor, setFloor] = useState(''),
    [type, setType] = useState(''),
    [selected, setSelected] = useState<VisualUnit | null>(null),
    [inquiry, setInquiry] = useState(false),
    [view, setView] = useState('2d'),
    [scene, setScene] = useState(''),
    [error, setError] = useState(''),
    [configError, setConfigError] = useState(''),
    [gpuError, setGpuError] = useState(''),
    [loading, setLoading] = useState(true),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [refresh, setRefresh] = useState(0),
    [pendingUnit, setPendingUnit] = useState('');
  useEffect(() => {
    const c = new AbortController();
    fetch(`/api/public/projects/${slug}/explorer`, {
      cache: 'no-store',
      signal: c.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<ExplorerData>;
      })
      .then((d) => {
        if (!c.signal.aborted) {
          setData(d);
          setConfigError('');
        }
      })
      .catch(() => {
        if (!c.signal.aborted)
          setConfigError(
            'The property explorer is temporarily unavailable. Please retry.',
          );
      });
    return () => c.abort();
  }, [slug, refresh]);
  useEffect(() => {
    const c = new AbortController();
    let latestRequest = 0;
    const load = () => {
      const requestId = ++latestRequest;
      const q = new URLSearchParams({ page: String(page), limit: '20' });
      if (building) q.set('buildingId', building);
      if (floor) q.set('floorId', floor);
      if (type) q.set('type', type);
      if (pendingUnit) q.set('unitId', pendingUnit);
      fetch(`/api/public/projects/${slug}/explorer/units?${q}`, {
        cache: 'no-store',
        signal: c.signal,
      })
        .then(async (r) => {
          if (!r.ok) throw Error();
          return r.json() as Promise<{ items: VisualUnit[]; total: number }>;
        })
        .then((r) => {
          if (c.signal.aborted || requestId !== latestRequest) return;
          setUnits(r.items);
          setTotal(r.total);
          setError('');
          setSelected((previous) =>
            pendingUnit
              ? (r.items.find((u) => u.id === pendingUnit) ?? null)
              : previous
                ? (r.items.find((u) => u.id === previous.id) ?? null)
                : null,
          );
          setLoading(false);
        })
        .catch(() => {
          if (!c.signal.aborted && requestId === latestRequest) {
            setError('Current inventory could not be verified. Please retry.');
            setUnits([]);
            setSelected(null);
            setLoading(false);
          }
        });
    };
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    const focus = () => load();
    window.addEventListener('focus', focus);
    return () => {
      c.abort();
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [slug, building, floor, type, pendingUnit, page, refresh]);
  const onGpuError = useCallback(() => {
    setGpuError(
      'The interactive view is unavailable on this device. All buildings, floors and units remain accessible below.',
    );
    setView('2d');
  }, []);
  const chooseBuilding = (id: string) => {
    const changed =
      id !== building || floor !== '' || page !== 1 || pendingUnit !== '';
    setPendingUnit('');
    setBuilding(id);
    setFloor('');
    setPage(1);
    setSelected(null);
    setInquiry(false);
    if (changed) setLoading(true);
  };
  const chooseFloor = (id: string) => {
    const changed = id !== floor || page !== 1 || pendingUnit !== '';
    setPendingUnit('');
    setFloor(id);
    setPage(1);
    setSelected(null);
    setInquiry(false);
    if (changed) setLoading(true);
  };
  const onSelect = (m: Mapping) => {
    if (m.kind === 'building') chooseBuilding(m.id);
    else if (m.kind === 'floor') {
      const f = data?.floors.find((f) => f.id === m.id);
      if (f) {
        setBuilding(f.buildingId);
        chooseFloor(f.id);
      }
    } else {
      const found = units.find((u) => u.id === m.id);
      if (found) {
        setSelected(found);
        setInquiry(false);
      } else {
        chooseBuilding('');
        setType('');
        setPendingUnit(m.id);
        setLoading(true);
      }
    }
  };
  const currentFloor = data?.floors.find((f) => f.id === floor),
    currentScene = data?.scenes.find((s) => s.id === scene) ?? data?.scenes[0];
  const mapping =
    data?.model?.mappings.find((m) =>
      selected
        ? m.kind === 'unit' && m.id === selected.id
        : floor
          ? m.kind === 'floor' && m.id === floor
          : m.kind === 'building' && m.id === building,
    ) ??
    (building ? { kind: 'building' as const, id: building, node: '' } : null);
  return (
    <section className="section container property-explorer" id="units">
      <p className="eyebrow">A CLOSER PERSPECTIVE</p>
      <h2>
        Find your <em>space.</em>
      </h2>
      <p>
        {data?.demo
          ? 'Demonstration inventory. Areas, prices and Demo statuses are sample records.'
          : 'Availability is read from current project records. Contact the team to confirm terms; this is not a reservation.'}
      </p>
      <div className="visual-toolbar" aria-label="Property view">
        <button aria-pressed={view === '2d'} onClick={() => setView('2d')}>
          2D selection
        </button>
        <button
          aria-pressed={view === '3d'}
          onClick={() => {
            setGpuError('');
            setView('3d');
          }}
        >
          Explore in 3D
        </button>
        {!!data?.scenes.length && (
          <button
            aria-pressed={view === 'tour'}
            onClick={() => {
              setGpuError('');
              setView('tour');
            }}
          >
            360° tour
          </button>
        )}
        <a href="#project-gallery">Image gallery</a>
        <button
          onClick={() => {
            setLoading(true);
            setRefresh((v) => v + 1);
          }}
        >
          Refresh availability
        </button>
      </div>
      {pendingUnit && (
        <button
          onClick={() => {
            setPendingUnit('');
            setSelected(null);
            setInquiry(false);
            setLoading(true);
          }}
        >
          Show all units
        </button>
      )}
      {gpuError && <p role="status">{gpuError}</p>}
      {error && <p role="alert">{error}</p>}
      {configError && <p role="alert">{configError}</p>}
      {!data && !configError && <p role="status">Loading property options…</p>}
      {data && (
        <div className="explorer-layout">
          <div className="explorer-stage">
            {view === '3d' && (
              <>
                <p className="visual-disclosure">
                  {data.model
                    ? data.model.description ||
                      'Configured architectural model. Refer to approved plans for dimensions.'
                    : 'Illustrative 3D selection diagram — generic shapes, not an architectural model, dimensions or unit locations.'}
                </p>
                <VisualCanvas
                  data={data}
                  selected={mapping}
                  onSelect={onSelect}
                  onError={onGpuError}
                />
                {data.model?.caption && <p>{data.model.caption}</p>}
              </>
            )}
            {view === 'tour' && currentScene && (
              <>
                <label>
                  Tour scene
                  <select
                    value={currentScene.id}
                    onChange={(e) => setScene(e.target.value)}
                  >
                    {data.scenes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </label>
                <h3>{currentScene.title}</h3>
                <p>{currentScene.description}</p>
                <VisualCanvas
                  key={currentScene.id}
                  data={data}
                  panorama={currentScene.url}
                  selected={null}
                  onSelect={onSelect}
                  onError={onGpuError}
                />
                <p>{currentScene.caption}</p>
              </>
            )}
            {view === '2d' && (
              <div className="explorer-diagram">
                <span aria-hidden="true" className="diagram-mark">
                  ⌂
                </span>
                <h3>Every space starts with a choice.</h3>
                <p>
                  Select a building and floor to browse its published units.
                  These controls work without WebGL.
                </p>
                <p className="visual-hint">
                  {data.model
                    ? 'A mapped model is available in the 3D view.'
                    : 'Architectural model not yet supplied. The image gallery remains available.'}{' '}
                  {!data.scenes.length && ' A 360° tour has not been supplied.'}
                </p>
              </div>
            )}
          </div>
          <aside
            className="explorer-controls"
            aria-label="Building and floor selection"
          >
            <label>
              Building
              <select
                value={building}
                onChange={(e) => chooseBuilding(e.target.value)}
              >
                <option value="">All buildings / unassigned units</option>
                {data.buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Floor
              <select
                value={floor}
                disabled={!building}
                onChange={(e) => chooseFloor(e.target.value)}
              >
                <option value="">All floors</option>
                {data.floors
                  .filter((f) => f.buildingId === building)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
              </select>
            </label>
            {building &&
              !data.floors.some((f) => f.buildingId === building) && (
                <p>
                  Floor records have not been published for this building. All
                  its units remain listed.
                </p>
              )}
            <label>
              Property type
              <select
                value={type}
                onChange={(e) => {
                  setPendingUnit('');
                  setType(e.target.value);
                  setPage(1);
                  setLoading(true);
                  setSelected(null);
                  setInquiry(false);
                }}
              >
                <option value="">All</option>
                {data.types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <p>
              Availability refreshes every 30 seconds while visible and on
              window focus.
            </p>
          </aside>
        </div>
      )}
      {loading && <p role="status">Loading current units…</p>}
      {!loading && !error && (
        <>
          <p aria-live="polite">
            {total} published units · Page {page} of{' '}
            {Math.max(1, Math.ceil(total / 20))}
          </p>
          <div className="visual-toolbar">
            <button
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((p) => p - 1);
              }}
            >
              Previous units
            </button>
            <button
              disabled={page * 20 >= total}
              onClick={() => {
                setLoading(true);
                setPage((p) => p + 1);
              }}
            >
              Next units
            </button>
          </div>
        </>
      )}
      <div className="visual-unit-grid">
        {!loading &&
          units.map((u) => (
            <article key={u.id} className="visual-unit">
              <span className="visual-status">{u.status}</span>
              <h3>{u.identifier}</h3>
              <p>
                {u.type} ·{' '}
                {u.floor === null ? 'Floor not specified' : `Floor ${u.floor}`}
              </p>
              <p>
                {u.area.toLocaleString()} {u.measurement}
              </p>
              <p>
                {u.price === null
                  ? 'Price on request.'
                  : `${u.currency} ${u.price.toLocaleString()}`}
              </p>
              <p>
                {u.plan
                  ? 'Floor plan available'
                  : 'Floor plan not yet supplied'}
              </p>
              <button
                className="button button-navy"
                aria-pressed={selected?.id === u.id}
                onClick={() => {
                  setSelected(u);
                  setInquiry(false);
                }}
              >
                View unit {u.identifier}
              </button>
            </article>
          ))}
      </div>
      {!loading && !units.length && !error && (
        <p>No published units match this selection.</p>
      )}
      {currentFloor?.plan && !selected && (
        <FloorPlanViewer
          key={currentFloor.plan.id + currentFloor.plan.url}
          plan={currentFloor.plan}
        />
      )}
      {selected && (
        <div className="selected-unit" aria-label="Selected unit">
          <h3>
            {selected.identifier} — {selected.type}
          </h3>
          <p>{selected.description}</p>
          <p>
            {selected.status} · {selected.area} {selected.measurement}
          </p>
          <button
            onClick={() => {
              setSelected(null);
              setInquiry(false);
              if (pendingUnit) {
                setPendingUnit('');
                setLoading(true);
              }
            }}
          >
            Close unit details
          </button>
          {(selected.plan ?? currentFloor?.plan) && (
            <FloorPlanViewer
              key={
                (selected.plan ?? currentFloor?.plan)!.id +
                (selected.plan ?? currentFloor?.plan)!.url
              }
              plan={(selected.plan ?? currentFloor?.plan)!}
            />
          )}
          <button
            className="button button-navy"
            onClick={() => setInquiry(true)}
          >
            Request unit information
          </button>
          {inquiry && (
            <div>
              <h3>Inquiry for {selected.identifier}</h3>
              <InquiryForm
                key={selected.id}
                projectNames={[name]}
                selectedProject={name}
                unitId={selected.id}
                projectSlugs={{ [name]: slug }}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
