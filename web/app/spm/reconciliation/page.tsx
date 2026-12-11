import {RequestError,failureMessage} from '@/lib/request-error';
import {withRequestFeedback} from '@/lib/page-feedback';
import {staffContext} from "@/lib/bus";
import {ReconciliationPrototype} from "@/components/spm/WorkflowPrototype";async function Page(){const c=await staffContext();if(!c.permissions.includes("spm.view"))throw new RequestError(403,failureMessage(403,"spm.view"));return <ReconciliationPrototype canManage={c.permissions.includes("spm.manage")}/>}

export default withRequestFeedback(Page);
