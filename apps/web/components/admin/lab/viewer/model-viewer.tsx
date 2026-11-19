"use client";

import { Bounds, Edges, GizmoHelper, GizmoViewport, Grid, Html, Line, OrbitControls, Text } from "@react-three/drei";
import { Canvas, useLoader, type ThreeEvent } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import * as THREE from "three";
import { ThreeMFLoader } from "three/examples/jsm/loaders/3MFLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

import { ModelCover } from "@/components/admin/lab/model-cover";
import { Button } from "@/components/admin/ui/button";

const BED = 256;
const FONT = "/fonts/Archivo-Variable.ttf";
const fallbackColors = ["#B8C2CC", "#2443D6", "#C53434", "#2F7D4A", "#F4C430", "#6B3FA0"];

export type ViewerSource = { url: string; format: "glb" | "3mf" | "stl" } | null;

export type ApproxPreview = {
  /** Texto que se dibuja en cliente mientras el worker genera la vista real. */
  text?: string;
  textColor?: string;
  baseColor?: string;
  /** Tamaño aproximado de la placa en mm (ancho, fondo, alto). */
  plate?: [number, number, number];
  scale?: number;
};

type Props = {
  source: ViewerSource;
  /** parte → color hex (del filament_map). */
  partColors?: Record<string, string>;
  approx?: ApproxPreview | null;
  /** Foto de catálogo o del autor cuando todavía no hay malla en el taller. */
  posterUrl?: string | null;
  posterLabel?: string | null;
  className?: string;
  label?: string;
};

type PartMesh = { key: string; part: string | null; geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 };

class ViewerBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function normalize(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_");
}

/** Las piezas vienen en mm con Z arriba (convención de impresión); three usa Y arriba. */
function collectMeshes(root: THREE.Object3D, partIds: string[]): { meshes: PartMesh[]; size: THREE.Vector3 } {
  const holder = new THREE.Group();
  holder.rotation.x = -Math.PI / 2;
  holder.add(root);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const offset = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const meshes: PartMesh[] = [];
  const known = new Set(partIds);
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    let part: string | null = null;
    for (let node: THREE.Object3D | null = object; node && !part; node = node.parent) {
      const candidate = normalize(node.name || "");
      if (known.has(candidate)) part = candidate;
    }
    meshes.push({
      key: object.uuid,
      part,
      geometry: object.geometry as THREE.BufferGeometry,
      matrix: offset.clone().multiply(object.matrixWorld),
    });
  });
  return { meshes, size: box.getSize(new THREE.Vector3()) };
}

function useModel(source: NonNullable<ViewerSource>) {
  const loader = source.format === "glb" ? GLTFLoader : source.format === "3mf" ? ThreeMFLoader : STLLoader;
  const loaded = useLoader(loader, source.url) as unknown;
  return useMemo(() => {
    if (loaded instanceof THREE.BufferGeometry) {
      return new THREE.Mesh(loaded);
    }
    const scene = (loaded as { scene?: THREE.Object3D }).scene ?? (loaded as THREE.Object3D);
    return scene.clone(true);
  }, [loaded]);
}

type SceneOptions = {
  partColors: Record<string, string>;
  edges: boolean;
  wireframe: boolean;
  clip: number | null;
  measuring: boolean;
  onMeasure: (point: THREE.Vector3) => void;
  onSize: (size: THREE.Vector3) => void;
};

function LoadedModel({ source, options }: { source: NonNullable<ViewerSource>; options: SceneOptions }) {
  const root = useModel(source);
  const partKey = Object.keys(options.partColors).join("|");
  const { meshes, size } = useMemo(() => collectMeshes(root, partKey.split("|")), [root, partKey]);
  useEffect(() => options.onSize(size), [size]); // eslint-disable-line react-hooks/exhaustive-deps
  return <MeshList meshes={meshes} options={options} />;
}

