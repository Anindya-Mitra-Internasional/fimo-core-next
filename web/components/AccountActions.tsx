"use client";

import { useState } from "react";
import { Ban, Check, KeyRound, ShieldAlert, Trash2 } from "lucide-react";
import ConfirmDelete from "@/components/ConfirmDelete";

/**
 * Seksi "Tindakan Akun" (Irisan 6 + Hapus Akun v2.9.0): Reset password,
 * Nonaktifkan / Aktifkan, dan Hapus akun TIDAK LAGI di kolom Aksi daftar
 * user — hanya di sini, di halaman per-user, supaya konteks identitasnya
 * jelas. Tiap aksi berbahaya memakai modal konfirmasi yang menampilkan
 * identitas akun (nama + username + role) dan akibat tindakannya.
 * Pengamanan server tetap yang memutuskan (diri sendiri, superadmin
 * terakhir, pernah menulis data); tombol yang mustahil juga dimatikan
 * di UI dengan alasannya.
 */
export default function AccountActions({
  userId,
  displayName,
  username,
  roles,
  active,
  isSelf,
  isLastSuperadmin,
  hasAuthoredData,
}: {
  userId: string;
  displayName: string;
  username: string;
  roles: string[];
  active: boolean;
  isSelf: boolean;
  isLastSuperadmin: boolean;
  hasAuthoredData: boolean;
}) {
  const [password, setPassword] = useState("");
  const identity = `${displayName || username} (@${username}) · role: ${roles.join(", ") || "—"}`;
  const passwordOk = password.length >= 6;

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <h3 className="section-title" style={{ marginTop: 0 }}><ShieldAlert size={19} /> Tindakan Akun</h3>
      <p className="muted small-text" style={{ marginTop: 0 }}>
        Tindakan di sini langsung berdampak ke akun <strong>{identity}</strong> dan tercatat di audit trail.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 20 }}>
        <section>
          <h4 style={{ margin: "0 0 8px", fontSize: 15 }}><KeyRound size={16} /> Reset password</h4>
          <p className="muted small-text" style={{ margin: "0 0 8px" }}>
            Password baru diberikan ke user; akun wajib mengganti password saat masuk berikutnya.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="text"
              placeholder="Password baru (min. 6 karakter)"
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label="Password baru"
              style={{ flex: "1 1 200px" }}
            />
            <ConfirmDelete
              action={`/api/admin/users/${userId}`}
              fields={{ action: "reset", password }}
              label="Reset password"
              triggerClassName="btn danger small"
              title="Reset password akun ini?"
              message={`${identity}. Password diganti dengan yang baru saja dimasukkan — password lama langsung tidak berlaku, dan akun wajib mengganti password saat masuk berikutnya.`}
              confirmLabel="Ya, reset password"
              confirmClassName="btn danger"
              icon={<KeyRound size={19} />}
              ariaLabel="Konfirmasi reset password"
              disabled={!passwordOk}
            />
          </div>
          {!passwordOk && password.length > 0 && (
            <p className="small-text" style={{ color: "var(--danger, #dc2626)", margin: "6px 0 0" }}>
              Password minimal 6 karakter.
            </p>
          )}
        </section>

        <section>
          <h4 style={{ margin: "0 0 8px", fontSize: 15 }}>
            {active ? <><Ban size={16} /> Nonaktifkan akun</> : <><Check size={16} /> Aktifkan akun</>}
          </h4>
          {active ? (
            <>
              <p className="muted small-text" style={{ margin: "0 0 8px" }}>
                Akun tidak bisa login sampai diaktifkan lagi. Data &amp; riwayat audit tetap tersimpan.
              </p>
              {isSelf ? (
                <p className="small-text" style={{ color: "var(--danger, #dc2626)", margin: 0 }}>
                  Anda tidak dapat menonaktifkan akun sendiri.
                </p>
              ) : isLastSuperadmin ? (
                <p className="small-text" style={{ color: "var(--danger, #dc2626)", margin: 0 }}>
                  Superadmin terakhir tidak dapat dinonaktifkan — harus ada superadmin aktif lain dulu.
                </p>
              ) : (
                <ConfirmDelete
                  action={`/api/admin/users/${userId}`}
                  fields={{ action: "active", active: "false" }}
                  label="Nonaktifkan"
                  triggerClassName="btn danger small"
                  title="Nonaktifkan akun ini?"
                  message={`${identity}. Akun langsung tidak bisa login (sesi berjalan ikut dicabut). Data & riwayat audit tetap tersimpan; akun bisa diaktifkan lagi kapan saja.`}
                  confirmLabel="Ya, nonaktifkan"
                  confirmClassName="btn danger"
                  icon={<Ban size={19} />}
                  ariaLabel="Konfirmasi nonaktifkan akun"
                />
              )}
            </>
          ) : (
            <>
              <p className="muted small-text" style={{ margin: "0 0 8px" }}>
                Akun saat ini nonaktif dan tidak bisa login.
              </p>
              <ConfirmDelete
                action={`/api/admin/users/${userId}`}
                fields={{ action: "active", active: "true" }}
                label="Aktifkan akun"
                triggerClassName="btn primary small"
                title="Aktifkan akun ini?"
                message={`${identity}. Akun bisa login kembali seperti biasa.`}
                confirmLabel="Ya, aktifkan"
                confirmClassName="btn primary"
                icon={<Check size={19} />}
                ariaLabel="Konfirmasi aktifkan akun"
              />
            </>
          )}
        </section>

        <section>
          <h4 style={{ margin: "0 0 8px", fontSize: 15 }}><Trash2 size={16} /> Hapus akun</h4>
          <p className="muted small-text" style={{ margin: "0 0 8px" }}>
            Akun, profil, role, akses modul, dan sesi terhapus permanen dan tidak bisa dikembalikan.
            Riwayat audit yang menyebut akun ini tetap tersimpan. Hanya untuk akun yang belum pernah
            menulis data apa pun.
          </p>
          {isSelf ? (
            <p className="small-text" style={{ color: "var(--danger, #dc2626)", margin: 0 }}>
              Anda tidak dapat menghapus akun sendiri.
            </p>
          ) : isLastSuperadmin ? (
            <p className="small-text" style={{ color: "var(--danger, #dc2626)", margin: 0 }}>
              Superadmin terakhir tidak dapat dihapus — harus ada superadmin aktif lain dulu.
            </p>
          ) : hasAuthoredData ? (
            <p className="small-text" style={{ color: "var(--danger, #dc2626)", margin: 0 }}>
              Akun ini pernah menulis data (booking, klaim, nota, denda, atau penyesuaian) sehingga
              tidak dapat dihapus — nonaktifkan saja.
            </p>
          ) : (
            <ConfirmDelete
              action={`/api/admin/users/${userId}`}
              fields={{ action: "delete" }}
              label="Hapus akun"
              triggerClassName="btn danger small"
              title="Hapus akun ini secara permanen?"
              message={`${identity}. Akun, profil, role, akses modul, dan sesi terhapus permanen dan tidak bisa dikembalikan. Akun ini belum pernah menulis data, jadi tidak ada data bisnis yang ditinggalkan; riwayat audit yang menyebut akun ini tetap tersimpan.`}
              confirmLabel="Ya, hapus akun"
              confirmClassName="btn danger"
              icon={<Trash2 size={19} />}
              ariaLabel="Konfirmasi hapus akun"
            />
          )}
        </section>
      </div>
    </div>
  );
}

