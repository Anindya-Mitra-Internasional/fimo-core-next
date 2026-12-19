// Presentation preflight only. NestJS remains the authority on every data request.
export function pagePermissions(path:string):string[]{
  const exact:Record<string,string[]>={
    '/':['platform.dashboard.view'],'/home':['platform.home.view'],
    '/search':['platform.search.view'],'/notifications':['platform.notifications.view'],
    '/photo-stamp':['photo_stamp.view'],'/agent':['agent.use'],
    '/admin/modules':['platform.roles.manage'],
    '/workspace/applications':['workspace.applications'],'/workspace/drive':['workspace.drive'],
    '/branding':['branding.dashboard.view'],'/branding/buses':['branding.bus.view'],
    '/branding/pricing':['branding.pricing.view'],'/branding/documents':['branding.documents.view'],
    '/branding/rekap-bus':['branding.reports.view'],'/branding/pendapatan':['branding.reports.view'],
    '/branding/pendapatan/klaim':['branding.reports.view'],'/branding/surat-berakhir':['branding.documents.view'],
    '/branding/alokasi':['branding.reports.view'],
  };
  if(exact[path])return exact[path];
  if(path==='/login'||path==='/change-password')return [];
  if(path.startsWith('/admin/users'))return ['platform.users.view'];
  if(path.startsWith('/cms/'))return ['cms.view'];
  if(path.startsWith('/operasional/'))return ['operasional.view'];
  if(path==='/spm'||path.startsWith('/spm/'))return ['spm.view'];
  if(['/branding/bookings','/branding/history','/branding/kanban'].includes(path))return ['branding.booking.view'];
  if(path==='/claim'||path.startsWith('/claim/')){
    const permission=path==='/claim/reports'?'claim.reports.view':path==='/claim/master'?'claim.master.view':
      path==='/claim/verify'?'claim.claim.verify':path==='/claim'?'claim.dashboard.view':'claim.claim.view';
    return [...new Set([permission,...(path==='/claim/new'?['claim.claim.create']:[])])];
  }
  return [];
}
