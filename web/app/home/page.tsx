import {withRequestFeedback} from '@/lib/page-feedback';
import Link from "next/link";
import {
  ArrowUpRight, AppWindow,
  Bot,
  Bus,
  Camera,
  ClipboardList,
  Files,
  FolderOpen,
  Gauge,
  LayoutDashboard,
} from "lucide-react";
import { requireContext } from "@/lib/platform";


/**
 * Beranda (Home) — pintu masuk ala aplikasi: sapaan + tile modul.
 * Sengaja dibedakan dari Dashboard ("/"): Dashboard adalah overview
 * data eksekutif, Home adalah peluncur modul. Bottom bar mobile dan
 * start_url PWA menunjuk ke sini (konsep owner 10 Nov 2026).
 */
async function HomePage() {
  const ctx=await requireContext('platform.home.view');
  const has=(code:string)=>ctx.permissions.includes(code);

  const today = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  const branding = [
    ["branding.dashboard.view", "/branding"], ["branding.booking.view", "/branding/bookings"],
    ["branding.bus.view", "/branding/buses"], ["branding.reports.view", "/branding/pendapatan"],
  ].find(([code]) => has(code));
  const claims = [
    ["claim.dashboard.view", "/claim"], ["claim.claim.view", "/claim/list"],
    ["claim.claim.verify", "/claim/verify"], ["claim.reports.view", "/claim/reports"],
  ].find(([code]) => has(code));
  const tiles = [
    {
      href: "/",
      icon: LayoutDashboard,
      name: "Dashboard",
      desc: "Overview eksekutif lintas modul: KPI, grafik, dan ringkasan terbaru.",
      show: has("platform.dashboard.view"),
    },
    {
      href: branding?.[1] ?? "/branding",
      icon: Bus,
      name: "Branding TransJogja",
      desc: "Booking branding, data bus, pricelist, dan laporan pendapatan.",
      show: !!branding,
    },
    {
      href: "/branding/documents",
      icon: Files,
      name: "Dokumen Branding",
      desc: "Buka Nota Dinas, dokumen transaksi dan foto bus.",
      show: has("branding.documents.view") && !has("branding.dashboard.view"),
    },
    {
      href: claims?.[1] ?? "/claim",
      icon: ClipboardList,
      name: "Klaim Subsidi",
      desc: "Pengajuan, verifikasi, dan laporan klaim subsidi operasional.",
      show: !!claims,
    },
    {
      href: "/operasional/bus",
      icon: Bus,
      name: "Ringkasan Operasional",
      desc: "Kinerja bus, transaksi dan penumpang per bulan.",
      show: has("operasional.view"),
    },
    {
      href: "/spm",
      icon: Gauge,
      name: "Denda SPM",
      desc: "Rekonsiliasi temuan Dishub dan penetapan denda.",
      show: has("spm.view"),
    },
    {
      href: "/agent",
      icon: Bot,
      name: "Agent",
      desc: "Lihat data operasional dari sumber yang diizinkan untuk akun Anda.",
      show: has("agent.use"),
    },
    {
      href: "/photo-stamp",
      icon: Camera,
      name: "PhotoStamp",
      desc: "Stempel tanggal, waktu, dan lokasi pada foto operasional.",
      show: has("photo_stamp.view"),
    },
    {
      href: "/workspace/applications",
      icon: AppWindow,
      name: "Application Hub",
      desc: "Akses cepat ke aplikasi eksternal operasional dan korporat.",
      show: has("workspace.applications"),
    },
    {
      href: "/workspace/drive",
      icon: FolderOpen,
      name: "Work Drive",
      desc: "Folder dan berkas kerja bersama tim.",
      show: has("workspace.drive"),
    },
  ].filter((t) => t.show);

  return (
    <>
      <h1 className="section-title">Halo, {ctx.display_name || ctx.username}</h1>
      <p className="subtitle">{today} — pilih modul untuk mulai bekerja.</p>
      <div className="workspace-grid home-launcher" style={{ marginTop: 18 }}>
        {!tiles.length && <p className="card">Belum ada modul yang dapat diakses. Hubungi admin untuk meminta akses.</p>}
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <Link key={t.href} href={t.href} className="workspace-card">
              <span className="workspace-icon">
                <Icon size={22} />
              </span>
              <strong>{t.name}</strong><ArrowUpRight className="tile-arrow" size={18} aria-hidden />
              <span className="workspace-description">{t.desc}</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}

export default withRequestFeedback(HomePage);
