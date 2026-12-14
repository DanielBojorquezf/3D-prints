import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { imageUrl } from "@/lib/store/data";
import { createPublicClient } from "@/lib/supabase/public";

export const BLOG_TAG = "blog";

export type BlogCategory = {
  name: string;
  slug: string;
  description: string;
};

export type BlogPostSummary = {
  title: string;
  slug: string;
  excerpt: string;
  coverUrl: string | null;
  publishedAt: string | null;
  categoryName: string;
  categorySlug: string;
};

export type BlogPost = BlogPostSummary & { body: string };

type CategoryEmbed = {
  name: string;
  slug: string;
  is_visible?: boolean;
  archived_at?: string | null;
  description?: string;
};

function oneCategory(value: CategoryEmbed | CategoryEmbed[] | null): CategoryEmbed | null {
  const category = Array.isArray(value) ? (value[0] ?? null) : value;
  if (!category?.name || !category.slug) return null;
  if (category.is_visible === false || category.archived_at) return null;
  return category;
}

const empty = { categories: [] as BlogCategory[], posts: [] as BlogPostSummary[] };

/** Notas y secciones visibles. Durante el build, sin base, el blog queda vacío. */
export async function getPublishedBlog(): Promise<{
  categories: BlogCategory[];
  posts: BlogPostSummary[];
}> {
  "use cache";
  cacheTag(BLOG_TAG);

  const supabase = createPublicClient();
  const [categoriesResult, postsResult] = await Promise.all([
    supabase
      .from("blog_categories")
      .select("name, slug, description, is_visible, archived_at")
      .eq("is_visible", true)
      .is("archived_at", null)
      .order("sort", { ascending: false })
      .order("name"),
    supabase
      .from("blog_posts")
      .select(
        "title, slug, excerpt, cover_path, published_at, blog_categories ( name, slug, is_visible, archived_at )",
      )
      .eq("status", "published")
      .is("archived_at", null)
      .order("published_at", { ascending: false })
      .order("slug"),
  ]);
  const error = categoriesResult.error ?? postsResult.error;
  if (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      cacheLife("seconds");
      return empty;
    }
    throw new Error(`No se pudo leer el blog: ${error.message}`);
  }
  cacheLife("hours");

  const posts: BlogPostSummary[] = [];
  for (const row of postsResult.data ?? []) {
    const category = oneCategory(row.blog_categories);
    if (!category) continue;
    posts.push({
      title: row.title,
      slug: row.slug,
      excerpt: row.excerpt,
      coverUrl: row.cover_path ? imageUrl(row.cover_path) : null,
      publishedAt: row.published_at,
      categoryName: category.name,
      categorySlug: category.slug,
    });
  }

  return {
    categories: (categoriesResult.data ?? []).map((category) => ({
      name: category.name,
      slug: category.slug,
      description: category.description,
    })),
    posts,
  };
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  "use cache";
  cacheTag(BLOG_TAG);

  const { data, error } = await createPublicClient()
    .from("blog_posts")
    .select(
      "title, slug, excerpt, body, cover_path, published_at, blog_categories ( name, slug, is_visible, archived_at )",
    )
    .eq("slug", slug)
    .eq("status", "published")
    .is("archived_at", null)
    .maybeSingle();
  if (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      cacheLife("seconds");
      return null;
    }
    throw new Error(`No se pudo leer la nota: ${error.message}`);
  }
  cacheLife("hours");
  if (!data) return null;
  const category = oneCategory(data.blog_categories);
  if (!category) return null;
  return {
    title: data.title,
    slug: data.slug,
    excerpt: data.excerpt,
    body: data.body,
    coverUrl: data.cover_path ? imageUrl(data.cover_path) : null,
    publishedAt: data.published_at,
    categoryName: category.name,
    categorySlug: category.slug,
  };
}
