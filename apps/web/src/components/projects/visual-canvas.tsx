'use client';
/* eslint-disable react-hooks/immutability -- Three.js camera and material objects are intentionally imperative scene resources. */
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  Component,
  useEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
  type ComponentRef,
} from 'react';
import {
  Box3,
  Vector3,
  Mesh,
  MeshStandardMaterial,
  TextureLoader,
  BackSide,
  SRGBColorSpace,
  type Group,
  type Material,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
type Controls = ComponentRef<typeof OrbitControls>;
import type { ExplorerData, Mapping } from './visual-types';

class Boundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function dispose(root: Group) {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        m.dispose();
    }
  });
}
type Props = {
  data: ExplorerData;
  selected: Mapping | null;
  onSelect: (m: Mapping) => void;
  onError: () => void;
  panorama?: string;
};
function Scene({
  data,
  selected,
  onSelect,
  onError,
  panorama,
  action,
  onLoaded,
}: { action: { id: number; kind: string }; onLoaded: () => void } & Props) {
  const controls = useRef<Controls>(null),
    [model, setModel] = useState<Group | null>(null),
    [texture, setTexture] = useState<Texture | null>(null);
  const { camera, invalidate } = useThree();
  const materials = useRef(new Map<Material, number>());
  const modelUrl = data.model?.url;
  useEffect(() => {
    let live = true,
      root: Group | undefined;
    const c = new AbortController();
    if (panorama) {
      const loader = new TextureLoader();
      const t = loader.load(
        panorama,
        () => {
          if (live) {
            t.colorSpace = SRGBColorSpace;
            setTexture(t);
            onLoaded();
            invalidate();
          }
        },
        undefined,
        () => {
          if (live) onError();
        },
      );
      return () => {
        live = false;
        t.dispose();
      };
    }
    if (!modelUrl) {
      queueMicrotask(() => {
        if (live) onLoaded();
      });
      return () => {
        live = false;
      };
    }
    fetch(modelUrl, { signal: c.signal, cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return new GLTFLoader().parseAsync(await r.arrayBuffer(), '');
      })
      .then((g) => {
        root = g.scene;
        if (!live) {
          dispose(root);
          return;
        }
        const bounds = new Box3().setFromObject(root),
          size = bounds.getSize(new Vector3()),
          center = bounds.getCenter(new Vector3()),
          span = Math.max(size.x, size.y, size.z);
        if (!Number.isFinite(span) || span <= 0) throw Error();
        root.position.sub(center);
        root.scale.setScalar(4 / span);
        root.position.multiplyScalar(4 / span);
        const originals = new Set<Material>();
        root.traverse((o) => {
          if (o instanceof Mesh) {
            for (const m of Array.isArray(o.material)
              ? o.material
              : [o.material])
              originals.add(m);
            o.material = Array.isArray(o.material)
              ? o.material.map((m) => m.clone())
              : o.material.clone();
            for (const m of Array.isArray(o.material)
              ? o.material
              : [o.material])
              if (m instanceof MeshStandardMaterial)
                materials.current.set(m, m.color.getHex());
          }
        });
        originals.forEach((m) => m.dispose());
        setModel(root);
        onLoaded();
        invalidate();
      })
      .catch(() => {
        if (live) onError();
      });
    const ownedMaterials = materials.current;
    return () => {
      live = false;
      c.abort();
      if (root) dispose(root);
      ownedMaterials.clear();
    };
  }, [modelUrl, panorama, invalidate, onError, onLoaded]);
  useEffect(() => {
    if (model) {
      model.traverse((o) => {
        if (o instanceof Mesh) {
          let p: typeof o | null = o;
          let highlight = false;
          while (p) {
            if (p.name === selected?.node) highlight = true;
            p = p.parent as typeof o | null;
          }
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            if (m instanceof MeshStandardMaterial)
              m.color.setHex(
                highlight ? 0xc7a46a : (materials.current.get(m) ?? 0xeeeeee),
              );
        }
      });
      invalidate();
    }
  }, [model, selected, invalidate]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (action.kind === 'reset') {
      c.reset();
      if (panorama) {
        camera.position.set(0.01, 0, 0);
        if ('fov' in camera) {
          camera.fov = 50;
          camera.updateProjectionMatrix();
        }
      } else camera.position.set(6, 4, 6);
    } else if (action.kind === 'left')
      c.setAzimuthalAngle(c.getAzimuthalAngle() - 0.25);
    else if (action.kind === 'right')
      c.setAzimuthalAngle(c.getAzimuthalAngle() + 0.25);
    else if (action.kind === 'up')
      c.setPolarAngle(Math.max(0.2, c.getPolarAngle() - 0.2));
    else if (action.kind === 'down')
      c.setPolarAngle(Math.min(Math.PI - 0.2, c.getPolarAngle() + 0.2));
    else if (action.kind === 'in' || action.kind === 'out') {
      if (panorama && 'fov' in camera) {
        camera.fov = Math.max(
          35,
          Math.min(90, Number(camera.fov) + (action.kind === 'in' ? -5 : 5)),
        );
        camera.updateProjectionMatrix();
      } else camera.position.multiplyScalar(action.kind === 'in' ? 0.85 : 1.15);
    }
    c.update();
    invalidate();
  }, [action, camera, invalidate, panorama]);
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    let o = e.object;
    while (o) {
      const m = data.model?.mappings.find((m) => m.node === o.name);
      if (m) {
        onSelect(m);
        return;
      }
      if (!o.parent) break;
      o = o.parent;
    }
  };
  return (
    <>
      <ambientLight intensity={1.7} />
      <directionalLight position={[4, 8, 3]} intensity={2} />
      {panorama ? (
        texture && (
          <mesh>
            <sphereGeometry args={[20, 48, 32]} />
            <meshBasicMaterial map={texture} side={BackSide} />
          </mesh>
        )
      ) : model ? (
        <primitive object={model} onClick={pick} />
      ) : (
        !data.model &&
        data.buildings.slice(0, 12).map((b, i) => (
          <mesh
            key={b.id}
            position={[(i % 4) * 1.3 - 1.8, 0, Math.floor(i / 4) * 1.3]}
            onClick={() => onSelect({ kind: 'building', id: b.id, node: '' })}
          >
            <boxGeometry args={[0.8, 2, 0.8]} />
            <meshStandardMaterial
              color={selected?.id === b.id ? '#C7A46A' : '#85939e'}
            />
          </mesh>
        ))
      )}
      <OrbitControls
        ref={controls}
        enableDamping={false}
        enablePan={!panorama}
        enableZoom={!panorama}
        minDistance={panorama ? 0.001 : 2}
        maxDistance={panorama ? 0.02 : 20}
        rotateSpeed={panorama ? -0.35 : 0.7}
      />
    </>
  );
}
export default function VisualCanvas(props: Props) {
  const [action, setAction] = useState({ id: 0, kind: 'reset' }),
    [paused, setPaused] = useState(false),
    [ready, setReady] = useState(false);
  const [assetReady, setAssetReady] = useState(false);
  const onLoaded = useCallback(() => setAssetReady(true), []);
  const root = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const visibility = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    const observer = new IntersectionObserver(([e]) =>
      setPaused(!e.isIntersecting || document.hidden),
    );
    if (root.current) observer.observe(root.current);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  return (
    <div ref={root} className="visual-webgl">
      <div
        className="visual-toolbar"
        aria-label={props.panorama ? 'Panorama controls' : 'Camera controls'}
      >
        {['left', 'right', 'up', 'down', 'in', 'out', 'reset'].map((k) => (
          <button
            key={k}
            onClick={() => setAction((a) => ({ id: a.id + 1, kind: k }))}
          >
            {k === 'reset'
              ? 'Reset camera'
              : k === 'in'
                ? 'Zoom in'
                : k === 'out'
                  ? 'Zoom out'
                  : `Look ${k}`}
          </button>
        ))}
        <button
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void root.current?.requestFullscreen?.().catch(() => {});
          }}
        >
          Fullscreen view
        </button>
      </div>
      {(!ready || !assetReady) && (
        <p role="status">Preparing interactive view…</p>
      )}
      {ready && assetReady && <p role="status">Interactive view ready.</p>}
      <div
        className="visual-canvas"
        aria-label={
          props.panorama ? 'Interactive panorama' : 'Interactive building model'
        }
      >
        <Boundary onError={props.onError}>
          <Canvas
            dpr={[1, 1.5]}
            frameloop={paused ? 'never' : 'demand'}
            camera={{
              position: props.panorama ? [0.01, 0, 0] : [6, 4, 6],
              fov: 50,
              near: 0.01,
              far: 200,
            }}
            gl={{ antialias: false, powerPreference: 'low-power' }}
            onCreated={({ gl }) => {
              setReady(true);
              gl.domElement.addEventListener(
                'webglcontextlost',
                () => {
                  if (mounted.current) props.onError();
                },
                { once: true },
              );
            }}
          >
            <Scene
              key={props.panorama ?? props.data.model?.url ?? 'illustrative'}
              {...props}
              action={action}
              onLoaded={onLoaded}
            />
          </Canvas>
        </Boundary>
      </div>
      <p className="visual-hint">
        Drag to look around. Pinch to zoom the building. Keyboard users can use
        the camera buttons and selection lists.
      </p>
    </div>
  );
}
