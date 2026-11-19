import { draftMode } from "next/headers";
import Link from "next/link";

import { exitPreview } from "@/app/(store)/preview-actions";
import { CartLink } from "@/components/store/cart-link";
import { shopName } from "@/lib/store/brand";
import { getActiveSeason, getCategories, getStoreContent } from "@/lib/store/data";

/** Logotipo: tres capas apiladas, como una pieza saliendo de la placa. */
export function LogoMark({ className = "h-6 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 24" className={className} aria-hidden>
      <rect x="2" y="18" width="24" height="5" rx="2.5" fill="currentColor" />
      <rect x="5" y="11" width="18" height="5" rx="2.5" fill="currentColor" />
      <rect x="8" y="4" width="12" height="5" rx="2.5" fill="#D9402F" />
    </svg>
  );
}

function Logo() {
  return (
    <Link href="/" className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-pill text-lg font-semibold [font-stretch:115%]">
      <LogoMark />
      {shopName}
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
    { href: "/pedidos-especiales", label: "Pedidos especiales" },
  ];

  return (
    <>
      <a
        href="#contenido"
        className="sr-only z-50 rounded-pill bg-cobalto px-4 py-2 text-blanco focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>
      <div className="bg-rojo text-center text-sm text-hueso">
        <p className="mx-auto max-w-7xl truncate px-5 py-2">
          {announcement || "Impresión 3D bajo pedido, hecha en el taller."}{" "}
          <Link href="/pedidos-especiales" className="font-semibold underline">
            Cotizar una pieza
          </Link>
        </p>
      </div>
      <header className="sticky top-0 z-30 border-b border-carbon-3 bg-carbon/92 text-hueso backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-4">
          <Logo />
          <nav aria-label="Principal" className="hidden items-center gap-7 md:flex">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="text-hueso-2 hover:text-hueso">
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <span className="rounded-pill border border-carbon-3 px-3 py-2 hover:border-hueso-2">
              <CartLink />
            </span>
            <Link href="/cuenta" className="rounded-pill px-3 py-2 text-hueso-2 hover:text-hueso">
              Cuenta
            </Link>
          </div>
        </div>
        <nav aria-label="Principal móvil" className="flex gap-2 overflow-x-auto border-t border-carbon-3 px-5 py-2 md:hidden">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="shrink-0 rounded-pill border border-carbon-3 px-4 py-1.5 text-sm text-hueso-2">
              {link.label}
            </Link>
          ))}
        </nav>
      </header>
    </>
  );
}

export function StoreHeaderFallback() {
  return (
    <header className="border-b border-carbon-3 bg-carbon text-hueso">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
        <Logo />
      </div>
    </header>
  );
}

/** Aviso del modo borrador: solo lo ve el equipo después de pulsar «Vista previa» en el admin. */
export async function DraftBanner() {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return null;
  return (
    <aside role="status" className="sticky bottom-0 z-40 border-t border-cobalto bg-blanco">
      <form action={exitPreview} className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
        <p>
          <strong>Vista previa del borrador.</strong> Solo tú ves estos cambios hasta que publiques cada sección.
        </p>
        <div className="flex gap-2">
          <Link href="/admin/contenido" prefetch={false} className="inline-flex h-10 items-center rounded-pill border border-grafito px-4">
            Volver al editor
          </Link>
          <button type="submit" className="h-10 rounded-pill bg-grafito px-4 text-blanco">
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
    footer.whatsapp ? { href: `https://wa.me/${footer.whatsapp.replace(/\D/g, "")}`, label: `WhatsApp ${footer.whatsapp}` } : null,
    footer.email ? { href: `mailto:${footer.email}`, label: footer.email } : null,
    footer.instagram ? { href: footer.instagram, label: "Instagram" } : null,
    footer.facebook ? { href: footer.facebook, label: "Facebook" } : null,
  ].filter((item): item is { href: string; label: string } => item !== null);

  const linkClass = "text-hueso-2 hover:text-hueso hover:underline";

  return (
    <footer className="border-t border-carbon-3 bg-carbon text-hueso">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-10 pt-16 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 rounded-pill text-xl font-semibold [font-stretch:115%]">
            <LogoMark className="h-7 w-8" />
            {shopName}
          </Link>
          {footer.blurb ? <p className="mt-4 max-w-[38ch] text-hueso-2">{footer.blurb}</p> : null}
          {footer.zone ? <p className="mt-3 max-w-[38ch] text-sm text-hueso-2">{footer.zone}</p> : null}
          {footer.hours ? <p className="mt-2 text-sm text-hueso-2">{footer.hours}</p> : null}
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
            <a key={item.label} href={item.href} className={linkClass} rel="noopener noreferrer" target="_blank">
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
      <div className="border-t border-carbon-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-hueso-2">
          <p>Impresión 3D bajo pedido, hecha en México.</p>
          <p>Pagos con tarjeta, OXXO o SPEI.</p>
        </div>
      </div>
    </footer>
  );
}
