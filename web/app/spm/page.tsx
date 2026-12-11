import {RequestError,failureMessage} from '@/lib/request-error';
import {withRequestFeedback} from '@/lib/page-feedback';
import { staffContext } from "@/lib/bus";

import SpmPrototype from "@/components/spm/SpmPrototype";
async function SpmPage(){const ctx=await staffContext();if(!ctx.permissions.includes("spm.view"))throw new RequestError(403,failureMessage(403,"spm.view"));return <><h1 className="section-title">Denda SPM</h1><p className="subtitle">Dashboard pengelolaan dan monitoring pelanggaran.</p><SpmPrototype/></>}

export default withRequestFeedback(SpmPage);
