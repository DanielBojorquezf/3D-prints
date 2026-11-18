"use client";

/* Three.js objects are mutable. The clip planes and uniforms move every frame. */
/* eslint-disable react-hooks/immutability */

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

export type PrintPiece = "llavero" | "adorno" | "cortador";

const BOTTOM = -0.62;
const TOP = 1.45;
const PRINT_SECONDS = 1.6;
const TEXT_SECONDS = 0.55;

type StageProps = {
  name: string;
  color: string;
  textColor: string;
  piece: PrintPiece;
  reducedMotion: boolean;
  /** Pasos de giro desde los botones (teclado): cada paso son 30°. */
  turn?: number;
  /** `carbon` deja la pieza flotando sobre el hero oscuro, sin placa blanca. */
  backdrop?: "white" | "carbon";
  onReady?: () => void;
};

type Cut = { plane: THREE.Plane; height: { value: number }; hot: { value: number } };

function makeCut(start: number): Cut {
  return {
    plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), start),
    height: { value: start },
    hot: { value: 0 },
  };
}

const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * Plano de corte que sube por la pieza: la pieza entera se imprime una vez al cargar (o al cambiar de pieza)
 * y, al escribir, solo se vuelve a imprimir el texto.
 */
function PrintScene({ name, color, textColor, piece, reducedMotion, turn = 0, backdrop = "white" }: StageProps) {
  const spin = useRef<THREE.Group>(null);
  const body = useMemo(() => makeCut(reducedMotion ? TOP : BOTTOM), [reducedMotion]);
  const text = useMemo(() => makeCut(TOP), []);
  const bodyProgress = useRef(reducedMotion ? 1 : 0);
  const textProgress = useRef(1);
  const lastPiece = useRef(piece);
  const lastName = useRef(name);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (reducedMotion) return;
    if (lastPiece.current !== piece) {
      lastPiece.current = piece;
      bodyProgress.current = 0;
      invalidate();
    }
  }, [piece, reducedMotion, invalidate]);

  useEffect(() => {
    if (reducedMotion) return;
    if (lastName.current !== name) {
      lastName.current = name;
      textProgress.current = 0;
      invalidate();
    }
  }, [name, reducedMotion, invalidate]);

  useEffect(() => invalidate(), [turn, color, invalidate]);

  useFrame((state, delta) => {
    const step = Math.min(delta, 1 / 30);
    let animating = false;
    if (bodyProgress.current < 1) {
      bodyProgress.current = Math.min(1, bodyProgress.current + step / PRINT_SECONDS);
      animating = true;
    }
    if (textProgress.current < 1) {
      textProgress.current = Math.min(1, textProgress.current + step / TEXT_SECONDS);
      animating = true;
    }
    const bodyHeight = THREE.MathUtils.lerp(BOTTOM, TOP, ease(bodyProgress.current));
    body.plane.constant = bodyHeight;
    body.height.value = bodyHeight;
    body.hot.value = bodyProgress.current < 1 ? 1 : 0;
    // El texto nunca va por delante de la pieza.
    const textHeight = Math.min(bodyHeight, THREE.MathUtils.lerp(-0.2, TOP, ease(textProgress.current)));
    text.plane.constant = textHeight;
    text.height.value = textHeight;
    text.hot.value = textProgress.current < 1 || bodyProgress.current < 1 ? 1 : 0;
    if (spin.current) {
      const target = turn * (Math.PI / 6);
      const current = spin.current.rotation.y;
      const next = reducedMotion ? target : THREE.MathUtils.damp(current, target, 8, step);
      spin.current.rotation.y = Math.abs(next - target) < 0.001 ? target : next;
      if (spin.current.rotation.y !== target) animating = true;
    }
    if (animating) state.invalidate();
  });

  return (
    <>
      <color attach="background" args={[backdrop === "carbon" ? "#1B1A19" : "#ffffff"]} />
      <ambientLight intensity={backdrop === "carbon" ? 0.55 : 0.8} />
      <directionalLight position={[3.2, 4.5, 2.4]} intensity={backdrop === "carbon" ? 2.2 : 1.7} />
      <directionalLight position={[-2.5, 2, -1]} intensity={0.45} />
      <group ref={spin} position={[0, -0.12, 0]}>
        <Piece id={piece} color={color} body={body} text={text} name={name} textColor={textColor} />
        {backdrop === "white" ? (
          <mesh position={[0, BOTTOM, 0]}>
            <boxGeometry args={[3.4, 0.06, 2.15]} />
            <meshStandardMaterial color="#eef1f4" roughness={0.9} />
          </mesh>
        ) : null}
      </group>
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        minPolarAngle={0.9}
        maxPolarAngle={1.25}
        target={[0, 0.36, 0]}
      />
    </>
  );
}

function Piece({
  id,
  color,
  body,
  text,
  name,
  textColor,
}: {
  id: PrintPiece;
  color: string;
  body: Cut;
  text: Cut;
  name: string;
  textColor: string;
}) {
  return (
    <group>
      {id === "llavero" ? <Keychain color={color} body={body} text={text} name={name} textColor={textColor} /> : null}
      {id === "adorno" ? <Ornament color={color} body={body} text={text} name={name} textColor={textColor} /> : null}
      {id === "cortador" ? <Cutter color={color} body={body} /> : null}
    </group>
  );
}


