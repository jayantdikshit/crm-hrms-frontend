import * as React from "react";
import { TasksWorkspaceClient } from "@/features/crm/tasks/components/TasksWorkspaceClient";

export default function TasksPage() {
  return (
    <React.Suspense fallback={null}>
      <TasksWorkspaceClient />
    </React.Suspense>
  );
}
