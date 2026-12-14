import { describe, expect, it } from "vitest";

import { blogCategorySchema, blogPostSchema, blogSlugFromTitle } from "./blog";

describe("blogSlugFromTitle", () => {
  it("pasa el título a un slug en minúsculas", () => {
    expect(blogSlugFromTitle("¿Cómo elegir el PLA?")).toBe("como-elegir-el-pla");
    expect(blogSlugFromTitle("Impresiones")).toBe("impresiones");
    expect(blogSlugFromTitle("¡Datos!")).toBe("datos");
  });
});

describe("blogPostSchema", () => {
  const base = {
    id: "",
    categoryId: "20000000-0000-4000-8000-0000000000d1",
    title: "Cómo elegir PLA",
    slug: "como-elegir-pla",
    excerpt: "Tres datos para no adivinar el material.",
    body: "El PLA se imprime fácil.",
    status: "draft" as const,
    archive: false,
  };

  it("acepta un borrador sin texto", () => {
    expect(blogPostSchema.safeParse({ ...base, body: "" }).success).toBe(true);
  });

  it("exige texto para publicar", () => {
    const parsed = blogPostSchema.safeParse({ ...base, body: "   ", status: "published" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0]?.message).toMatch(/texto/);
  });

  it("rechaza un slug con mayúsculas", () => {
    expect(blogPostSchema.safeParse({ ...base, slug: "Como-Elegir" }).success).toBe(false);
  });
});

describe("blogCategorySchema", () => {
  it("acepta Impresiones", () => {
    expect(
      blogCategorySchema.safeParse({
        id: "",
        name: "Impresiones",
        slug: "impresiones",
        description: "Piezas del taller.",
        sort: 20,
        isVisible: true,
        archive: false,
      }).success,
    ).toBe(true);
  });
});
