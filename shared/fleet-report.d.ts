type Area = 'Outdoor' | 'Indoor';
export interface FleetColumn {key:string; label:string; area:Area}
export type Status = 'empty'|'live'|'booked'|'ending'|'unavailable';
export interface Placement {
  id:string; placement:string; material:string; company:string|null; reference:string;
  start:string; end:string; amount:string|null; workflow:string; currentPeriod:boolean; status:'live'|'booked'|'ending';
}
export interface FleetCell {status:Status; entries:Placement[]}
export interface FleetBus {
  id:string; route:string|null; hull:string|null; plate:string; type:string|null; entries:Placement[];
}

export interface FleetReport {
  rows:(FleetBus & {cells:FleetCell[]})[]; columns:FleetColumn[]; routes:string[];
  brands:string[]; statusLabels:Record<Status,string>; totalFleet:number;
}
