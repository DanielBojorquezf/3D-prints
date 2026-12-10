/** Ilustraciones SVG de la tienda. Decorativas: siempre con aria-hidden y texto al lado. */

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function StepIllustration({ step }: { step: number }) {
  const common = { viewBox: "0 0 96 72", className: "h-16 w-24", "aria-hidden": true } as const;
  if (step === 0) {
    return (
      <svg {...common}>
        <rect x="8" y="10" width="34" height="24" rx="4" {...stroke} />
        <rect x="50" y="10" width="34" height="24" rx="4" fill="#FB7503" />
        <rect x="8" y="40" width="34" height="24" rx="4" {...stroke} />
        <rect x="50" y="40" width="34" height="24" rx="4" {...stroke} />
      </svg>
    );
  }
  if (step === 1) {
    return (
      <svg {...common}>
        <circle cx="16" cy="36" r="9" {...stroke} />
        <rect x="24" y="20" width="62" height="32" rx="8" fill="#FB7503" />
        <rect x="33" y="33" width="30" height="6" rx="3" fill="#FFFFFF" />
        <rect x="68" y="28" width="3" height="16" fill="#FFFFFF" />
      </svg>
    );
  }
  if (step === 2) {
    return (
      <svg {...common}>
        <rect x="10" y="14" width="60" height="40" rx="6" {...stroke} />
        <rect x="10" y="24" width="60" height="7" fill="currentColor" />
        <rect x="18" y="40" width="16" height="6" rx="2" fill="#FB7503" />
        <circle cx="76" cy="50" r="12" fill="#FB7503" />
        <path
          d="M71 50 l4 4 l7 -8"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M14 28 L48 14 L82 28 L48 42 Z" {...stroke} />
      <path d="M14 28 V52 L48 66 V42" {...stroke} />
      <path d="M82 28 V52 L48 66" {...stroke} />
      <path d="M31 21 L65 35" stroke="#FB7503" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Boquilla imprimiendo capa por capa en bucle. Con `prefers-reduced-motion` la animación salta
 * al final y se ve la pieza completa (ver `.nozzle-*` en globals.css).
 */
export function NozzleAnimation({ color = "#FB7503" }: { color?: string }) {
  const layers = Array.from({ length: 12 }, (_, index) => index);
  return (
    <svg viewBox="0 0 320 260" className="h-auto w-full" aria-hidden>
      <rect x="20" y="226" width="280" height="10" rx="5" fill="#52607A" />
      <rect x="24" y="30" width="272" height="8" rx="4" fill="#52607A" />
      <g>
        {layers.map((index) => {
          const width = 150 - Math.abs(index - 5.5) * 7;
          return (
            <rect
              key={index}
              x={160 - width / 2}
              y={214 - index * 12}
              width={width}
              height={11}
              rx={4}
              fill={color}
              opacity={0.9 + (index % 2) * 0.1}
            />
          );
        })}
        <rect className="nozzle-cover" x="60" y="70" width="200" height="156" fill="#0B1B35" />
      </g>
      <g className="nozzle-rise">
        <g className="nozzle-sweep">
          <rect x="92" y="30" width="36" height="22" rx="4" fill="#C6BEB2" />
          <rect x="98" y="52" width="24" height="132" rx="3" fill="#C6BEB2" opacity="0.18" />
          <path d="M100 184 h20 l-6 12 h-8 z" fill="#C6BEB2" />
          <circle cx="110" cy="199" r="3" fill="#FFB36B" />
        </g>
      </g>
    </svg>
  );
}

export function PartIllustration({ index }: { index: number }) {
  const common = {
    viewBox: "0 0 64 64",
    className: "size-12 shrink-0",
    "aria-hidden": true,
  } as const;
  const kind = index % 4;
  if (kind === 0) {
    return (
      <svg {...common}>
        <circle cx="32" cy="32" r="22" {...stroke} />
        <circle cx="32" cy="32" r="8" fill="#FB7503" />
        <path d="M32 10 V18" {...stroke} />
      </svg>
    );
  }
  if (kind === 1) {
    return (
      <svg {...common}>
        <path d="M14 46 V22 a10 10 0 0 1 20 0 V40 a6 6 0 0 0 12 0 V18" {...stroke} />
        <rect x="10" y="44" width="10" height="8" rx="2" fill="#FB7503" />
      </svg>
    );
  }
  if (kind === 2) {
    return (
      <svg {...common}>
        <rect x="16" y="14" width="32" height="12" rx="4" fill="#FB7503" />
        <path d="M20 26 V46 a12 6 0 0 0 24 0 V26" {...stroke} />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M18 8 H38 L48 18 V56 H18 Z" {...stroke} />
      <path d="M38 8 V18 H48" {...stroke} />
      <path d="M24 40 L32 30 L40 40 Z" fill="#FB7503" />
    </svg>
  );
}

/** Carrete de filamento visto de frente, del color real. */
export function Spool({ hex }: { hex: string }) {
  return (
    <svg viewBox="0 0 64 64" className="size-14" aria-hidden>
      <circle cx="32" cy="32" r="30" fill="#C6BEB2" />
      <circle cx="32" cy="32" r="25" fill={hex} />
      {[21, 17, 13].map((r) => (
        <circle key={r} cx="32" cy="32" r={r} fill="none" stroke="#000" strokeOpacity="0.12" strokeWidth="1" />
      ))}
      <circle cx="32" cy="32" r="9" fill="#FBECD5" />
      <circle cx="32" cy="32" r="4" fill="#52607A" />
    </svg>
  );
}

/** Impresión fallida («espagueti») para la página 404. */
export function FailedPrint() {
  return (
    <svg viewBox="0 0 260 200" className="h-auto w-full max-w-sm" aria-hidden>
      <rect x="10" y="176" width="240" height="12" rx="6" fill="#C6BEB2" />
      <rect x="80" y="160" width="100" height="16" rx="4" fill="#FB7503" />
      <rect x="86" y="146" width="88" height="14" rx="4" fill="#FB7503" opacity="0.85" />
      <path
        d="M92 146 C70 120 120 110 100 86 C84 66 140 70 128 48 C118 30 170 44 160 70 C150 96 196 92 180 120 C168 140 140 126 150 146"
        fill="none"
        stroke="#FB7503"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M150 20 h28 l-8 16 h-12 z" fill="#52607A" />
      <rect x="146" y="4" width="36" height="16" rx="3" fill="#0B1B35" />
    </svg>
  );
}
