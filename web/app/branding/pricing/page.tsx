import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import Link from "next/link";
import { Tags } from "lucide-react";
import { apiRequest,staffContext } from "@/lib/bus";
import {appLabels,type AppMedia} from "@/lib/app-branding";
import { saveAppPrices,publishPenalties,publishPricing } from "./actions";
import { DataTable } from "@/components/datatable/DataTable";
import { parseTableParams, type DataTableColumn } from "@/components/datatable/types";

type PricingEntry = { mediaBus: string; spaceIklan: string; durations: Record<string, string>; display: Record<string, string> };

// Emit exact numeric tokens in the editable JSON without converting money to a JS float.
function matrixForEditor(entries: PricingEntry[]) {
  const json = JSON as JSON & { rawJSON(numberToken: string): object };
  return entries.map(({mediaBus,spaceIklan,durations}) => ({
    mediaBus, spaceIklan, durations: Object.fromEntries(Object.entries(durations).map(([months,price]) =>
      [months, json.rawJSON(price.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1"))])),
  }));
}

async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?:string; ok?: string; error?: string; sort?: string; dir?: string }>;
}) {
  const sp = await searchParams;
  const ctx=await staffContext();
  const canManage=ctx.permissions.includes("branding.pricing.manage");
  const current = sp.tab === "app" || sp.tab === "denda" ? sp.tab : "";
  const tabs = <nav className="price-tabs" aria-label="Kelompok tarif">
    {[["", "Tarif Branding"], ["app", "Tarif App"], ["denda", "Denda Keterlambatan"]].map(([key, label]) =>
      <Link key={key} aria-current={current === key ? "page" : undefined} className={current === key ? "btn" : "btn ghost"}
        href={key ? "/branding/pricing?tab=" + key : "/branding/pricing"}>{label}</Link>)}
  </nav>;
  if(sp.tab==='app'){
    const res=await apiRequest('/pricing/app');
    if(!res.ok)throw Error("Gagal memuat tarif App.");
    const prices:AppMedia['prices']=await res.json();
    return <>{tabs}<section className="card"><h2>Tarif branding aplikasi</h2><p>Harga per paket termasuk PPN. Tarif awal mengikuti draf pricelist Trans Jogja.</p>
      {sp.ok&&<p role="status">Tarif disimpan.</p>}{sp.error&&<p role="alert">Periksa nilai tarif App.</p>}
      <ActionForm action={saveAppPrices}><table className="mtable"><thead><tr><th>Paket</th><th>Durasi</th><th>Harga (Rp)</th></tr></thead>
        <tbody>{prices.map(p=><tr key={p.package+p.months}><td>{appLabels[p.package]}</td><td>{p.months} bulan</td><td>
          <input type="number" aria-label={appLabels[p.package]+" "+p.months+" bulan"} min="1" max="2147483647" required={p.package!=="POPUP"} placeholder="Belum ditetapkan" readOnly={!canManage} name={p.package+p.months} defaultValue={p.gross??""}/></td></tr>)}</tbody></table>
        {canManage&&<button className="btn primary">Simpan tarif App</button>}</ActionForm></section></>;
  }
  if(sp.tab==='denda'){
    const response=await apiRequest('/pricing/penalties');
    if(!response.ok)throw Error('Gagal memuat tarif denda.');
    const rates=await response.json() as {id:string;effective:string;outdoor:string;indoor:string;app:string;active:boolean}[];
    const current=rates.find(r=>r.active);
    return <>{tabs}<section className="card"><h2>Denda Keterlambatan</h2>
      {sp.ok&&<p role="status">Tarif disimpan.</p>}{sp.error&&<p role="alert">Periksa tarif dan tanggal berlaku.</p>}
      <p>Tarif per hari untuk kontrak baru. Setiap nomor referensi menyimpan tarif yang berlaku saat dibuat.</p>
      <table className="mtable"><thead><tr><th>Mulai berlaku</th><th>Outdoor</th><th>Indoor</th><th>App</th><th>Status</th></tr></thead>
      <tbody>{rates.map(r=><tr key={r.id}><td>{r.effective==='0001-01-01'?'Tarif awal':r.effective}</td><td>{Number(r.outdoor)}%</td><td>{Number(r.indoor)}%</td><td>{Number(r.app)}%</td><td>{r.active?'Aktif':'Versi lain'}</td></tr>)}</tbody></table>
      {canManage&&<ActionForm action={publishPenalties}><h3>Ubah tarif</h3>
        <label>Outdoor (% per hari)<input type="number" name="outdoor" step=".001" min="0" max="100" defaultValue={current?.outdoor} required/></label>
        <label>Indoor (% per hari)<input type="number" name="indoor" step=".001" min="0" max="100" defaultValue={current?.indoor} required/></label>
        <label>App (% per hari)<input type="number" name="app" step=".001" min="0" max="100" defaultValue={current?.app} required/></label>
        <label>Berlaku mulai<input type="date" name="effective" required/></label><button className="btn primary">Simpan tarif</button>
      </ActionForm>}</section></>;
  }
  const versions=await apiRequest('/pricing/versions');
  if(!versions.ok) throw new Error("Gagal membaca versi pricelist.");
  const [latest]=await versions.json() as {version:number}[];
  const tableState=parseTableParams(sp,{defaultPer:100});
  let pricing: {version:number; ppnEnabled:boolean; ppnPercent:string; entries:PricingEntry[]} | null=null;
  if(latest) {
    const params=new URLSearchParams({sort:tableState.sort??'',dir:tableState.dir});
    const res=await apiRequest('/pricing/versions/'+latest.version+'?'+params);
    if(!res.ok) throw new Error("Gagal membaca pricelist.");
    pricing=await res.json();
  }
  const durations=[1,3,6,12];
  const entries=pricing?.entries??[];
  const pricingColumns: DataTableColumn<PricingEntry>[] = [
    { key: "media", header: "Media bus", sortable: true, main: true, render: (e) => e.mediaBus },
    { key: "space", header: "Space iklan", sortable: true, render: (e) => e.spaceIklan },
    ...durations.map((d) => ({
      key: `d${d}`,
      header: `${d} bulan`,
      align: "right" as const,
      sortable: true,
      render: (e: PricingEntry) => e.display[d] === undefined ? "-" : "Rp " + e.display[d].replace(/\B(?=(\d{3})+(?!\d))/g,"."),
    })),
  ];

  return (
    <>
      {tabs}
      {sp.ok && <div className="alert ok">Pricelist versi baru diterbitkan: {sp.ok.replace("pricing-v", "v")}.</div>}
      {sp.error && <div className="alert error">{sp.error === "duplicate" ? "Tier harga duplikat dalam satu versi." : sp.error === "json" ? "Format JSON entri harga tidak valid." : "Operasi gagal / tidak berizin."}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>
          Pricelist aktif {pricing ? `— versi ${pricing.version}` : ""}
        </h3>
        {pricing ? (
          <>
            <p className="muted small-text">
              PPN: {pricing.ppnEnabled ? `aktif ${pricing.ppnPercent}%` : "nonaktif"}. Harga dalam Rupiah, sebelum PPN.
            </p>
            <DataTable
              id="pricing-table"
              columns={pricingColumns}
              rows={entries}
              rowKey={(e) => `${e.mediaBus}|${e.spaceIklan}`}
              basePath="/branding/pricing"
              params={{ sort: sp.sort, dir: sp.dir }}
              state={tableState}
              emptyState="Belum ada entri harga pada versi ini."
            />
          </>
        ) : (
          <p className="muted">Pricelist belum dikonfigurasi. Terbitkan versi pertama lewat formulir di bawah (atau tunggu ETL dari konfigurasi legacy).</p>
        )}
      </div>

      {canManage && (
        <div className="card anim-pop">
          <h3 className="section-title" style={{ marginTop: 0 }}>
            <Tags size={18} /> Terbitkan versi pricelist baru
          </h3>
          <p className="muted small-text">
            Versi lama tidak berubah (snapshot booking lama tetap utuh). Entri dalam format JSON:
            array objek {"{ mediaBus, spaceIklan, durations: { \"1\": harga, \"3\": harga, \"6\": harga, \"12\": harga } }"}.
          </p>
          <ActionForm action={publishPricing}>
            <div className="field">
              <label htmlFor="entries">Entri harga (JSON)</label>
              <textarea
                id="entries" name="entries" rows={9} required
                style={{ width: "100%", padding: "9px 12px", border: "1px solid var(--border)", borderRadius: 9, background: "var(--surface)", color: "var(--text)", fontFamily: "ui-monospace, monospace", fontSize: 13 }}
                defaultValue={JSON.stringify(pricing ? matrixForEditor(pricing.entries) : [{ mediaBus: "Bus Besar", spaceIklan: "Full Body", durations: { "1": 0, "3": 0, "6": 0, "12": 0 } }], null, 2)}
              />
            </div>
            <div style={{ display: "flex", gap: 16, alignItems: "end", flexWrap: "wrap" }}>
              <div>
                <label htmlFor="ppn_percent">PPN (%)</label>
                <input id="ppn_percent" name="ppn_percent" readOnly type="number" step="0.01" defaultValue={pricing?.ppnPercent ?? 11} style={{ width: 110 }} />
              </div>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 500 }}>
                <input type="checkbox" name="ppn_enabled" defaultChecked={pricing?.ppnEnabled ?? true} style={{ width: "auto" }} /> PPN aktif
              </label>
              <button className="btn primary" type="submit">Terbitkan versi baru</button>
            </div>
          </ActionForm>
        </div>
      )}
    </>
  );
}

export default withRequestFeedback(PricingPage);
