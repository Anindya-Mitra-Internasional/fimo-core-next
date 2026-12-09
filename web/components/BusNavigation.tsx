'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bus, ChevronDown, Home, LayoutDashboard, Tags, X } from 'lucide-react';

const route='/branding/buses';
export function Sidebar({permissions}:{permissions:string[]}) {
  const path=usePathname();
  const manage=permissions.includes('branding.bus.manage');
  const bus=permissions.includes('branding.bus.view');
  const pricing=permissions.includes('branding.pricing.view');
  const [open,setOpen]=useState(true);
  function closeDrawer() { document.body.classList.remove('nav-open'); }
  return <>
    <span className="nav-item" aria-disabled="true"><LayoutDashboard size={18}/> Dashboard</span>
    <div className="nav-label">Modul</div>
    {bus && <div><button className="nav-group-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Bus size={15}/><span style={{flex:1,textAlign:'left'}}>Branding TransJogja</span><ChevronDown size={14} className={open?'chev open':'chev'}/>
    </button>
    <div className={'nav-submenu '+(open?'is-open':'')} inert={!open} aria-hidden={!open}>
      <div className="nav-submenu-inner"><Link className={"nav-item sub"+(path===route?" active":"")} href={route} onClick={closeDrawer} aria-current={path===route?"page":undefined}><Bus size={16}/> Bus</Link></div>
    </div>
    </div>}
    {(manage || pricing) && <div className="nav-label">Setting</div>}
    {pricing && <Link className={'nav-item'+(path==='/branding/pricing'?' active':'')} href="/branding/pricing" onClick={closeDrawer}><Tags size={18}/> Pricelist &amp; Tarif</Link>}
    {manage && bus && <Link className={'nav-item'+(path===route?' active':'')} href={route} onClick={closeDrawer}><Bus size={18}/> Data Bus</Link>}
  </>;
}
export function MobileTabs({bus}:{bus:boolean}) {
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    function escape(e:KeyboardEvent) { if(e.key==='Escape') setOpen(false); }
    if(open) document.addEventListener('keydown',escape);
    return ()=>document.removeEventListener('keydown',escape);
  },[open]);
  return <>
    {open && <div className="tab-sheet-wrap">
      <div className="tab-sheet-backdrop" onClick={()=>setOpen(false)}/>
      <div className="tab-sheet" role="dialog" aria-label="Menu Branding TransJogja">
        <div className="tab-sheet-head"><span>Branding TransJogja</span><button aria-label="Tutup menu" onClick={()=>setOpen(false)}><X size={17}/></button></div>
        <div className="tab-sheet-grid"><Link className="tab-tile" href={route} onClick={()=>setOpen(false)}>
          <span className="tab-tile-icon"><Bus size={20}/></span><span className="tab-tile-label">Bus</span>
        </Link></div>
      </div>
    </div>}
    <nav className="bottom-nav" aria-label="Navigasi utama mobile">
      <a aria-disabled="true"><Home size={21}/><span>Home</span></a>
      {bus && <button className="active" aria-expanded={open} onClick={()=>setOpen(!open)}><Bus size={21} strokeWidth={2.4}/><span>Branding</span></button>}
    </nav>
  </>;
}
