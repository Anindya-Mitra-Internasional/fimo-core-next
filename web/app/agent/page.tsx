import Link from "next/link";
import { ArrowUpRight, Bot, BusFront, ClipboardList, History, Table2 } from "lucide-react";
import { withRequestFeedback } from "@/lib/page-feedback";
import { apiRequest } from "@/lib/bus";
import { requireContext } from "@/lib/platform";
import ActionForm from "@/components/ActionForm";

type Source = { id: string; label: string };
type Inspection = { menu: Source[]; rows: Record<string, string | null>[] };

async function Agent({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await requireContext("agent.use");
  const scope = (await searchParams).scope ?? "";
  const res = await apiRequest("/agent?scope=" + encodeURIComponent(scope));
  if (!res.ok) throw new Error("Gagal membaca sumber data Agent.");
  const { menu, rows }: Inspection = await res.json();
  const columns = Object.keys(rows[0] ?? {});
  const current = menu.find(source => source.id === scope);
  return <>
    <div className="page-head">
      <div>
        <h1 className="section-title"><Bot size={26} /> Agent</h1>
        <p className="subtitle">{menu.length
          ? "Pilih sumber untuk melihat hingga 100 baris data operasional. Akses hanya baca."
          : "Akun ini belum memiliki sumber data. Hubungi admin untuk meminta akses."}</p>
      </div>
      {current && <Link className="btn ghost" href="/agent">Semua sumber</Link>}
    </div>
    {!!menu.length && <ActionForm method="get" className="agent-picker" action="/agent">
      <label>Sumber data<select required name="scope" defaultValue={scope} key={scope}>
        <option value="">Pilih sumber data</option>
        {menu.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select></label>
      <button className="btn">Tampilkan</button>
    </ActionForm>}
    {!current && !!menu.length && <nav aria-label="Sumber tersedia" className="workspace-grid home-launcher">
      {menu.map(source => {
        const Icon = source.id.startsWith("agent_branding_") ? BusFront :
          source.id.startsWith("agent_claim_") ? ClipboardList : History;
        return <Link className="workspace-card" key={source.id} prefetch={false}
          href={`/agent?scope=${encodeURIComponent(source.id)}`}>
          <span className="workspace-icon"><Icon size={20} /></span>
          <strong>{source.label}</strong><ArrowUpRight className="tile-arrow" size={18} aria-hidden />
        </Link>;
      })}
    </nav>}
    {current && <section className="card">
      <div className="page-head">
        <h2 className="section-title"><Table2 size={18} />{current.label}</h2>
        <span className="chip">{rows.length} baris</span>
      </div>
      {rows.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Hasil Agent">
        <table className="dt-table mtable">
          <thead><tr>{columns.map(k => <th scope="col" key={k}>{k.replaceAll("_", " ")}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>
            {columns.map(k => <td key={k} data-label={k.replaceAll("_", " ")}>{row[k] ?? "—"}</td>)}
          </tr>)}</tbody>
        </table>
      </div> : <p className="dt-empty">Belum ada data pada sumber ini.</p>}
    </section>}
  </>;
}

export default withRequestFeedback(Agent);
