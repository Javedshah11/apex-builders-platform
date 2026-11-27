'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { VisualAdmin } from './visual-admin';
import { useRouter } from 'next/navigation';

type Entity = { id: string; [key: string]: unknown };
export type Field = {
  key: string;
  label: string;
  type?:
    | 'text'
    | 'number'
    | 'checkbox'
    | 'textarea'
    | 'lines'
    | 'select'
    | 'date'
    | 'datetime-local'
    | 'email'
    | 'tel'
    | 'password';
  options?: { value: string; label: string }[];
  nullable?: boolean;
  optional?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
};
const options = (values: string[]) =>
  values.map((value) => ({ value, label: value.replaceAll('_', ' ') }));
const categories = ['Residential', 'Commercial', 'Mixed-use', 'Construction'];
const states = ['Demo', 'Available', 'Reserved', 'Sold', 'Withdrawn'];
export async function api<
  T = { items: Entity[]; total: number; id: string; csrfToken: string },
>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let csrf: string | undefined;
  if (method !== 'GET') {
    const session = await api<{ csrfToken: string }>('auth/session');
    csrf = session.csrfToken;
  }
  const response = await fetch('/api/staff/' + path, {
    method,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json()) as T & { message?: string | string[] };
  if (!response.ok)
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join('. ')
        : (data.message ?? 'Request failed'),
    );
  return data;
}
const labelValue = (entity: Entity, key: string) =>
  typeof entity[key] === 'boolean'
    ? entity[key]
      ? 'Visible'
      : 'Internal'
    : String(entity[key] ?? '—');
