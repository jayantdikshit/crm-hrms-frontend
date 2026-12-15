import * as React from "react";
import { ProductsWorkspaceClient } from "@/features/crm/products/components/ProductsWorkspaceClient";

export default function ProductsPage() {
  return (
    <React.Suspense fallback={null}>
      <ProductsWorkspaceClient />
    </React.Suspense>
  );
}
