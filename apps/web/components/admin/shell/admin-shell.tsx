"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { roleLabels, type UserRole } from "@impresiones/shared";
import {
  BarChart3,
  Boxes,
  CalendarRange,
  ClipboardList,
  FileText,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  Shapes,
  Share2,
  Store,
  Users,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { signOut } from "@/app/(auth)/actions";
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
} from "@/components/admin/ui/sidebar";

type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
};

const all: readonly UserRole[] = ["owner", "admin", "lab", "ventas"];
const catalog: readonly UserRole[] = ["owner", "admin", "ventas"];
const lab: readonly UserRole[] = ["owner", "admin", "lab"];
const managers: readonly UserRole[] = ["owner", "admin"];

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Taller",
    items: [{ title: "Panel", href: "/admin", icon: LayoutDashboard, roles: all }],
  },
  {
    label: "Tienda",
    items: [
      { title: "Productos", href: "/admin/productos", icon: Package, roles: catalog },
      { title: "Temporadas", href: "/admin/colecciones", icon: CalendarRange, roles: catalog },
      { title: "Contenido", href: "/admin/contenido", icon: FileText, roles: catalog },
      { title: "Solicitudes", href: "/admin/solicitudes", icon: Inbox, roles: all },
      { title: "Exportar", href: "/admin/exportar", icon: Share2, roles: catalog },
    ],
  },
  {
    label: "Lab",
    items: [{ title: "Biblioteca", href: "/admin/lab", icon: Shapes, roles: lab }],
  },
  {
    label: "Operación",
    items: [
      { title: "Inventario", href: "/admin/inventario", icon: Boxes, roles: all },
      { title: "Pedidos", href: "/admin/pedidos", icon: ClipboardList, roles: all },
      { title: "Cola", href: "/admin/cola", icon: Layers, roles: all },
      { title: "Reportes", href: "/admin/reportes", icon: BarChart3, roles: catalog },
      { title: "Time-lapses", href: "/admin/timelapses", icon: Video, roles: all },
    ],
  },
  {
    label: "Equipo",
    items: [
      { title: "Usuarios", href: "/admin/usuarios", icon: Users, roles: managers },
      { title: "Configuración", href: "/admin/configuracion", icon: Settings, roles: managers },
    ],
  },
];

export function AdminShell({
  children,
  user,
}: {
  children: ReactNode;
  user: { name: string; email: string; role: UserRole };
}) {
  const pathname = usePathname();
  const visibleGroups = groups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.roles.includes(user.role)) }))
    .filter((group) => group.items.length > 0);

  return (
    <TooltipProvider>
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link href="/admin">
                  <span className="flex size-8 items-center justify-center rounded-md bg-cobalto text-sm font-semibold text-blanco">
                    Im
                  </span>
                  <span className="font-semibold">Impresiones</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          {visibleGroups.map((group) => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active =
                    item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild isActive={active}>
                        <Link href={item.href}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <Link href="/">
                  <Store />
                  <span>Ver la tienda</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <form action={signOut}>
                <SidebarMenuButton type="submit">
                  <LogOut />
                  <span>Salir</span>
                </SidebarMenuButton>
              </form>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-linea bg-blanco px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4" />
          <p className="text-sm text-acero">Panel del taller</p>
          <p className="ml-auto truncate text-sm">
            {user.name} <span className="text-acero">· {roleLabels[user.role]}</span>
          </p>
        </header>
        <div className="flex flex-1 flex-col p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
    </TooltipProvider>
  );
}
