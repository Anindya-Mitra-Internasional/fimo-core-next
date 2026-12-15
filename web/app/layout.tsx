import { cookies } from "next/headers";
import type { Metadata, Viewport } from "next";
import NavigationFeedback from "@/components/NavigationFeedback";
import RequestFeedback from "@/components/RequestFeedback";
import PwaRegister from "@/components/PwaRegister";
import "./globals.css";
import "./interface.css";

export const metadata: Metadata = {
  title: "FIMO — Trans Jogja",
  appleWebApp: { capable: true, title: "FIMO", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#177245",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const rawTheme = cookieStore.get("oms-theme")?.value;
  // Hanya "dark" yang diterima selain light; nilai lama/invalid (termasuk
  // cookie tema ketiga yang sudah dihapus, v2.9.3) fallback ke light.
  const theme = rawTheme === "dark" ? rawTheme : "light";
  return (
    <html lang="id" data-theme={theme}>
      <head><link rel="preload" href="/fonts/urbanist.woff2" as="font" type="font/woff2" crossOrigin="anonymous" /></head>
      <body>
        {children}
        <RequestFeedback /><NavigationFeedback /><PwaRegister />
      </body>
    </html>
  );
}
