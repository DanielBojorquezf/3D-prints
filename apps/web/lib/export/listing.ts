/**
 * Textos para publicar a mano en Mercado Libre y Facebook Marketplace (F12). Plantillas deterministas:
 * cuando exista el módulo de IA del Lab se puede reemplazar `buildListing` por una versión generada
 * que respete los mismos límites.
 */

export type ListingSource = {
  name: string;
  slug: string;
  description: string;
  materials: string;
  care: string;
  leadTimeDays: number;
  customizable: boolean;
  priceCents: number;
  sku: string;
  photoUrls: string[];
  storeUrl: string;
  attribution?: string | null;
};

export type Listing = {
  sku: string;
  title: string;
  marketplaceTitle: string;
  description: string;
  priceMxn: string;
  photos: string[];
  url: string;
};

/** Mercado Libre corta los títulos a 60 caracteres; Marketplace a 100. */
export const MERCADOLIBRE_TITLE_MAX = 60;
export const MARKETPLACE_TITLE_MAX = 100;

function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : text.slice(0, max)).trim();
}

/** Quita marcas de Markdown simples: el texto de los marketplaces es plano. */
export function plainText(markdown: string) {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/(\*\*|__|\*|_|`)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildListing(source: ListingSource): Listing {
  const base = source.customizable ? `${source.name} personalizado` : source.name;
  const title = clip(`${base} impresión 3D`, MERCADOLIBRE_TITLE_MAX);
  const marketplaceTitle = clip(`${base} · impreso en 3D en México`, MARKETPLACE_TITLE_MAX);

  const lines = [
    plainText(source.description) || source.name,
    "",
    source.customizable
      ? "Lo personalizamos con el nombre o texto que nos digas antes de imprimir."
      : null,
    `Tiempo de elaboración: ${source.leadTimeDays === 0 ? "listo para enviar" : `${source.leadTimeDays} días hábiles`}.`,
    source.materials ? `Material: ${plainText(source.materials)}` : "Material: PLA.",
    source.care ? `Cuidados: ${plainText(source.care)}` : null,
    source.attribution ? `Diseño: ${source.attribution}` : null,
    "",
    "Impreso por nosotros en México. Pregunta por colores disponibles antes de comprar.",
  ];

  return {
    sku: source.sku,
    title,
    marketplaceTitle,
    description: lines
      .filter((line): line is string => line !== null)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    priceMxn: (source.priceCents / 100).toFixed(2),
    photos: source.photoUrls.slice(0, 10),
    url: source.storeUrl,
  };
}

function csvCell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export const csvHeader = [
  "sku",
  "titulo_mercadolibre",
  "titulo_marketplace",
  "precio_mxn",
  "descripcion",
  "fotos",
  "url",
];

/** CSV con BOM para que Excel en español abra bien los acentos. */
export function listingsToCsv(listings: Listing[]) {
  const rows = listings.map((listing) =>
    [
      listing.sku,
      listing.title,
      listing.marketplaceTitle,
      listing.priceMxn,
      listing.description,
      listing.photos.join(" | "),
      listing.url,
    ]
      .map(csvCell)
      .join(","),
  );
  return `\uFEFF${[csvHeader.join(","), ...rows].join("\r\n")}\r\n`;
}
