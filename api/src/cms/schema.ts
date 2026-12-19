import {z} from 'zod';

export const slug=z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const label=z.string().max(300).refine(s=>s.trim().length>0,'Wajib diisi');
const text=z.string().max(40000);
const amount=z.number().int('Gunakan rupiah bulat.').nonnegative('Nilai tidak boleh negatif.').max(2_147_483_647);
const latitude=z.number().min(-90).max(90);
const longitude=z.number().min(-180).max(180);
const coord=z.tuple([latitude,longitude]);
const card=z.strictObject({id:slug,name:label,holder:label,price:amount,balance:amount});
const link=z.string().max(1000).regex(/^(?:https:\/\/[^\s\\]+|#[a-z0-9-]+|(?:mailto|sms|tel):[^\s]+)$/i);
const asset=z.union([
 z.strictObject({path:z.string().regex(/^\/(?:media\/[a-z0-9_-]+\.webp|cards\/[a-z0-9_-]+\.png|[a-z0-9-]+\.pdf)$/)}),
 z.strictObject({assetId:z.uuid()})
]);
export const kind=z.enum(['news','page','setting','media','route','stop','trial','fare','policy']);
const base={id:slug,position:z.number().int().min(0).max(100000)};
export const item=z.discriminatedUnion('kind',[
 z.strictObject({...base,kind:z.literal('news'),body:z.strictObject({
   title:label,body:text,date:z.iso.date().nullable(),type:z.enum(['news','event']),image:slug.nullable(),alt:z.string().max(300)})}),
 z.strictObject({...base,kind:z.literal('page'),body:z.strictObject({title:label,body:text})}),
 z.strictObject({...base,kind:z.literal('setting'),body:z.strictObject({title:label,value:text,href:link.nullable()})}),
 z.strictObject({...base,kind:z.literal('media'),body:z.strictObject({title:label,alt:label,source:asset})}),
 z.strictObject({...base,kind:z.literal('stop'),body:z.strictObject({name:label,lat:latitude.nullable(),lon:longitude.nullable(),transfer:z.boolean()})}),
 z.strictObject({...base,kind:z.literal('trial'),body:z.strictObject({name:label,outbound:coord,inbound:coord})}),
 z.strictObject({...base,kind:z.literal('route'),body:z.strictObject({
   origin:label,destination:label,minutes:z.number().int().min(1,'Minimal 1 menit.').max(1440,'Maksimal 1.440 menit.'),color:z.string().regex(/^#[a-fA-F0-9]{6}$/),
   darkLabel:z.boolean(),direction:label,stops:z.array(slug).max(2000)})}),
 z.strictObject({...base,kind:z.literal('fare'),body:z.strictObject({
   type:label,regular:amount,electric:amount.nullable(),note:z.string().max(500),card:card.nullable()})}),
 z.strictObject({...base,kind:z.literal('policy'),body:z.strictObject({
   transitMinutes:z.number().int().positive(),childTicket:z.strictObject({age:amount,height:amount}),
   baggageSize:label,salesStops:z.array(label).min(1),passDurations:z.array(label).min(1)})})
]);
export type Item=z.infer<typeof item>;
// A card or map can change without changing the referencing fare or route.
export function transport(items:Item[]){
 const media=new Set(['peta-jaringan','uji-coba-l2']);
 for(const row of items)if(row.kind==='fare'&&row.body.card)media.add(row.body.card.id);
 return items.filter(x=>['stop','route','trial','fare','policy'].includes(x.kind)
   || (x.kind==='media'&&media.has(x.id))
   || (x.kind==='setting'&&x.id==='attribution')
   || (x.kind==='page'&&['layanan','transit','anak','trial','kartu','jtp','bayar','jalur'].includes(x.id)));
}

export function publicationIssues(items:Item[]){
 const issues:string[]=[];
 const ids=(name:string)=>new Set(items.filter(x=>x.kind===name).map(x=>x.id));
 const media=ids('media'), stops=ids('stop'), used=new Set<string>();
 const cards=new Set<string>(), types=new Set<string>(), keys=new Set<string>();
 if(!ids('route').size)issues.push('Tambahkan jalur aktif.');
 if(!ids('fare').size)issues.push('Tambahkan tarif.');
 if(!stops.has('p2-471'))issues.push('Halte beranda p2-471 tidak tersedia.');
 if(ids('policy').size!==1)issues.push('Diperlukan satu ketentuan tarif.');
 for(const row of items){
   const key=row.kind+'/'+row.id;
   if(keys.has(key))issues.push('ID ganda '+key);
   keys.add(key);
   switch(row.kind){
    case 'route': {
     const path=row.body.stops;
     if(path[0]!==path.at(-1)||new Set(path).size<2)issues.push('Jalur '+row.id+' harus kembali ke halte awal dan memuat minimal dua halte berbeda.');
     path.forEach((id,i)=>{
       if(!stops.has(id))issues.push('Jalur '+row.id+' posisi '+(i+1)+', halte '+id+' tidak ditemukan.');
       used.add(id);
     });
     break;
    }
    case 'stop': {
     const {lat,lon}=row.body;
     if((lat===null)!==(lon===null))issues.push('Halte '+row.id+' memerlukan pasangan koordinat.');
     break;
    }
    case 'fare': {
     const type=row.body.type.trim().toLowerCase(), c=row.body.card;
     if(types.has(type))issues.push('Jenis tarif ganda '+type);
     types.add(type);
     if(c){
       if(cards.has(c.id))issues.push('Kartu ganda '+c.id);
       cards.add(c.id);
       if(!media.has(c.id))issues.push('Gambar kartu '+c.id+' belum tersedia.');
       if(c.balance>c.price)issues.push('Saldo kartu '+c.id+' melebihi harga.');
     }
     break;
    }
    case 'news':
     if(row.body.image && (!media.has(row.body.image)||!row.body.alt.trim()))issues.push('Periksa gambar dan teks alternatif '+key);
     break;
   }
 }
 for(const id of stops)if(!used.has(id))issues.push('Halte '+id+' belum terhubung ke jalur.');
 return issues;
}
