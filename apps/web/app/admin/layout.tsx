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

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<p className="p-6 text-acero">Cargando el panel.</p>}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}
