"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";

export type NavLink = { href: string; label: string };

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

function isScrolled() {
  return window.scrollY > 8;
}

/**
 * Barra de navegación de la tienda. Se queda fija arriba al bajar.
 * Sobre el hero de la portada es transparente hasta que la página se mueve o se abre el menú
 * (regla `.store-nav` en globals.css); en las demás páginas siempre es marino.
 */
export function StoreNav({
  links,
  logo,
  cart,
}: {
  links: NavLink[];
  logo: React.ReactNode;
  cart: React.ReactNode;
}) {
  const scrolled = useSyncExternalStore(subscribeScroll, isScrolled, () => false);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menuLinks = [...links, { href: "/cuenta", label: "Cuenta" }];

  return (
    <header
      data-solid={scrolled || open ? "" : undefined}
      onClick={(event) => {
        // Cualquier enlace de la barra navega: el menú móvil se cierra.
        if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
      className="store-nav sticky top-0 z-30 h-[var(--nav-h)] text-crema [--focus:var(--color-naranja-vivo)]"
    >
      <div
        aria-hidden
        className="store-nav-surface absolute inset-0 -z-10 border-b border-marino-3 bg-marino/92 backdrop-blur"
      />
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-5 sm:gap-6">
        {logo}
        <nav aria-label="Principal" className="hidden items-center gap-8 md:flex">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="text-crema-2 hover:text-crema">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1 text-sm sm:text-base">
          <span className="rounded-pill border border-white/15 px-3.5 py-2 hover:border-crema-2">
            {cart}
          </span>
          <Link
            href="/cuenta"
            className="hidden rounded-pill px-3 py-2 text-crema-2 hover:text-crema md:inline-flex"
          >
            Cuenta
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Cerrar el menú" : "Abrir el menú"}
            onClick={() => setOpen((value) => !value)}
            className="-mr-2 grid size-11 place-items-center rounded-pill md:hidden"
          >
            {open ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
          </button>
        </div>
      </div>
      {open ? (
        <nav
          id={menuId}
          aria-label="Principal móvil"
          className="absolute inset-x-0 top-full border-b border-marino-3 bg-marino px-5 pb-3 md:hidden"
        >
          <ul className="divide-y divide-marino-3">
            {menuLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="flex h-14 items-center text-lg font-bold">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
