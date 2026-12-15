import * as React from "react";
import { ActivitiesWorkspaceClient } from "@/features/crm/activities/components/ActivitiesWorkspaceClient";

export default function ActivitiesPage() {
  return (
    <React.Suspense fallback={null}>
      <ActivitiesWorkspaceClient />
    </React.Suspense>
  );
}
