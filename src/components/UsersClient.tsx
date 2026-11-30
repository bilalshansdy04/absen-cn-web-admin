"use client";

import Link from "next/link";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  UserPlus,
  KeyRound,
  Search,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  History,
  RotateCcw,
  X,
} from "lucide-react";

type RoleCode =
  | "sys_custodian"
  | "web_admin"
  | "fld_office"
  | "fld_coord"
  | "fld_member";

interface UserRow {
  id: string;
  employee_code: string;
  full_name: string;
  role_code: RoleCode;
  role_label: string;
  is_first_login: boolean;
  is_active: boolean;
  deleted_at?: string | null;
  created_by: string | null;
}

export function UsersClient({
  currentUserRole,
}: {
  currentUserRole: RoleCode;
}) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [showDeletedTab, setShowDeletedTab] = useState(false);
  const [loading, setLoading] = useState(true);

  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [roleCode, setRoleCode] = useState<RoleCode>("fld_member");
  const [nextCodes, setNextCodes] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<RoleCode>("fld_member");
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const editDialogRef = useRef<HTMLDialogElement | null>(null);

  const [deletingUser, setDeletingUser] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);

  const [actionLoadingText, setActionLoadingText] = useState<string | null>(
    null
  );

  useEffect(() => {
    const d = editDialogRef.current;
    if (!d) return;
    if (editingUser) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [editingUser]);

  useEffect(() => {
    const d = deleteDialogRef.current;
    if (!d) return;
    if (deletingUser) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [deletingUser]);

  function openEditModal(u: UserRow) {
    setEditingUser(u);
    setEditCode(u.employee_code);
    setEditName(u.full_name);
    setEditRole(u.role_code);
    setEditPassword("");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setNotice(null);
    setSavingEdit(true);
    setActionLoadingText("Menyimpan perubahan akun...");
    try {
      const payload: Record<string, string> = {
        employee_code: editCode.trim().toUpperCase(),
        full_name: editName.trim().toUpperCase(),
        role_code: editRole,
      };
      if (editPassword.trim().length > 0) {
        payload.new_password = editPassword;
      }

      const res = await fetch(`/api/v1/admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal menyimpan perubahan.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: `Data akun ${payload.employee_code} berhasil diperbarui.`,
      });
      setEditingUser(null);
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setSavingEdit(false);
      setActionLoadingText(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;
    setNotice(null);
    setDeleting(true);
    setActionLoadingText("Menghapus akun (soft delete)...");
    try {
      const res = await fetch(`/api/v1/admin/users/${deletingUser.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal menghapus akun.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: data.message || `Akun ${deletingUser.employee_code} dihapus.`,
      });
      setDeletingUser(null);
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setDeleting(false);
      setActionLoadingText(null);
    }
  }

  async function handleRestoreUser(u: UserRow) {
    setNotice(null);
    setActionLoadingText(`Memulihkan akun ${u.employee_code}...`);
    try {
      const res = await fetch(`/api/v1/admin/users/${u.id}/restore`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal memulihkan akun.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: data.message || `Akun ${u.employee_code} berhasil dipulihkan.`,
      });
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setActionLoadingText(null);
    }
  }

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (showDeletedTab) params.set("deleted", "true");
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/v1/admin/users${qs}`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        if (data.next_codes) {
          setNextCodes(data.next_codes);
          setEmployeeCode((prev) => {
            if (!prev || /^(ADM|ADMW|ADMK|ADMO|CHK)-\d{3}$/.test(prev)) {
              return data.next_codes[roleCode] || prev;
            }
            return prev;
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, [search, showDeletedTab]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    setActionLoadingText("Menambahkan akun baru...");
    try {
      const res = await fetch("/api/v1/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_code: employeeCode.trim().toUpperCase(),
          full_name: fullName.trim().toUpperCase(),
          role_code: roleCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error || "Gagal membuat akun." });
        return;
      }
      setNotice({
        type: "success",
        text: `Akun ${data.user.employee_code} (${data.user.role_label}) berhasil dibuat! Kata sandi bawaan: ${data.default_password}`,
      });
      setEmployeeCode("");
      setFullName("");
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setSubmitting(false);
      setActionLoadingText(null);
    }
  }

  async function handleToggleActive(u: UserRow) {
    setNotice(null);
    const res = await fetch(`/api/v1/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({
        type: "error",
        text: data.error || "Gagal mengubah status.",
      });
      return;
    }
    fetchUsers();
  }

  async function handleResetPassword(u: UserRow) {
    setNotice(null);
    setActionLoadingText(`Mereset kata sandi ${u.employee_code}...`);
    try {
      const res = await fetch(`/api/v1/admin/users/${u.id}/reset-password`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal reset sandi.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: `Kata sandi ${u.employee_code} direset ke: ${data.default_password}`,
      });
      await fetchUsers();
    } finally {
      setActionLoadingText(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manajemen Akun</h1>
        <p className="text-sm text-slate-500">
          Buat akun anggota, reset kata sandi bawaan, dan atur status aktif
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span className="font-medium">{notice.text}</span>
        </div>
      )}

      {/* Form Buat Akun */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <UserPlus className="w-4 h-4 text-emerald-600" />
          <span>Tambah Akun Baru</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              ID Karyawan (Otomatis)
            </label>
            <input
              type="text"
              required
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder={nextCodes[roleCode] || "CHK-001"}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 font-mono uppercase"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value.toUpperCase())}
              placeholder="BUDI SANTOSO"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Peran (Role)
            </label>
            <select
              value={roleCode}
              onChange={(e) => {
                const nextRole = e.target.value as RoleCode;
                setRoleCode(nextRole);
                if (nextCodes[nextRole]) {
                  setEmployeeCode(nextCodes[nextRole]);
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
            >
              <option value="fld_member">
                Operasional / Checker (Mobile)
              </option>
              <option value="fld_coord">
                Admin Operasional (Mobile)
              </option>
              <option value="fld_office">
                Admin Kantor (Mobile)
              </option>
              {currentUserRole === "sys_custodian" && (
                <>
                  <option value="web_admin">Admin Web (Web)</option>
                  <option value="sys_custodian">Super Admin (Web)</option>
                </>
              )}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Membuat..." : "Buat Akun"}
          </button>
        </div>
      </form>

      {/* Search, Tabs & Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {currentUserRole === "sys_custodian" && (
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-1 self-start">
              <button
                type="button"
                onClick={() => setShowDeletedTab(false)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  !showDeletedTab
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:bg-slate-200"
                }`}
              >
                Akun Aktif &amp; Nonaktif
              </button>
              <button
                type="button"
                onClick={() => setShowDeletedTab(true)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  showDeletedTab
                    ? "bg-rose-600 text-white"
                    : "text-slate-600 hover:bg-slate-200"
                }`}
              >
                Akun Terhapus
              </button>
            </div>
          )}
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID atau nama..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
            />
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="users-table-caption"
          className="table-wrapper"
        >
          <table className="responsive-table text-sm text-left">
            <caption id="users-table-caption" className="sr-only">
              Daftar akun pengguna sistem presensi
            </caption>
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  ID Karyawan
                </th>
                <th scope="col" className="px-4 py-3">
                  Nama Lengkap
                </th>
                <th scope="col" className="px-4 py-3">
                  Peran
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Memuat daftar akun...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada akun ditemukan.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const canManage =
                    currentUserRole === "sys_custodian" ||
                    ["fld_office", "fld_coord", "fld_member"].includes(
                      u.role_code
                    );
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <th
                        scope="row"
                        className="px-4 py-3 font-mono font-semibold text-slate-800"
                      >
                        {u.employee_code}
                      </th>
                      <td data-label="Nama Lengkap" className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {u.full_name}
                        </div>
                        {u.deleted_at ? (
                          <span className="inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-medium">
                            Dihapus: {u.deleted_at}
                          </span>
                        ) : (
                          u.is_first_login && (
                            <span className="inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                              Belum ganti sandi bawaan
                            </span>
                          )
                        )}
                      </td>
                      <td
                        data-label="Peran"
                        className="px-4 py-3 text-slate-700"
                      >
                        {u.role_label}
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        {showDeletedTab ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                            Terhapus
                          </span>
                        ) : (
                          <button
                            disabled={!canManage}
                            onClick={() => handleToggleActive(u)}
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                              u.is_active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {u.is_active ? "Aktif" : "Nonaktif"}
                          </button>
                        )}
                      </td>
                      <td
                        data-label="Aksi"
                        className="px-4 py-3 text-right whitespace-nowrap"
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/users/${u.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium"
                          >
                            <History className="w-3.5 h-3.5" />
                            Histori
                          </Link>
                          {canManage && showDeletedTab && (
                            <button
                              type="button"
                              onClick={() => handleRestoreUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Pulihkan
                            </button>
                          )}
                          {canManage && !showDeletedTab && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetPassword(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                Reset Sandi
                              </button>
                              {currentUserRole === "sys_custodian" && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingUser(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Edit Akun */}
      <dialog
        ref={editDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="edit-user-title"
        onClose={() => setEditingUser(null)}
        className="photo-dialog m-auto rounded-2xl max-w-md w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {editingUser && (
          <form onSubmit={handleSaveEdit}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2
                id="edit-user-title"
                className="font-semibold text-sm text-slate-900"
              >
                Edit Akun ({editingUser.employee_code})
              </h2>
              <button
                type="button"
                aria-label="Tutup modal edit"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ID Karyawan / Username
                </label>
                <input
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Peran (Role)
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as RoleCode)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
                >
                  <option value="fld_member">
                    Operasional / Checker (Mobile)
                  </option>
                  <option value="fld_coord">
                    Admin Operasional (Mobile)
                  </option>
                  <option value="fld_office">Admin Kantor (Mobile)</option>
                  {currentUserRole === "sys_custodian" && (
                    <>
                      <option value="web_admin">Admin Web (Web)</option>
                      <option value="sys_custodian">Super Admin (Web)</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kata Sandi Baru (Opsional)
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Kosongkan jika tidak ingin mengubah sandi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Modal Konfirmasi Soft Delete */}
      <dialog
        ref={deleteDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="delete-user-title"
        onClose={() => setDeletingUser(null)}
        className="photo-dialog m-auto rounded-2xl max-w-sm w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {deletingUser && (
          <div>
            <div className="p-5 space-y-2">
              <h2
                id="delete-user-title"
                className="font-bold text-base text-slate-900"
              >
                Hapus Akun {deletingUser.employee_code}?
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Akun <strong>{deletingUser.full_name}</strong> akan dihapus
                secara <em>soft delete</em> (dinonaktifkan &amp; disembunyikan
                dari daftar akun). Data log dan foto presensi historis tetap
                tersimpan utuh.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus Akun"}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Loading Aksi User */}
      {actionLoadingText && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 px-8 py-6 flex flex-col items-center gap-3 min-w-[230px]">
            <progress
              aria-label={actionLoadingText}
              className="loading-spinner"
            />
            <div className="text-sm font-bold text-slate-900 text-center">
              {actionLoadingText}
            </div>
            <div className="text-xs text-slate-500">
              Mohon tunggu sebentar
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
