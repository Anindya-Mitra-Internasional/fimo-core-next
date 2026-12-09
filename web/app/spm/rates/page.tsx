import { staffContext } from "@/lib/bus";

import { apiRequest } from "@/lib/bus";
import { rateToViolationRate } from "@/components/spm/spm-data";
import type { SpmRate } from "@/lib/spm";
import RatesTable from "@/components/spm/RatesTable";

export default async function RatesPage() {
  const ctx = await staffContext();
  if (!ctx.permissions.includes("spm.view")) return <p>Akses submenu Besaran Denda SPM dibatasi untuk akun Anda.</p>;
  const response=await apiRequest('/spm/rates');
  if(!response.ok)throw Error('Gagal membaca master tarif.');
  const {rates:data}=await response.json();
  const rates = ((data ?? []) as SpmRate[]).map(rateToViolationRate);
  const anyUnverified = rates.some((r) => r.status_data !== "TERVERIFIKASI");
  return (
    <>
      <h1 className="section-title">Besaran Denda</h1>
      <p className="subtitle">
        Master tarif tersimpan di database; tarif resmi hasil verifikasi
        menggantikan baris yang relevan.
      </p>
      {anyUnverified && (
        <div className="spm-banner">
          <b>BELUM TERVERIFIKASI</b> — sebagian tarif berasal dari CSV sumber dan
          belum diverifikasi ke dokumen resmi. Nilai dan basis pengenaan
          dipertahankan persis dari sumber sampai tarif resmi dimasukkan.
        </div>
      )}
      <RatesTable rates={rates} />
    </>
  );
}
