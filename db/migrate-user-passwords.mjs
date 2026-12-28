// Adds per-user passwords. Users without one can't sign in until one is set (User Management, or db/set-password.mjs).
// Run: node --env-file=.env.local db/migrate-user-passwords.mjs
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT`;
const [{ n }] = await sql`SELECT count(*)::int AS n FROM users WHERE password_hash IS NOT NULL`;
console.log(`✓ users.password_hash ready (${n} users have their own password)`);
