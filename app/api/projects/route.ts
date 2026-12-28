import { notifyAssignee } from "@/lib/api/notifications";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { ensureArchitect } from "@/lib/architectsDb";
import { getCurrentAppUser } from "@/lib/currentAppUser";
import { isValidProjectStage } from "@/lib/pipelineDb";
import { logAction } from "@/lib/api/audit";
import { toProject } from "@/lib/inventoryDb";
import type { Project } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await sql`
    SELECT id, customer_id, customer_name, site_address, assigned, architect, quote_id, notes, stage,
           created_at::text, last_stage_change::text, confirmed_at::text
    FROM projects ORDER BY id
  `;
  return NextResponse.json(rows.map(toProject));
}

export async function POST(req: Request) {
  const body = (await req.json()) as Omit<Project, "id" | "quoteId" | "notes" | "createdAt" | "lastStageChange" | "confirmedAt">;
  if (!body.customerId) return NextResponse.json({ error: "Customer is required" }, { status: 400 });
  const [me, validStage] = await Promise.all([getCurrentAppUser(), isValidProjectStage(body.stage)]);
  if (!validStage) return NextResponse.json({ error: `Unknown stage "${body.stage}"` }, { status: 400 });
  const rows = await sql`
    WITH p AS (
    INSERT INTO projects (customer_id, customer_name, site_address, assigned, architect, stage)
    VALUES (${body.customerId}, ${body.customerName}, ${body.siteAddress}, ${body.assigned}, ${body.architect}, ${body.stage})
    RETURNING id, customer_id, customer_name, site_address, assigned, architect, quote_id, notes, stage,
              created_at::text, last_stage_change::text, confirmed_at::text
    ), event AS (INSERT INTO project_stage_events (project_id, stage) SELECT id, stage FROM p)
    SELECT * FROM p
  `;
  const created = toProject(rows[0]);
  const after: Promise<void>[] = [ensureArchitect(created.architect, `CRM record ${created.customerName}`)];

  if (me) {
    after.push(logAction({
      module: "Projects",
      action: "create",
      entityType: "project",
      entityId: created.id,
      entityName: created.customerName,
      summary: `Created project ${created.customerName} at ${created.siteAddress} in ${created.stage} stage`,
      changes: { after: { customerName: created.customerName, siteAddress: created.siteAddress, assigned: created.assigned, architect: created.architect, stage: created.stage } },
      actor: me,
    }));
    after.push(notifyAssignee(created.assigned, me.id, `${me.fullName} assigned you a new CRM record: ${created.customerName}`, "#F59E0B", `/crm?open=${created.id}`));
  }
  await Promise.all(after);

  return NextResponse.json(created, { status: 201 });
}
