"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { roleLabels, type UserRole } from "@impresiones/shared";
import {
  BarChart3,
  Boxes,
  Calculator,
  CalendarRange,
  ClipboardList,
  ExternalLink,
  FileText,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  Newspaper,
  Package,
  Settings,
  Shapes,
  Share2,
  Users,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { signOut } from "@/app/(auth)/actions";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { Separator } from "@/components/admin/ui/separator";
import { TooltipProvider } from "@/components/admin/ui/tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/admin/ui/sidebar";
import { adminFeatures, type AdminFeature } from "@/lib/admin/features";
import { shopName } from "@/lib/store/brand";

type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  /** Si la sección está apagada en `lib/admin/features.ts`, el enlace no se muestra. */
  feature?: AdminFeature;
};

const all: readonly UserRole[] = ["owner", "admin", "lab", "ventas"];
const catalog: readonly UserRole[] = ["owner", "admin", "ventas"];
const lab: readonly UserRole[] = ["owner", "admin", "lab"];
const managers: readonly UserRole[] = ["owner", "admin"];

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Inicio",
    items: [{ title: "Panel", href: "/admin", icon: LayoutDashboard, roles: all }],
  },
  {
    label: "Ventas",
    items: [
      { title: "Pedidos", href: "/admin/pedidos", icon: ClipboardList, roles: all },
      { title: "Solicitudes", href: "/admin/solicitudes", icon: Inbox, roles: all },
      { title: "Cola de impresión", href: "/admin/cola", icon: Layers, roles: all },
    ],
  },
  {
    label: "Taller",
    items: [
      { title: "Calculadora", href: "/admin/calculadora", icon: Calculator, roles: all },
      { title: "Inventario", href: "/admin/inventario", icon: Boxes, roles: all },
      { title: "Biblioteca 3D", href: "/admin/lab", icon: Shapes, roles: lab, feature: "lab" },
    ],
  },
  {
    label: "Tienda",
    items: [
      { title: "Productos", href: "/admin/productos", icon: Package, roles: catalog },
      { title: "Temporadas", href: "/admin/colecciones", icon: CalendarRange, roles: catalog },
      { title: "Contenido", href: "/admin/contenido", icon: FileText, roles: catalog },
      { title: "Blog", href: "/admin/blog", icon: Newspaper, roles: catalog, feature: "blog" },
      { title: "Exportar", href: "/admin/exportar", icon: Share2, roles: catalog },
      { title: "Time-lapses", href: "/admin/timelapses", icon: Video, roles: all },
    ],
  },
  {
    label: "Negocio",
    items: [
      { title: "Reportes", href: "/admin/reportes", icon: BarChart3, roles: catalog },
      { title: "Usuarios", href: "/admin/usuarios", icon: Users, roles: managers },
      { title: "Configuración", href: "/admin/configuracion", icon: Settings, roles: managers },
    ],
  },
];

function isActive(pathname: string, href: string) {
  return href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string) {
  const letters = name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

/** Enlace del menú: en el teléfono cierra el panel lateral al navegar. */
function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          onClick={() => setOpenMobile(false)}
        >
          <item.icon />
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AdminShell({
  children,
  user,
}: {
  children: ReactNode;
  user: { name: string; email: string; role: UserRole };
}) {
  const pathname = usePathname();
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.roles.includes(user.role) &&
          (item.feature === undefined || adminFeatures[item.feature]),
      ),
    }))
    .filter((group) => group.items.length > 0);
  const current = visibleGroups
    .flatMap((group) => group.items)
    .find((item) => isActive(pathname, item.href));

  return (
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar variant="inset" collapsible="icon">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg" asChild tooltip={shopName}>
                  <Link href="/admin">
                    <span className="flex size-8 shrink-0 items-center justify-center">
                      <LogoMark className="h-8" />
                    </span>
                    <span className="grid leading-tight">
                      <Wordmark className="truncate text-[15px]" />
                      <span className="truncate text-xs text-sidebar-foreground/65">
                        Panel del taller
                      </span>
                    </span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          <SidebarContent>
            <nav aria-label="Secciones del panel">
              {visibleGroups.map((group) => (
                <SidebarGroup key={group.label}>
                  <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                  <SidebarMenu>
                    {group.items.map((item) => (
                      <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
                    ))}
                  </SidebarMenu>
                </SidebarGroup>
              ))}
            </nav>
          </SidebarContent>
          <SidebarFooter>
            <SidebarMenu>
              <SidebarMenuItem>
                <div className="flex items-center gap-2 rounded-md p-2 group-data-[collapsible=icon]:p-0">
                  <span
                    aria-hidden
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-xs font-bold text-sidebar-primary-foreground"
                  >
                    {initials(user.name)}
                  </span>
                  <span className="grid min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
                    <span className="truncate text-sm font-medium">{user.name}</span>
                    <span className="truncate text-xs text-sidebar-foreground/65">
                      {roleLabels[user.role]} · {user.email}
                    </span>
                  </span>
                </div>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <form action={signOut}>
                  <SidebarMenuButton type="submit" tooltip="Cerrar sesión">
                    <LogOut />
                    <span>Cerrar sesión</span>
                  </SidebarMenuButton>
                </form>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 rounded-t-xl border-b bg-background/90 px-4 backdrop-blur md:px-6">
            <SidebarTrigger className="-ml-1.5" />
            <Separator orientation="vertical" className="mr-1 h-4" />
            <p className="truncate text-sm font-medium">{current?.title ?? "Panel"}</p>
            <Link
              href="/"
              className="ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Ver la tienda
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          </header>
          <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col p-4 md:p-6 lg:p-8">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
