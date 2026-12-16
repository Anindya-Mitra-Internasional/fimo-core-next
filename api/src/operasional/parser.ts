export const metrics = {
  'Load Factor': 'load_factor', Ritase: 'ritase', 'Head Way': 'headway_menit',
  'Kec Rata2': 'kecepatan_kmj', RTT: 'rtt_menit', 'Km Tempuh': 'km_tempuh',
  'Jml Penumpang': 'penumpang',
} as const;
export type Tab = keyof typeof metrics | 'Pendapatan';
export const tabs: Tab[] = [...Object.keys(metrics) as (keyof typeof metrics)[], 'Pendapatan'];
export type Values = {values?: unknown[][]};
export type Point = {periode:string; label:string; value:number; metric:string};
export class SheetFormatError extends Error {
  constructor(tab:Tab){ super('Periksa struktur atau isi tab '+tab+'.'); }
}
const months = ['jan','feb','mar','apr','mei','jun','jul','agu','sep','okt','nov','des'];
const text = (v:unknown)=>String(v??'').trim().replace(/\s+/g,' ');
const money = /\b(?:nominal|rupiah|rp|idr|nilai|omzet|pendapatan|revenue|tarif)\b/i;
const count = /\b(?:transaksi|penumpang|pnp|trx)\b/i;
const total = /^(?:grand total|jumlah|total|rata[- ]?rata|rerata|semua trayek)(?:\s+.*)?$/i;

function numberValue(raw:unknown, metric:string) {
  let s=text(raw);
  if(metric.endsWith('_menit')){
    const time=/^(\d{1,3}):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
    if(time)return +time[1]*60 + +time[2] + Number(time[3]??0)/60;
  }
  if(metric==='load_factor')s=s.replace(/\s*%$/,'');
  // values.get uses Indonesian formatted values. A numeric cell already has its native unit.
  if(typeof raw==='string' && /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))s=s.replaceAll('.','');
  if(!/^\d+([.,]\d+)?$/.test(s))return null;
  const n=Number(s.replace(',','.'));
  if(!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER)return null;
  return ['ritase','penumpang','transaksi'].includes(metric)&&!Number.isInteger(n)?null:n;
}

function monthIndex(cell:string){
  const name=cell.toLowerCase().replace(/\s+20\d\d$/,'');
  if(!/^(jan(uari)?|feb(ruari)?|mar(et)?|apr(il)?|mei|jun(i)?|jul(i)?|agu(stus)?|sep(tember)?|okt(ober)?|nov(ember)?|des(ember)?)$/.test(name))return -1;
  return months.indexOf(name.slice(0,3));
}

