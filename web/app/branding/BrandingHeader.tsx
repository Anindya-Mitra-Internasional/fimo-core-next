"use client";

import { Bus, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BrandingHeader({ canCreate }: { canCreate: boolean }) {
  const onBookings = usePathname() === "/branding/bookings";
  return (
    <div className="branding-heading">
      <h1 className="section-title"><Bus size={24} /> Branding</h1>
      {canCreate && !onBookings && (
        <Link href="/branding/bookings?baru=1" className="btn primary">
          <Plus size={17} /> Tambah branding
        </Link>
      )}
    </div>
  );
}
