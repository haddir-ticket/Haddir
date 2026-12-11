"use client";
import { useEffect, useMemo, useState } from "react";
import { adminSalesBindings } from "@/lib/live-bindings";
import { subscribeLive } from "@/lib/realtime";
import { useResource } from "@/lib/use-resource";
import { InlineState } from "@/components/ScreenState";
import AdminAccessGate from "@/components/AdminAccessGate";
import { Download, ChevronDown, Ticket, Clock3, XCircle, TrendingUp, ArrowUpRight, CalendarDays } from "lucide-react";
import DashboardHeader from "@/components/DashboardHeader";
import { money, number } from "@/lib/format";

type ApiBooking = { id: string; ticket: string; event: string; eventPercent?: number | null; used?: boolean; category: string; count: number; amount: number; status: "pending" | "confirmed" | "unconfirmed"; bookedAt: string; sortAt: string };

const periodLabels = ["اليوم", "هذا الأسبوع", "هذا الشهر"];
const periodDays: Record<string, number> = { "اليوم": 1, "هذا الأسبوع": 7, "هذا الشهر": 31 };
const sum = (list: ApiBooking[]) => list.reduce((total, row) => total + Number(row.amount || 0), 0);

function AdminFinanceContent(){
 const [period,setPeriod]=useState("هذا الشهر");
 const [eventName,setEventName]=useState("كل الفعاليات");
 // Money moves on its own while this screen is open.
 useEffect(()=>subscribeLive(adminSalesBindings()),[]);
 const bookingsResource=useResource<ApiBooking[]>("admin-bookings",async()=>{
  const response=await fetch("/api/admin/bookings",{cache:"no-store"});
  if(!response.ok)throw new Error(response.status===401||response.status===403?"ما عندك صلاحية عرض البيانات المالية.":"تعذّر تحميل البيانات المالية");
  const data=await response.json();
  return Array.isArray(data)?data:[];
 });
 const rows=bookingsResource.data;

 const inPeriod=useMemo(()=>{
  if(!rows)return [];
  const limit=(periodDays[period]??31)*86400000;
  const now=Date.now();
  return rows.filter(row=>{const at=Date.parse(row.sortAt);return Number.isNaN(at)?true:now-at<=limit;});
 },[rows,period]);

 const confirmed=inPeriod.filter(row=>row.status==="confirmed");
 const pending=inPeriod.filter(row=>row.status==="pending");
 const rejected=inPeriod.filter(row=>row.status==="unconfirmed");
 const total=sum(confirmed);
 const perEvent=useMemo(()=>{
  const names=Array.from(new Set(confirmed.map(row=>row.event)));
  return names.map(name=>{
   const list=confirmed.filter(row=>row.event===name);
   const sales=sum(list);
   const rate=list.find(row=>row.eventPercent!==null&&row.eventPercent!==undefined)?.eventPercent??null;
   return {name,tickets:list.reduce((t,row)=>t+Number(row.count||0),0),sales,count:list.length,percent:rate,share:rate===null?null:Math.round(sales*rate)/100,net:rate===null?null:sales-Math.round(sales*rate)/100};
  }).sort((a,b)=>b.sales-a.sales);
 },[confirmed]);
 const event=eventName==="كل الفعاليات"?null:perEvent.find(item=>item.name===eventName)??null;
 const scoped=event?confirmed.filter(row=>row.event===event.name):confirmed;
 const entered=scoped.filter(row=>row.used).reduce((t,row)=>t+Number(row.count||0),0);
 const soldTickets=scoped.reduce((t,row)=>t+Number(row.count||0),0);
 const attendance=soldTickets?Math.round(entered/soldTickets*100):0;
 const categories=useMemo(()=>{
  if(!event)return [];
  const list=confirmed.filter(row=>row.event===event.name);
  const names=Array.from(new Set(list.map(row=>row.category)));
  return names.map(name=>{
   const group=list.filter(row=>row.category===name);
   return {name,count:group.reduce((t,row)=>t+Number(row.count||0),0),amount:sum(group)};
  });
 },[confirmed,event]);
 const list=(event?confirmed.filter(row=>row.event===event.name):confirmed).slice(0,5);
 const printReport=()=>window.print();
 const loading=bookingsResource.status==="loading";
 const empty=!loading&&!confirmed.length&&!pending.length&&!rejected.length;
 return <main className="finance" dir="rtl">
  <DashboardHeader title="المالية" active="finance" actions={<button className="pdf" onClick={printReport}><Download size={17}/>تنزيل التقرير</button>} />
  <div className="wrap">
   <div className="periods" role="tablist" aria-label="الفترة">{periodLabels.map(p=><button key={p} role="tab" aria-selected={period===p} className={period===p?"chosen":""} onClick={()=>setPeriod(p)}>{p}</button>)}</div>
   <label className="eventSelect"><CalendarDays size={17}/><select value={eventName} onChange={e=>setEventName(e.target.value)}><option>كل الفعاليات</option>{perEvent.map(item=><option key={item.name}>{item.name}</option>)}</select><ChevronDown size={16}/></label>
   {event&&<button className="allLink" onClick={()=>setEventName("كل الفعاليات")}>رجوع لكل الفعاليات ←</button>}
   <section className="hero">
    <div className="heroTop"><span>{event?"ملخص الفعالية":"ملخص جميع الفعاليات"}</span><span className="periodTag">{period}</span></div>
    <p className="heroLabel">إجمالي المبيعات المؤكدة</p><h2>{money(event?event.sales:total)}</h2><p className="heroBookings">{event?`${event.tickets} تذكرة في ${event.count} حجزاً`:`${confirmed.length} حجزاً مؤكداً`}</p>
   {(()=>{const rate=event?event.percent:Array.from(new Set(perEvent.map(item=>item.percent))).length===1?perEvent[0]?.percent??null:null;const share=event?event.share:rate===null?null:Math.round(total*rate)/100;const net=event?event.net:rate===null?null:total-Math.round(total*rate)/100;return <p className="heroBookings">نسبة المنصة {rate===null?"غير محددة":`${rate}٪ · ${money(share??0)}`} · صافي الفعالية {net===null?"غير محدد":money(net)}</p>;})()}
    <div className="heroStats"><div><span>حجوزات مؤكدة</span><b>{event?event.count:confirmed.length}</b></div><div><span>بانتظار المراجعة</span><b>{pending.length}</b></div><div><span>مرفوضة</span><b>{rejected.length}</b></div></div>
   </section>
   <section className="miniGrid">
    <article><span className="miniIcon"><Ticket size={17}/></span><small>الحجوزات المؤكدة</small><strong>{event?event.count:confirmed.length}</strong><em>{event?`${event.tickets} تذكرة`:`${confirmed.reduce((t,row)=>t+Number(row.count||0),0)} تذكرة`}</em></article>
    <article><span className="miniIcon"><Ticket size={17}/></span><small>دخلت فعلاً</small><strong>{number(entered)}</strong><em>نسبة الحضور {attendance}٪ من المعتمد</em></article>
    <article><span className="miniIcon amber"><Clock3 size={17}/></span><small>المبالغ المعلّقة</small><strong>{money(sum(pending))}</strong><em>{pending.length} حجزاً</em></article>
    <article><span className="miniIcon red"><XCircle size={17}/></span><small>المبالغ المرفوضة</small><strong>{money(sum(rejected))}</strong><em>{rejected.length} حجزاً</em></article>
   </section>
   {loading?<section className="section"><InlineState status="loading" label="جارٍ تحميل البيانات المالية…"/></section>:null}
   {bookingsResource.status==="error"?<section className="section"><InlineState status="error" error={bookingsResource.error} onRetry={bookingsResource.reload}/></section>:null}
   {empty?<section className="section"><div className="sectionHead"><h2>لا توجد بيانات مالية بعد</h2><span>{period}</span></div><p className="note">ما في حجوزات في هذه الفترة. أول ما يوصل حجز ويتراجع، الأرقام هنا تتحدّث من قاعدة البيانات.</p></section>:null}
   {event?<>
    <section className="section"><div className="sectionHead"><h2>تفصيل الفئات</h2><span>{event.count} حجزاً</span></div><div className="tableWrap"><table><thead><tr><th>الفئة</th><th>التذاكر</th><th>الإيراد</th></tr></thead><tbody>{categories.map(item=><tr key={item.name}><td>{item.name}</td><td>{item.count}</td><td>{money(item.amount)}</td></tr>)}</tbody></table></div></section>
    <section className="section"><div className="sectionHead"><h2>آخر الحجوزات المؤكدة</h2><span>الأحدث</span></div><div className="bookingList">{list.map(b=><article className="booking" key={b.id}><div><b>{b.id}</b><small>{b.ticket} · {b.category} × {b.count}</small></div><strong>{money(b.amount)}</strong><time>{b.bookedAt}</time></article>)}</div></section>
   </>:<>
    {perEvent.length>0&&<section className="section"><div className="sectionHead"><h2>الإيرادات حسب الفعالية</h2><span>{confirmed.reduce((t,row)=>t+Number(row.count||0),0)} تذكرة</span></div><div className="eventList">{perEvent.map(item=><button className="eventRow" key={item.name} onClick={()=>setEventName(item.name)}><span className="eventBadge"><TrendingUp size={17}/></span><span className="eventText"><b>{item.name}</b><small>{item.tickets} تذكرة{item.percent===null?"":" · نسبة المنصة "+item.percent+"٪"}{item.net===null?"":" · الصافي "+money(item.net)}</small></span><strong>{money(item.sales)}</strong><ArrowUpRight size={16}/></button>)}<div className="eventTotal"><b>الإجمالي</b><strong>{money(total)}</strong></div></div></section>}
    {list.length>0&&<section className="section"><div className="sectionHead"><h2>آخر الحجوزات المؤكدة</h2><span>الأحدث</span></div><div className="bookingList">{list.map(b=><article className="booking" key={b.id}><div><b>{b.id}</b><small>{b.ticket} · {b.event} · {b.category} × {b.count}</small></div><strong>{money(b.amount)}</strong><time>{b.bookedAt}</time></article>)}</div></section>}
   </>}
   <p className="note">كل الأرقام هنا محسوبة من الحجوزات المخزّنة في قاعدة البيانات لهذه الفترة. نسبة المنصة تأتي من النسبة المسجّلة لكل فعالية، والباقي مبالغ وتذاكر فعلية، وما في رقم مقدّر.</p>
  </div>
  <section className="printReport" aria-hidden="true">
   <header className="printHead"><img src="/logo/haddir-logo-print.png" alt="حاضر"/><div><h1>تقرير المالية</h1><p>{event?event.name:"جميع الفعاليات"} · {period}</p><small>مصدر الأرقام: الحجوزات المؤكدة في قاعدة البيانات</small></div></header>
   <div className="printTotals"><div><span>إجمالي المبيعات</span><b>{money(event?event.sales:total)}</b></div><div><span>حجوزات مؤكدة</span><b>{event?event.count:confirmed.length}</b></div><div><span>بانتظار المراجعة</span><b>{pending.length}</b></div><div><span>مرفوضة</span><b>{rejected.length}</b></div></div>
   {event?<><h2 className="printTitle">تفصيل الفئات</h2><table className="printTable"><thead><tr><th>الفئة</th><th>التذاكر</th><th>الإيراد</th></tr></thead><tbody>{categories.map(item=><tr key={item.name}><td>{item.name}</td><td>{item.count}</td><td>{money(item.amount)}</td></tr>)}</tbody></table></>:null}
   <p className="printNote">تقرير مبني على بيانات الحجوزات فقط.</p>
   <footer className="printFooter"><span>حاضر · haddir.net</span><span>صفحة 1</span></footer>
  </section>
  <style jsx>{`
.finance{min-height:100vh;background:var(--page-bg);color:var(--text-primary);font-family:inherit;padding-bottom:42px}.top{height:72px;display:flex;align-items:center;gap:14px;padding:0 clamp(14px,3vw,34px);border-bottom:1px solid var(--border-subtle);background:var(--surface)}.top h1{font-size:20px;font-weight:800;margin:0;flex:1}.back{width:40px;height:40px;border:1px solid var(--border-subtle);border-radius:13px;background:var(--surface);color:var(--text-primary);display:grid;place-items:center;cursor:pointer}.pdf{height:40px;display:flex;align-items:center;justify-content:center;gap:7px;padding:0 13px;border:0;border-radius:12px;background:var(--lime);color:var(--on-lime);font-size:12px;font-weight:900;white-space:nowrap;cursor:pointer}.wrap{width:min(1080px,100%);margin:0 auto;padding:25px clamp(14px,2.5vw,28px)}.periods{display:flex;gap:4px;padding:4px;background:var(--surface);border:1px solid var(--border-subtle);border-radius:14px;width:max-content;max-width:100%;margin-bottom:16px}.periods button{padding:10px 17px;border:0;border-radius:10px;background:transparent;color:var(--text-muted);font:inherit;font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer}.periods button.chosen{background:var(--lime);color:var(--on-lime)}.eventSelect{display:flex;align-items:center;gap:9px;width:min(100%,420px);height:46px;padding:0 13px;border:1px solid var(--border-subtle);border-radius:13px;background:var(--surface);color:var(--text-muted);margin-bottom:18px}.eventSelect select{appearance:none;flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--text-primary);font:inherit;font-size:12px}.eventSelect option{background:var(--surface);color:var(--text-primary)}.allLink{display:block;margin:-5px 0 15px;padding:0;border:0;background:transparent;color:color-mix(in srgb, var(--brand-blue) 75%, var(--dark-page));font:inherit;font-size:12px;font-weight:800;cursor:pointer}:global(:root[data-theme="dark"]) .allLink{color:var(--blue-bright)}.hero{padding:23px 25px 20px;border-radius:23px;background:var(--gradient-brand);color:var(--light-white);box-shadow:var(--glass-shadow);overflow:hidden}.heroTop{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--white-75)}.periodTag{padding:5px 9px;border:1px solid var(--white-22);border-radius:8px}.heroLabel{font-size:13px;color:var(--white-75);margin:22px 0 6px}.hero h2{font-size:clamp(25px,4vw,38px);line-height:1.2;letter-spacing:-.5px;margin:0;font-weight:900;overflow-wrap:anywhere}.heroBookings{font-size:12px;color:var(--white-75);margin:9px 0 20px}.heroStats{display:grid;grid-template-columns:1fr 1.3fr 1.3fr;gap:12px;padding-top:17px;border-top:1px solid var(--white-22)}.heroStats div{display:flex;flex-direction:column;gap:8px;min-width:0}.heroStats span{font-size:11px;color:var(--white-75)}.heroStats b{font-size:clamp(12px,1.7vw,17px);line-height:1.4;overflow-wrap:anywhere}.miniGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin-top:16px}.miniGrid article{min-width:0;padding:16px;border:1px solid var(--border-subtle);border-radius:17px;background:var(--surface);box-shadow:var(--glass-shadow)}.miniIcon{width:34px;height:34px;display:grid;place-items:center;border-radius:11px;background:var(--blue-bright-13);color:var(--blue-bright);margin-bottom:13px}.miniIcon.amber{background:#FFF0D1;color:#A65B00}:global(:root[data-theme="dark"]) .miniIcon.amber{background:#3A2E15;color:#FFD79A}.miniIcon.red{background:color-mix(in srgb, var(--state-error) 10%, var(--light-white));color:var(--state-error)}:global(:root[data-theme="dark"]) .miniIcon.red{background:color-mix(in srgb, var(--state-error) 35%, var(--dark-page));color:color-mix(in srgb, var(--state-error) 45%, var(--light-white))}.miniGrid small{display:block;font-size:11px;color:var(--text-muted);line-height:1.6}.miniGrid strong{display:block;font-size:clamp(17px,2.4vw,24px);font-weight:900;margin-top:8px;overflow-wrap:anywhere}.miniGrid em{display:block;margin-top:5px;font-size:10px;color:var(--text-muted);font-style:normal}.section{margin-top:27px}.sectionHead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:13px}.sectionHead h2{font-size:16px;font-weight:800;margin:0}.sectionHead span{font-size:11px;color:var(--text-muted)}.tableWrap,.eventList,.bookingList{border:1px solid var(--border-subtle);border-radius:17px;background:var(--surface);overflow:hidden}.tableWrap{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:right;font-size:12px}th,td{padding:13px 15px;border-bottom:1px solid var(--border-subtle);white-space:nowrap}th{font-size:10px;color:var(--text-muted);font-weight:700;background:var(--glass-bg)}tbody tr:last-child td{border-bottom:1px solid var(--border-subtle)}tfoot td{font-weight:900;background:var(--glass-bg)}.share{display:inline-block;vertical-align:middle;width:50px;height:5px;border-radius:10px;background:var(--border-subtle);overflow:hidden;margin-inline-end:7px}.share i{display:block;height:100%;border-radius:inherit;background:var(--lime)}.eventRow{width:100%;display:flex;align-items:center;gap:11px;padding:14px 15px;border:0;border-bottom:1px solid var(--border-subtle);background:transparent;color:var(--text-primary);font:inherit;text-align:right;cursor:pointer}.eventRow:last-of-type{border-bottom:0}.eventBadge{width:34px;height:34px;display:grid;place-items:center;flex-shrink:0;border-radius:11px;background:var(--blue-bright-13);color:var(--blue-bright)}.eventText{flex:1;min-width:0}.eventText b,.eventText small{display:block}.eventText b{font-size:12px;line-height:1.6}.eventText small{font-size:10px;color:var(--text-muted);margin-top:3px}.eventRow strong{font-size:12px;white-space:nowrap}.eventRow>svg{color:var(--text-muted);flex-shrink:0}.eventTotal{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:12px;padding:15px;background:var(--glass-bg);font-size:12px}.booking{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 12px;padding:14px 15px;border-bottom:1px solid var(--border-subtle)}.booking:last-child{border-bottom:0}.booking div{min-width:0}.booking b,.booking small{display:block}.booking b{font-size:12px}.booking small{font-size:10px;color:var(--text-muted);margin-top:4px}.booking>strong{font-size:12px;white-space:nowrap}.booking time{grid-column:1/-1;font-size:10px;color:var(--text-muted)}.transfer{display:flex;align-items:center;gap:12px;padding:17px;margin-top:18px;border:1px solid var(--border-subtle);border-radius:17px;background:var(--surface)}.transferIcon{width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:var(--blue-bright-13);color:var(--blue-bright);flex-shrink:0}.transfer div:nth-child(2){flex:1;min-width:0}.transfer h2{font-size:13px;margin:0 0 5px}.transfer p,.transfer small{font-size:10px;color:var(--text-muted);margin:0;line-height:1.7}.transfer strong{font-size:12px;white-space:nowrap}.note{font-size:10px;color:var(--text-muted);line-height:1.8;margin:22px 0 0}.printReport{display:none}
@media(max-width:600px){.top{height:66px;gap:10px}.top h1{font-size:18px}.pdf{height:38px;padding:0 10px;font-size:11px}.wrap{padding:18px 13px}.periods{width:100%;justify-content:space-between}.periods button{flex:1;padding:10px 8px;font-size:11px}.hero{padding:20px 17px;border-radius:19px}.hero h2{font-size:27px}.heroStats{gap:9px;grid-template-columns:.7fr 1.25fr 1.25fr}.heroStats b{font-size:12px}.heroStats span{font-size:10px}.miniGrid{gap:8px}.miniGrid article{padding:12px 10px;border-radius:14px}.miniGrid small{font-size:10px}.miniGrid strong{font-size:17px}.miniGrid em{font-size:9px}.sectionHead h2{font-size:14px}.eventRow{gap:8px;padding:13px 11px}.eventRow strong{font-size:11px}.eventText b{font-size:11px}.eventTotal{gap:8px;padding:13px 11px;font-size:11px}.booking{padding:13px 11px}.transfer{gap:9px;padding:13px 11px}.transfer strong{font-size:11px}}
@media(min-width:760px){.bookingList{display:grid;grid-template-columns:1fr 1fr}.booking:nth-child(odd){border-left:1px solid var(--border-subtle)}}
@media print{
 @page{size:A4 portrait;margin:12mm}
 :global(html),:global(body){background:var(--light-white)!important;color:#111!important}
 .finance{display:block!important;min-height:0;background:var(--light-white)!important;color:#111!important;padding:0}
 .top,.wrap{display:none!important}
 .printReport{display:block!important;direction:rtl;color:#111;background:var(--light-white);font-family:"IBM Plex Sans Arabic",sans-serif;font-size:10pt}
 .printHead{display:flex;align-items:center;gap:16px;border-bottom:2px solid #222;padding-bottom:12px;margin-bottom:15px}
 .printHead img{width:100px;height:auto;object-fit:contain}
 .printHead h1{font-size:19pt;margin:0 0 5px}
 .printHead p{font-size:12pt;margin:0 0 6px}
 .printHead small{font-size:9pt}
 .printTotals{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
 .printTotals div{border:1px solid #bbb;padding:11px;border-radius:6px}
 .printTotals span,.printTotals b{display:block}
 .printTotals span{font-size:9pt;margin-bottom:6px}
 .printTotals b{font-size:13pt}
 .printTitle{font-size:12pt;margin:12px 0 7px}
 .printTable{font-size:9pt}
 .printTable th,.printTable td{padding:7px 9px;border:1px solid #ccc;background:var(--light-white)!important;color:#111!important}
 .printTransfer{display:flex;align-items:center;gap:12px;border:1px solid #aaa;padding:10px;margin-top:12px}
 .printTransfer span{flex:1}
 .printNote{font-size:9pt;line-height:1.7;margin-top:12px}
 .printFooter{display:flex;justify-content:space-between;border-top:1px solid #777;padding-top:7px;margin-top:16px;font-size:9pt}
}
`}</style>
 </main>;
}


export default function AdminFinancePage(){
  return <AdminAccessGate><AdminFinanceContent /></AdminAccessGate>;
}