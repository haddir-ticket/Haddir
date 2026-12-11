"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,CalendarDays,Download,Info} from "lucide-react";
import {useParams,useRouter} from "next/navigation";
import {fetchAdvertiserEvents,money,totals,type AdvertiserEvent} from "../owner-data";
import s from "./owner-event.module.css";
import BackToSite from "@/components/BackToSite";
export default function OwnerEventPage(){
  const p=useParams<{eventId:string}>(),r=useRouter();
  const [event,setEvent]=useState<AdvertiserEvent|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const tableWrapRef=useRef<HTMLDivElement|null>(null);
  const [tableOverflow,setTableOverflow]=useState(false);
  useEffect(()=>{let live=true;fetchAdvertiserEvents().then(list=>{if(!live)return;setEvent(list.find(x=>x.id===p.eventId)??null);}).catch(e=>{if(live)setError(e instanceof Error?e.message:"تعذّر تحميل الفعالية");}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[p.eventId]);
  useEffect(()=>{const el=tableWrapRef.current;if(!el)return;const update=()=>setTableOverflow(el.scrollWidth>el.clientWidth+1);update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();},[event?.id]);
  if(loading)return <main className={s.page} dir="rtl"><p className={s.note}>جارٍ التحميل…</p></main>;
  if(error)return <main className={s.page} dir="rtl"><button className={s.back} onClick={()=>r.push("/advertiser")} aria-label="رجوع"><ArrowRight/></button><p>{error}</p></main>;
  if(!event)return <main className={s.page} dir="rtl"><button className={s.back} onClick={()=>r.push("/advertiser")} aria-label="رجوع"><ArrowRight/></button><p>لم نعثر على الفعالية.</p></main>;
  const e=event,t=totals(e),attendance=t.sold?Math.round(t.entered/t.sold*100):0;
  const cards:[string,string,string][]=[
    ["إجمالي المبيعات",money(t.sales),"مجموع الحجوزات المعتمدة"],
    ["نسبة المنصة",t.platformShare===null?"غير محددة":money(t.platformShare),t.platformPercent===null?"لم تُحدد النسبة لهذه الفعالية":`${t.platformPercent}٪ من المبيعات المعتمدة`],
    ["صافي الفعالية",t.net===null?"غير محدد":money(t.net),"المبيعات ناقص نسبة المنصة"],
    ["تذاكر صادرة",t.issued.toLocaleString("en-US"),"تُنشأ عند اعتماد الحجز"],
    ["تذاكر دخلت فعلاً",t.entered.toLocaleString("en-US"),"من مسح البوابة"],
  ];
  return <main className={s.page} dir="rtl">
    <header className={s.header}><button className={s.back} onClick={()=>r.push("/advertiser")} aria-label="رجوع"><ArrowRight/></button><div className={s.title}><h1>{e.name}</h1><p><CalendarDays/>{e.date}</p></div><BackToSite /></header>
    <section className={s.summary}>{cards.map((c,i)=><article key={c[0]} className={s.card+(i===0?" "+s.net:"")}><span>{c[0]}</span><b>{c[1]}</b><small>{c[2]}</small></article>)}</section>
    <section className={s.section}>
      <div className={s.heading}><h2>التذاكر حسب الحالة</h2><small>{attendance}٪ حضور من المعتمد</small></div>
      <div className={s.statuses}>{([["تذاكر معتمدة",t.sold],["حجوزات قيد المراجعة",t.review],["تذاكر مرفوضة",t.rejected],["دخلت فعلاً",t.entered]] as [string,number][]).map(([label,value])=><div className={s.statusCard} key={label}><span>{label}</span><b>{value.toLocaleString("en-US")}</b></div>)}</div>
    </section>
    <section className={s.section}>
      <div className={s.heading}><h2>جدول الفئات</h2><small>{e.categories.length} فئات</small></div>
      {tableOverflow&&<p className={s.tableHint}>اسحب الجدول أفقيًا لعرض جميع الأعمدة</p>}
      <div className={s.tableWrap} ref={tableWrapRef}><table className={s.table}><thead><tr>{["الفئة","السعر","المتاح","المباع","مرفوض","الداخل","المبيعات"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
        {e.categories.map(c=><tr key={c.id}><td>{c.name}</td><td>{money(c.price)}</td><td>{c.available===null?<span className={s.muted}>غير محدود*</span>:c.available}</td><td>{c.sold}</td><td>{c.rejected}</td><td>{c.entered}</td><td>{money(c.sold*c.price)}</td></tr>)}
        <tr className={s.total}><th>الإجمالي</th><td>—</td><td>{t.capacity}*</td><td>{t.sold}</td><td>{t.rejected}</td><td>{t.entered}</td><td>{money(t.sales)}</td></tr>
      </tbody></table></div>
      <p className={s.note}><Info/> * إجمالي المتاح يشمل الفئات ذات الكمية المحددة فقط؛ الفئات غير المحدودة مستثناة.</p>
    </section>
    <section className={s.section}><div className={s.heading}><h2>المباع مقابل المتاح</h2></div><div className={s.bars}>{e.categories.map(c=><div className={s.bar} key={c.id}><div><b>{c.name}</b><small dir="ltr">{c.available===null?c.sold+" مباع · غير محدود":c.sold+" / "+c.available}</small></div>{c.available===null?<p className={s.unlimited} aria-hidden="true"/>:<div className={s.track}><i style={{width:Math.min(100,c.sold/c.available*100)+"%"}}/></div>}</div>)}</div></section>
    <section className={s.calc}>
      <h2>من أين تأتي الأرقام</h2>
      <p>المبيعات هي مجموع قيمة الحجوزات المعتمدة فقط. التذاكر الصادرة تُنشأ عند اعتماد الحجز، والداخلة فعلاً هي التي مسحها البوابة (وقت الاستخدام محفوظ لكل تذكرة). حجوزات قيد المراجعة غير محتسبة في المبيعات، وقيمتها الحالية {money(t.pendingValue)}.</p>
      <p>نسبة المنصة تُدخلها الإدارة لكل فعالية، وتُحسب من المبيعات المعتمدة فقط: {t.platformPercent===null?"لم تُحدد النسبة لهذه الفعالية بعد":"النسبة "+t.platformPercent+"٪"}. صافي الفعالية هو المبيعات ناقص نسبة المنصة. آخر حجز مسجّل: {e.updatedAt||"—"}.</p>
    </section>
    <button className={s.report} onClick={()=>r.push("/advertiser/"+e.id+"/report")}><Download/>تحميل التقرير PDF</button>
  </main>}
