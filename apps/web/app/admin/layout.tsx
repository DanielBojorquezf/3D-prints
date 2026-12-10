import { Suspense } from "react";

import { AdminShell } from "@/components/admin/shell/admin-shell";
import { requireRole, staffRoleList } from "@/lib/auth";

async function AdminFrame({ children }: { children: React.ReactNode }) {
  const user = await requireRole(staffRoleList);
  return (
    <AdminShell user={{ name: user.fullName || user.email, email: user.email, role: user.role ?? "cliente" }}>
      {children}
    </AdminShell>
  );
}

/** La clase `admin` activa la densidad, el foco y los bordes del panel (ver `html:has(.admin)` en globals.css). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="admin">
      <Suspense fallback={<p className="p-6 text-sidebar-foreground/70">Cargando el panel.</p>}>
        <AdminFrame>{children}</AdminFrame>
      </Suspense>
    </div>
  );
}
