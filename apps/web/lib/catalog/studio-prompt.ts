/** El mismo encuadre de las fotos de catálogo: pieza impresa, luz cálida, sin gente ni marcas. */
export const studioBasePrompt = [
  "Photoreal product photograph of one small FDM 3D-printed object, as it looks off a Bambu Lab printer.",
  "Fine horizontal layer lines in matte plastic, accurate shape, no melted blobs, no support leftovers.",
  "Soft warm key light, gentle contact shadow, sharp focus on the object, high detail.",
  "The only readable letters are the ones printed on the object itself, and only if the scene notes name them.",
  "No people, no hands, no watermark, no logo, no caption, no frame, no extra objects.",
].join(" ");

export const studioBackgrounds = {
  estudio: "Deep navy blue (#0B1B35) seamless studio background, evenly dark toward the edges, the same setting as the shop catalog photos.",
  escritorio: "The object rests on a pale oak desk. Soft daylight from the side, the room behind it out of focus. It sits on the surface, not floating.",
  colgado: "The object hangs from a thin black cord against a deep navy blue (#0B1B35) seamless background.",
  pared: "The object is mounted on a light warm plaster wall, with soft daylight.",
} as const;

export type StudioBackground = keyof typeof studioBackgrounds | "otro";

export const studioAspects = ["1:1", "16:9"] as const;
export type StudioAspect = (typeof studioAspects)[number];

export function studioPrompt(input: {
  productName: string;
  background: StudioBackground;
  backgroundNote: string;
  extras: string;
  pieceText: string;
  hasReference: boolean;
  /** `render` es la vista del modelo 3D. `photo` es una foto que ya estaba en la galería. */
  referenceKind?: "render" | "photo";
}) {
  const setting =
    input.background === "otro"
      ? `Background and setting: ${input.backgroundNote.trim()}`
      : `Background and setting: ${studioBackgrounds[input.background]}`;
  const lines = [
    studioBasePrompt,
    `Subject: ${input.productName.trim()}.`,
    setting,
    input.pieceText.trim() ? `Letters printed on the object, exactly: "${input.pieceText.trim()}".` : "Do not invent letters on the object.",
    input.extras.trim() ? `Scene notes from the shop, visual details only: ${input.extras.trim()}` : "",
    input.hasReference
      ? input.referenceKind === "render"
        ? "The attached image is a render of the real 3D model. Keep its silhouette, proportions, parts and colors. Photograph that same object as a finished print in the setting above."
        : "The attached photo is the real object. Keep its shape, colors, layer lines and any letters. Change only the setting described above."
      : "",
  ];
  return lines.filter(Boolean).join("\n");
}
