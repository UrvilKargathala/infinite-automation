import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

// Architect directory: one row per architect / studio. Customers and CRM records still store the architect as a
// name (customers.architect, projects.architect); renaming an architect here renames it on those records too.
await sql`
  CREATE TABLE IF NOT EXISTS architects (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    firm TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS architects_name_lower ON architects (lower(name))`;

// Seed from the names already typed on customers and CRM records.
await sql`
  INSERT INTO architects (name)
  SELECT DISTINCT ON (lower(btrim(a))) btrim(a) FROM (
    SELECT architect AS a FROM customers UNION ALL SELECT architect FROM projects
  ) t
  WHERE btrim(coalesce(a, '')) <> ''
  ON CONFLICT DO NOTHING`;

const [{ n }] = await sql`SELECT count(*) AS n FROM architects`;
console.log(`✓ architects table ready (${n} architects)`);

// State, picked from the same State → City dropdowns as customers.
await sql`ALTER TABLE architects ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT ''`;
console.log("✓ architects.state ready");
