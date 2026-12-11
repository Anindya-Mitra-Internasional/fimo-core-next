"use client";
import {navigateWithFeedback} from "@/lib/feedback-router";
import { useEffect,useRef } from "react";
import { init,use } from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent,TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
use([BarChart,GridComponent,TooltipComponent,CanvasRenderer]);

export default function MonthlyRevenueChart({rows}:{rows:{key:string;revenue:string}[]}) {
  const container=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!container.current || !rows.length) return;
    const chart=init(container.current);
    chart.setOption({color:["#27825e"],grid:{left:75,right:12,top:18,bottom:35},
      tooltip:{trigger:"axis",renderMode:"richText",valueFormatter:(v:number)=>"Rp "+Number(v).toLocaleString("id-ID")},
      xAxis:{type:"category",data:rows.map(r=>r.key)},yAxis:{type:"value",axisLabel:{formatter:(v:number)=>Intl.NumberFormat("id-ID",{notation:"compact"}).format(v)}},
      series:[{type:"bar",data:rows.map(r=>Number(r.revenue))}]});
    chart.on("click",params=>{
      const row=rows[params.dataIndex];
      if(row) navigateWithFeedback("/branding/pendapatan?myear="+row.key.slice(0,4)+"&month="+row.key);
    });
    const observer=new ResizeObserver(()=>chart.resize());
    observer.observe(container.current);
    return ()=>{observer.disconnect();chart.dispose();};
  },[rows]);
  return <section className="card"><h2>Pendapatan branding per bulan</h2>{rows.length?
    <><div style={{height:230}} ref={container}/><a href="/branding/pendapatan">Buka rekap pendapatan</a></>:
    <p>Belum ada pendapatan pada periode ini.</p>}</section>;
}
