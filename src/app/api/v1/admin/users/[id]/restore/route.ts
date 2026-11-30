import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import {
  MOBILE_WORKER_ROLES,
  requireRole,
  RoleCode,
  WEB_ADMIN_ROLES,
} from "@/lib/auth";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, WEB_ADMIN_ROLES);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const db = await ensureDb();

  const target = await db.execute({
    sql: `SELECT id, employee_code, role_code, deleted_at FROM users WHERE id = ? LIMIT 1`,
    args: [id],
  });

  const row = target.rows[0];
  if (!row || !row.deleted_at) {
    return NextResponse.json(
      { error: "Akun terhapus tidak ditemukan." },
      { status: 404 }
    );
  }

  const targetRole = String(row.role_code) as RoleCode;
  if (
    auth.user.role_code === "web_admin" &&
    !MOBILE_WORKER_ROLES.includes(targetRole)
  ) {
    return NextResponse.json(
      { error: "Admin Web hanya dapat memulihkan akun lapangan." },
      { status: 403 }
    );
  }

  await db.execute({
    sql: `UPDATE users SET is_active = 1, deleted_at = NULL WHERE id = ?`,
    args: [id],
  });

  return NextResponse.json({
    ok: true,
    message: `Akun ${String(row.employee_code)} berhasil dipulihkan.`,
  });
}
