import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ProductImage } from "@/components/store/product-card";
import { getPublishedBlog, type BlogPostSummary } from "@/lib/store/blog";

export const metadata: Metadata = {
  title: "Blog",
  description: "Notas del taller: lo que imprimimos y los datos para pedirlo bien.",
  alternates: { canonical: "/blog" },
};

const published = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeZone: "America/Mexico_City",
});

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function PostCard({ post }: { post: BlogPostSummary }) {
  return (
    <li>
      <Link href={`/blog/${post.slug}`} className="group flex h-full flex-col gap-3">
        {post.coverUrl ? (
          <div className="relative aspect-[16/10] overflow-hidden rounded-panel bg-marino">
            <ProductImage
              url={post.coverUrl}
              alt=""
              sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
            />
          </div>
        ) : null}
        <p className="text-sm text-naranja-oscuro">{post.categoryName}</p>
        <h2 className="text-xl font-semibold group-hover:underline">{post.title}</h2>
        {post.excerpt ? <p className="text-pizarra">{post.excerpt}</p> : null}
        {post.publishedAt ? (
          <time dateTime={post.publishedAt} className="text-sm text-pizarra">
            {published.format(new Date(post.publishedAt))}
          </time>
        ) : null}
      </Link>
    </li>
  );
}

async function BlogIndex({ seccion }: { seccion?: string }) {
  const { categories, posts } = await getPublishedBlog();
  const active = categories.find((category) => category.slug === seccion) ?? null;
  const visible = active ? posts.filter((post) => post.categorySlug === active.slug) : posts;
  const chip = "rounded-pill px-4 py-2 text-sm";

  return (
    <>
      <nav aria-label="Secciones" className="mt-8 flex flex-wrap gap-2">
        <Link
          href="/blog"
          aria-current={active ? undefined : "true"}
          className={`${chip} ${active ? "bg-blanco hover:bg-linea" : "bg-marino text-blanco"}`}
        >
          Todas
        </Link>
        {categories.map((category) => {
          const selected = category.slug === active?.slug;
          return (
            <Link
              key={category.slug}
              href={`/blog?seccion=${category.slug}`}
              aria-current={selected ? "true" : undefined}
              className={`${chip} ${selected ? "bg-marino text-blanco" : "bg-blanco hover:bg-linea"}`}
            >
              {category.name}
            </Link>
          );
        })}
      </nav>
      {active?.description ? (
        <p className="mt-4 max-w-[52ch] text-pizarra">{active.description}</p>
      ) : null}
      {visible.length === 0 ? (
        <p className="mt-10 max-w-[48ch] text-pizarra">
          {active ? `Todavía no hay notas en ${active.name}.` : "Todavía no hay notas publicadas."}
        </p>
      ) : (
        <ul className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </ul>
      )}
    </>
  );
}

export default function BlogPage({ searchParams }: PageProps<"/blog">) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <h1 className="display text-[clamp(2.5rem,6vw,4.5rem)]">Blog</h1>
      <p className="mt-4 max-w-[48ch] text-lg text-pizarra">
        Notas del taller: lo que imprimimos y los datos para pedirlo bien.
      </p>
      <Suspense fallback={<div className="mt-10 h-40" />}>
        {searchParams.then((params) => (
          <BlogIndex seccion={first(params.seccion)} />
        ))}
      </Suspense>
    </div>
  );
}
