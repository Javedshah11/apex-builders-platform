'use client';
/* eslint-disable @next/next/no-img-element -- Authorized blob previews are already optimized by the media service and cannot use the public image optimizer. */
import { useEffect, useRef, useState } from 'react';
import type { Plan } from './visual-types';
export function FloorPlanViewer({ plan }: { plan: Plan }) {
  const root = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number; left: number; top: number } | null>(
      null,
    );
  const [zoom, setZoom] = useState(1),
    [blob, setBlob] = useState(''),
    [error, setError] = useState(''),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    let objectUrl = '';
    fetch(plan.url, { signal: c.signal, cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const b = await r.blob();
        if (
          !b.type.startsWith('image/') &&
          !b.type.startsWith('application/pdf')
        )
          throw Error();
        if (c.signal.aborted) return;
        objectUrl = URL.createObjectURL(b);
        setBlob(objectUrl);
      })
      .catch(() => {
        if (!c.signal.aborted)
          setError(
            'This plan could not be loaded. Retry or contact the project team.',
          );
      });
    return () => {
      c.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [plan.url]);
  return (
    <div ref={root} className="plan-viewer">
      <h4>{plan.name}</h4>
      <p>{plan.caption}</p>
      <div className="visual-toolbar" aria-label="Floor plan controls">
        <button
          onClick={() => setZoom((v) => Math.min(4, v + 0.25))}
          disabled={zoom >= 4}
        >
          Zoom in plan
        </button>
        <button
          onClick={() => setZoom((v) => Math.max(0.5, v - 0.25))}
          disabled={zoom <= 0.5}
        >
          Zoom out plan
        </button>
        <button
          onClick={() => {
            setZoom(1);
            const el = root.current?.querySelector('.plan-viewport');
            el?.scrollTo(0, 0);
          }}
        >
          Reset plan
        </button>
        <button
          onClick={() => {
            const el = root.current;
            if (document.fullscreenElement) void document.exitFullscreen();
            else if (el?.requestFullscreen)
              void el
                .requestFullscreen()
                .catch(() =>
                  setError(
                    'Fullscreen is unavailable. The plan remains usable here.',
                  ),
                );
            else setError('Fullscreen is unavailable on this device.');
          }}
        >
          Fullscreen plan
        </button>
        <a href={plan.url} download>
          Download floor plan
        </a>
      </div>
      {error && <p role="alert">{error}</p>}
      {!blob && !error && <p role="status">Loading floor plan…</p>}
      {blob && (
        <>
          <p className="visual-hint">
            Drag to pan, or focus the plan and use arrow keys to scroll. PDF
            controls depend on your browser; a download is always available.
          </p>
          <div
            className="plan-viewport"
            tabIndex={0}
            role="region"
            aria-label="Floor plan, scroll to pan"
            onPointerDown={(e) => {
              if (e.target instanceof HTMLIFrameElement) return;
              drag.current = {
                x: e.clientX,
                y: e.clientY,
                left: e.currentTarget.scrollLeft,
                top: e.currentTarget.scrollTop,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current) {
                e.currentTarget.scrollLeft =
                  drag.current.left + drag.current.x - e.clientX;
                e.currentTarget.scrollTop =
                  drag.current.top + drag.current.y - e.clientY;
              }
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
          >
            <div style={{ width: `${zoom * 100}%`, minWidth: 200 }}>
              {plan.mime.startsWith('application/pdf') ? (
                <iframe
                  title={`${plan.name} PDF`}
                  src={blob + '#view=FitH'}
                  referrerPolicy="no-referrer"
                  style={{ width: '100%', height: 600 * zoom, border: 0 }}
                  onLoad={() => setReady(true)}
                />
              ) : (
                <img
                  src={blob}
                  alt={plan.name}
                  draggable={false}
                  onLoad={() => setReady(true)}
                  onError={() =>
                    setError(
                      'Unable to display this plan. Use the download link.',
                    )
                  }
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              )}
            </div>
          </div>
          {!ready && <p role="status">Preparing plan preview…</p>}
        </>
      )}
    </div>
  );
}
