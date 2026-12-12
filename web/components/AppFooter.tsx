/**
 * Footer watermark resmi aplikasi (ditetapkan owner, revisi 1.0.1):
 * tampil di seluruh halaman aplikasi — shell utama, login, ganti password.
 * Baris versi dibaca dari konstanta APP_VERSION (web/lib/version.ts),
 * satu sumber kebenaran versi; jangan hardcode angka versi di sini.
 */
import {APP_VERSION} from '@/lib/version';

export default function AppFooter() {
  return (
    <footer className="app-footer">
      <div>© 2026 All rights reserved.</div>
      <div>Developed with 💘 by Andhika Febri</div>
      <div className="app-footer-ver">{`FIMO Trans Jogja v.${APP_VERSION}`}</div>
    </footer>
  );
}
