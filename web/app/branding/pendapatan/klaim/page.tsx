import {withRequestFeedback} from '@/lib/page-feedback';
import {staffContext,apiRequest} from "@/lib/bus";
import {todayJakarta} from "@/lib/branding";
import type {IncomeClaimItem} from "@/lib/branding-income-claims";
import { BrandingIncomeClaimBuilder } from "@/components/laporan/BrandingIncomeClaimBuilder";

import {ReportedIncome,type ReportedMonth} from "@/components/laporan/ReportedIncome";

type ClaimHistoryRow = { id: string; title: string; report_month: string; pdf_file_name: string; created_at: string };
const companyKey = (company: string) => company.trim().toLocaleLowerCase("id-ID") || "(tanpa perusahaan)";

async function BrandingIncomeClaimPage() {
  const ctx=await staffContext();
  const response=await apiRequest('/branding/income');
  if(!response.ok)throw new Error("Gagal membaca data pendapatan.");
  const {items:allItems,reports,monthly}=await response.json() as {items:IncomeClaimItem[];reports:ClaimHistoryRow[];monthly:ReportedMonth[]};
  const dataError=ctx.permissions.includes("branding.booking.view") ? "" : "Izin melihat data Branding diperlukan untuk membuat klaim pendapatan.";
  const months=[...new Set(allItems.map(i=>i.revenueMonth))].sort().reverse();
  const companies: { company: string; items: IncomeClaimItem[] }[] = [];
  for (const item of allItems) {
    const key = companyKey(item.companyName);
    let group = companies.find((candidate) => companyKey(candidate.company) === key);
    if (!group) {
      group = { company: item.companyName || "Perusahaan tidak tercatat", items: [] };
      companies.push(group);
    }
    group.items.push(item);
  }
  companies.sort((a, b) => a.company.localeCompare(b.company, "id"));
  for (const group of companies) group.items.sort((a, b) => a.revenueMonth.localeCompare(b.revenueMonth) || a.brandName.localeCompare(b.brandName, "id"));

  return <div className="laporan-anim" style={{ display: "grid", gap: 14 }}>
    <div>
      <h1 style={{ margin: 0, fontSize: 22 }}>Klaim Pendapatan Branding</h1>
      <p className="muted" style={{ margin: "4px 0 0" }}>Pilih nomor referensi branding yang mau diklaim, tentukan bulan laporan, lalu tinjau PDF beserta dokumen pendukungnya.</p>
    </div>
    {ctx.permissions.includes("branding.booking.view")&&<ReportedIncome months={monthly}/>}
    <BrandingIncomeClaimBuilder
      months={months}
      companies={companies}
      hasBrandingData={allItems.length > 0}
      dataError={dataError}
      schemaError=""
      reports={reports}
      defaultReportMonth={todayJakarta().slice(0, 7)}
      documentsAllowed={ctx.permissions.includes("branding.documents.view")}
      schemaReady={true}
    />
  </div>;
}

export default withRequestFeedback(BrandingIncomeClaimPage);
