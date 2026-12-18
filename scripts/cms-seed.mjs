// Run after build:api with the trusted website checkout pinned in CMS-WEBSITE-MAPPING.md.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {item,publicationIssues} from '../dist/api/cms/schema.js';
const source=resolve(process.argv[2]);
const read=name=>readFileSync(resolve(source,name),'utf8');
const load=name=>import(pathToFileURL(resolve(source,name+'.js')));
const {network}=await load('network');
const {routes,connections}=await load('routes');
const {trialStops}=await load('trial');
const {news,fares,cards,links,officeAddress,hours,transitMinutes,childTicket,baggageSize,salesStops,passDurations}=await load('service');
const rows=[],counts={};
function add(kind,id,body){
 const position=counts[kind]??0;
 counts[kind]=position+1;
 rows.push(item.parse({kind,id,position,body}));
}
for(const {id,...stop} of network)add('stop',id,stop);
for(const {id,path,...route} of routes)add('route',id,{...route,stops:path.map(s=>s.id)});
trialStops.forEach(([name,outbound,inbound],i)=>add('trial','L2-'+(i+1),{name,outbound,inbound}));
fares.forEach((fare,i)=>add('fare','fare-'+(i+1),{card:null,note:'',...fare}));
add('policy','service',{childTicket,baggageSize,salesStops,passDurations,transitMinutes});
function media(id,alt,path='/media/'+id+'.webp'){
 add('media',id,{title:id,alt,source:{path}});
}
for(const story of news){
 add('news',story.image,{type:'news',date:null,...story});
 media(story.image,story.alt);
}
for(const card of cards)media(card.id,card.name,'/cards/'+card.id+'.png');
const main=read('main.jsx');
for(const [,id,alt] of main.matchAll(/src="\/media\/(\w+)\.webp" alt="([^"]+)"/g))media(id,alt);
for(const [,id,alt] of read('Commercial.jsx').matchAll(/\['(\w+)', '([^']+)'\]/g))media(id,alt);
media('peta-jaringan','Peta jaringan','/peta-jaringan.pdf');
media('uji-coba-l2','Peta uji coba L2','/uji-coba-l2.pdf');
function setting(id,title,value,href=null){add('setting',id,{title,value,href});}
const html=read('index.html');
setting('title','Judul situs',html.match(/<title>(.+?)<\/title>/)[1]);
setting('description','Deskripsi',html.match(/name="description" content="([^"]+)"/)[1]);
setting('lang','Bahasa','id');
setting('icon','Ikon','/mark.svg');
setting('hours','Jam layanan',hours);
setting('address','Alamat kantor',officeAddress);
setting('attribution','Sumber peta','Transport for Yogyakarta, 1 November 2026 (CC BY-SA)','https://s.id/TransitMapYK');
for(const [key,value] of Object.entries(links)){
 [value].flat().forEach(({label,href},i)=>setting(key+(Array.isArray(value)?i:''),key,label,href));
}
for(const [,id,label] of main.matchAll(/\['([a-z]+)', '([^']+)'\]/g))setting('nav-'+id,'Navigasi',label,'#'+id);
// Extract the static editorial lines from this exact JSX revision, without evaluating JSX.
const substitutions={
 transitMinutes,baggageSize,'childTicket.age':childTicket.age,'childTicket.height':childTicket.height,
 "salesStops.slice(0, -1).join(', ')":salesStops.slice(0,-1).join(', '),'salesStops.at(-1)':salesStops.at(-1),
 "passDurations.slice(0, -1).join(', ')":passDurations.slice(0,-1).join(', '),'passDurations.at(-1)':passDurations.at(-1)
};
function page(id,title,file,start,end){
 const body=read(file+'.jsx').split('\n').slice(start-1,end)
  .map(s=>s.replace(/<[^>]*>/g,'').replace(/\{([^}]+)\}/g,(_,key)=>{
    assert.ok(Object.hasOwn(substitutions,key),key);
    return substitutions[key];
  }).trim()).filter(Boolean).join('\n');
 add('page',id,{title,body});
}
page('profil','Profil Perusahaan','main',206,207);
page('sejarah','Sejarah','main',210,214);
page('visi','Visi Misi','main',218,220);
page('jalur','Mau ke mana?','Journey',39,40);
page('komersial','Bawa merek Anda berkeliling Jogja.','Commercial',18,18);
for(const [id,title,start,end] of [
 ['trial','L2 Arsip uji coba Giwangan – Imogiri',15,16],['transit','Cara transit',80,81],
 ['bayar','Cara bayar nontunai',87,88],['anak','Kapan anak perlu tiket?',91,91],
 ['kartu','Kartu langganan',114,116],['jtp','Jogja Travel Pass',122,125],
 ['aturan','Ketentuan penumpang',131,143],['aplikasi','Aplikasi Trans Jogja',162,162],
 ['footer','Trans Jogja',244,244]
])page(id,title,'ServiceInfo',start,end);
for(const [id,title,body] of [
 ['beranda','Naik Trans Jogja','Penghubung Setiap Cerita'],
 ['layanan','Panduan dan tarif','Transit reguler gratis hingga 90 menit sejak pembayaran tiket pertama.\n— Informasi tarif tunai L-1 belum tersedia.'],
 ['berita','Berita','Belum ada berita atau pemberitahuan baru.\nIkuti Trans Jogja di Instagram'],
 ['bantuan','Bantuan','Tanyakan barang tertinggal via WhatsApp\nPengaduan, kritik, dan saran']
])add('page',id,{title,body});
setting('proposal','Komersial','Minta proposal branding',links.office[2].href+'?subject=Proposal%20branding%20Trans%20Jogja');
assert.deepEqual([counts.news,counts.route,counts.stop,network.filter(s=>s.lat!=null).length,
 routes.reduce((n,r)=>n+r.path.length,0),counts.trial,counts.fare,cards.length,counts.media],[3,20,519,517,994,21,5,4,14]);
assert.equal(connections('p2-473','1A').length,8);
assert.deepEqual(publicationIssues(rows),[]);
const json=rows.map(x=>JSON.stringify(x)).join(',\n');
assert.ok(!json.includes('$website$'));
const sql=`-- Generated by scripts/cms-seed.mjs from transjogja-main-website dde5c3a956dd67638f26f671fc418286a8cac601
WITH seeded AS (
 INSERT INTO cms_draft(kind,id,position,body)
 SELECT * FROM jsonb_to_recordset($website$[
${json}
]$website$::jsonb) AS src(kind text,id text,position integer,body jsonb)
 WHERE (SELECT revision FROM cms_state)=0 AND NOT EXISTS(SELECT FROM cms_draft)
 RETURNING id
)
INSERT INTO cms_audit(action,revision,changes)
SELECT 'seed',0,jsonb_build_object('count',count(*),'source','dde5c3a9') FROM seeded HAVING count(*)>0;
`;
const file='db/migrations/0023_cms_seed.sql';
if(process.argv.includes('--check'))assert.ok(readFileSync(file,'utf8')===sql,'Seed berbeda');
else writeFileSync(file,sql);
console.log(counts);
