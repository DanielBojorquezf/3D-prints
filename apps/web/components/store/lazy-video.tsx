"use client";

import { useEffect, useRef, useState } from "react";

/** Time-lapse en bucle, silenciado, que solo se descarga cuando entra en pantalla (§5.2-5). */
export function LazyVideo({ src, label, className = "" }: { src: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || !visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    node.play().catch(() => undefined);
  }, [visible]);

  return (
    <video
      ref={ref}
      src={visible ? src : undefined}
      muted
      loop
      playsInline
      preload="none"
      controls
      aria-label={label}
      className={className}
    />
  );
}
