import { draftMode } from "next/headers";
import Link from "next/link";

import { exitPreview } from "@/app/(store)/preview-actions";
import { Logo } from "@/components/brand/logo";
import { CartLink } from "@/components/store/cart-link";
import { StoreNav } from "@/components/store/store-nav";
import { adminFeatures } from "@/lib/admin/features";
import { shopTagline } from "@/lib/store/brand";
import { getActiveSeason, getCategories, getStoreContent } from "@/lib/store/data";

function HomeLink() {
  return (
    <Link href="/" className="inline-flex min-w-0 rounded-pill">
      <Logo className="text-base sm:text-xl" markClassName="h-9 sm:h-10" />
    </Link>
  );
}

export async function StoreHeader() {
  const content = await getStoreContent();
  const season = await getActiveSeason(content.blocks.season.collection_slug);
  const announcement = content.visible.announcement ? content.blocks.announcement.text : "";

  const links = [
    { href: "/catalogo", label: "Catálogo" },
    ...(season ? [{ href: `/temporada/${season.slug}`, label: season.name }] : []),
    ...(adminFeatures.blog ? [{ href: "/blog", label: "Blog" }] : []),
    { href: "/pedidos-especiales", label: "Pedidos especiales" },
  ];

  return (
    <>
      <a
        href="#contenido"
        className="sr-only z-50 rounded-pill bg-naranja px-4 py-2 text-marino focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>
      <div className="h-[var(--aviso-h)] bg-naranja text-[13px] text-marino sm:text-sm">
        <p className="mx-auto flex h-full max-w-7xl items-center justify-center gap-1.5 px-4">
          <span className="truncate">
            {announcement || "Impresión 3D bajo pedido, hecha en el taller."}
          </span>
          <Link
            href="/pedidos-especiales"
            className="hidden shrink-0 font-bold underline sm:inline"
          >
            Cotizar una pieza
          </Link>
        </p>
      </div>
      <StoreNav links={links} logo={<HomeLink />} cart={<CartLink />} />
    </>
  );
}

export function StoreHeaderFallback() {
  return (
    <>
      <div className="h-[var(--aviso-h)] bg-naranja" />
      <header className="store-nav sticky top-0 z-30 h-[var(--nav-h)] bg-marino text-crema">
        <div className="mx-auto flex h-full max-w-7xl items-center px-5">
          <HomeLink />
        </div>
      </header>
    </>
  );
}

/** Aviso del modo borrador: solo lo ve el equipo después de pulsar «Vista previa» en el admin. */
export async function DraftBanner() {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return null;
  return (
    <aside role="status" className="sticky bottom-0 z-40 border-t border-naranja bg-blanco">
      <form
        action={exitPreview}
        className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
      >
        <p>
          <strong>Vista previa del borrador.</strong> Solo tú ves estos cambios hasta que publiques
          cada sección.
        </p>
        <div className="flex gap-2">
          <Link
            href="/admin/contenido"
            prefetch={false}
            className="inline-flex h-10 items-center rounded-pill border border-marino px-4"
          >
            Volver al editor
          </Link>
          <button type="submit" className="h-10 rounded-pill bg-marino px-4 text-blanco">
            Salir de la vista previa
          </button>
        </div>
      </form>
    </aside>
  );
}

export async function StoreFooter() {
  const [content, categories] = await Promise.all([getStoreContent(), getCategories()]);
  const footer = content.blocks.footer;
  const contact = [
    footer.whatsapp
      ? {
          href: `https://wa.me/${footer.whatsapp.replace(/\D/g, "")}`,
          label: `WhatsApp ${footer.whatsapp}`,
        }
      : null,
    footer.email ? { href: `mailto:${footer.email}`, label: footer.email } : null,
    footer.instagram ? { href: footer.instagram, label: "Instagram" } : null,
    footer.facebook ? { href: footer.facebook, label: "Facebook" } : null,
  ].filter((item): item is { href: string; label: string } => item !== null);

  const linkClass = "text-crema-2 hover:text-crema hover:underline";

  return (
    <footer className="border-t border-marino-3 bg-marino text-crema">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-10 pt-16 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="inline-flex rounded-pill">
            <Logo className="gap-3 text-2xl" markClassName="h-14" />
          </Link>
          <p className="mt-4 font-semibold text-crema">{shopTagline}</p>
          {footer.blurb ? <p className="mt-2 max-w-[38ch] text-crema-2">{footer.blurb}</p> : null}
          {footer.zone ? (
            <p className="mt-3 max-w-[38ch] text-sm text-crema-2">{footer.zone}</p>
          ) : null}
          {footer.hours ? <p className="mt-2 text-sm text-crema-2">{footer.hours}</p> : null}
        </div>
        <nav aria-label="Catálogo" className="flex flex-col gap-2.5">
          <p className="font-semibold">Catálogo</p>
          <Link href="/catalogo" className={linkClass}>
            Todo el catálogo
          </Link>
          {categories.map((category) => (
            <Link key={category.id} href={`/catalogo/${category.slug}`} className={linkClass}>
              {category.name}
            </Link>
          ))}
        </nav>
        <nav aria-label="Taller" className="flex flex-col gap-2.5">
          <p className="font-semibold">Taller</p>
          <Link href="/pedidos-especiales" className={linkClass}>
            Pedidos especiales
          </Link>
          {adminFeatures.blog ? (
            <Link href="/blog" className={linkClass}>
              Blog
            </Link>
          ) : null}
          <Link href="/#taller" className={linkClass}>
            Cómo imprimimos
          </Link>
          <Link href="/cuenta" className={linkClass}>
            Mi cuenta
          </Link>
          <Link href="/admin" className={linkClass}>
            Panel del taller
          </Link>
        </nav>
        <div className="flex flex-col gap-2.5">
          <p className="font-semibold">Contacto y políticas</p>
          {contact.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className={linkClass}
              rel="noopener noreferrer"
              target="_blank"
            >
              {item.label}
            </a>
          ))}
          <Link href="/legal/envios-y-devoluciones" className={linkClass}>
            Envíos y devoluciones
          </Link>
          <Link href="/legal/terminos" className={linkClass}>
            Términos y condiciones
          </Link>
          <Link href="/legal/privacidad" className={linkClass}>
            Aviso de privacidad
          </Link>
        </div>
      </div>
      <div className="border-t border-marino-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-crema-2">
          <p>Impresión 3D bajo pedido, hecha en México.</p>
          <p>Pagos con tarjeta, OXXO o SPEI.</p>
        </div>
      </div>
    </footer>
  );
}
