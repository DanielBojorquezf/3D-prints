/** Time-lapse de la impresora. Sin autoplay: respeta `prefers-reduced-motion` y no gasta datos móviles. */
export function TimelapseVideo({
  url,
  alt,
  className,
}: {
  url: string;
  alt: string;
  className?: string;
}) {
  return (
    <figure className={className}>
      <video
        src={url}
        controls
        muted
        playsInline
        preload="metadata"
        aria-label={alt}
        className="h-full w-full rounded-photo border border-linea bg-marino object-cover"
      />
      <figcaption className="mt-2 text-sm text-pizarra">{alt}</figcaption>
    </figure>
  );
}
