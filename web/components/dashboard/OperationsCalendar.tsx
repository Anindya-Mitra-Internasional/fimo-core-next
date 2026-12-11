"use client";
import {clientFetch} from '@/lib/client-request';

import {countDashboardEvent,type DashboardAnalytics} from "@/lib/dashboard-analytics";
import FullCalendar from "@fullcalendar/react";
import dayGrid from "@fullcalendar/daygrid";
import list from "@fullcalendar/list";
import indonesian from "@fullcalendar/core/locales/id";
import { useEffect, useRef, useState } from "react";

type Entry = { day: string; category: string; title: string; href: string };
const colors: Record<string,string> = {
  Branding:"#22754e", SPM:"#884c21", "Denda SPM":"#a63439", "Klaim subsidi":"#3655a0",
  "Klaim branding":"#645090", "Nota Dinas":"#256879"
};

export default function OperationsCalendar({today, categories, analytics}:{today:string;categories:string[];analytics:DashboardAnalytics|null}) {
  const [range,setRange] = useState({start:"",end:""});
  const [selected,setSelected] = useState(today);
  const [filter,setFilter] = useState("");
  const [entries,setEntries] = useState<Entry[]>([]);
  const [status,setStatus] = useState("");
  const [retry,setRetry] = useState(0);
  const calendar = useRef<FullCalendar>(null);

  useEffect(()=>{
    if (window.matchMedia("(max-width: 700px)").matches) calendar.current?.getApi().changeView("listWeek");
  },[]);
  useEffect(()=>{
    if (!range.start) return;
    const abort = new AbortController();
    setStatus("Memuat agenda…");
    setEntries([]);
    clientFetch("/api/dashboard/calendar?"+new URLSearchParams(range),{signal:abort.signal,cache:"no-store"})
      .then(async response=>{
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!abort.signal.aborted) { setEntries(rows); setStatus(""); }
      }).catch(()=>{ if (!abort.signal.aborted) setStatus("Gagal memuat agenda."); });
    return ()=>abort.abort();
  },[range,retry]);
  const visible = entries.filter(row=>!filter || row.category===filter);
  const groups = new Map<string,{day:string;category:string;count:number}>();
  for (const row of visible) {
    const key = row.day+row.category;
    const group = groups.get(key) ?? {day:row.day,category:row.category,count:0};
    group.count++;
    groups.set(key,group);
  }
  const details = visible.filter(row=>row.day===selected);
  return <section className="card operations-calendar">
    <h2>Kalender operasional</h2>
    <label>Jenis agenda <select value={filter} onChange={e=>{setFilter(e.target.value);countDashboardEvent(analytics,"agenda-filter");}}>
      <option value="">Semua</option>{categories.map(c=><option key={c}>{c}</option>)}
    </select></label>
    <div className="operations-calendar-grid"><div>
      <FullCalendar ref={calendar} plugins={[dayGrid,list]} locale={indonesian} initialDate={today}
        initialView="dayGridMonth" firstDay={1} height="auto" dayMaxEvents={3}
        headerToolbar={{left:"prev,next today",center:"title",right:"dayGridMonth,listWeek"}}
        buttonText={{today:"Hari ini",month:"Bulan",list:"Agenda"}} noEventsText="Tidak ada agenda"
        datesSet={({startStr,endStr})=>{
          const start=startStr.slice(0,10),end=endStr.slice(0,10);
          setRange(prev=>prev.start===start && prev.end===end ? prev : {start,end});
          setSelected(prev=>prev>=start && prev<end?prev:start);
        }}
        events={Array.from(groups.values(),g=>({start:g.day,title:g.count+" "+g.category,
          color:colors[g.category],allDay:true,extendedProps:{day:g.day}}))}
        eventClick={({event})=>setSelected(event.extendedProps.day)}
        navLinks navLinkDayClick={date=>setSelected([date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-"))}
      /></div><aside aria-live="polite"><h3>{new Intl.DateTimeFormat("id-ID",{dateStyle:"long",timeZone:"UTC"}).format(new Date(selected+"T00:00:00Z"))}</h3>
      {status && <p>{status} {status.startsWith("Gagal") && <button onClick={()=>setRetry(n=>n+1)}>Coba lagi</button>}</p>}
      {!status && !details.length && <p className="muted">Tidak ada agenda pada tanggal ini.</p>}
      {details.map((row,i)=><p key={i}><small>{row.category}</small><br/><a href={row.href} onClick={()=>countDashboardEvent(analytics,"agenda-open")}>{row.title}</a></p>)}
    </aside></div>
  </section>;
}
