import {withRequestFeedback} from '@/lib/page-feedback';
import { apiRequest } from "@/lib/bus";
import BrandingTransactionTable,{type BrandingTransactionRow} from "@/components/dashboard/BrandingTransactionTable";

async function BrandingHistoryPage() {
  const response=await apiRequest('/bookings?history=1');
  if(!response.ok)throw new Error("Gagal memuat History.");
  const rows=await response.json() as BrandingTransactionRow[];
  const lastEdit=Object.fromEntries(rows.map(r=>[r.transaction_id!,r.last_edit]));
  const adjustments=Object.fromEntries(rows.flatMap(r=>r.adjustment?[[r.transaction_id!,r.adjustment]]:[]));
  return <>
    <h2>History Branding</h2>
    <p className="muted small-text">Transaksi dengan periode yang telah berakhir. Status dihitung berdasarkan tanggal Asia/Jakarta; data sumber tetap tersimpan sebagai booking.</p>
    <BrandingTransactionTable rows={rows} buses={[]} canManage={false} history adjustments={adjustments} lastEdit={lastEdit} />
  </>;
}

export default withRequestFeedback(BrandingHistoryPage);