function MeshList({ meshes, options }: { meshes: PartMesh[]; options: SceneOptions }) {
  const planes = useMemo(
    () => (options.clip === null ? [] : [new THREE.Plane(new THREE.Vector3(0, -1, 0), options.clip)]),
    [options.clip],
  );
  return (
    <group>
      {meshes.map((mesh, index) => {
        const color = (mesh.part && options.partColors[mesh.part]) || fallbackColors[index % fallbackColors.length];
        return (
          <mesh
            key={mesh.key}
            geometry={mesh.geometry}
            matrix={mesh.matrix}
            matrixAutoUpdate={false}
            castShadow
            onPointerDown={(event: ThreeEvent<PointerEvent>) => {
              if (!options.measuring) return;
              event.stopPropagation();
              options.onMeasure(event.point.clone());
            }}
          >
            <meshStandardMaterial color={color} wireframe={options.wireframe} clippingPlanes={planes} side={THREE.DoubleSide} roughness={0.6} />
            {options.edges ? <Edges threshold={25} color="#1F2733" /> : null}
          </mesh>
        );
      })}
    </group>
  );
}

function ApproxModel({ approx, options }: { approx: ApproxPreview; options: SceneOptions }) {
  const scale = approx.scale ?? 1;
  const [w, d, h] = (approx.plate ?? [60, 22, 3]).map((value) => value * scale) as [number, number, number];
  const planes = useMemo(() => (options.clip === null ? [] : [new THREE.Plane(new THREE.Vector3(0, -1, 0), options.clip)]), [options.clip]);
  useEffect(() => options.onSize(new THREE.Vector3(w, h + 1.5, d)), [w, h, d]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={approx.baseColor ?? "#B8C2CC"} wireframe={options.wireframe} clippingPlanes={planes} />
        {options.edges ? <Edges color="#1F2733" /> : null}
      </mesh>
      {approx.text ? (
        <Text
          font={FONT}
          fontSize={Math.min(d * 0.55, (w * 1.6) / Math.max(approx.text.length, 1))}
          position={[0, h + 0.8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          color={approx.textColor ?? "#FFFFFF"}
          anchorX="center"
          anchorY="middle"
          maxWidth={w * 0.92}
        >
          {approx.text}
        </Text>
      ) : null}
    </group>
  );
}

function BuildVolume() {
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(BED, BED, BED)), []);
  return (
    <group>
      <lineSegments geometry={edges} position={[0, BED / 2, 0]}>
        <lineBasicMaterial color="#5E6A78" transparent opacity={0.45} />
      </lineSegments>
      <Grid args={[BED, BED]} cellSize={10} sectionSize={50} cellColor="#CDD5DD" sectionColor="#5E6A78" fadeDistance={900} position={[0, 0.01, 0]} />
      <axesHelper args={[30]} />
    </group>
  );
}

