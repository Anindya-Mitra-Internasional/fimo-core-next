import {withRequestFeedback} from '@/lib/page-feedback';
import { requireContext } from "@/lib/platform";
import WorkDriveCatalog from "@/components/workspace/WorkDriveCatalog";
import { DOCUMENTS } from "@/components/workspace/catalog";
async function WorkDrivePage(){const ctx=await requireContext('workspace.drive');const visible=DOCUMENTS.filter(row=>ctx.permissions.includes('workspace.drive.'+row.slug));return <><h1 className="section-title">Work Drive</h1><p className="subtitle">Pusat akses dokumen dan referensi kerja eksternal.</p><WorkDriveCatalog visible={visible}/></>}

export default withRequestFeedback(WorkDrivePage);
