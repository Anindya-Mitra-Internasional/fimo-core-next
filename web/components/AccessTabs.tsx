import Link from 'next/link';
import type {Staff} from '@/lib/bus';

export default function AccessTabs({staff,active}:{staff:Staff;active:'users'|'modules'}) {
  return <>
    <h1 className="section-title">Manajemen Akses</h1>
    <nav aria-label="Manajemen Akses" style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:18}}>
      {staff.permissions.includes('platform.users.view') &&
        <Link href="/admin/users" aria-current={active==='users'?'page':undefined}
          className={active==='users'?'btn primary':'btn ghost'}>Manajemen User</Link>}
      {staff.role==='superadmin' && staff.permissions.includes('platform.roles.manage') &&
        <Link href="/admin/modules" aria-current={active==='modules'?'page':undefined}
          className={active==='modules'?'btn primary':'btn ghost'}>Status Modul</Link>}
    </nav>
  </>;
}
