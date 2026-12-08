import { Bus } from 'lucide-react';
import { staffContext } from '@/lib/bus';
import { LogoFull } from '@/components/Logo';
import MobileNav from '@/components/MobileNav';
import ThemeToggle from '@/components/ThemeToggle';
import GlobalSearch from '@/components/GlobalSearch';
import AccountMenu from '@/components/AccountMenu';
import AppFooter from '@/components/AppFooter';
import ToastStack from '@/components/ToastStack';
import { Sidebar,MobileTabs } from '@/components/BusNavigation';
import { BusBell } from '@/components/BusBell';

export default async function BrandingLayout({children}:{children:React.ReactNode}) {
  const staff=await staffContext();
  return <>
    <div className="orbs"/><div className="shell">
      <aside className="sidebar"><div className="brand brand-logo"><div style={{width:148}}><LogoFull/></div>
        <div className="oms" style={{fontSize:15,marginTop:2}}>FIMO<span className="grad-text">.</span></div></div>
        <Sidebar permissions={staff.permissions}/>
      </aside>
      <div className="main-col"><header className="app-header"><MobileNav/>
        <div className="app-header-title">Fleet Integrated Management &amp; Operations<span>Trans Jogja</span></div>
        <div className="app-header-actions">{staff.permissions.includes('branding.bus.view') && <GlobalSearch/>}<ThemeToggle/><BusBell/>
          <AccountMenu displayName={staff.display_name} username={staff.username} roles={[staff.role]}/>
        </div></header>
        <main className="main page-enter">
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
            <h1 className="section-title" style={{margin:'0 0 4px'}}><Bus size={24}/> Branding</h1></div>
          <p className="subtitle" style={{marginBottom:0}}>Penjadwalan branding bus, pricelist, dan kelengkapan administrasi.</p>
          {children}<AppFooter/>
        </main>
      </div>
    </div><ToastStack/><MobileTabs bus={staff.permissions.includes('branding.bus.view')}/>
  </>;
}
