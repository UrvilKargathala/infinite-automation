# CRM Tasks: design (approved 29 Dec 2026)

**Goal:** any user can give a task to another user. The assigned person says when it is done, and whoever gave it checks the work and finalises it or sends it back, so nothing is closed unchecked.

## Approaches
1. **Tasks tab with an optional link to a CRM record (chosen).** Covers all work, and each person has one list.
2. Tasks only inside CRM records. Smaller, but office work has no place and people must open each record.
3. Reuse the hidden Tickets module. It is built for customer support and has no checking step.

## Flow
| Step | Who | Status after | Told |
|---|---|---|---|
| Give | any user | To do | assigned person |
| Mark as done (note required) | assigned person | Waiting for check | giver, or the admins if the giver has left |
| Finalise | giver | Done | assigned person |
| Send back (reason required) | giver | To do, tagged "Sent back" | assigned person |
| Cancel (reason required) | giver | Cancelled | assigned person |
| Reopen (reason required) | giver | To do | assigned person |

Reopen was added while building: without it, finalising by mistake could not be undone.

## Rules
- The giver and the assigned person see a task. Admins see all.
- The giver edits, reassigns, finalises, sends back, cancels and reopens. An admin can step in, but not on work assigned to themself while the giver is still active: nobody checks their own work.
- A task given to yourself closes without a check.
- Reassigning puts the task back to To do.
- Deleting a user leaves their open tasks unassigned and tells the givers.
- Every step is one row in `task_events` (the History) and one audit entry (module CRM, entity `task`).

## Build
- Tables `tasks` and `task_events` (`db/migrate-tasks.mjs`). It only adds tables, and must run on a database **before** this code does.
- `lib/utils/tasks.ts`: who may do what, due dates and validation, used by both the page and the API.
- `lib/taskSteps.ts`: what each step changes and who is told. `lib/tasksDb.ts`: reading and locking.
- `/api/tasks`, `/api/tasks/[id]`, `/api/tasks/[id]/events`. Steps run inside `withTransaction()` with the row locked, so two people can't do the same step twice. Edits send `base`.
- `components/tasks/*`, the page `/tasks`, `components/projects/ProjectTasks.tsx` inside the CRM record's Details.
- Bell, sidebar count, global search and Excel export.

## Not in the first version
File uploads, chat inside tasks, repeating tasks, email or WhatsApp alerts.