/**
 * PLA con líneas de capa: el shader oscurece una franja cada 0.2 mm a escala y pinta caliente
 * la capa que se está imprimiendo.
 */
function Plastic({ color, cut }: { color: string; cut: Cut }) {
  const onBeforeCompile = useMemo(
    () => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uCut = cut.height;
      shader.uniforms.uHot = cut.hot;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vLayerY;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvLayerY = (modelMatrix * vec4(transformed, 1.0)).y;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vLayerY;\nuniform float uCut;\nuniform float uHot;")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float band = abs(fract(vLayerY * 90.0) - 0.5) * 2.0;
          diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.55, 1.0, band);`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float edge = 1.0 - smoothstep(0.0, 0.035, uCut - vLayerY);
          totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * edge * uHot * 0.75;`,
        );
    },
    [cut],
  );

  return (
    <meshStandardMaterial
      color={color}
      roughness={0.5}
      metalness={0.03}
      clippingPlanes={[cut.plane]}
      clipShadows
      onBeforeCompile={onBeforeCompile}
      customProgramCacheKey={() => "layer-lines"}
    />
  );
}

function archivoFamily() {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-archivo").trim();
  return family || "sans-serif";
}

/**
 * Nombre dibujado con la misma Archivo de la página sobre un canvas 2D. Sin troika: su worker
 * evalúa código y la CSP de producción no permite `unsafe-eval`.
 */
function useNameTexture(name: string, ink: string, aspect: number) {
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let alive = true;
    document.fonts.load(`700 120px ${archivoFamily()}`).finally(() => alive && setFontReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const texture = useMemo(() => {
    const width = 1024;
    const height = Math.round(width / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.dataset.fontReady = String(fontReady);
    const context = canvas.getContext("2d");
    if (context) {
      const family = archivoFamily();
      let size = height * 0.62;
      context.fontStretch = "expanded";
      const font = () => `700 ${size}px ${family}`;
      context.font = font();
      while (context.measureText(name).width > width * 0.9 && size > 24) {
        size -= 4;
        context.font = font();
      }
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "rgba(0, 0, 0, 0.18)";
      context.fillText(name, width / 2 + size * 0.04, height / 2 + size * 0.06);
      context.fillStyle = ink;
      context.fillText(name, width / 2, height / 2);
    }
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.anisotropy = 4;
    return result;
  }, [name, ink, aspect, fontReady]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function NameDecal({ name, ink, cut, aspect, children }: { name: string; ink: string; cut: Cut; aspect: number; children: React.ReactNode }) {
  const texture = useNameTexture(name, ink, aspect);
  return (
    <mesh>
      {children}
      <meshStandardMaterial
        map={texture}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        roughness={0.5}
        clippingPlanes={[cut.plane]}
      />
    </mesh>
  );
}

function Keychain({ color, body, text, name, textColor }: { color: string; body: Cut; text: Cut; name: string; textColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.78, 0]}>
        <torusGeometry args={[0.16, 0.045, 16, 40]} />
        <Plastic color={color} cut={body} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.24, 16]} />
        <Plastic color={color} cut={body} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[1.2, 0.64, 0.16]} />
        <Plastic color={color} cut={body} />
      </mesh>
      <group position={[0, 0.08, 0.082]}>
        <NameDecal name={name} ink={textColor} cut={text} aspect={1.1 / 0.52}>
          <planeGeometry args={[1.1, 0.52]} />
        </NameDecal>
      </group>
    </group>
  );
}

function Ornament({ color, body, text, name, textColor }: { color: string; body: Cut; text: Cut; name: string; textColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.1, 0.035, 12, 24]} />
        <Plastic color={color} cut={body} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <sphereGeometry args={[0.46, 48, 36]} />
        <Plastic color={color} cut={body} />
      </mesh>
      <group position={[0, 0.22, 0]}>
        <NameDecal name={name} ink={textColor} cut={text} aspect={2.8}>
          <sphereGeometry args={[0.463, 48, 16, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.3, 0.6]} />
        </NameDecal>
      </group>
    </group>
  );
}

function Cutter({ color, body }: { color: string; body: Cut }) {
  return (
    <group rotation={[Math.PI / 2.4, 0, 0]} position={[0, 0.28, 0]}>
      <mesh>
        <torusGeometry args={[0.46, 0.07, 12, 48]} />
        <Plastic color={color} cut={body} />
      </mesh>
      <mesh>
        <torusGeometry args={[0.22, 0.05, 12, 32]} />
        <Plastic color={color} cut={body} />
      </mesh>
    </group>
  );
}

export function PrintStage({ onReady, ...props }: StageProps) {
  return (
    <Canvas
      camera={{ position: [0.35, 0.62, 2.85], fov: 34 }}
      dpr={[1, 1.6]}
      frameloop="demand"
      gl={{ antialias: true, localClippingEnabled: true }}
      onCreated={() => onReady?.()}
    >
      <PrintScene {...props} />
    </Canvas>
  );
}
