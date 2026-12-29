import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../..");
const readSrc = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("1. Canonical Tasks & Activities RBAC permissions and legacy aliases exist in permissions.ts & usePermissions.ts", () => {
  const perms = readSrc("src/lib/permissions/permissions.ts");
  const hook = readSrc("src/hooks/usePermissions.ts");
  for (const key of [
    '"tasks.view"',
    '"tasks.create"',
    '"tasks.edit"',
    '"tasks.delete"',
    '"tasks.assign"',
    '"tasks.export"',
    '"tasks.manage"',
    '"activities.view"',
    '"activities.create"',
    '"activities.edit"',
    '"activities.delete"',
    '"activities.export"',
    '"TASK_READ"',
  ]) {
    assert.ok(perms.includes(key), `Missing permission key ${key}`);
  }
  assert.ok(hook.includes("canDelete: hasPermission(PERMISSIONS.TASKS_DELETE)"));
  assert.ok(hook.includes("canExport: hasPermission(PERMISSIONS.TASKS_EXPORT)"));
  assert.ok(hook.includes("canManage: hasPermission(PERMISSIONS.TASKS_MANAGE)"));
  assert.ok(hook.includes("canExport: hasPermission(PERMISSIONS.ACTIVITIES_EXPORT)"));
});

test("2. Tasks DTO & types match canonical backend contracts including DEFERRED and required assignedTo + dueDate", () => {
  const types = readSrc("src/features/crm/tasks/types.ts");
  for (const st of ['"PENDING"', '"IN_PROGRESS"', '"COMPLETED"', '"CANCELLED"', '"DEFERRED"']) {
    assert.ok(types.includes(st), `Missing task status ${st}`);
  }
  assert.ok(types.includes("assignedTo: string;"));
  assert.ok(types.includes("dueDate: string;"));
});

test("3. Activities DTO & components enforce canonical { entityType, entityId, type, subject } contract (no legacy entityName/STATUS_CHANGE)", () => {
  const types = readSrc("src/features/crm/activities/types.ts");
  const modal = readSrc("src/features/crm/activities/components/LogEnterpriseActivityModal.tsx");
  const workspace = readSrc("src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx");

  assert.ok(types.includes("entityType: ActivityEntityType;"));
  assert.ok(types.includes("entityId: string;"));
  assert.ok(types.includes("subject: string;"));
  assert.ok(!modal.includes("STATUS_CHANGE"));
  assert.ok(!modal.includes("TASK_COMPLETED"));
  assert.ok(!workspace.includes("entityName"));
});

test("4. TasksWorkspaceClient supports List, Kanban, Calendar, Productivity, Assign/BulkAssign, Cancel/Reopen reasons, Snooze, Export", () => {
  const client = readSrc("src/features/crm/tasks/components/TasksWorkspaceClient.tsx");
  const drawer = readSrc("src/features/crm/tasks/components/TaskDetailDrawer.tsx");
  for (const snippet of [
    "KANBAN",
    "CALENDAR",
    "PRODUCTIVITY",
    "bulkAssignTasks",
    "cancelTask",
    "snoozeTask",
    "exportTasksCsv",
    "workflowRules",
    "taskPerms.canAssign",
    "taskPerms.canDelete",
  ]) {
    assert.ok(client.includes(snippet), `Missing feature ${snippet} in TasksWorkspaceClient`);
  }
  assert.ok(drawer.includes("addTaskChecklistItem"));
  assert.ok(drawer.includes("addTaskComment"));
});

test("5. ActivitiesWorkspaceClient supports Calls, Meetings conflict detection, Follow-ups, Calendar, Unified Timeline & Outcome spawning", () => {
  const client = readSrc("src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx");
  const modal = readSrc("src/features/crm/activities/components/LogEnterpriseActivityModal.tsx");
  const outcomeModal = readSrc("src/features/crm/activities/components/RecordOutcomeModal.tsx");

  assert.ok(client.includes("getUnifiedEntityTimeline"));
  assert.ok(client.includes("getActivitiesCalendar"));
  assert.ok(client.includes("getPendingFollowUps"));
  assert.ok(client.includes("exportActivitiesCsv"));
  assert.ok(modal.includes("checkMeetingConflicts"));
  assert.ok(outcomeModal.includes("spawnFollowUpTask"));
});

test("6. NotificationsBell is mounted in AppHeader and enforces HR isolation", () => {
  const header = readSrc("src/components/layout/AppHeader.tsx");
  const bell = readSrc("src/components/layout/NotificationsBell.tsx");
  assert.ok(header.includes("NotificationsBell"));
  assert.ok(bell.includes("isCrmWorkspaceActive({") && bell.includes("taskPerms.canView"));
});

test("7. No explicit any types appear in new Module 5.8 CRM Tasks & Activities files", () => {
  const files = [
    "src/features/crm/tasks/types.ts",
    "src/features/crm/tasks/tasksService.ts",
    "src/features/crm/activities/types.ts",
    "src/features/crm/activities/activitiesService.ts",
    "src/features/crm/tasks/components/TaskFormModal.tsx",
    "src/features/crm/tasks/components/TaskDetailDrawer.tsx",
    "src/features/crm/tasks/components/TasksWorkspaceClient.tsx",
    "src/features/crm/activities/components/LogEnterpriseActivityModal.tsx",
    "src/features/crm/activities/components/RecordOutcomeModal.tsx",
    "src/features/crm/activities/components/ActivitiesWorkspaceClient.tsx",
    "src/components/layout/NotificationsBell.tsx",
  ];
  for (const rel of files) {
    const content = readSrc(rel);
    assert.ok(!/:\s*any\b|<any>|as\s+any\b/.test(content), `Disallowed 'any' found in ${rel}`);
  }
});
