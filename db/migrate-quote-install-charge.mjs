import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

// Installation and configuration charge on a quote, added after tax. Existing quotes get 0, so their totals don't change.
// Only adds a column, so it is safe to run before the code that uses it is deployed (and must be: every quote read needs it).
await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS install_charge NUMERIC NOT NULL DEFAULT 0 CHECK (install_charge >= 0)`;
console.log("✓ quotes.install_charge ready");
