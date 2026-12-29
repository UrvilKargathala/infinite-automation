import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

// CRM → Tasks: given by any user to another, To do → Waiting for check → Done (or sent back, or Cancelled).
// Only adds tables, so it is safe to run before the code that uses them is deployed (and must be: deleting a user reads them).
await sql`
  CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    number TEXT UNIQUE,
    title TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
    due_date DATE,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'To do' CHECK (status IN ('To do', 'Waiting for check', 'Done', 'Cancelled')),
    done_note TEXT NOT NULL DEFAULT '',
    send_back_reason TEXT NOT NULL DEFAULT '',
    cancel_reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    submitted_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ
  )
`;
await sql`CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(assigned_to, status)`;
await sql`CREATE INDEX IF NOT EXISTS idx_tasks_created_by ON tasks(created_by, status)`;
await sql`CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id)`;

// Every step of a task's life, shown as its history.
await sql`
  CREATE TABLE IF NOT EXISTS task_events (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('created', 'assigned', 'edited', 'submitted', 'finalised', 'sent_back', 'cancelled', 'reopened')),
    note TEXT NOT NULL DEFAULT '',
    user_name TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`;
await sql`CREATE INDEX IF NOT EXISTS idx_task_events_task ON task_events(task_id, created_at)`;

console.log("✓ tasks, task_events ready");
