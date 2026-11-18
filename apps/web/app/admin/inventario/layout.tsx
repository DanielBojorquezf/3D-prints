import { SubNav } from "@/components/admin/ops/sub-nav";

const items = [
  { href: "/admin/inventario", title: "Resumen y AMS" },
  { href: "/admin/inventario/productos", title: "Producto terminado" },
  { href: "/admin/inventario/filamentos", title: "Filamentos" },
  { href: "/admin/inventario/carretes", title: "Carretes" },
  { href: "/admin/inventario/movimientos", title: "Movimientos" },
];

export default function InventoryLayout({ children }: LayoutProps<"/admin/inventario">) {
  return (
    <>
      <SubNav items={items} label="Secciones del inventario" />
      {children}
    </>
  );
}