export function RecordForm({
  fields,
  initial = {},
  submitLabel = 'Save record',
  onSave,
}: {
  fields: Field[];
  initial?: Record<string, unknown>;
  submitLabel?: string;
  onSave: (value: Record<string, unknown>) => Promise<void | boolean>;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const form = new FormData(event.currentTarget),
      value: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = String(form.get(field.key) ?? '');
      if (field.optional && field.key === 'coverAssetId' && !raw) continue;
      value[field.key] =
        field.type === 'checkbox'
          ? form.get(field.key) === 'on'
          : field.nullable && !raw
            ? null
            : field.type === 'number'
              ? Number(raw)
              : field.type === 'lines'
                ? raw
                    .split('\n')
                    .map((item) => item.trim())
                    .filter(Boolean)
                : raw;
    }
    try {
      const saved = await onSave(value);
      if (saved !== false) setMessage('Saved successfully.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" className="admin-form property-form" onSubmit={submit}>
      {fields.map((field) => {
        const value = initial[field.key];
        const common = {
          name: field.key,
          required:
            !field.optional && !field.nullable && field.type !== 'checkbox',
          maxLength:
            field.maxLength ??
            (field.type === 'textarea'
              ? 6000
              : field.type === 'lines'
                ? 4000
                : 250),
        };
        return (
          <label
            key={field.key}
            className={
              field.type === 'checkbox'
                ? 'admin-check'
                : field.type === 'textarea' || field.type === 'lines'
                  ? 'property-wide'
                  : ''
            }
          >
            {field.label}
            {field.type === 'checkbox' ? (
              <input
                name={field.key}
                type="checkbox"
                defaultChecked={Boolean(value)}
              />
            ) : field.type === 'select' ? (
              <select {...common} defaultValue={String(value ?? '')}>
                {field.nullable || field.optional ? (
                  <option value="">None</option>
                ) : null}
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'textarea' || field.type === 'lines' ? (
              <textarea
                {...common}
                rows={4}
                defaultValue={
                  Array.isArray(value) ? value.join('\n') : String(value ?? '')
                }
              />
            ) : (
              <input
                {...common}
                type={
                  field.type === 'number'
                    ? 'number'
                    : field.type === 'date'
                      ? 'date'
                      : field.type === 'datetime-local' ||
                          field.type === 'email' ||
                          field.type === 'tel' ||
                          field.type === 'password'
                        ? field.type
                        : 'text'
                }
                min={field.min}
                max={field.max}
                step={field.type === 'number' ? 1 : undefined}
                defaultValue={String(value ?? '')}
              />
            )}
          </label>
        );
      })}
      <div className="property-wide">
        <button className="button button-navy" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </form>
  );
}
const projectFields: Field[] = [
  {
    key: 'hideReferenceGallery',
    label: 'Hide seeded architectural reference gallery',
    type: 'checkbox',
  },
  { key: 'name', label: 'Project name', maxLength: 120 },
  { key: 'slug', label: 'Public URL slug', maxLength: 100 },
  {
    key: 'category',
    label: 'Category',
    type: 'select',
    options: options(categories),
  },
  {
    key: 'status',
    label: 'Development status',
    type: 'select',
    options: options(['Concept', 'Planning', 'Construction', 'Completed']),
  },
  { key: 'type', label: 'Development type', maxLength: 100 },
  { key: 'tagline', label: 'Tagline', optional: true, maxLength: 200 },
  { key: 'description', label: 'Public description', type: 'textarea' },
  {
    key: 'highlights',
    label: 'Highlights — one per line',
    type: 'lines',
    optional: true,
  },
  {
    key: 'location',
    label: 'Location (shown publicly only when verified)',
    optional: true,
    maxLength: 180,
  },
  {
    key: 'locationVerified',
    label: 'I have verified this location',
    type: 'checkbox',
  },
  {
    key: 'demo',
    label: 'Fictional demonstration project / sample inventory',
    type: 'checkbox',
  },
  {
    key: 'internalNotes',
    label: 'Internal notes — never public',
    type: 'textarea',
    optional: true,
  },
];
const projectDefaults = {
  category: 'Residential',
  status: 'Concept',
  demo: true,
  locationVerified: false,
  type: 'Apartments',
  highlights: [],
  internalNotes: '',
  tagline: '',
  location: '',
};
// Optional strings are included as empty values; optional UUIDs are omitted.
function projectPayload(value: Record<string, unknown>) {
  return {
    tagline: '',
    highlights: [],
    location: '',
    internalNotes: '',
    ...value,
  };
}
function Pager({
  page,
  total,
  limit,
  onPage,
}: {
  page: number;
  total: number;
  limit: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="property-toolbar">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous page
      </button>
      <span>
        Page {page} · {total} records
      </span>
      <button disabled={page * limit >= total} onClick={() => onPage(page + 1)}>
        Next page
      </button>
    </div>
  );
}

export function PropertyProjects({ canCreate }: { canCreate: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<Entity[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [publication, setPublication] = useState(''),
    [category, setCategory] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const load = useCallback(
    () =>
      api(
        'admin/projects?' +
          new URLSearchParams({
            page: String(page),
            limit: '20',
            ...(search ? { search } : {}),
            ...(publication ? { publication } : {}),
            ...(category ? { category } : {}),
          }),
      ),
    [page, search, publication, category],
  );
  useEffect(() => {
    let active = true;
    void load()
      .then((data) => {
        if (active) {
          setItems(data.items);
          setTotal(data.total);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Unavailable');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);
  return (
    <main id="main-content" className="admin-main">
      <p className="eyebrow">CONTENT & INVENTORY</p>
      <h1>Developments.</h1>
      <p>
        Manage project presentations, buildings, inventory and construction
        records. New projects start as drafts.
      </p>
      <div className="property-toolbar">
        <label>
          Search projects
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Publication
          <select
            value={publication}
            onChange={(e) => {
              setPublication(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All states</option>
            {options(['draft', 'published', 'archived']).map((o) => (
              <option key={o.value}>{o.value}</option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {loading && <p role="status">Loading projects…</p>}
      {error && <p role="alert">{error}</p>}
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Development</th>
                <th>Category</th>
                <th>Publication</th>
                <th>Classification</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link
                      className="text-link"
                      href={'/admin/projects/' + item.id}
                    >
                      {String(item.name)}
                    </Link>
                  </td>
                  <td>{String(item.category)}</td>
                  <td>
                    <span className="property-badge">
                      {String(item.publication)}
                    </span>
                  </td>
                  <td>{item.demo ? 'Fictional demo' : 'Company record'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && !items.length && <p>No projects match these filters.</p>}
        <Pager page={page} total={total} limit={20} onPage={setPage} />
      </section>
      {canCreate && (
        <section className="admin-panel">
          <details>
            <summary>Create development</summary>
            <RecordForm
              fields={projectFields}
              initial={projectDefaults}
              submitLabel="Create draft project"
              onSave={async (value) => {
                const record = await api(
                  'admin/projects',
                  'POST',
                  projectPayload(value),
                );
                router.push('/admin/projects/' + record.id);
              }}
            />
          </details>
        </section>
      )}
    </main>
  );
}
type Bundle = {
  project: Entity;
  buildings: Entity[];
  amenities: Entity[];
  media: Entity[];
  plans: Entity[];
  progress: Entity[];
  assignments: Entity[];
};
function Resource({
  title,
  fields,
  items,
  columns,
  defaults,
  path,
  onChanged,
  allowDelete = true,
  allowCreate = true,
  extra,
}: {
  title: string;
  fields: Field[];
  items: Entity[];
  columns: { key: string; label: string }[];
  defaults?: Record<string, unknown>;
  path: string;
  onChanged: () => Promise<void>;
  allowDelete?: boolean;
  allowCreate?: boolean;
  extra?: (item: Entity) => React.ReactNode;
}) {
  const [editing, setEditing] = useState<Entity | null>(null),
    [error, setError] = useState('');
  return (
    <section className="admin-panel">
      <h2>{title}</h2>
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key}>{column.label}</th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                {columns.map((column) => (
                  <td key={column.key}>{labelValue(item, column.key)}</td>
                ))}
                <td>
                  <button
                    className="text-link"
                    onClick={() => setEditing(item)}
                  >
                    Edit{' '}
                    {String(
                      item.name ??
                        item.title ??
                        item.identifier ??
                        item.filename ??
                        'record',
                    )}
                  </button>
                  {allowDelete && (
                    <button
                      className="property-remove"
                      onClick={async () => {
                        try {
                          await api(path + '/' + item.id, 'DELETE', {});
                          await onChanged();
                          setEditing(null);
                        } catch (e) {
                          setError(
                            e instanceof Error ? e.message : 'Unable to remove',
                          );
                        }
                      }}
                    >
                      Remove
                    </button>
                  )}
                  {extra?.(item)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!items.length && <p>No {title.toLowerCase()} recorded.</p>}
      {error && <p role="alert">{error}</p>}
      {(editing || allowCreate) && (
        <>
          <h3>{editing ? 'Edit record' : 'Add record'}</h3>
          {editing && (
            <button className="text-link" onClick={() => setEditing(null)}>
              Cancel editing
            </button>
          )}
          <RecordForm
            key={editing?.id ?? 'new'}
            fields={fields}
            initial={editing ?? defaults}
            onSave={async (value) => {
              await api(
                path + (editing ? '/' + editing.id : ''),
                editing ? 'PATCH' : 'POST',
                value,
              );
              await onChanged();
              setEditing(null);
            }}
          />
        </>
      )}
    </section>
  );
}
function unitInitial(item: Entity): Entity {
  return {
    ...item,
    buildingId: item.building_id,
    floorPlanId: item.floor_plan_id,
  };
}
function Units({
  projectId,
  bundle,
  onChanged,
}: {
  projectId: string;
  bundle: Bundle;
  onChanged: () => Promise<void>;
}) {
  const [items, setItems] = useState<Entity[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [type, setType] = useState(''),
    [sort, setSort] = useState('identifier'),
    [direction, setDirection] = useState('asc'),
    [selected, setSelected] = useState<string[]>([]),
    [error, setError] = useState(''),
    [bulkStatus, setBulkStatus] = useState(
      bundle.project.demo ? 'Demo' : 'Available',
    ),
    [bulkVisible, setBulkVisible] = useState(true);
  const path = 'admin/projects/' + projectId + '/units';
  const load = useCallback(
    () =>
      api(
        path +
          '?' +
          new URLSearchParams({
            page: String(page),
            limit: '20',
            sort,
            direction,
            ...(search ? { search } : {}),
            ...(status ? { status } : {}),
            ...(type ? { type } : {}),
          }),
      ),
    [path, page, sort, direction, search, status, type],
  );
  useEffect(() => {
    let active = true;
    void load()
      .then((result) => {
        if (active) {
          setItems(result.items.map(unitInitial));
          setTotal(result.total);
          setError('');
          setSelected([]);
        }
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : 'Unable to load inventory');
      });
    return () => {
      active = false;
    };
  }, [load]);
  const refresh = async () => {
    const result = await load();
    setItems(result.items.map(unitInitial));
    setTotal(result.total);
    setSelected([]);
    setError('');
    await onChanged();
  };
  const fields: Field[] = [
    { key: 'identifier', label: 'Unit identifier', maxLength: 60 },
    {
      key: 'buildingId',
      label: 'Building',
      type: 'select',
      nullable: true,
      options: bundle.buildings.map((b) => ({
        value: b.id,
        label: String(b.name),
      })),
    },
    {
      key: 'floorPlanId',
      label: 'Floor plan',
      type: 'select',
      nullable: true,
      options: bundle.plans.map((b) => ({
        value: b.id,
        label: String(b.name),
      })),
    },
    {
      key: 'floor',
      label: 'Floor number',
      type: 'number',
      nullable: true,
      min: -20,
      max: 300,
    },
    { key: 'type', label: 'Property type (configurable)', maxLength: 80 },
    {
      key: 'bedrooms',
      label: 'Bedrooms',
      type: 'number',
      nullable: true,
      min: 0,
      max: 30,
    },
    { key: 'area', label: 'Area', type: 'number', min: 1, max: 100000000 },
    {
      key: 'measurement',
      label: 'Measurement',
      type: 'select',
      options: options(['sq ft', 'sq m', 'sq yd', 'marla', 'kanal', 'acre']),
    },
    {
      key: 'price',
      label: 'Optional price (whole currency units)',
      type: 'number',
      nullable: true,
      min: 0,
      max: 2147483647,
    },
    {
      key: 'currency',
      label: 'Currency code (e.g. PKR, USD)',
      nullable: true,
      maxLength: 3,
    },
    {
      key: 'status',
      label: 'Availability',
      type: 'select',
      options: options(states),
    },
    { key: 'description', label: 'Unit description', type: 'textarea' },
    { key: 'amenities', label: 'Unit amenities — one per line', type: 'lines' },
    { key: 'specifications', label: 'Specifications', type: 'textarea' },
    { key: 'visible', label: 'Visible on public inventory', type: 'checkbox' },
  ];
  return (
    <>
      <section className="admin-panel">
        <h2>Inventory controls</h2>
        <p>
          {bundle.project.demo
            ? 'Demonstration inventory. Availability must remain Demo.'
            : 'Operational records. Availability changes follow approved transitions.'}
        </p>
        <div className="property-toolbar">
          <label>
            Search identifiers
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Filter availability
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Filter property type
            <input
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {['identifier', 'area', 'status', 'created_at'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Direction
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
            >
              <option>asc</option>
              <option>desc</option>
            </select>
          </label>
        </div>
        <Pager page={page} total={total} limit={20} onPage={setPage} />
        <fieldset>
          <legend>Atomic bulk availability & visibility</legend>
          {items.map((item) => (
            <label className="property-check" key={item.id}>
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, item.id]
                      : selected.filter((id) => id !== item.id),
                  )
                }
              />
              {String(item.identifier)}
            </label>
          ))}
          <div className="property-toolbar">
            <label>
              Bulk availability
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
              >
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="property-check">
              <input
                type="checkbox"
                checked={bulkVisible}
                onChange={(e) => setBulkVisible(e.target.checked)}
              />
              Public visibility
            </label>
            <button
              disabled={!selected.length}
              onClick={async () => {
                try {
                  await api(path + '/bulk', 'POST', {
                    ids: selected,
                    status: bulkStatus,
                    visible: bulkVisible,
                  });
                  await refresh();
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : 'Bulk update failed',
                  );
                }
              }}
            >
              Apply to {selected.length} selected
            </button>
          </div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </section>
      <Resource
        title="Property units"
        path={path}
        items={items}
        columns={[
          { key: 'identifier', label: 'Identifier' },
          { key: 'type', label: 'Type' },
          { key: 'area', label: 'Area' },
          { key: 'status', label: 'Availability' },
          { key: 'visible', label: 'Visibility' },
        ]}
        fields={fields}
        defaults={{
          buildingId: null,
          floorPlanId: null,
          floor: null,
          type: 'Apartment',
          bedrooms: null,
          area: 1,
          measurement: 'sq ft',
          price: null,
          currency: null,
          status: bundle.project.demo ? 'Demo' : 'Available',
          description: '',
          amenities: [],
          specifications: '',
          visible: false,
        }}
        onChanged={refresh}
      />
    </>
  );
}
function Media({
  projectId,
  bundle,
  onChanged,
}: {
  projectId: string;
  bundle: Bundle;
  onChanged: () => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null),
    [error, setError] = useState('');
  const path = 'admin/projects/' + projectId + '/media';
  const fields: Field[] = [
    { key: 'alt', label: 'Accessible alt text', maxLength: 250 },
    { key: 'caption', label: 'Caption', maxLength: 500, optional: true },
    {
      key: 'license',
      label: 'Ownership / license / source record',
      maxLength: 500,
    },
    {
      key: 'kind',
      label: 'Media purpose',
      type: 'select',
      options: options([
        'gallery',
        'construction',
        'floor-plan',
        'brochure',
        'model',
        'panorama',
      ]),
    },
    {
      key: 'position',
      label: 'Display order',
      type: 'number',
      min: 0,
      max: 10000,
    },
    {
      key: 'visible',
      label: 'Public when project is published',
      type: 'checkbox',
    },
  ];
  return (
    <>
      <section className="admin-panel">
        <h2>Upload media</h2>
        <p>
          JPEG, PNG or WebP up to 6 MiB / 20 MP. Images are optimized and
          metadata is stripped. GLB models must be static and self-contained,
          without textures/extensions. Genuine panorama images must be 2:1
          equirectangular projections (512–4096px wide). PDFs download as
          attachments. Private files require staff access. Video uploads are not
          supported.
        </p>
        <label className="property-file">
          Choose file
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf,.glb,model/gltf-binary"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <RecordForm
          fields={fields}
          initial={{
            kind: 'gallery',
            position: 0,
            visible: false,
            caption: '',
          }}
          submitLabel="Upload file"
          onSave={async (value) => {
            setError('');
            if (!file || file.size > 6 * 1024 * 1024)
              throw new Error('Choose a file up to 6 MiB');
            const data = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve(String(reader.result).split(',')[1]);
              reader.onerror = reject;
              reader.readAsDataURL(file);
            });
            await api(path + '/upload', 'POST', {
              caption: '',
              ...value,
              filename: file.name,
              mime: file.name.toLowerCase().endsWith('.glb')
                ? 'model/gltf-binary'
                : file.type,
              data,
            });
            await onChanged();
          }}
        />
      </section>
      <Resource
        title="Media library"
        fields={fields}
        allowCreate={false}
        items={bundle.media}
        columns={[
          { key: 'filename', label: 'File' },
          { key: 'kind', label: 'Purpose' },
          { key: 'alt', label: 'Alt text' },
          { key: 'visible', label: 'Visibility' },
          { key: 'position', label: 'Order' },
        ]}
        path={path}
        onChanged={onChanged}
        extra={(item) => (
          <a
            className="text-link"
            href={'/api/staff/' + path + '/' + item.id + '/file'}
          >
            Download file
          </a>
        )}
      />
    </>
  );
}
export function ProjectWorkspace({
  id,
  canPublish,
  canAssign,
}: {
  id: string;
  canPublish: boolean;
  canAssign: boolean;
}) {
  const [bundle, setBundle] = useState<Bundle | null>(null),
    [error, setError] = useState(''),
    [tab, setTab] = useState('Overview'),
    [staff, setStaff] = useState<Entity[]>([]),
    [history, setHistory] = useState<Entity[] | null>(null);
  const path = 'admin/projects/' + id;
  const load = useCallback(async () => {
    try {
      setBundle(await api<Bundle>(path));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load');
    }
  }, [path]);
  useEffect(() => {
    let active = true;
    void api<Bundle>(path)
      .then((data) => {
        if (active) {
          setBundle(data);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load');
      });
    if (canAssign)
      void api<Entity[]>('admin/staff')
        .then(setStaff)
        .catch(() => setStaff([]));
    return () => {
      active = false;
    };
  }, [path, canAssign]);
  if (!bundle)
    return (
      <main id="main-content" className="admin-main">
        <h1>Project workspace.</h1>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p role="status">Loading project…</p>
        )}
        <button onClick={() => void load()}>Retry</button>
      </main>
    );
  const c = bundle.project.content as Record<string, unknown>;
  const initial = {
    ...c,
    ...bundle.project,
    internalNotes: bundle.project.internal_notes,
    locationVerified: bundle.project.location_verified,
    highlights:
      c.highlights ??
      (c.facts as { value: string }[] | undefined)?.map((f) => f.value) ??
      [],
    location: c.location ?? '',
    coverAssetId: c.coverAssetId ?? '',
    hideReferenceGallery: c.hideReferenceGallery ?? false,
  };
  const planFields: Field[] = [
    { key: 'name', label: 'Document / floor plan name', maxLength: 120 },
    {
      key: 'assetId',
      label: 'Uploaded floor plan or brochure',
      type: 'select',
      options: bundle.media
        .filter((m) => ['floor-plan', 'brochure'].includes(String(m.kind)))
        .map((m) => ({ value: m.id, label: String(m.filename) })),
    },
    { key: 'visible', label: 'Public document link', type: 'checkbox' },
  ];
  const progressFields: Field[] = [
    { key: 'title', label: 'Milestone title', maxLength: 160 },
    { key: 'description', label: 'Progress description', type: 'textarea' },
    { key: 'date', label: 'Update date', type: 'date' },
    {
      key: 'percent',
      label: 'Reported progress percentage (optional)',
      type: 'number',
      nullable: true,
      min: 0,
      max: 100,
    },
    {
      key: 'status',
      label: 'Milestone status',
      type: 'select',
      options: options(['Planned', 'In progress', 'Completed', 'On hold']),
    },
    {
      key: 'assetId',
      label: 'Construction photograph',
      type: 'select',
      nullable: true,
      options: bundle.media
        .filter((m) => String(m.mime).startsWith('image/'))
        .map((m) => ({ value: m.id, label: String(m.filename) })),
    },
    { key: 'visible', label: 'Public progress update', type: 'checkbox' },
  ];
  return (
    <main id="main-content" className="admin-main">
      <Link href="/admin/projects" className="text-link">
        ← All developments
      </Link>
      <p className="eyebrow">PROJECT WORKSPACE</p>
      <h1>{String(bundle.project.name)}</h1>
      <p>
        <span className="property-badge">
          {String(bundle.project.publication)}
        </span>{' '}
        · {bundle.project.demo ? 'Fictional demonstration' : 'Company record'}
      </p>
      {error && <p role="alert">{error}</p>}
      <nav className="property-tabs" aria-label="Project sections">
        {[
          'Overview',
          'Buildings',
          'Units',
          'Media',
          'Documents',
          'Amenities',
          'Progress',
          'Access',
          'Visualization',
        ].map((name) => (
          <button
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => {
              setTab(name);
              setHistory(null);
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      {tab === 'Visualization' && (
        <VisualAdmin
          projectId={id}
          buildings={bundle.buildings}
          plans={bundle.plans}
          media={bundle.media}
        />
      )}
      {tab === 'Overview' && (
        <>
          <section className="admin-panel">
            <h2>Project presentation</h2>
            <RecordForm
              key={String(bundle.project.updated_at)}
              fields={[
                ...projectFields,
                {
                  key: 'coverAssetId',
                  label: 'Cover image (public uploaded image)',
                  type: 'select',
                  nullable: true,
                  options: bundle.media
                    .filter(
                      (m) => String(m.mime).startsWith('image/') && m.visible,
                    )
                    .map((m) => ({ value: m.id, label: String(m.filename) })),
                },
              ]}
              initial={initial}
              onSave={async (value) => {
                await api(path, 'PATCH', projectPayload(value));
                await load();
              }}
            />
          </section>
          {canPublish && (
            <section className="admin-panel">
              <h2>Publication controls</h2>
              <p>
                Publishing exposes public fields and explicitly visible media.
                Draft and archived projects are excluded from public APIs.
                Archiving preserves historical inquiries and inventory.
              </p>
              <div className="property-toolbar">
                {['draft', 'published', 'archived'].map((publication) => (
                  <button
                    key={publication}
                    disabled={bundle.project.publication === publication}
                    onClick={async () => {
                      try {
                        await api(path + '/publication', 'POST', {
                          publication,
                        });
                        await load();
                      } catch (e) {
                        setError(
                          e instanceof Error ? e.message : 'Unable to publish',
                        );
                      }
                    }}
                  >
                    {publication === 'published'
                      ? 'Publish project'
                      : publication === 'draft'
                        ? 'Unpublish to draft'
                        : 'Archive project'}
                  </button>
                ))}
              </div>
              {bundle.project.publication === 'published' && (
                <Link
                  href={'/projects/' + String(bundle.project.slug)}
                  target="_blank"
                >
                  View public project ↗
                </Link>
              )}
            </section>
          )}
        </>
      )}
      {tab === 'Buildings' && (
        <Resource
          title="Buildings & towers"
          path={path + '/buildings'}
          items={bundle.buildings}
          columns={[
            { key: 'name', label: 'Building' },
            { key: 'identifier', label: 'Identifier' },
            { key: 'floors', label: 'Floors' },
            { key: 'status', label: 'Status' },
            { key: 'visible', label: 'Visibility' },
          ]}
          fields={[
            { key: 'name', label: 'Building name', maxLength: 100 },
            { key: 'identifier', label: 'Building identifier', maxLength: 40 },
            { key: 'type', label: 'Building type', maxLength: 80 },
            {
              key: 'designation',
              label: 'Tower / block designation',
              maxLength: 80,
            },
            {
              key: 'floors',
              label: 'Number of floors',
              type: 'number',
              nullable: true,
              min: 0,
              max: 300,
            },
            {
              key: 'description',
              label: 'Building description',
              type: 'textarea',
            },
            {
              key: 'status',
              label: 'Construction status',
              type: 'select',
              options: options([
                'Planning',
                'Construction',
                'Completed',
                'On hold',
              ]),
            },
            {
              key: 'position',
              label: 'Display order',
              type: 'number',
              min: 0,
              max: 10000,
            },
            { key: 'visible', label: 'Public building', type: 'checkbox' },
          ]}
          defaults={{
            type: 'Tower',
            designation: '',
            floors: null,
            description: '',
            status: 'Planning',
            position: 0,
            visible: false,
          }}
          onChanged={load}
        />
      )}
      {tab === 'Units' && (
        <Units projectId={id} bundle={bundle} onChanged={load} />
      )}
      {tab === 'Media' && (
        <Media projectId={id} bundle={bundle} onChanged={load} />
      )}
      {tab === 'Documents' && (
        <Resource
          title="Floor plans & brochures"
          path={path + '/plans'}
          items={bundle.plans.map((p) => ({ ...p, assetId: p.asset_id }))}
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'visible', label: 'Visibility' },
          ]}
          fields={planFields}
          defaults={{ visible: false }}
          onChanged={load}
        />
      )}
      {tab === 'Amenities' && (
        <Resource
          title="Project amenities"
          path={path + '/amenities'}
          items={bundle.amenities}
          columns={[{ key: 'name', label: 'Amenity' }]}
          fields={[{ key: 'name', label: 'Amenity name', maxLength: 100 }]}
          onChanged={load}
        />
      )}
      {tab === 'Progress' && (
        <>
          <Resource
            title="Construction progress"
            path={path + '/progress'}
            items={bundle.progress.map((p) => ({ ...p, assetId: p.asset_id }))}
            columns={[
              { key: 'title', label: 'Milestone' },
              { key: 'date', label: 'Date' },
              { key: 'percent', label: 'Reported %' },
              { key: 'visible', label: 'Visibility' },
            ]}
            fields={progressFields}
            defaults={{
              percent: null,
              assetId: null,
              status: 'Planned',
              visible: false,
            }}
            onChanged={load}
            allowDelete={false}
            extra={(item) => (
              <button
                className="text-link"
                onClick={async () => {
                  try {
                    setHistory(
                      await api<Entity[]>(
                        path + '/progress/' + item.id + '/history',
                      ),
                    );
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : 'History unavailable',
                    );
                  }
                }}
              >
                View history
              </button>
            )}
          />
          {history && (
            <section className="admin-panel">
              <h2>Progress revision history</h2>
              {history.map((h) => (
                <article key={h.id}>
                  <p>
                    {String(h.created_at)} · Actor {String(h.actor_id)}
                  </p>
                  <pre className="property-history">
                    {JSON.stringify(h.snapshot, null, 2)}
                  </pre>
                </article>
              ))}
            </section>
          )}
        </>
      )}
      {tab === 'Access' && (
        <section className="admin-panel">
          <h2>Assigned project managers</h2>
          <p>
            Assignment is checked on every scoped API request. Sales Agents only
            see approved public inventory through their separate inventory view.
          </p>
          {bundle.assignments.map((a) => (
            <p key={a.id}>
              {String(a.display_name)}{' '}
              {canAssign && (
                <button
                  onClick={async () => {
                    try {
                      await api(path + '/assignments', 'POST', {
                        staffId: a.staff_id,
                        assigned: false,
                      });
                      await load();
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : 'Unable to revoke assignment',
                      );
                    }
                  }}
                >
                  Remove assignment
                </button>
              )}
            </p>
          ))}
          {!bundle.assignments.length && <p>No Project Managers assigned.</p>}
          {canAssign && (
            <RecordForm
              fields={[
                {
                  key: 'staffId',
                  label: 'Assign Project Manager',
                  type: 'select',
                  options: staff
                    .filter((s) => s.role === 'PROJECT_MANAGER' && s.active)
                    .map((s) => ({
                      value: s.id,
                      label: String(s.displayName),
                    })),
                },
              ]}
              submitLabel="Assign project"
              onSave={async (value) => {
                await api(path + '/assignments', 'POST', {
                  ...value,
                  assigned: true,
                });
                await load();
              }}
            />
          )}
        </section>
      )}
    </main>
  );
}
export function ApprovedInventory() {
  const [items, setItems] = useState<Entity[]>([]),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [error, setError] = useState('');
  useEffect(() => {
    api(
      'admin/inventory?' +
        new URLSearchParams({
          page: String(page),
          limit: '20',
          ...(search ? { search } : {}),
        }),
    )
      .then((data) => {
        setItems(data.items);
        setError('');
      })
      .catch((e) => setError(e.message));
  }, [page, search]);
  return (
    <main id="main-content" className="admin-main">
      <p className="eyebrow">APPROVED INVENTORY</p>
      <h1>Property inventory.</h1>
      <p>
        Read-only published, visible inventory. Demonstration records are
        illustrative and do not represent real availability.
      </p>
      <label>
        Search identifiers
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  'Project',
                  'Identifier',
                  'Type',
                  'Area',
                  'Status',
                  'Classification',
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  {['project', 'identifier', 'type', 'area', 'status'].map(
                    (k) => (
                      <td key={k}>{labelValue(item, k)}</td>
                    ),
                  )}
                  <td>{item.demo ? 'Fictional demo' : 'Company record'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!items.length && <p>No approved inventory matches.</p>}
        <div className="property-toolbar">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous page
          </button>
          <span>Page {page}</span>
          <button
            disabled={items.length < 20}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </button>
        </div>
      </section>
    </main>
  );
}
