import { redirect } from "next/navigation";

/** Alokasi Revenue kini digabung ke menu Rekap Pendapatan (v2.8.2). */
export default function AlokasiRedirect() {
  redirect("/branding/pendapatan");
}