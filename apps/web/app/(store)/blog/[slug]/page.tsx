import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductImage } from "@/components/store/product-card";
import { SimpleText } from "@/components/store/simple-text";
import { shopName } from "@/lib/store/brand";
import { getPublishedBlog, getPublishedPost } from "@/lib/store/blog";

const published = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeZone: "America/Mexico_City",
});

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Nota no encontrada" };
  return {
    title: post.title,
    description: post.excerpt || undefined,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: post.coverUrl ? { images: [{ url: post.coverUrl, alt: post.title }] } : undefined,
  };
}

async function Article({ slug }: { slug: string }) {
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  const { posts } = await getPublishedBlog();
  const related = posts
    .filter((item) => item.categorySlug === post.categorySlug && item.slug !== post.slug)
    .slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt || undefined,
    datePublished: post.publishedAt ?? undefined,
    image: post.coverUrl ?? undefined,
    author: { "@type": "Organization", name: shopName },
  };

  return (
    <article className="mx-auto max-w-3xl px-5 py-10 md:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <nav aria-label="Ruta" className="text-sm text-pizarra">
        <Link href="/blog">Blog</Link>
        {" / "}
        <Link href={`/blog?seccion=${post.categorySlug}`}>{post.categoryName}</Link>
      </nav>
      <h1 className="display mt-4 text-[clamp(2.2rem,5vw,3.75rem)]">{post.title}</h1>
      {post.publishedAt ? (
        <time dateTime={post.publishedAt} className="mt-4 block text-sm text-pizarra">
          {published.format(new Date(post.publishedAt))}
        </time>
      ) : null}
      {post.coverUrl ? (
        <div className="relative mt-8 aspect-[16/10] overflow-hidden rounded-panel bg-marino">
          <ProductImage
            url={post.coverUrl}
            alt=""
            sizes="(min-width: 768px) 768px, 100vw"
            priority
          />
        </div>
      ) : null}
      <div className="mt-8">
        <SimpleText source={post.body} />
      </div>
      {related.length > 0 ? (
        <section className="mt-14 border-t border-linea pt-8">
          <h2 className="display text-2xl">Más en {post.categoryName}</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {related.map((item) => (
              <li key={item.slug}>
                <Link href={`/blog/${item.slug}`} className="font-semibold hover:underline">
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

export default function BlogPostPage({ params }: PageProps<"/blog/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto min-h-[60vh] max-w-3xl px-5 py-12" />}>
      {params.then(({ slug }) => (
        <Article slug={slug} />
      ))}
    </Suspense>
  );
}
