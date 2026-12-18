"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import { StatusBadge } from "./datatable/StatusBadge";

const names: Record<string, string> = {
  cms: "CMS Website",
  operasional: "Ringkasan Operasional",
  branding: "Branding TransJogja", claim: "Klaim Subsidi", spm: "Denda SPM",
  photo_stamp: "PhotoStamp", workspace: "Workspace", agent: "Agent", platform: "Platform",
};
type Permission = { code: string; module: string; granted: boolean; denied: boolean };

export default function PermissionMatrix({ userId, permissions, canManage }: {
  userId: string; permissions: Permission[]; canManage: boolean;
}) {
  const [query, setQuery] = useState("");
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const initial = (p: Permission) => p.granted && !p.denied;
  const enabled = (p: Permission) => changes[p.code] ?? initial(p);
  const matches = (p: Permission) => [p.code, names[p.module], p.module].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const dirty = permissions.filter(p => enabled(p) !== initial(p)).length;
  const count = permissions.filter(matches).length;
  return <ActionForm method="post" action={"/api/admin/users/" + userId}>
    <input type="hidden" name="action" value="access" />
    <div className="permission-filter">
      <label>Cari modul atau kode izin
        <input type="search" placeholder="Contoh: branding.bus" value={query}
          onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
          onChange={e => setQuery(e.target.value)} />
      </label>
      <span role="status">{count} dari {permissions.length} izin</span>
      {query && <button type="button" className="btn ghost" onClick={() => setQuery("")}>Reset pencarian</button>}
    </div>
    {/* Sembunyikan hanya secara visual. Semua kontrol tetap ada di FormData saat disimpan. */}
    <div className="mx-grid">
      {Array.from(new Set(permissions.map(p => p.module))).map(module => {
        const entries = permissions.filter(p => p.module === module);
        const active = entries.filter(enabled).length;
        return <section key={module} hidden={!entries.some(matches)} className={`mx-card${active ? " is-on" : ""}`}>
          <header className="mx-head"><strong>{names[module] || module}</strong>
            <StatusBadge tone={active ? "ok" : "neutral"}>{active} aktif</StatusBadge>
          </header>
          <div className="mx-features">
            {entries.map(p => <div key={p.code} hidden={!matches(p)} className="mx-feature">
              <label className="mx-switch">
                <input type="checkbox" name={"permission_" + p.code} checked={enabled(p)} disabled={!canManage}
                  onChange={e => setChanges({ ...changes, [p.code]: e.currentTarget.checked })} />
                <span className="mx-track"><span className="mx-knob" /></span>
                <span className="mx-switch-label">{p.code}</span>
              </label>
            </div>)}
          </div>
        </section>;
      })}
    </div>
    {canManage && <div className="mx-savebar">
      <span className="muted small-text" role="status">
        {dirty ? `${dirty} perubahan belum disimpan` : "Belum ada perubahan"}
      </span>
      <button type="submit" className="btn primary">Simpan akses modul</button>
    </div>}
  </ActionForm>;
}
