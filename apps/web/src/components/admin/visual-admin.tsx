'use client';
import { useCallback, useEffect, useState } from 'react';
import { RecordForm, type Field } from './property-client';
import { api as crmApi } from './property-client';
type Entity = { id: string; [key: string]: unknown };
type Bundle = {
  config: Entity | null;
  floors: Entity[];
  scenes: Entity[];
  units: Entity[];
};
export function VisualAdmin({
  projectId,
  buildings,
  plans,
  media,
}: {
  projectId: string;
  buildings: Entity[];
  plans: Entity[];
  media: Entity[];
}) {
  const path = 'admin/projects/' + projectId;
  const [data, setData] = useState<Bundle | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    try {
      setData(await crmApi<Bundle>(path + '/visualization'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load visualization');
    }
  }, [path]);
  useEffect(() => {
    let live = true;
    crmApi<Bundle>(path + '/visualization')
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => {
        if (live)
          setError(
            e instanceof Error ? e.message : 'Unable to load visualization',
          );
      });
    return () => {
      live = false;
    };
  }, [path]);
  const save = async (url: string, value: unknown, method = 'POST') => {
    setNotice('');
    await crmApi(url, method, value);
    await load();
    setNotice('Visualization changes saved.');
  };
  if (!data)
    return (
      <section className="admin-panel">
        <h2>Visualization</h2>
        <p role={error ? 'alert' : 'status'}>
          {error || 'Loading visual configuration…'}
        </p>
        <button onClick={() => void load()}>Retry</button>
      </section>
    );
  const choices = (rows: Entity[], key: string) =>
    rows.map((r) => ({ value: r.id, label: String(r[key]) }));
  const floorFields: Field[] = [
    {
      key: 'buildingId',
      label: 'Floor building',
      type: 'select',
      options: choices(buildings, 'name'),
    },
    { key: 'level', label: 'Floor level', type: 'number', min: -20, max: 300 },
    { key: 'label', label: 'Floor label', maxLength: 80 },
    {
      key: 'planId',
      label: 'Floor plan',
      type: 'select',
      nullable: true,
      options: choices(plans, 'name'),
    },
    { key: 'visible', label: 'Public floor', type: 'checkbox' },
  ];
  const sceneFields: Field[] = [
    {
      key: 'assetId',
      label: 'Panorama asset',
      type: 'select',
      options: choices(
        media.filter((m) => m.kind === 'panorama'),
        'filename',
      ),
    },
    { key: 'title', label: 'Scene title', maxLength: 120 },
    {
      key: 'description',
      label: 'Scene description',
      type: 'textarea',
      optional: true,
      maxLength: 2000,
    },
    {
      key: 'position',
      label: 'Scene order',
      type: 'number',
      min: 0,
      max: 10000,
    },
    { key: 'visible', label: 'Public scene', type: 'checkbox' },
  ];
  const config = data.config;
  const selectedAsset = media.find((m) => m.id === config?.model_asset_id);
  return (
    <>
      <section className="admin-panel">
        <h2>Architectural model & publication</h2>
        {notice && <p role="status">{notice}</p>}
        <p>
          Upload licensed GLB and genuine 2:1 panorama media in Media first.
          Enable each asset’s public visibility before linking it here. No
          actual architectural models or panoramic photography are supplied by
          this phase.
        </p>
        {error && <p role="alert">{error}</p>}
        <RecordForm
          key={String(config?.version ?? 0)}
          fields={[
            {
              key: 'modelAssetId',
              label: 'Validated GLB model',
              type: 'select',
              nullable: true,
              options: choices(
                media.filter((m) => m.kind === 'model'),
                'filename',
              ),
            },
            {
              key: 'description',
              label: 'Model description and accuracy disclosure',
              type: 'textarea',
              optional: true,
              maxLength: 2000,
            },
            {
              key: 'visible',
              label: 'Publish model mappings',
              type: 'checkbox',
            },
          ]}
          initial={{
            modelAssetId: config?.model_asset_id,
            description: config?.description,
            visible: config?.visible,
          }}
          submitLabel="Save visualization"
          onSave={(v) =>
            save(path + '/visualization', {
              ...v,
              version: config?.version ?? 0,
              mappings:
                v.modelAssetId === config?.model_asset_id
                  ? (config?.mappings ?? [])
                  : [],
            })
          }
        />
        <p>
          Model nodes:{' '}
          {(
            (selectedAsset?.metadata as { nodes?: string[] })?.nodes ?? []
          ).join(', ') || 'Select an asset to view nodes after saving.'}
        </p>
      </section>
      {media.some((m) => m.kind === 'model') && (
        <section className="admin-panel">
          <h2>Explicit model mappings</h2>
          <p>
            Map a unique named node to one stable database record. Building
            nodes are required before a model can be saved. All mapped records
            must be publicly visible. Geometry placement is authored in the
            model, never inferred from unit areas.
          </p>
          <MappingEditor
            data={data}
            buildings={buildings}
            media={media}
            onSave={async (assetId, mappings) =>
              save(path + '/visualization', {
                modelAssetId: assetId,
                mappings,
                description: config?.description ?? '',
                visible: config?.visible ?? false,
                version: config?.version ?? 0,
              })
            }
          />
        </section>
      )}
      <section className="admin-panel">
        <h2>Floor records</h2>
        <p>
          Inventory creates floor records automatically from actual
          building/floor values. Stable floor identities cannot be reassigned;
          edit labels, plans and visibility here.
        </p>
        <RecordForm
          fields={floorFields}
          initial={{ level: 0, visible: false, planId: null }}
          submitLabel="Add floor"
          onSave={(v) => save(path + '/visual-floors', v)}
        />
        {data.floors.map((f) => (
          <details key={f.id}>
            <summary>
              {String(f.label)} · {f.visible ? 'Public' : 'Private'}
            </summary>
            <RecordForm
              fields={floorFields}
              initial={{
                buildingId: f.building_id,
                level: f.level,
                label: f.label,
                planId: f.plan_id,
                visible: f.visible,
              }}
              onSave={(v) => save(path + '/visual-floors/' + f.id, v, 'PATCH')}
            />
          </details>
        ))}
      </section>
      <section className="admin-panel">
        <h2>360° scenes</h2>
        <p>
          Only genuine equirectangular photography or explicitly labeled
          rendered panoramas qualify. An ordinary wide image is not a tour.
          Caption and license records remain attached to the source media.
        </p>
        <RecordForm
          fields={sceneFields}
          initial={{ position: 0, visible: false, description: '' }}
          submitLabel="Add panorama scene"
          onSave={(v) => save(path + '/panoramas', v)}
        />
        {data.scenes.map((s) => (
          <details key={s.id}>
            <summary>
              {String(s.title)} · {s.visible ? 'Public' : 'Private'}
            </summary>
            <RecordForm
              fields={sceneFields}
              initial={{
                assetId: s.asset_id,
                title: s.title,
                description: s.description,
                position: s.position,
                visible: s.visible,
              }}
              onSave={(v) => save(path + '/panoramas/' + s.id, v, 'PATCH')}
            />
          </details>
        ))}
      </section>
    </>
  );
}
type Mapping = { kind: string; id: string; node: string };
function MappingEditor({
  data,
  buildings,
  media,
  onSave,
}: {
  data: Bundle;
  buildings: Entity[];
  media: Entity[];
  onSave: (asset: string, m: Mapping[]) => Promise<void>;
}) {
  const [asset, setAsset] = useState(String(data.config?.model_asset_id ?? '')),
    [mappings, setMappings] = useState<Mapping[]>(
      (data.config?.mappings as Mapping[]) ?? [],
    ),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(false);
  const nodes =
    (media.find((m) => m.id === asset)?.metadata as { nodes?: string[] })
      ?.nodes ?? [];
  const records = [
    ...buildings.map((r) => ({
      value: 'building:' + r.id,
      label: 'Building · ' + r.name,
    })),
    ...data.floors.map((r) => ({
      value: 'floor:' + r.id,
      label:
        'Floor · ' +
        r.label +
        ' · ' +
        buildings.find((b) => b.id === r.building_id)?.name,
    })),
    ...data.units.map((r) => ({
      value: 'unit:' + r.id,
      label: 'Unit · ' + r.identifier,
    })),
  ];
  return (
    <>
      <label>
        Mapping model
        <select
          value={asset}
          onChange={(e) => {
            setAsset(e.target.value);
            setMappings([]);
            setSaved(false);
          }}
        >
          <option value="">Choose model</option>
          {media
            .filter((m) => m.kind === 'model')
            .map((m) => (
              <option key={m.id} value={m.id}>
                {String(m.filename)}
              </option>
            ))}
        </select>
      </label>
      {mappings.map((m, i) => (
        <div className="property-toolbar" key={i}>
          <label>
            Model node {i + 1}
            <select
              value={m.node}
              onChange={(e) =>
                setMappings((ms) =>
                  ms.map((v, n) =>
                    n === i ? { ...v, node: e.target.value } : v,
                  ),
                )
              }
            >
              <option value="">Choose node</option>
              {nodes.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Inventory record {i + 1}
            <select
              value={m.kind + ':' + m.id}
              onChange={(e) => {
                const [kind, id] = e.target.value.split(':');
                setMappings((ms) =>
                  ms.map((v, n) => (n === i ? { ...v, kind, id } : v)),
                );
              }}
            >
              <option value=":">Choose record</option>
              {records.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => setMappings((ms) => ms.filter((_, n) => n !== i))}
          >
            Remove mapping {i + 1}
          </button>
        </div>
      ))}
      <div className="property-toolbar">
        <button
          disabled={!asset || mappings.length >= 400}
          onClick={() =>
            setMappings((ms) => [...ms, { kind: '', id: '', node: '' }])
          }
        >
          Add mapping
        </button>
        <button
          disabled={!asset}
          onClick={async () => {
            try {
              setError('');
              setSaved(false);
              await onSave(asset, mappings);
              setSaved(true);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : 'Unable to save mappings',
              );
            }
          }}
        >
          Save model mappings
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Mappings saved.</p>}
    </>
  );
}
