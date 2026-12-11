import {withRequestFeedback} from '@/lib/page-feedback';
import Link from 'next/link';
import { Bus, Plus } from 'lucide-react';
import { staffContext } from '@/lib/bus';
import StaffShell from '@/components/StaffShell';
async function BrandingLayout({children}:{children:React.ReactNode}) {
 const staff=await staffContext();
 return <StaffShell>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
            <h1 className="section-title" style={{margin:'0 0 4px'}}><Bus size={24}/> Branding</h1>{staff.permissions.includes("branding.booking.manage") && <Link href="/branding/bookings?baru=1" className="btn primary" style={{flexShrink:0,whiteSpace:"nowrap"}}><Plus size={17}/> TAMBAH BRANDING</Link>}</div>
          <p className="subtitle" style={{marginBottom:0}}>Penjadwalan branding bus, pricelist, dan kelengkapan administrasi.</p>
    {children}</StaffShell>;
}

export default withRequestFeedback(BrandingLayout);