export function ModelViewer({ source, partColors = {}, approx, posterUrl, posterLabel, className, label = "Vista 3D del modelo" }: Props) {
  const [edges, setEdges] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [clipOn, setClipOn] = useState(false);
  const [clipPct, setClipPct] = useState(50);
  const [measuring, setMeasuring] = useState(false);
  const [points, setPoints] = useState<THREE.Vector3[]>([]);
  const [size, setSize] = useState<THREE.Vector3 | null>(null);
  const height = size?.y ?? 50;
  const clip = clipOn ? (height * clipPct) / 100 : null;
  const distance = points.length === 2 ? points[0]!.distanceTo(points[1]!) : null;
  const tooBig = size ? size.x > BED || size.y > BED || size.z > BED : false;

  const options: SceneOptions = {
    partColors,
    edges,
    wireframe,
    clip,
    measuring,
    onMeasure: (point) => setPoints((current) => (current.length >= 2 ? [point] : [...current, point])),
    onSize: (next) => setSize(next),
  };

  const empty = !source && !approx;
  return (
    <div className={className}>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border bg-[#EEF1F4]" role="img" aria-label={label}>
        {empty && posterUrl ? (
          <ModelCover src={posterUrl} label={posterLabel ?? "Foto de referencia"} />
        ) : empty ? (
          <p className="flex size-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Todavía no hay archivo 3D en el taller. Sube el 3MF o genera el modelo para verlo aquí.
          </p>
        ) : (
          <ViewerBoundary
            fallback={
              <p className="flex size-full items-center justify-center p-6 text-center text-sm text-destructive">
                No se pudo abrir el archivo 3D. Si el enlace venció, recarga la página; si persiste, vuelve a analizar la versión.
              </p>
            }
          >
            <Canvas
              shadows="percentage"
              camera={{ position: [180, 160, 220], fov: 40, near: 1, far: 5000 }}
              onCreated={({ gl }) => {
                gl.localClippingEnabled = true;
              }}
              onPointerMissed={() => measuring && setPoints([])}
            >
              <color attach="background" args={["#EEF1F4"]} />
              <ambientLight intensity={0.7} />
              <directionalLight position={[200, 300, 150]} intensity={1.2} castShadow />
              <BuildVolume />
              <Suspense
                fallback={
                  <Html center>
                    <span className="text-sm text-muted-foreground">Cargando modelo…</span>
                  </Html>
                }
              >
                <Bounds fit clip observe margin={1.4}>
                  {source ? <LoadedModel source={source} options={options} /> : approx ? <ApproxModel approx={approx} options={options} /> : null}
                </Bounds>
              </Suspense>
              {points.map((point, index) => (
                <mesh key={index} position={point}>
                  <sphereGeometry args={[1.2, 16, 16]} />
                  <meshBasicMaterial color="#2443D6" />
                </mesh>
              ))}
              {points.length === 2 ? (
                <>
                  <Line points={[points[0]!, points[1]!]} color="#2443D6" lineWidth={2} />
                  <Html position={points[0]!.clone().add(points[1]!).multiplyScalar(0.5)} center>
                    <span className="rounded bg-white px-1.5 py-0.5 text-xs font-medium shadow">{distance?.toFixed(1)} mm</span>
                  </Html>
                </>
              ) : null}
              <OrbitControls makeDefault enableDamping />
              <GizmoHelper alignment="bottom-right" margin={[56, 56]}>
                <GizmoViewport labelColor="white" axisHeadScale={0.9} />
              </GizmoHelper>
            </Canvas>
          </ViewerBoundary>
        )}
        {approx && !source ? (
          <span className="absolute left-2 top-2 rounded bg-white/90 px-2 py-0.5 text-xs text-muted-foreground">Vista aproximada</span>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <Button type="button" size="sm" variant={edges ? "default" : "outline"} aria-pressed={edges} onClick={() => setEdges(!edges)}>
          Aristas
        </Button>
        <Button type="button" size="sm" variant={wireframe ? "default" : "outline"} aria-pressed={wireframe} onClick={() => setWireframe(!wireframe)}>
          Malla
        </Button>
        <Button
          type="button"
          size="sm"
          variant={measuring ? "default" : "outline"}
          aria-pressed={measuring}
          onClick={() => {
            setMeasuring(!measuring);
            setPoints([]);
          }}
        >
          Regla
        </Button>
        <Button type="button" size="sm" variant={clipOn ? "default" : "outline"} aria-pressed={clipOn} onClick={() => setClipOn(!clipOn)}>
          Corte
        </Button>
        {clipOn ? (
          <label className="flex items-center gap-2 text-xs">
            Altura del corte
            <input type="range" min={1} max={100} value={clipPct} onChange={(event) => setClipPct(Number(event.target.value))} />
            <span className="w-14 tabular-nums">{clip?.toFixed(1)} mm</span>
          </label>
        ) : null}
        {measuring ? (
          <span className="text-xs text-muted-foreground">
            {distance !== null ? `Distancia: ${distance.toFixed(1)} mm.` : "Haz clic en dos puntos del modelo."}
          </span>
        ) : null}
        {size ? (
          <span className={`ml-auto text-xs tabular-nums ${tooBig ? "font-medium text-destructive" : "text-muted-foreground"}`}>
            {size.x.toFixed(1)} × {size.z.toFixed(1)} × {size.y.toFixed(1)} mm{tooBig ? ` · no cabe en ${BED} mm` : ""}
          </span>
        ) : null}
      </div>
    </div>
  );
}
