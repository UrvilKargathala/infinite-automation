// Sets one user's password from the terminal, for a new database or when nobody can sign in.
// Run: node --env-file=.env.local db/set-password.mjs <email>
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { neon } from "@neondatabase/serverless";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: node --env-file=.env.local db/set-password.mjs <email>");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const [user] = await sql`SELECT id, full_name FROM users WHERE lower(email) = ${email}`;
if (!user) {
  console.error("No user with that email.");
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question(`New password for ${user.full_name} (shown as you type): `);
rl.close();

// Same rules as lib/utils/passwordRules.ts and same format as lib/password.ts.
if (password.length < 8 || ![/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].every((r) => r.test(password))) {
  console.error("Use at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character.");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = `scrypt:${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
await sql`UPDATE users SET password_hash = ${hash} WHERE id = ${user.id}`;
console.log(`✓ Password set for ${user.full_name}`);
