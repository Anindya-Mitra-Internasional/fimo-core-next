import {sql} from 'drizzle-orm';
import {db} from './db';

import type {FleetColumn,FleetBus,FleetCell,FleetReport} from '../../shared/fleet-report';
const columns:FleetColumn[] = [
  {key:'FULL_BODY',label:'Full Body',area:'Outdoor'},
  {key:'LEFT_BODY',label:'Left Body',area:'Outdoor'},
  {key:'RIGHT_BODY',label:'Right Body',area:'Outdoor'},
  {key:'BACK_BODY',label:'Back Body',area:'Outdoor'},
  {key:'SIDE_BODY',label:'Side Body (sisi belum tercatat)',area:'Outdoor'},
  {key:'HANDGRIP',label:'Handgrip',area:'Indoor'},
  {key:'SEAT_COVER',label:'Cover Kursi',area:'Indoor'},
  {key:'ACRYLIC_CENTER',label:'Akrilik Tengah',area:'Indoor'},
  {key:'ACRYLIC_DRIVER',label:'Akrilik Belakang Pengemudi',area:'Indoor'},
  {key:'CEILING_PANEL',label:'Ceiling Panel',area:'Indoor'},
];
export const statusLabels = {empty:'Kosong',live:'Berjalan',booked:'Booking',ending:'Akan habis ≤ 30 hari',unavailable:'Tidak tersedia'} as const;
export function prepareFleet(buses:FleetBus[], query:Record<string,string>):FleetReport{
  const visible=columns.filter(c=>c.key!=='SIDE_BODY'||buses.some(b=>b.entries.some(e=>e.placement===c.key)));
  const unique=(values:(string|null)[])=>[...new Set(values.filter((s):s is string=>!!s))].sort((a,b)=>a.localeCompare(b,'id',{numeric:true}));
  const routes=unique(buses.map(b=>b.route));
  const brands=unique(buses.flatMap(b=>b.entries.map(e=>e.material)));
  const term=(query.q||'').trim().toLocaleLowerCase('id');
  const rows=buses.map(bus=>{
    const slots=(key:string)=>key==='FULL_BODY'?['LEFT_BODY','RIGHT_BODY','BACK_BODY']:
      key==='SIDE_BODY'?['LEFT_BODY','RIGHT_BODY']:[key];
    const occupied=new Set(bus.entries.filter(e=>e.currentPeriod).flatMap(e=>slots(e.placement)));
    const cells=visible.map((col):FleetCell=>{
      const entries=bus.entries.filter(e=>e.placement===col.key);
      if(entries.length)return {status:entries[0].status,entries};
      const unavailable=col.key==='SIDE_BODY'||slots(col.key).some(slot=>occupied.has(slot));
      return {status:unavailable?'unavailable':'empty',entries};
    });
    return {...bus,cells};
  }).filter(bus=>{
    if(query.jalur && bus.route!==query.jalur)return false;
    const matches=bus.cells.some(cell=>cell.entries.length
      ? cell.entries.some(e=>(!query.brand||e.material===query.brand)&&(!query.status||e.status===query.status))
      : !query.brand&&(!query.status||cell.status===query.status));
    if(!matches)return false;
    const terms=[bus.route,bus.hull,bus.plate,bus.type,...bus.cells.flatMap((c,i)=>[
      visible[i].area,visible[i].label,statusLabels[c.status],...c.entries.flatMap(e=>[e.material,e.company,e.reference,e.start,e.end,e.workflow,statusLabels[e.status]])])];
    return !term||terms.join(' ').toLocaleLowerCase('id').includes(term);
  });
  const sortKeys={jalur:'route',lambung:'hull',nopol:'plate',type:'type'} as const;
  const key=sortKeys[query.sort as keyof typeof sortKeys]??'hull';
  rows.sort((a,b)=>(String(a[key]??'￿').localeCompare(String(b[key]??'￿'),'id',{numeric:true})*(query.dir==='desc'?-1:1))||a.plate.localeCompare(b.plate));
  return {rows,columns:visible,routes,brands,statusLabels,totalFleet:buses.length};
}
export async function fleetReport(query:Record<string,string>){
  const data=await db.execute(sql`SELECT b.id,b.route,b.hull_no hull,b.no_polisi plate,b.bus_type type,
    coalesce(jsonb_agg(jsonb_build_object(
      'id',d.id,'currentPeriod',booking_today() BETWEEN g.start_date AND g.end_date,'placement',d.placement,'material',g.brand_name,'company',g.company_name,'reference',g.reference_no,
      'start',g.start_date,'end',g.end_date,'amount',v.effective_snapshot->>'totalWithPpn','workflow',d.status,
      'status',CASE WHEN d.status<>'BERJALAN' OR g.start_date>booking_today() THEN 'booked'
        WHEN g.end_date-booking_today()<=30 THEN 'ending' ELSE 'live' END
    ) ORDER BY g.start_date,g.end_date,d.id) FILTER(WHERE g.id IS NOT NULL),'[]') entries
    FROM buses b LEFT JOIN booking_details d ON d.bus_id=b.id AND d.status<>'SELESAI'
    LEFT JOIN booking_groups g ON g.id=d.group_id AND g.end_date>=booking_today()
    LEFT JOIN booking_values v ON v.id=d.id GROUP BY b.id`);
  return prepareFleet(data.rows as unknown as FleetBus[],query);
}
