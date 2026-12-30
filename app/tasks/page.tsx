"use client";

import dynamic from "next/dynamic";

const TasksPageClient = dynamic(
  () => import("@/components/tasks/TasksPageClient").then((m) => m.TasksPageClient),
  { ssr: false }
);

export default function TasksPage() {
  return <TasksPageClient />;
}
