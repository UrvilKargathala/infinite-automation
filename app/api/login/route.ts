import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { signSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { logAction } from "@/lib/api/audit";
import { checkPassword, LOCKED_MESSAGE } from "@/lib/loginLimit";
import type { Role } from "@/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { email, password } = (await req.json()) as { email?: string; password?: string };
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
  }
  const rows = await sql`SELECT * FROM users WHERE lower(email) = ${email.toLowerCase().trim()}`;
  const user = rows[0];
  // A user with no password set can't sign in until an admin sets one in User Management.
  const result = user
    ? await checkPassword({ id: user.id as number, fullName: user.full_name as string, role: user.role as Role, passwordHash: (user.password_hash as string) ?? null }, password)
    : "wrong";
  if (result === "locked") return NextResponse.json({ error: LOCKED_MESSAGE }, { status: 429 });
  if (result === "wrong") return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  if (user.status !== "Active") {
    return NextResponse.json({ error: "This account is inactive. Ask a Super Admin to reactivate it." }, { status: 403 });
  }

  const role = user.role as Role;
  const token = await signSession(user.id as number, role);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });

  await logAction({
    module: "Auth",
    action: "login",
    entityType: "session",
    entityName: user.full_name as string,
    summary: `User ${user.full_name} logged in`,
    metadata: { method: "email_password" },
    actor: { id: user.id as number, fullName: user.full_name as string, role },
  });

  return res;
}
