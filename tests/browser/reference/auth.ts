import { cookies } from 'next/headers';
export async function getSessionContext() {
 const reader=(await cookies()).get('fixture_readonly')?.value==='1';
 const pricing=(await cookies()).get('fixture_pricing')?.value==='1';
 const permissions=reader?['branding.bus.view']:['branding.bus.view','branding.bus.manage'];
 if(pricing) permissions.push('branding.pricing.view');
 if(pricing && !reader) permissions.push('branding.pricing.manage');
 return {displayName:'Staf Uji',username:'staf_uji',roles:[reader?'reader':'manager'],
 permissions,
 moduleAccess:{branding:{read:true,write:!reader}},featureAccess:{
 'branding.overview':false,'branding.bookings':false,'branding.history':false,'branding.documents':false,
 'branding.reports':false,'branding.buses':true}};
}
export const requireContext=getSessionContext;
