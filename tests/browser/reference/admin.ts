import {readFileSync} from 'node:fs';
// Synthetic transport for pinned stable presentation only.
export function createAdminClient(){return {from(table:string){
 const users=JSON.parse(readFileSync(process.env.FIXTURE_ROWS!.replace('fixtures.json','users.json'),'utf8'));
 let data=table==='profiles'?users:table==='user_roles'?users.map((u:{id:string;role:string;active:boolean})=>({user_id:u.id,roles:{code:u.role},profiles:{active:u.active}})):[];
 const q={get data(){return data;},select(){return q;},order(){return q;},eq(key:string,value:unknown){data=data.filter((r:Record<string,unknown>)=>r[key]===value);return q;},single(){return {data:data[0]??null};}};
 return q;
}};}
