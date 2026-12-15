import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import DrawSignature from "@/components/dashboard/DrawSignature";
import Link from "next/link";
import {roleLabel} from '@/lib/roles';
import { ArrowLeft, PenLine, ShieldCheck, Signature, UserRound } from "lucide-react";
import { requireContext } from "@/lib/platform";
import { apiRequest } from "@/lib/bus";
import StaffShell from "@/components/StaffShell";



import PermissionMatrix from "@/components/PermissionMatrix";
import AccountActions from "@/components/AccountActions";
import ConfirmDelete from "@/components/ConfirmDelete";

const OK: Record<string, string> = {
  akses: "Akses modul berhasil disimpan.",
  "profil-disimpan": "Profil berhasil disimpan.",
  "ttd-diunggah": "Tanda tangan (PNG) berhasil diunggah.",
  "ttd-dihapus": "Tanda tangan berhasil dihapus.",
  "ttd-dihapus-dipakai":
    "Tanda tangan dihapus dari profil, tetapi berkas lama tetap dipakai oleh Nota Dinas yang sudah ditandatangani.",
  "sign-toggle": "Pengaturan penandatanganan berhasil disimpan.",
  reset: "Password berhasil direset. Akun wajib mengganti password saat masuk berikutnya.",
  aktif: "Status akun berhasil diubah.",
};
const ERR: Record<string, string> = {
  gagal: "Operasi gagal. Coba lagi.",
  superadmin: "Akun superadmin memiliki akses penuh secara implisit dan tidak diatur lewat matriks.",
  nama: "Nama tampil wajib diisi (maks 100 karakter).",
  jabatan: "Jabatan maksimal 100 karakter.",
  wajib: "Berkas belum dipilih.",
  ukuran: "Ukuran berkas melebihi 1 MB.",
  tipe: "Tipe berkas tidak sesuai (TTD wajib PNG).",
  unggah: "Gagal mengunggah ke storage.",
  password: "Password minimal 6 karakter.",
  terakhir: "Superadmin terakhir tidak dapat dinonaktifkan.",
  diri: "Anda tidak dapat menonaktifkan akun sendiri.",
  "penulis-data":
    "Akun ini tidak dapat dihapus karena pernah menulis data (booking, klaim, nota, denda, atau penyesuaian). Nonaktifkan akunnya saja.",
  "hapus-diri": "Anda tidak dapat menghapus akun sendiri.",
  "hapus-terakhir": "Superadmin terakhir tidak dapat dihapus.",
};

