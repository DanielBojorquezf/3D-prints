"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Pestañas de una sección del panel (inventario, configuración). */
export function SubNav({
  items,
  label,
}: {
  items: { href: string; title: string }[];
  label: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="mb-6 flex max-w-full overflow-x-auto">
      <ul className="flex gap-1 rounded-lg bg-muted p-1">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-7 items-center rounded-md px-3 text-sm whitespace-nowrap -outline-offset-2 transition-colors",
                  active
                    ? "bg-card font-medium shadow-[0_1px_2px_rgb(27_26_25/0.1)]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
