import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(req, ["sys_custodian"]);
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

  await db.execute({
    sql: `UPDATE users SET is_active = 1, deleted_at = NULL WHERE id = ?`,
    args: [id],
  });

  return NextResponse.json({
    ok: true,
    message: `Akun ${String(row.employee_code)} berhasil dipulihkan.`,
  });
}
