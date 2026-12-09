import Link from 'next/link';
import { Bus, Plus } from 'lucide-react';
import { staffContext } from '@/lib/bus';
import { LogoFull } from '@/components/Logo';
import MobileNav from '@/components/MobileNav';
import ThemeToggle from '@/components/ThemeToggle';
import GlobalSearch from '@/components/GlobalSearch';
import AccountMenu from '@/components/AccountMenu';
import AppFooter from '@/components/AppFooter';
import ToastStack from '@/components/ToastStack';
import NavLinks from '@/components/NavLinks';
import BottomNav from '@/components/BottomNav';
import NotificationCenter from '@/components/NotificationCenter';

export default async function BrandingLayout({children}:{children:React.ReactNode}) {
  const staff=await staffContext();
  const has=(code:string)=>staff.permissions.includes(code);
  const featureAccess={
    'branding.overview':has('branding.dashboard.view'), 'branding.buses':has('branding.bus.view'),
    'branding.bookings':has('branding.booking.view'), 'branding.history':has('branding.booking.view'),
    'branding.documents':has('branding.documents.view'), 'branding.reports':has('branding.reports.view')
  };
  const navigation={modules:[{code:'branding',name:'Branding TransJogja',enabled:true}],
    moduleAccess:{branding:{read:Object.values(featureAccess).some(Boolean),write:has('branding.booking.manage')}},featureAccess};
  return <>
    <div className="orbs"/><div className="shell">
      <aside className="sidebar"><div className="brand brand-logo"><div style={{width:148}}><LogoFull/></div>
        <div className="oms" style={{fontSize:15,marginTop:2}}>FIMO<span className="grad-text">.</span></div></div>
        <NavLinks {...navigation} permissions={staff.permissions}/>
      </aside>
      <div className="main-col"><header className="app-header"><MobileNav/>
        <div className="app-header-title">Fleet Integrated Management &amp; Operations<span>Trans Jogja</span></div>
        <div className="app-header-actions">{staff.permissions.includes('branding.bus.view') && <GlobalSearch/>}<ThemeToggle/><NotificationCenter canCreateLetter={staff.permissions.includes("branding.documents.manage")}/>
          <AccountMenu displayName={staff.display_name} username={staff.username} roles={[staff.role]}/>
        </div></header>
        <main className="main page-enter">
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
            <h1 className="section-title" style={{margin:'0 0 4px'}}><Bus size={24}/> Branding</h1>{staff.permissions.includes("branding.booking.manage") && <Link href="/branding/bookings?baru=1" className="btn primary" style={{flexShrink:0,whiteSpace:"nowrap"}}><Plus size={17}/> TAMBAH BRANDING</Link>}</div>
          <p className="subtitle" style={{marginBottom:0}}>Penjadwalan branding bus, pricelist, dan kelengkapan administrasi.</p>
          {children}<AppFooter/>
        </main>
      </div>
    </div><ToastStack/><BottomNav {...navigation}/>
  </>;
}
