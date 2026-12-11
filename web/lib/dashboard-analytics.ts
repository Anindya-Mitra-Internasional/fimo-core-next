// Umami accepts anonymous custom events through its public collection endpoint.
export type DashboardAnalytics = {endpoint:string; website:string};

export function countDashboardEvent(config:DashboardAnalytics|null,name:"agenda-filter"|"agenda-open") {
  if (!config || navigator.doNotTrack==="1") return;
  void fetch(config.endpoint,{
    method:"POST",credentials:"omit",referrerPolicy:"no-referrer",keepalive:true,
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({type:"event",payload:{website:config.website,hostname:location.hostname,url:"/",name}})
  }).catch(()=>{ /* Telemetry is optional and does not affect navigation. */ });
}
