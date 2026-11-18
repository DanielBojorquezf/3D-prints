import "server-only";

import { contentSchemas, type ContentBlocks, type ContentSection } from "@impresiones/shared";
import { cacheLife, cacheTag } from "next/cache";
import { draftMode } from "next/headers";

import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";

export const CATALOG_TAG = "catalog";
export const CONTENT_TAG = "content";

/**
 * Sin base durante `next build` (por ejemplo, al construir la imagen de Docker) la sección
 * queda como hueco dinámico y se lee en la petición, en vez de fijar un catálogo vacío.
 */
function settle<T>(what: string, error: { message: string } | null, value: () => T, fallback: T): T {
  if (!error) {
    cacheLife("hours");
    return value();
  }
  if (process.env.NEXT_PHASE === "phase-production-build") {
    cacheLife("seconds");
    return fallback;
  }
  throw new Error(`No se pudo leer ${what}: ${error.message}`);
}

export function imageUrl(path: string) {
  if (path.startsWith("http") || path.startsWith("/")) return path;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/store-media/${path}`;
}

export type StoreProduct = {
  id: string;
  name: string;
  slug: string;
  description: string;
  isFeatured: boolean;
  featuredSort: number;
  fulfillment: "stock" | "made_to_order" | "both";
  leadTimeDays: number;
  categorySlug: string | null;
  categoryName: string | null;
  priceCents: number;
  customizable: boolean;
  image: { url: string; alt: string } | null;
  createdAt: string;
};

const productSelect = `
  id, name, slug, description_md, is_featured, featured_sort, fulfillment, lead_time_days, created_at,
  categories ( name, slug ),
  variants ( price_cents, customizable, is_active, sort ),
  product_images ( storage_path, alt, sort )
`;

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  description_md: string;
  is_featured: boolean;
  featured_sort: number;
  fulfillment: StoreProduct["fulfillment"];
  lead_time_days: number;
  created_at: string;
  categories: { name: string; slug: string } | null;
  variants: { price_cents: number; customizable: boolean; is_active: boolean; sort: number }[];
  product_images: { storage_path: string; alt: string; sort: number }[];
};

function toStoreProduct(row: ProductRow): StoreProduct | null {
  const variants = row.variants.filter((variant) => variant.is_active);
  if (variants.length === 0) return null;
  const image = [...row.product_images].sort((a, b) => a.sort - b.sort)[0];
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description_md,
    isFeatured: row.is_featured,
    featuredSort: row.featured_sort,
    fulfillment: row.fulfillment,
    leadTimeDays: row.lead_time_days,
    categorySlug: row.categories?.slug ?? null,
    categoryName: row.categories?.name ?? null,
    priceCents: Math.min(...variants.map((variant) => variant.price_cents)),
    customizable: variants.some((variant) => variant.customizable),
    image: image ? { url: imageUrl(image.storage_path), alt: image.alt } : null,
    createdAt: row.created_at,
  };
}

export async function getStoreProducts(): Promise<StoreProduct[]> {
  "use cache";
  cacheTag(CATALOG_TAG);
  // Las fotos del catálogo viven en /catalogo/*.jpg.

  const { data, error } = await createPublicClient()
    .from("products")
    .select(productSelect)
    .eq("status", "active")
    .eq("is_visible_in_store", true)
    .is("archived_at", null)
    .order("featured_sort", { ascending: true });

  return settle(
    "el catálogo",
    error,
    () =>
      (data as unknown as ProductRow[])
        .map(toStoreProduct)
        .filter((product): product is StoreProduct => product !== null),
    [],
  );
}

export async function getCategories() {
  "use cache";
  cacheTag(CATALOG_TAG);

  const { data, error } = await createPublicClient()
    .from("categories")
    .select("id, name, slug")
    .order("sort");
  return settle("las categorías", error, () => data ?? [], []);
}

export type StoreCollection = {
  id: string;
  name: string;
  slug: string;
  description: string;
  heroImage: string | null;
  startsAt: string | null;
  endsAt: string | null;
  productIds: string[];
};

export async function getCollections(): Promise<StoreCollection[]> {
  "use cache";
  cacheTag(CATALOG_TAG);

  const { data, error } = await createPublicClient()
    .from("collections")
    .select("id, name, slug, description, hero_image, starts_at, ends_at, priority, product_collections ( product_id, sort )")
    .eq("is_visible", true)
    .order("priority", { ascending: false });

  return settle("las temporadas", error, () => (data ?? []).map((collection) => ({
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    heroImage: collection.hero_image ? imageUrl(String(collection.hero_image)) : null,
    startsAt: collection.starts_at,
    endsAt: collection.ends_at,
    productIds: [...collection.product_collections]
      .sort((a, b) => a.sort - b.sort)
      .map((link) => link.product_id),
  })), []);
}

export function isCollectionActive(collection: StoreCollection, now: Date) {
  const starts = collection.startsAt ? new Date(collection.startsAt) : null;
  const ends = collection.endsAt ? new Date(collection.endsAt) : null;
  return (!starts || starts <= now) && (!ends || ends > now);
}

/** La temporada que manda: la del contenido publicado si está vigente, si no la de mayor prioridad. */
export async function getActiveSeason(preferredSlug: string): Promise<StoreCollection | null> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheTag(CONTENT_TAG);
  cacheLife("hours");

  const now = new Date();
  const collections = await getCollections();
  const active = collections.filter((collection) => isCollectionActive(collection, now));
  return active.find((collection) => collection.slug === preferredSlug) ?? active[0] ?? null;
}

export type StoreProductDetail = StoreProduct & {
  materials: string;
  care: string;
  seoTitle: string | null;
  seoDescription: string | null;
  variants: {
    id: string;
    name: string;
    sku: string;
    priceCents: number;
    compareAtCents: number | null;
    customizable: boolean;
    defaultText: string;
  }[];
  images: { url: string; alt: string; kind: string }[];
};

export async function getProductBySlug(slug: string): Promise<StoreProductDetail | null> {
  "use cache";
  cacheTag(CATALOG_TAG);

  const { data, error } = await createPublicClient()
    .from("products")
    .select(
      `${productSelect}, materials, care, seo_title, seo_description,
       full_variants:variants ( id, name, sku, price_cents, compare_at_cents, customizable, default_params, is_active, sort ),
       full_images:product_images ( storage_path, alt, kind, sort )`,
    )
    .eq("slug", slug)
    .eq("status", "active")
    .eq("is_visible_in_store", true)
    .maybeSingle();
  if (!settle("el producto", error, () => data, null)) return null;
  if (!data) return null;

  const base = toStoreProduct(data as unknown as ProductRow);
  if (!base) return null;

  const row = data as unknown as {
    materials: string;
    care: string;
    seo_title: string | null;
    seo_description: string | null;
    full_variants: {
      id: string;
      name: string;
      sku: string;
      price_cents: number;
      compare_at_cents: number | null;
      customizable: boolean;
      default_params: { text?: string } | null;
      is_active: boolean;
      sort: number;
    }[];
    full_images: { storage_path: string; alt: string; kind: string; sort: number }[];
  };

  return {
    ...base,
    materials: row.materials,
    care: row.care,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    variants: row.full_variants
      .filter((variant) => variant.is_active)
      .sort((a, b) => a.sort - b.sort)
      .map((variant) => ({
        id: variant.id,
        name: variant.name,
        sku: variant.sku,
        priceCents: variant.price_cents,
        compareAtCents: variant.compare_at_cents,
        customizable: variant.customizable,
        defaultText: variant.default_params?.text ?? "",
      })),
    images: [...row.full_images]
      .sort((a, b) => a.sort - b.sort)
      .map((image) => ({ url: imageUrl(image.storage_path), alt: image.alt, kind: image.kind })),
  };
}

/** Time-lapses reales de la impresora para «Del taller» (§5.2-5). */
export async function getTimelapses(limit = 3): Promise<{ url: string; alt: string; productSlug: string }[]> {
  "use cache";
  cacheTag(CATALOG_TAG);

  const { data, error } = await createPublicClient()
    .from("product_images")
    .select("storage_path, alt, sort, products ( slug )")
    .eq("kind", "timelapse")
    .order("sort")
    .limit(limit);
  return settle(
    "los time-lapses",
    error,
    () =>
      ((data ?? []) as unknown as { storage_path: string; alt: string; products: { slug: string } | null }[]).map(
        (row) => ({ url: imageUrl(row.storage_path), alt: row.alt, productSlug: row.products?.slug ?? "" }),
      ),
    [],
  );
}

const legalDefault = {
  title: "Documento legal",
  body: "Estamos preparando este documento. Escríbenos por WhatsApp si tienes una duda.",
  review_note: "Texto pendiente de revisión por un abogado.",
};

const contentDefaults: ContentBlocks = {
  announcement: { text: "" },
  hero: {
    title: "Lo que pides, impreso en el taller.",
    subtitle: "Un taller chico en México. Hacemos regalos, piezas de temporada y refacciones. El precio que ves es el que pagas.",
    product_slug: "",
    default_text: "Sofía",
    colors: [{ name: "Azul", hex: "#1F4FD8" }],
    mode: "image",
    image_url: "",
    image_alt: "",
    video_url: "",
    facts: [],
  },
  season: { collection_slug: "" },
  featured: { title: "Lo más pedido", subtitle: "" },
  how: {
    title: "Cómo funciona",
    steps: [
      { title: "Eliges", body: "" },
      { title: "Personalizas", body: "" },
      { title: "Pagas", body: "" },
      { title: "Lo recibes", body: "" },
    ],
  },
  workshop: { title: "Del taller", body: "", facts: [], materials: [] },
  special_orders: { title: "Pedidos especiales", body: "", examples: [] },
  faq: { title: "Preguntas", items: [] },
  footer: { blurb: "", whatsapp: "", instagram: "", facebook: "", zone: "", hours: "", email: "" },
  legal_privacidad: { ...legalDefault, title: "Aviso de privacidad" },
  legal_terminos: { ...legalDefault, title: "Términos y condiciones" },
  legal_envios: { ...legalDefault, title: "Envíos y devoluciones" },
};

export type StoreContent = {
  blocks: ContentBlocks;
  visible: Record<ContentSection, boolean>;
  order: ContentSection[];
  isDraft: boolean;
};

/**
 * En modo borrador (lo activa /admin/contenido/vista-previa, solo para el equipo) se lee `draft`
 * con service role: anon no puede leer esa columna. `use cache` se re-ejecuta en cada petición
 * mientras dure el modo borrador y no guarda el resultado.
 */
export async function getStoreContent(): Promise<StoreContent> {
  "use cache";
  cacheTag(CONTENT_TAG);

  const { isEnabled: isDraft } = await draftMode();
  const { data: rowsOrNull, error } = isDraft
    ? await createAdminClient().from("site_content").select("section, sort, is_visible, published:draft")
    : await createPublicClient().from("site_content").select("section, sort, is_visible, published");
  const data = settle("el contenido publicado de la landing", error, () => rowsOrNull ?? [], []);

  const blocks = { ...contentDefaults } as Record<ContentSection, unknown>;
  const visible = Object.fromEntries(
    Object.keys(contentDefaults).map((key) => [key, false]),
  ) as Record<ContentSection, boolean>;
  const rows = [...data].sort((a, b) => a.sort - b.sort || a.section.localeCompare(b.section));

  for (const row of rows) {
    if (!(row.section in contentSchemas)) continue;
    const section = row.section as ContentSection;
    const parsed = contentSchemas[section].safeParse(row.published);
    if (parsed.success) blocks[section] = parsed.data;
    visible[section] = row.is_visible;
  }

  return {
    blocks: blocks as ContentBlocks,
    visible,
    order: rows.map((row) => row.section).filter((s): s is ContentSection => s in contentSchemas),
    isDraft,
  };
}