async function UserAccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; err?: string }>;
}) {
  const ctx = await requireContext("platform.users.view");
  const { id } = await params;
  const { ok, error, err } = await searchParams;
  const response=await apiRequest("/admin/users/"+id);
  if(!response.ok)throw new Error("Akun tidak ditemukan.");
  const {user,permissions,authored}=await response.json() as {authored:boolean;user:{id:string;username:string;display_name:string;job_title:string;role:string;active:boolean;can_sign:boolean;signature_object:string|null;last_superadmin:boolean};permissions:{code:string;module:string;granted:boolean;denied:boolean}[]};
  const profile={...user,jabatan:user.job_title,signature_path:user.signature_object};
  const roles=[roleLabel(user.role)], targetIsSuperadmin=user.role==="superadmin";
  const canManage=ctx.permissions.includes("platform.users.manage"),isSelf=id===ctx.id;
  const isLastSuperadmin=targetIsSuperadmin&&user.active&&user.last_superadmin;

  return (
    <StaffShell>
      <p className="subtitle" style={{ marginBottom: 4 }}>
        <Link href="/admin/users"><ArrowLeft size={13} /> Manajemen User</Link>
      </p>
      <h1 className="section-title"><UserRound size={24} /> {profile.display_name || profile.username}</h1>
      <p className="subtitle">
        @{profile.username} · {profile.active ? "Aktif" : "Nonaktif"} · role: {roles.join(", ") || "—"}
      </p>
      {ok && <div className="alert ok">{OK[ok] ?? ok}</div>}
      {(error || err) && <div className="alert error">{err || ERR[error!] || "Gagal."}</div>}

      <div className="card" style={{ marginBottom: 20 }}>
        <h3 className="section-title" style={{ marginTop: 0 }}><PenLine size={19} /> Profil &amp; Tanda Tangan</h3>
        {canManage ? (
          <ActionForm method="post" action={`/api/admin/users/${profile.id}`}>
            <input type="hidden" name="action" value="profile" />
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))" }}>
              <div className="field">
                <label htmlFor="display_name">Nama tampil</label>
                <input id="display_name" name="display_name" required maxLength={100} defaultValue={profile.display_name ?? ""} />
                <p className="muted small-text" style={{ margin: "4px 0 0" }}>
                  Nama ini yang tercetak di Nota Dinas bila user ini menandatangani.
                </p>
              </div>
              <div className="field">
                <label htmlFor="jabatan">Jabatan</label>
                <input id="jabatan" name="jabatan" maxLength={100} defaultValue={profile.jabatan ?? ""} placeholder="cth: Manajer Transportasi" />
                <p className="muted small-text" style={{ margin: "4px 0 0" }}>
                  Tercetak di bawah nama pada blok tanda tangan nota. Kosong = &quot;Manajer Transportasi&quot;.
                </p>
              </div>
            </div>
            <button className="btn primary small" type="submit">Simpan Profil</button>
          </ActionForm>
        ) : (
          <p style={{ marginTop: 0 }}>
            <strong>{profile.display_name || profile.username}</strong>
            <span className="muted"> · {profile.jabatan || "Manajer Transportasi"}</span>
          </p>
        )}

        <h4 style={{ margin: "18px 0 8px", fontSize: 15 }}><Signature size={16} /> Tanda Tangan (TTD)</h4>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
          <div style={{ flex: "0 1 200px" }}>
            {profile.signature_path ? (
              <img
                src={`/api/admin/users/${profile.id}/signature`}
                alt={`Tanda tangan ${profile.display_name || profile.username}`}
                style={{
                  maxWidth: 180,
                  maxHeight: 60,
                  display: "block",
                  background:
                    "repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 0 0 / 12px 12px",
                  border: "1px solid var(--border)",
                  borderRadius: 6,
                  padding: 2,
                  marginBottom: 8,
                }}
              />
            ) : (
              <p className="muted small-text">Belum ada TTD.</p>
            )}
            {canManage && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "flex-start" }}>
                <ActionForm method="post" action={`/api/admin/users/${profile.id}`} encType="multipart/form-data">
                  <input type="hidden" name="action" value="signature" />
                  <input type="file" aria-label="Berkas tanda tangan PNG" name="file" accept="image/png" required style={{ maxWidth: 180 }} />
                  <button className="btn ghost small" type="submit" style={{ marginTop: 4 }}>
                    Unggah TTD
                  </button>
                </ActionForm>
                <DrawSignature userId={profile.id}/>
                {profile.signature_path && (
                  <ConfirmDelete
                    action={`/api/admin/users/${profile.id}`}
                    fields={{ action: "signature-remove" }}
                    label="Hapus TTD"
                    triggerClassName="btn ghost small"
                    message={`Tanda tangan ${profile.display_name || profile.username} akan dihapus dari profil. Nota Dinas yang sudah ditandatangani tetap menampilkan TTD lama.`}
                  />
                )}
              </div>
            )}
          </div>
          <div style={{ flex: "1 1 240px", minWidth: 240 }}>
            {canManage ? (
              <ActionForm method="post" action={`/api/admin/users/${profile.id}`}>
                <input type="hidden" name="action" value="sign-toggle" />
                <label className="mx-switch">
                  <input
                    type="checkbox"
                    name="can_sign"
                    value="true"
                    defaultChecked={profile.can_sign !== false}
                  />
                  <span className="mx-track"><span className="mx-knob" /></span>
                  <span className="mx-switch-label"><strong>Boleh menandatangani Nota Dinas</strong></span>
                </label>
                {/* Checkbox yang tidak dicentang tidak terkirim; hidden "false" SESUDAH checkbox
                    memastikan form.get("can_sign") = "false" bila tidak dicentang. */}
                <input type="hidden" name="can_sign" value="false" />
                <p className="muted small-text" style={{ margin: "8px 0" }}>
                  Bila dimatikan, user ini tidak bisa menandatangani Nota Dinas (Check &amp; Sign) meski
                  sudah mengunggah TTD dan punya izin dokumen. TTD-nya tidak dihapus — cukup hidupkan lagi
                  bila perlu.
                </p>
                <button className="btn ghost small" type="submit">
                  Simpan Pengaturan TTD
                </button>
              </ActionForm>
            ) : (
              <p className="muted small-text" style={{ margin: 0 }}>
                {profile.can_sign !== false
                  ? "User ini boleh menandatangani Nota Dinas."
                  : "Penandatanganan untuk user ini dinonaktifkan oleh admin."}
              </p>
            )}
          </div>
        </div>
        <p className="muted small-text" style={{ marginBottom: 0 }}>
          TTD dipakai untuk menandatangani Nota Dinas (Check &amp; Sign). Format PNG, maks 1 MB, sebaiknya
          latar transparan. Mengganti atau menghapus TTD maupun jabatan tidak mengubah Nota Dinas yang sudah
          ditandatangani (nama, jabatan, dan TTD pada nota dibekukan saat penandatanganan).
        </p>
      </div>

      <div className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}><ShieldCheck size={19} /> Akses Modul</h3>
        {targetIsSuperadmin ? (
          <p className="muted" style={{ marginBottom: 0 }}>
            Akun ini superadmin: akses semua modul penuh secara implisit (Read + Write),
            sehingga matriks tidak berlaku dan tidak perlu diatur.
          </p>
        ) : (
          <PermissionMatrix key={profile.id + JSON.stringify(permissions)} userId={profile.id} permissions={permissions} canManage={canManage && ctx.permissions.includes("platform.roles.manage")} />
        )}
      </div>

      {canManage && (
        <div style={{ marginTop: 20 }}>
          <AccountActions
            userId={profile.id}
            displayName={profile.display_name || profile.username}
            username={profile.username}
            roles={roles}
            active={profile.active}
            isSelf={isSelf}
            isLastSuperadmin={isLastSuperadmin}
            hasAuthoredData={authored}
          />
        </div>
      )}
    </StaffShell>
  );
}


export default withRequestFeedback(UserAccessPage);
