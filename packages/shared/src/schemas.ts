import { z } from "zod";

export const userRoles = ["owner", "admin", "lab", "ventas", "cliente"] as const;
export const staffRoles = ["owner", "admin", "lab", "ventas"] as const;
export type UserRole = (typeof userRoles)[number];

export const roleLabels: Record<UserRole, string> = {
  owner: "Owner",
  admin: "Admin",
  lab: "Lab",
  ventas: "Ventas",
  cliente: "Cliente",
};

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Escribe un correo válido, por ejemplo nombre@correo.com.");

const password = z
  .string()
  .min(8, "La contraseña necesita al menos 8 caracteres.")
  .max(72, "La contraseña puede tener hasta 72 caracteres.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Escribe tu contraseña."),
});

export const magicLinkSchema = z.object({ email });

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  email,
  password,
});

export const resetRequestSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((value) => value.password === value.confirm, {
    message: "Las contraseñas no coinciden.",
    path: ["confirm"],
  });

export const inviteSchema = z.object({
  email,
  fullName: z.string().trim().max(120).default(""),
  role: z.enum(staffRoles, { message: "Elige un rol del equipo." }),
});

export const profileUpdateSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().max(120),
  phone: z.string().trim().max(20),
  role: z.enum(userRoles),
});

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones, sin espacios. Ejemplo: llavero-con-nombre.");

export const productStatuses = ["draft", "active", "archived"] as const;
export const fulfillmentKinds = ["stock", "made_to_order", "both"] as const;

export const statusLabels: Record<(typeof productStatuses)[number], string> = {
  draft: "Borrador",
  active: "Activo",
  archived: "Archivado",
};

export const fulfillmentLabels: Record<(typeof fulfillmentKinds)[number], string> = {
  stock: "De existencias",
  made_to_order: "Bajo pedido",
  both: "Existencias y bajo pedido",
};

/** Convierte "189.50" o "189" a centavos. */
export const pesosToCents = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Escribe el precio en pesos, por ejemplo 189 o 189.50.")
  .transform((value) => Math.round(Number(value) * 100));

export const variantInputSchema = z.object({
  id: z.string().uuid().optional(),
  sku: z.string().trim().min(2, "Cada variante necesita un SKU.").max(40),
  name: z.string().trim().min(1, "Cada variante necesita un nombre.").max(80),
  price: pesosToCents,
  customizable: z.boolean(),
  isActive: z.boolean(),
});

export const productInputSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del producto.").max(120),
  slug,
  descriptionMd: z.string().trim().max(5000),
  categoryId: z.string().uuid().nullable(),
  status: z.enum(productStatuses),
  isVisibleInStore: z.boolean(),
  isFeatured: z.boolean(),
  featuredSort: z.coerce.number().int().min(0).max(999),
  fulfillment: z.enum(fulfillmentKinds),
  leadTimeDays: z.coerce
    .number({ message: "Escribe los días de entrega." })
    .int()
    .min(0, "Los días de entrega no pueden ser negativos.")
    .max(60, "El máximo de días de entrega es 60."),
  materials: z.string().trim().max(500),
  care: z.string().trim().max(500),
  seoTitle: z.string().trim().max(70, "El título SEO puede tener hasta 70 caracteres."),
  seoDescription: z.string().trim().max(160, "La descripción SEO puede tener hasta 160 caracteres."),
  collectionIds: z.array(z.string().uuid()),
  variants: z.array(variantInputSchema).min(1, "Agrega al menos una variante con precio."),
  images: z
    .array(
      z.object({
        path: z.string().trim().min(1),
        alt: z.string().trim().min(1, "Cada imagen necesita un texto alternativo."),
      }),
    )
    .max(12),
});

export type ProductInput = z.infer<typeof productInputSchema>;

export const leadSchema = z.object({
  contact: z
    .string()
    .trim()
    .min(3, "Escribe un WhatsApp o un correo para responderte.")
    .max(200),
  description: z
    .string()
    .trim()
    .min(5, "Cuéntanos qué necesitas imprimir, con medidas si las tienes.")
    .max(4000),
});

const colorSchema = z.object({
  name: z.string().trim().min(1).max(30),
  hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "El color debe ser un hex como #1F4FD8."),
});

const factSchema = z.object({
  value: z.string().trim().min(1).max(20),
  label: z.string().trim().min(1).max(60),
});

