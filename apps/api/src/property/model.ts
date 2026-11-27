import { BadRequestException } from '@nestjs/common';

type Node = {
  name?: string;
  children?: number[];
  mesh?: number;
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
};
type Accessor = {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  sparse?: unknown;
  min?: number[];
  max?: number[];
};
type Gltf = {
  asset: { version: string };
  buffers: { byteLength: number; uri?: string }[];
  bufferViews: {
    buffer: number;
    byteLength: number;
    byteOffset?: number;
    byteStride?: number;
  }[];
  accessors: Accessor[];
  nodes: Node[];
  scenes: { nodes: number[] }[];
  scene?: number;
  meshes: {
    primitives: {
      attributes: Record<string, number>;
      indices?: number;
      material?: number;
      mode?: number;
      targets?: unknown;
    }[];
  }[];
  materials?: {
    pbrMetallicRoughness?: {
      baseColorFactor?: number[];
      metallicFactor?: number;
      roughnessFactor?: number;
    };
    doubleSided?: boolean;
    alphaMode?: string;
  }[];
  images?: unknown[];
  textures?: unknown[];
  animations?: unknown[];
  skins?: unknown[];
  extensionsUsed?: unknown[];
};
// Deliberately narrow glTF 2.0 profile: static, self-contained, untextured triangle meshes.
// No remote resources, decoder plugins, scripts, animations or unbounded allocations.
export function inspectGlb(bytes: Buffer) {
  try {
    const requireValid = (ok: unknown) => {
      if (!ok) throw new Error();
    };
    requireValid(bytes.length >= 28 && bytes.length <= 6 * 1024 * 1024);
    requireValid(
      bytes.readUInt32LE(0) === 0x46546c67 &&
        bytes.readUInt32LE(4) === 2 &&
        bytes.readUInt32LE(8) === bytes.length,
    );
    const length = bytes.readUInt32LE(12);
    requireValid(
      length % 4 === 0 &&
        length <= 500_000 &&
        bytes.readUInt32LE(16) === 0x4e4f534a,
    );
    const offset = 20 + length;
    requireValid(
      offset + 8 <= bytes.length &&
        bytes.readUInt32LE(offset + 4) === 0x004e4942,
    );
    const binLength = bytes.readUInt32LE(offset);
    requireValid(offset + 8 + binLength === bytes.length);
    const raw = bytes.subarray(20, offset).toString('utf8');
    const doc = JSON.parse(raw) as Gltf;
    requireValid(!/"(?:uri|extensions|sparse|skin|camera)"\s*:/.test(raw));
    requireValid(
      doc.asset.version === '2.0' &&
        doc.buffers.length === 1 &&
        !doc.buffers[0].uri &&
        doc.buffers[0].byteLength <= binLength,
    );
    for (const list of [
      doc.images,
      doc.textures,
      doc.animations,
      doc.skins,
      doc.extensionsUsed,
    ])
      requireValid(!list?.length);
    requireValid(
      doc.nodes.length > 0 &&
        doc.nodes.length <= 400 &&
        doc.meshes.length > 0 &&
        doc.meshes.length <= 200 &&
        doc.accessors.length <= 1200 &&
        doc.bufferViews.length <= 1200 &&
        (doc.materials?.length ?? 0) <= 100,
    );
    const names = new Set<string>();
    const parents = new Set<number>();
    const nodeIndex = (n: number) =>
      Number.isInteger(n) && n >= 0 && n < doc.nodes.length;
    for (const n of doc.nodes) {
      requireValid(
        n.name && /^[A-Za-z0-9_.-]{1,100}$/.test(n.name) && !names.has(n.name),
      );
      names.add(n.name!);
      requireValid(
        n.mesh === undefined ||
          (Number.isInteger(n.mesh) &&
            n.mesh >= 0 &&
            n.mesh < doc.meshes.length),
      );
      for (const [v, size] of [
        [n.matrix, 16],
        [n.translation, 3],
        [n.rotation, 4],
        [n.scale, 3],
      ] as const)
        if (v)
          requireValid(
            v.length === size &&
              v.every((x) => Number.isFinite(x) && Math.abs(x) <= 100000),
          );
      for (const c of n.children ?? []) {
        requireValid(nodeIndex(c) && !parents.has(c));
        parents.add(c);
      }
    }
    requireValid(doc.scenes.length === 1);
    const scene = doc.scenes[doc.scene ?? 0];
    requireValid(scene && scene.nodes.length > 0);
    const visited = new Set<number>(),
      active = new Set<number>();
    const walk = (i: number, depth: number) => {
      requireValid(
        nodeIndex(i) && depth < 64 && !active.has(i) && !visited.has(i),
      );
      active.add(i);
      visited.add(i);
      for (const c of doc.nodes[i].children ?? []) walk(c, depth + 1);
      active.delete(i);
    };
    for (const i of scene.nodes) walk(i, 0);
    requireValid(visited.size === doc.nodes.length);
    const sizes: Record<string, number> = {
      SCALAR: 1,
      VEC2: 2,
      VEC3: 3,
      VEC4: 4,
    };
    const components: Record<number, number> = {
      5121: 1,
      5123: 2,
      5125: 4,
      5126: 4,
    };
    for (const v of doc.bufferViews)
      requireValid(
        v.buffer === 0 &&
          Number.isInteger(v.byteLength) &&
          v.byteLength > 0 &&
          Number.isInteger(v.byteOffset ?? 0) &&
          (v.byteOffset ?? 0) >= 0 &&
          (v.byteOffset ?? 0) + v.byteLength <= doc.buffers[0].byteLength,
      );
    const bin = bytes.subarray(offset + 8);
    let componentsRead = 0;
    for (const a of doc.accessors) {
      const v = doc.bufferViews[a.bufferView],
        size = sizes[a.type] * components[a.componentType];
      requireValid(
        v &&
          size &&
          Number.isInteger(a.count) &&
          a.count > 0 &&
          a.count <= 600000,
      );
      componentsRead += a.count * sizes[a.type];
      requireValid(componentsRead <= 1_500_000);
      const stride = v.byteStride ?? size,
        start = a.byteOffset ?? 0;
      requireValid(
        Number.isInteger(start) &&
          start >= 0 &&
          Number.isInteger(stride) &&
          stride >= size &&
          stride <= 252 &&
          start + (a.count - 1) * stride + size <= v.byteLength,
      );
      if (a.componentType === 5126)
        for (let i = 0; i < a.count; i++)
          for (let j = 0; j < sizes[a.type]; j++) {
            const value = bin.readFloatLE(
              (v.byteOffset ?? 0) + start + i * stride + j * 4,
            );
            requireValid(Number.isFinite(value) && Math.abs(value) <= 100000);
          }
      for (const bounds of [a.min, a.max])
        if (bounds)
          requireValid(
            bounds.length === sizes[a.type] &&
              bounds.every((x) => Number.isFinite(x) && Math.abs(x) <= 100000),
          );
    }
    let triangles = 0,
      vertices = 0,
      primitives = 0;
    for (const mesh of doc.meshes)
      for (const p of mesh.primitives) {
        primitives++;
        requireValid(
          primitives <= 200 &&
            (p.mode === undefined || p.mode === 4) &&
            !p.targets,
        );
        requireValid(
          Object.keys(p.attributes).every((k) =>
            ['POSITION', 'NORMAL'].includes(k),
          ),
        );
        const position = doc.accessors[p.attributes.POSITION];
        requireValid(
          position?.type === 'VEC3' &&
            position.componentType === 5126 &&
            position.min &&
            position.max,
        );
        if (p.attributes.NORMAL !== undefined) {
          const normal = doc.accessors[p.attributes.NORMAL];
          requireValid(
            normal?.type === 'VEC3' &&
              normal.componentType === 5126 &&
              normal.count === position.count,
          );
        }
        vertices += position.count;
        const indices =
          p.indices === undefined ? null : doc.accessors[p.indices];
        requireValid(p.indices === undefined || indices);
        if (indices) {
          requireValid(
            indices.type === 'SCALAR' &&
              [5121, 5123, 5125].includes(indices.componentType),
          );
          const v = doc.bufferViews[indices.bufferView];
          for (let i = 0; i < indices.count; i++) {
            const at =
              (v.byteOffset ?? 0) +
              (indices.byteOffset ?? 0) +
              i * (v.byteStride ?? components[indices.componentType]);
            const index =
              indices.componentType === 5121
                ? bin.readUInt8(at)
                : indices.componentType === 5123
                  ? bin.readUInt16LE(at)
                  : bin.readUInt32LE(at);
            requireValid(index < position.count);
          }
        }
        const count = indices?.count ?? position.count;
        requireValid(count % 3 === 0);
        triangles += count / 3;
        requireValid(
          p.material === undefined ||
            (Number.isInteger(p.material) &&
              p.material >= 0 &&
              p.material < (doc.materials?.length ?? 0)),
        );
      }
    requireValid(triangles <= 200000 && vertices <= 300000);
    let drawnTriangles = 0,
      drawCalls = 0;
    for (const node of doc.nodes)
      if (node.mesh !== undefined)
        for (const p of doc.meshes[node.mesh].primitives) {
          drawnTriangles +=
            (p.indices === undefined
              ? doc.accessors[p.attributes.POSITION].count
              : doc.accessors[p.indices].count) / 3;
          drawCalls++;
        }
    requireValid(drawnTriangles <= 200000 && drawCalls <= 400);
    // Only JSON values are read by the loader; restrict material numeric factors too.
    for (const m of doc.materials ?? []) {
      requireValid(
        Object.keys(m).every((k) =>
          ['name', 'pbrMetallicRoughness', 'doubleSided', 'alphaMode'].includes(
            k,
          ),
        ),
      );
      const p = m.pbrMetallicRoughness;
      if (p) {
        requireValid(
          Object.keys(p).every((k) =>
            ['baseColorFactor', 'metallicFactor', 'roughnessFactor'].includes(
              k,
            ),
          ),
        );
        if (p.baseColorFactor)
          requireValid(
            p.baseColorFactor.length === 4 &&
              p.baseColorFactor.every(
                (x) => Number.isFinite(x) && x >= 0 && x <= 1,
              ),
          );
        for (const x of [p.metallicFactor, p.roughnessFactor])
          if (x !== undefined)
            requireValid(Number.isFinite(x) && x >= 0 && x <= 1);
      }
    }
    const nodeParents: Record<string, string | null> = {};
    for (const n of doc.nodes) nodeParents[n.name!] = null;
    for (const n of doc.nodes)
      for (const i of n.children ?? [])
        nodeParents[doc.nodes[i].name!] = n.name!;
    return {
      format: 'glb-v2-static',
      nodes: [...names],
      nodeParents,
      triangles,
      vertices,
    };
  } catch {
    throw new BadRequestException(
      'Invalid or unsupported GLB. Use a self-contained static glTF 2.0 triangle model, unique named nodes, no textures/extensions, up to 200k triangles and 6 MiB.',
    );
  }
}
