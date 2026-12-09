import {staffContext} from "@/lib/bus";
import {PenaltiesPrototype} from "@/components/spm/WorkflowPrototype";export default async function Page(){const c=await staffContext();if(!c.permissions.includes("spm.view"))return <p>Akses submenu Denda SPM dibatasi untuk akun Anda.</p>;return <PenaltiesPrototype canManage={c.permissions.includes("spm.manage")}/>}
