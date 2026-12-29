import { withTransaction } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import type { Role } from "@/types";

/**
 * Wrong passwords are written to the audit log, which is also where they are counted, so admins can see them. After
 * MAX_TRIES in a row, sign-in for that account pauses for PAUSE_MINUTES. Signing in, or an admin setting a new
 * password, starts the count again.
 */
const MAX_TRIES = 5;
const PAUSE_MINUTES = 15;
const FAILED = { method: "email_password", failed: true };
/** Audit metadata on a password change; it ends a pause. */
export const PASSWORD_SET = { passwordSet: true };

export const LOCKED_MESSAGE = `Too many wrong passwords. Try again in ${PAUSE_MINUTES} minutes, or ask an admin to set a new password.`;

interface Account { id: number; fullName: string; role: Role; passwordHash: string | null }

/** Checks a password for an account. One try at a time per account, so sending many at once can't get past the limit. */
export async function checkPassword(user: Account, password: string): Promise<"ok" | "wrong" | "locked"> {
  return withTransaction(async (db) => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext('login'), $1)`, [user.id]);
    const [{ tries }] = (await db.query(
      `WITH failed AS (
         SELECT timestamp FROM audit_logs
          WHERE user_id = $1::int AND module = 'Auth' AND action = 'login' AND metadata @> $2::jsonb
            AND timestamp > clock_timestamp() - make_interval(mins => $3::int * 2)
            AND timestamp > COALESCE((
              SELECT MAX(timestamp) FROM audit_logs
               WHERE (user_id = $1::int AND module = 'Auth' AND action = 'login' AND NOT metadata @> $2::jsonb)
                  OR (entity_type = 'user' AND entity_id = $1::int::text AND metadata @> $4::jsonb)), '-infinity')
       ), last AS (SELECT MAX(timestamp) AS at FROM failed)
       SELECT COUNT(*)::int AS tries FROM failed, last
        WHERE last.at > clock_timestamp() - make_interval(mins => $3::int) AND failed.timestamp > last.at - make_interval(mins => $3::int)`,
      [user.id, JSON.stringify(FAILED), PAUSE_MINUTES, JSON.stringify(PASSWORD_SET)],
    )).rows;
    if (tries >= MAX_TRIES) return "locked";
    if (user.passwordHash && (await verifyPassword(password, user.passwordHash))) return "ok";

    const pausing = tries + 1 >= MAX_TRIES;
    await db.query(
      `INSERT INTO audit_logs (timestamp, user_id, user_name, user_role, module, action, entity_type, entity_name, summary, metadata)
       VALUES (clock_timestamp(), $1, $2, $3, 'Auth', 'login', 'session', $2, $4, $5)`,
      [user.id, user.fullName, user.role, `Wrong password for ${user.fullName}${pausing ? `, sign-in paused for ${PAUSE_MINUTES} minutes` : ""}`, JSON.stringify(FAILED)],
    );
    return pausing ? "locked" : "wrong";
  });
}
