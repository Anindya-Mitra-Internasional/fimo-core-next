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

export default async function StaffShell({children}:{children:React.ReactNode}) {
  const staff=await staffContext();
  const has=(code:string)=>staff.permissions.includes(code);
  const featureAccess={
    'branding.overview':has('branding.dashboard.view'), 'branding.buses':has('branding.bus.view'),
    'branding.bookings':has('branding.booking.view'), 'branding.history':has('branding.booking.view'),
    'branding.documents':has('branding.documents.view'), 'branding.reports':has('branding.reports.view')
  };
  const navigation={modules:[{code:'branding',name:'Branding TransJogja',enabled:true},{code:'spm',name:'Denda SPM',enabled:true}],
    moduleAccess:{branding:{read:Object.values(featureAccess).some(Boolean),write:has('branding.booking.manage')},spm:{read:has('spm.view'),write:has('spm.manage')}},featureAccess};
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
          {children}<AppFooter/>
        </main>
      </div>
    </div><ToastStack/><BottomNav {...navigation}/>
  </>;
}