// A year can head a block or sit above the first month of each 12-column group.
export function parseTab(tab:Tab, response:Values, defaultYear=''){
  if(tab==='Pendapatan'){const paired=parsePaymentsPaired(response,defaultYear);if(paired)return paired;}
  const payments=tab==='Pendapatan';
  const metric=payments?'transaksi':metrics[tab];
  const rows=response?.values;
  const fail=()=>{throw new SheetFormatError(tab);};
  if(!Array.isArray(rows))throw new SheetFormatError(tab);
  const points:Point[]=[], warnings:string[]=[];
  const seen=new Set<string>();
  let year=defaultYear, section='', labelColumn=0, firstMonth=0, headerRow=0;
  let periods:string[]=[];let periodColumns:number[]=[];
  let awaitingHeader=false;
  for(const [index,row] of rows.entries()){
    if(!Array.isArray(row))fail();
    const cells=row.map(text);
    const first=cells.find(Boolean);
    if(!first)continue;
    const start=cells.findIndex(c=>monthIndex(c)>=0);
    if(start>=0){
      if(start===0||monthIndex(cells[start])!==0)fail();
      const prefix=cells.slice(0,start);
      const inlineYear=prefix.join(' ').match(/\b20\d\d\b/)?.[0];
      if(inlineYear)year=inlineYear;
      awaitingHeader=false;
      labelColumn=prefix.findIndex(c=>payments?/pembayaran|metode|jenis|tipe|bank/i.test(c):/trayek|jalur|koridor|rute|bulan|transaksi/i.test(c));
      if(labelColumn<0)fail();
      if(payments){
        const heading=prefix.join(' ');
        if(money.test(heading))section='money';
        else if(count.test(heading))section='count';
        else if(!section || periods.length)section='explicit';
      }
      periods=[];periodColumns=[];
      firstMonth=start;
      headerRow=index+1;
      const above=rows[index-1]??[];
      for(let j=start;j<cells.length;j++){
        const month=monthIndex(cells[j]);
        if(month<0){
          if(cells.slice(j).some(c=>monthIndex(c)>=0))fail();
          break;
        }
        if(month===(periods.length-1)%12 && periods.length%12!==0)continue; // header bulan dobel (mis. Juli x2): kolom duplikat dilewati
        if(month!==periods.length%12)fail();
        const explicit=cells[j].match(/20\d\d$/)?.[0];
        if(month===0)year=explicit??text(above[j]).match(/^(20\d\d)$/)?.[0]??(periods.length?'':year);
        if(!year||(explicit && explicit!==year))fail();
        periods.push(year+'-'+String(month+1).padStart(2,'0')+'-01');periodColumns.push(j);
      }
      if(!periods.length||periods.length%12!==0||new Set(periods).size!==periods.length)fail();
      continue;
    }
    const title=cells.join(' ').trim();
    const headingYear=title.match(/\b20\d\d\b/)?.[0];
    if(headingYear && (cells.filter(Boolean).length===1||cells.filter(Boolean).every(c=>/^20\d\d$/.test(c)))){
      year=headingYear;
      periods=[];
      awaitingHeader=true;
      if(payments)section=money.test(title)?'money':count.test(title)?'count':'';
      continue;
    }
    if(payments && cells.filter(Boolean).length===1 && (money.test(first)||count.test(first))){
      section=money.test(first)?'money':'count';
      continue;
    }
    if(headerRow && (/^data\b/i.test(first)||first.startsWith('*')))break;
    if(/^(jumlah|rata\s*-?\s*rata|total)\b/i.test(first))continue;
    if(!periods.length)continue;
    const prefix=cells.slice(0,firstMonth).join(' ');
    if(payments && (money.test(prefix)||section==='money'))continue;
    let label=cells[labelColumn]??'';
    if(!label)continue; // baris kosong/sisa rumus di luar blok data
    if(payments){
      if(/^(?:grand total|total|jumlah|rata[- ]?rata)$/i.test(label)||/^total\s/i.test(label))continue;
      if(section!=='count'&&!count.test(prefix))fail();
      label=label.replace(/^(?:(?:jumlah|jml)\s+)?(?:transaksi|penumpang|pnp|trx)\s*[-:]?\s*/i,'');
      if(!label||!/[a-z]/i.test(label))fail();
    }else if(total.test(label)){
      const additive=['ritase','km_tempuh','penumpang'].includes(metric);
      if(additive===/^(rata|rerata)/i.test(label))continue;
      label='Semua trayek';
    }
    if(label.length>100)fail();
    if(/^\d{4,}$/.test(label))continue; // sisa angka total tanpa label trayek
    if(seen.has(periods[0]+'|'+label.toLowerCase())){warnings.push(tab+': blok berikutnya diabaikan mulai baris '+(index+1));break;}
    label=label.replace(/\bpt\.?\s+era\b/gi,'Vendor Outsourcing SDM');
    for(const [offset,periode] of periods.entries()){
      const value=numberValue(row[periodColumns[offset]],metric);
      const key=periode+'|'+label.toLowerCase();
      if(seen.has(key))fail();
      seen.add(key);
      if(value===null){
        warnings.push(tab+' baris '+(index+1)+' kolom '+(periodColumns[offset]+1));
      }else points.push({periode,label,metric,value});
    }
  }
  if(awaitingHeader||!headerRow||!points.length)fail();
  return {points,warnings};
}

// Tab Pendapatan asli: bulan berpasangan kolom Penumpang|Nominal.
// Hanya kolom Penumpang dibaca; Nominal tidak pernah disentuh.
function parsePaymentsPaired(response:Values, defaultYear:string){
  const rows=response?.values; if(!Array.isArray(rows))return null;
  for(let h=0;h<rows.length-1;h++){
    const head=(rows[h]??[]).map(text), sub=(rows[h+1]??[]).map(text);
    const monthCols:number[]=[];
    head.forEach((c,j)=>{if(monthIndex(c)>=0)monthCols.push(j);});
    if(monthCols.length<1)continue;
    if(monthCols.some((j,i)=>monthIndex(head[j])!==i%12))continue;
    if(!monthCols.every(j=>/penumpang|transaksi|pnp/i.test(sub[j]??'')&&/nominal/i.test(sub[j+1]??'')))continue;
    const labelColumn=head.findIndex(c=>/jenis|tipe|pembayaran|metode/i.test(c));
    if(labelColumn<0)continue;
    const year=defaultYear||head.join(' ').match(/\b20\d\d\b/)?.[0]||'';
    if(!year)throw new SheetFormatError('Pendapatan');
    const points:Point[]=[],warnings:string[]=[],seen=new Set<string>();
    for(let r=h+2;r<rows.length;r++){
      const cells=(rows[r]??[]).map(text);
      const label=cells[labelColumn]??'';
      if(!label)continue;
      if(/^(grand total|total|jumlah|rata[- ]?rata)\b/i.test(label))continue;
      monthCols.forEach((j,i)=>{
        const periode=year+'-'+String(i%12+1).padStart(2,'0')+'-01';
        const key=periode+'|'+label.toLowerCase();
        if(seen.has(key))throw new SheetFormatError('Pendapatan');
        seen.add(key);
        const value=numberValue(rows[r][j],'transaksi');
        if(value===null)warnings.push('Pendapatan baris '+(r+1)+' kolom '+(j+1));
        else points.push({periode,label,metric:'transaksi',value});
      });
    }
    if(!points.length)throw new SheetFormatError('Pendapatan');
    return {points,warnings};
  }
  return null;
}
