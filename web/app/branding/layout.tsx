import {withRequestFeedback} from '@/lib/page-feedback';
import './campaigns.css';
import BrandingHeader from './BrandingHeader';
import { staffContext } from '@/lib/bus';
import StaffShell from '@/components/StaffShell';
async function BrandingLayout({children}:{children:React.ReactNode}) {
 const staff=await staffContext();
 const canCreate = staff.permissions.includes("branding.booking.view") && staff.permissions.includes("branding.booking.manage");
 return (
   <StaffShell>
     <BrandingHeader canCreate={canCreate} />
     {children}
   </StaffShell>
 );
}

export default withRequestFeedback(BrandingLayout);
