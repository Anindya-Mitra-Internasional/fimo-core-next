import AccessTabs from '@/components/AccessTabs';
import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import Link from "next/link";
import {roleLabel} from '@/lib/roles';
import { KeyRound, UserPlus, Users } from "lucide-react";
import { requireContext } from "@/lib/platform";
import { apiRequest } from "@/lib/bus";
import StaffShell from "@/components/StaffShell";
import { StatusBadge } from "@/components/datatable/StatusBadge";

const OK: Record<string, string> = {
  dibuat: "Akun baru berhasil dibuat. Akun wajib mengganti password saat pertama masuk.",
  hapus: "Akun berhasil dihapus permanen.",
};
const ERR: Record<string, string> = {
  username: "Username tidak valid (3–32 karakter: huruf kecil, angka, garis bawah) atau sudah dipakai.",
  password: "Password minimal 6 karakter.",
  gagal: "Operasi gagal. Coba lagi.",
};

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  active: boolean;
  must_change_password: boolean;
  created_at: string;
  roles: string[];
}

async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const ctx = await requireContext("platform.users.view");
  const { ok, error } = await searchParams;
  const response = await apiRequest("/admin/users");
  if (!response.ok) throw new Error("Gagal memuat akun.");
  const { users: rows } = await response.json() as {users:(Omit<UserRow,"roles"> & {role:string})[]};
  const users: UserRow[] = rows.map(row=>({...row,roles:[roleLabel(row.role)]}));
  const canManage = ctx.permissions.includes("platform.users.manage");

  return (
    <StaffShell>
      <AccessTabs staff={ctx} active="users" />
      <p className="subtitle">Akun dibuat dan dikelola dari sini — satu pintu, tercatat di audit trail.</p>
      {ok && <div className="alert ok">{OK[ok] ?? "Berhasil."}</div>}
      {error && <div className="alert error">{ERR[error] ?? "Gagal."}</div>}

      <div className="card" style={{ marginBottom: 20 }}>
        <table className="mtable dt-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Status</th>
              <th>Dibuat</th>
              {canManage && <th>Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="m-main">
                  <strong>{u.display_name || u.username}</strong>
                  <div className="muted small-text">
                    @{u.username}
                    {u.must_change_password ? " · wajib ganti password" : ""}
                  </div>
                </td>
                <td data-label="Role">
                  <div className="chips" style={{ margin: 0 }}>
                    {u.roles.map((r) => (
                      <span key={r} className="chip">
                        {r}
                      </span>
                    ))}
                  </div>
                </td>
                <td data-label="Status"><StatusBadge tone={u.active ? "ok" : "danger"}>{u.active ? "Aktif" : "Nonaktif"}</StatusBadge></td>
                <td data-label="Dibuat" className="muted">{new Date(u.created_at).toLocaleDateString("id-ID")}</td>
                {canManage && (
                  <td className="m-actions">
                    <Link className="btn ghost small" href={`/admin/users/${u.id}`}>
                      <KeyRound size={13} /> Akses Modul
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small-text" style={{ marginBottom: 0 }}>
          Profil, jabatan, dan tanda tangan tiap user diatur di halaman Akses Modul-nya
          (tombol &quot;Akses Modul&quot; di kolom Aksi). Reset password,
          Nonaktifkan/Aktifkan, dan Hapus akun juga ada di halaman itu, di seksi
          &quot;Tindakan Akun&quot; dengan konfirmasi identitas &amp; akibatnya — tidak
          lagi di daftar ini.
        </p>
      </div>

      {canManage && (
        <div className="card">
          <h3 className="section-title" style={{ marginTop: 0 }}><UserPlus size={19} /> Buat akun baru</h3>
          <ActionForm method="post" action="/api/admin/users">
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))" }}>
              <div className="field">
                <label htmlFor="username">Username</label>
                <input id="username" name="username" required pattern="[a-z0-9_]{3,32}" />
              </div>
              <div className="field">
                <label htmlFor="display_name">Nama tampil</label>
                <input id="display_name" name="display_name" required />
              </div>
              <div className="field">
                <label htmlFor="role_code">Role</label>
                <select id="role_code" name="role_code" defaultValue="admin">
                  <option value="admin">admin — staf</option>
                  <option value="superadmin">superadmin — root</option>
                  <option value="custom">custom — akses baca dasar</option>
                </select>
                <p className="muted small-text" style={{ margin: "4px 0 0" }}>
                  Role custom mendapat Home, baca Dokumen, SPM, dan PhotoStamp. Izin tulis dan admin tetap mati; akses juga mengikuti status modul dan pembatasan akun.
                </p>
              </div>
              <div className="field">
                <label htmlFor="password">Password awal</label>
                <input id="password" name="password" type="text" required minLength={6} />
              </div>
            </div>
            <button className="btn primary" type="submit">
              <UserPlus size={15} /> Buat akun
            </button>
            <p className="muted small-text" style={{ marginBottom: 0 }}>
              Akun baru berstatus wajib ganti password pada masuk pertama.
            </p>
          </ActionForm>
        </div>
      )}
    </StaffShell>
  );
}


export default withRequestFeedback(UsersPage);
