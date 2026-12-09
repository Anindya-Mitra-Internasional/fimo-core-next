import { cookies } from 'next/headers';
export async function getSessionContext() {
 const platform=(await cookies()).get('fixture_platform')?.value==='1';
 const auth=(await cookies()).get('fixture_auth')?.value==='1';
 const claim=(await cookies()).get('fixture_claim')?.value==='1';
 const reader=(await cookies()).get('fixture_readonly')?.value==='1';
 const spm=(await cookies()).get('fixture_spm')?.value==='1';
 const booking=(await cookies()).get('fixture_booking')?.value==='1';
 const pricing=(await cookies()).get('fixture_pricing')?.value==='1';
 const permissions=reader?['branding.bus.view']:['branding.bus.view','branding.bus.manage'];
 if(auth)permissions.push('platform.users.view','platform.users.manage','platform.roles.manage');
 if(claim)permissions.push('claim.claim.view','claim.dashboard.view','claim.master.view','claim.master.manage','claim.claim.edit','claim.claim.create','claim.claim.submit','claim.claim.verify','claim.claim.approve','claim.reports.view');
 if(platform)permissions.push('agent.use','claim.claim.view','spm.view','branding.booking.view','claim.claim.approve');
 if(spm) permissions.push('spm.view','spm.manage');
 if(booking) permissions.push('branding.booking.view','branding.booking.manage','branding.booking.add_bus','branding.total.override','branding.documents.view','branding.documents.manage','branding.reports.view','branding.dashboard.view');
 if(pricing) permissions.push('branding.pricing.view');
 if(pricing && !reader) permissions.push('branding.pricing.manage');
 return {displayName:'Staf Uji',username:booking?'uji_booking_manager':'staf_uji',roles:[booking?'booking_manager':reader?'reader':'manager'],
 permissions,
 moduleAccess:{workspace:{read:platform},agent:{read:platform},claim:{read:claim||platform,write:claim},spm:{read:spm,write:spm},branding:{read:true,write:!reader}},featureAccess:{'workspace.applications':platform,'workspace.drive':platform,
 'spm.reconciliation':spm,'spm.overview':spm,'spm.rates':spm,'spm.penalties':spm,'branding.overview':booking,'branding.bookings':booking,'branding.history':booking,'branding.documents':booking,
 'branding.reports':booking,'branding.buses':true}};
}
export const requireContext=getSessionContext;
