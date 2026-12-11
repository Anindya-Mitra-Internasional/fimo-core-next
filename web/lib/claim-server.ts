import {RequestError,failureMessage} from './request-error';
import {apiRequest,staffContext} from './bus';
export async function requireContext(permission:string){
  const staff=await staffContext();if(!staff.permissions.includes(permission))throw new RequestError(403,failureMessage(403,permission));return staff;
}
export async function claimRead<T>(path:string):Promise<T>{
  const res=await apiRequest('/claim/'+path);if(!res.ok)throw new Error('Gagal membaca data Klaim.');return res.json();
}
export interface ClaimMasterRow{id:string;code:string;name:string;title:string;level:number;is_input:boolean;category_type:string;document_type_id:string;cost_category_id:string;is_mandatory:boolean;max_size_bytes:number;is_default:boolean;signatory_name:string}
export type Masters=Record<'vehicles'|'regulations'|'docTypes'|'categories'|'requirements'|'templates',ClaimMasterRow[]>;
export interface ClaimRow{id:string;claim_number:string;operator_name:string;status:string;period_month:number;period_year:number;current_version:number;calculated_subsidy:string;calculated_verified_subsidy:string|null;total_operational_cost:string;unpaid:string|null;created_at:string;}
export interface DetailBundle {
  claim:ClaimRow & {notes:string;pic_name:string;pic_position:string;profit_percentage:string;verified_at:string|null;submitted_by:string|null;
    approved_by:string|null;archived_at:string|null;vehicle_name:string;regulation_title:string;total_direct_cost:string;total_indirect_cost:string;
    total_base_cost:string;total_profit:string;total_supporting_cost:string;total_revenue:string;total_verified_operational_cost:string|null};
  items:{id:string;cost_category_id:string;category:{code:string;name:string;level:number;category_type:string};tax_type:string;tax_rate:number;
    nominal_base:string;calculated_tax:string;calculated_total:string;verified_amount:string|null;unpaid:string|null;completion_status:string}[];
  revenues:{id:string;revenue_code:string;revenue_name:string;category:string;nominal:string;verified_amount:string|null;unpaid:string|null}[];
  documents:{id:string;claim_item_id:string;document_type_id:string;original_filename:string}[];
  requirements:ClaimMasterRow[];versions:{version_number:number;revision_reason:string|null}[];
  validation:{isValid:boolean;blockingErrors:string[];warnings:string[];itemIssues:{code:string;name:string;missing:number;missingDocs:string[]}[]};
}
