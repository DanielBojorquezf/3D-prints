import { Suspense } from "react";

import { DraftBanner, StoreFooter, StoreHeader, StoreHeaderFallback } from "@/components/store/store-chrome";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="store flex min-h-screen flex-col bg-crema text-marino">
      <Suspense fallback={<StoreHeaderFallback />}>
        <StoreHeader />
      </Suspense>
      <main id="contenido" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <Suspense fallback={null}>
        <StoreFooter />
      </Suspense>
      <Suspense fallback={null}>
        <DraftBanner />
      </Suspense>
    </div>
  );
}