const mediaUrl = z
  .string()
  .trim()
  .max(300)
  .refine((value) => value === "" || value.startsWith("/") || value.startsWith("https://"), {
    message: "Usa una ruta que empiece con / o un enlace https://.",
  });

const legalSchema = z.object({
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().min(20).max(20000),
  review_note: z.string().trim().max(200).default("Texto pendiente de revisión por un abogado."),
});

export const contentSchemas = {
  announcement: z.object({ text: z.string().trim().max(140) }),
  hero: z.object({
    title: z.string().trim().min(3).max(60),
    subtitle: z.string().trim().max(160),
    product_slug: z.string().trim(),
    default_text: z.string().trim().max(14),
    colors: z.array(colorSchema).min(1).max(8),
    /** `image`: modo alterno con foto o time-lapse cuando no hay producto personalizable (§5.2-1). */
    mode: z.enum(["customizer", "image"]).default("customizer"),
    image_url: mediaUrl.default(""),
    image_alt: z.string().trim().max(160).default(""),
    video_url: mediaUrl.default(""),
    /** Ya no se muestra (decisión 0008): se conserva para leer el contenido guardado con este campo. */
    facts: z.array(factSchema).max(4).default([]),
  }),
  season: z.object({ collection_slug: z.string().trim() }),
  featured: z.object({
    title: z.string().trim().min(2).max(60),
    subtitle: z.string().trim().max(160).default(""),
  }),
  how: z.object({
    title: z.string().trim().min(2).max(60),
    steps: z
      .array(z.object({ title: z.string().trim().min(1).max(40), body: z.string().trim().max(140) }))
      .length(4, "Cómo funciona tiene exactamente 4 pasos."),
  }),
  workshop: z.object({
    title: z.string().trim().min(2).max(60),
    body: z.string().trim().max(400).default(""),
    facts: z.array(factSchema).max(6).default([]),
    materials: z
      .array(z.object({ name: z.string().trim().min(1).max(30), body: z.string().trim().max(160) }))
      .max(6)
      .default([]),
  }),
  special_orders: z.object({
    title: z.string().trim().min(2).max(60),
    body: z.string().trim().max(240),
    examples: z
      .array(z.object({ title: z.string().trim().min(1).max(60), body: z.string().trim().max(160) }))
      .max(6)
      .default([]),
  }),
  faq: z.object({
    title: z.string().trim().min(2).max(60),
    items: z
      .array(z.object({ q: z.string().trim().min(3).max(120), a: z.string().trim().min(1).max(500) }))
      .max(12),
  }),
  footer: z.object({
    blurb: z.string().trim().max(200),
    whatsapp: z.string().trim().max(30),
    instagram: z.string().trim().max(200),
    facebook: z.string().trim().max(200),
    zone: z.string().trim().max(160).default(""),
    hours: z.string().trim().max(120).default(""),
    email: z.string().trim().max(120).default(""),
  }),
  legal_privacidad: legalSchema,
  legal_terminos: legalSchema,
  legal_envios: legalSchema,
} as const;

/** Secciones que no forman parte de la home: páginas legales en /legal/*. */
export const legalSections = ["legal_privacidad", "legal_terminos", "legal_envios"] as const;
export type LegalSection = (typeof legalSections)[number];
export const legalSlugs: Record<string, LegalSection> = {
  privacidad: "legal_privacidad",
  terminos: "legal_terminos",
  "envios-y-devoluciones": "legal_envios",
};

export type ContentSection = keyof typeof contentSchemas;
export type ContentBlocks = { [K in ContentSection]: z.infer<(typeof contentSchemas)[K]> };

export const contentSectionLabels: Record<ContentSection, string> = {
  announcement: "Anuncio superior",
  hero: "Hero personalizador",
  season: "Temporada activa",
  featured: "Lo más pedido",
  how: "Cómo funciona",
  workshop: "Del taller",
  special_orders: "Pedidos especiales",
  faq: "Preguntas frecuentes",
  footer: "Pie de página",
  legal_privacidad: "Aviso de privacidad",
  legal_terminos: "Términos y condiciones",
  legal_envios: "Envíos y devoluciones",
};

export const licenseLabels = {
  own: "Propia",
  cc0: "CC0",
  cc_by: "CC BY",
  commercial_purchased: "Comercial comprada",
  nc: "No comercial",
  unknown: "Desconocida",
} as const;

export function formatPesos(cents: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
