export const appLabels={HOME_SLIDE:"Home Slide App",POPUP:"Pop Up",HOME_POPUP:"Home Slide App + Pop Up"};
export type AppPackage=keyof typeof appLabels;
export type AppPrice={package:AppPackage;months:number;gross:number|null};
export type AppSelection=AppPrice;
export type AppBooking=AppSelection & {id:string;group_id:string;reference_no:string;brand_name:string;company_name:string|null;start:string;end:string;status:string};
export type AppMedia={prices:AppPrice[];bookings:AppBooking[]};

export function packageEnd(start:string,months:number){
  if(!start)return "";
  const date=new Date(start+"T00:00:00Z");
  const month=date.getUTCMonth()+months,year=date.getUTCFullYear();
  const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  return new Date(Date.UTC(year,month,Math.min(last,date.getUTCDate())-1)).toISOString().slice(0,10);
}
