import {staffContext} from "@/lib/bus";
import {ReconciliationPrototype} from "@/components/spm/WorkflowPrototype";export default async function Page(){const c=await staffContext();if(!c.permissions.includes("spm.view"))return <p>Akses submenu Rekonsiliasi SPM dibatasi untuk akun Anda.</p>;return <ReconciliationPrototype canManage={c.permissions.includes("spm.manage")}/>}
