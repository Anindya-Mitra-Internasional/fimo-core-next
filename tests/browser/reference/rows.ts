import { readFileSync } from 'node:fs';
export async function createClient() {
  return {
    from: (table:string) => ({
      select: () => ({
        order: (key:string, opts:{ascending:boolean}) => {
          if(table==='branding_pricing_config') return {limit:()=>({maybeSingle:()=>({data:JSON.parse(readFileSync(process.env.FIXTURE_ROWS!.replace('fixtures.json','pricing.json'),'utf8'))})})};
          if (table!=='branding_buses') return {limit:()=>({maybeSingle:()=>({data:null})})};
          const data=JSON.parse(readFileSync(process.env.FIXTURE_ROWS!,'utf8'));
          return {data:data.sort((a:any,b:any)=>String(a[key]??'').localeCompare(String(b[key]??''))*(opts.ascending?1:-1))};
        }
      })
    })
  };
}
