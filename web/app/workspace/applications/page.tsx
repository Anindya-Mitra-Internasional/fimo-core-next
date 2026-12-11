import {withRequestFeedback} from '@/lib/page-feedback';
import { requireContext } from "@/lib/platform";
import ApplicationCatalog from "@/components/workspace/ApplicationCatalog";
import { APPLICATIONS } from "@/components/workspace/catalog";
async function ApplicationHubPage(){const ctx=await requireContext('workspace.applications');const visible=APPLICATIONS.filter(row=>ctx.permissions.includes('workspace.app.'+row.icon));return <><h1 className="section-title">Application Hub</h1><p className="subtitle">Akses cepat ke aplikasi eksternal operasional dan korporat.</p><ApplicationCatalog visible={visible}/></>}

export default withRequestFeedback(ApplicationHubPage);
