import { z } from "zod";

const slug = z
  .string()
  .trim()
  .min(1, "Escribe el slug.")
  .max(80, "El slug puede tener hasta 80 caracteres.")
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "El slug usa minúsculas, números y guiones. Ejemplo: como-elegir-pla.",
  );

/** Slug a partir del título: minúsculas, sin acentos y con guiones. */
export function blogSlugFromTitle(title: string) {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export const blogCategorySchema = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  name: z.string().trim().min(2, "Escribe el nombre de la sección.").max(60),
  slug,
  description: z.string().trim().max(300, "La descripción puede tener hasta 300 caracteres."),
  sort: z.coerce.number().int().min(0).max(100),
  isVisible: z.boolean(),
  archive: z.boolean(),
});

export const blogPostStatuses = ["draft", "published"] as const;

export const blogPostSchema = z
  .object({
    id: z.union([z.literal(""), z.string().uuid()]),
    categoryId: z.string().uuid("Elige una sección."),
    title: z.string().trim().min(2, "Escribe el título de la nota.").max(140),
    slug,
    excerpt: z.string().trim().max(300, "El resumen puede tener hasta 300 caracteres."),
    body: z.string().max(20000, "El texto puede tener hasta 20 000 caracteres."),
    status: z.enum(blogPostStatuses),
    archive: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.status === "published" && value.body.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body"],
        message: "Escribe el texto antes de publicar la nota.",
      });
    }
  });

export type BlogCategoryInput = z.infer<typeof blogCategorySchema>;
export type BlogPostInput = z.infer<typeof blogPostSchema>;
