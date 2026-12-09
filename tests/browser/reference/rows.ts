import {readFileSync} from 'node:fs';
export async function createClient() {
  return {from(table:string) {
    const file=process.env.FIXTURE_ROWS!;
    const data=table==='branding_nota_dinas'?JSON.parse(readFileSync(file.replace('fixtures.json','notas.json'),'utf8')):table==='spm_violation_rates'?JSON.parse(readFileSync(file.replace('fixtures.json','rates.json'),'utf8')):table==='branding_buses'?JSON.parse(readFileSync(file,'utf8')):
      table==='branding_bookings'?JSON.parse(readFileSync(file.replace('fixtures.json','bookings.json'),'utf8')):[];
    const query={
      data,
      gte(){return query;},lt(){return query;},or(){return query;},select(){return query;},eq(){return query;},range(){return query;},in(){return query;},limit(){return query;},
      order(key:string,opts:{ascending:boolean}={ascending:true}) {
        data.sort((a:Record<string,unknown>,b:Record<string,unknown>)=>String(a[key]??'').localeCompare(String(b[key]??''))*(opts.ascending?1:-1));
        return query;
      },
      maybeSingle(){return {data:table==='branding_pricing_config'?JSON.parse(readFileSync(file.replace('fixtures.json','pricing.json'),'utf8')):null};},
    };
    return query;
  }};
}
