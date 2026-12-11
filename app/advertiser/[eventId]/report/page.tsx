"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowRight} from "lucide-react";
import {useParams} from "next/navigation";
import {fetchAdvertiserEvents,money,totals,type AdvertiserEvent} from "../../owner-data";
import s from "./report.module.css";
export default function OwnerReport(){
  const p=useParams<{eventId:string}>();
  const [event,setEvent]=useState<AdvertiserEvent|null>(null);
  const [loading,setLoading]=useState(true);
  const [issuedAt,setIssuedAt]=useState("");
  const tableWrapRef=useRef<HTMLDivElement|null>(null);
  const [tableOverflow,setTableOverflow]=useState(false);
  useEffect(()=>{setIssuedAt((()=>{const d=new Date(),locale="ar-SD-u-nu-latn";return d.toLocaleDateString(locale,{day:"2-digit",month:"long",year:"numeric"})+"، "+d.toLocaleTimeString(locale,{hour:"2-digit",minute:"2-digit",hour12:true})})());},[]);
  useEffect(()=>{let live=true;fetchAdvertiserEvents().then(list=>{if(live)setEvent(list.find(x=>x.id===p.eventId)??null);}).catch(()=>undefined).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[p.eventId]);
  useEffect(()=>{const el=tableWrapRef.current;if(!el)return;const update=()=>setTableOverflow(el.scrollWidth>el.clientWidth+1);update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();},[event?.id]);
  if(loading)return <main className={s.report} dir="rtl">جارٍ التحميل…</main>;
  if(!event)return <main className={s.report} dir="rtl">لم نعثر على الفعالية.</main>;
  const e=event,t=totals(e),att=t.sold?Math.round(t.entered/t.sold*100):0;
  return <>
    <nav className={s.screenActions} dir="rtl" aria-label="إجراءات التقرير">
      <Link href={"/advertiser/"+e.id}><ArrowRight/>رجوع للفعالية</Link>
      <button type="button" onClick={()=>window.print()}>تحميل التقرير PDF</button>
    </nav>
    <main className={s.report} dir="rtl">
      <header className={s.header}>
        <div className={s.brand}><img src="/logo/haddir-logo-print.png" alt="حاضر"/><b>تقرير مبيعات فعالية</b></div>
        <div className={s.issued}><span>بيانات من قاعدة البيانات</span><small>تاريخ الإصدار: {issuedAt}</small><small>آخر حجز: {e.updatedAt||"—"}</small></div>
      </header>
      <section className={s.event}><h1>{e.name}</h1><p>{e.date}</p></section>
      <section className={s.summary}>{([["إجمالي المبيعات",money(t.sales)],["نسبة المنصة"+(t.platformPercent===null?"":" ("+t.platformPercent+"٪)"),t.platformShare===null?"غير محددة":money(t.platformShare)],["صافي الفعالية",t.net===null?"غير محدد":money(t.net)],["تذاكر صادرة",t.issued.toLocaleString("en-US")],["تذاكر دخلت",t.entered.toLocaleString("en-US")+" · "+att+"٪"],["آخر حجز مسجّل",e.updatedAt||"—"]] as [string,string][]).map((x,i)=><article className={s.card+(i===0?" "+s.net:"")} key={x[0]}><span>{x[0]}</span><b>{x[1]}</b></article>)}</section>
      <section className={s.section}><h2>التذاكر حسب الحالة</h2><div className={s.status}>{([["تذاكر معتمدة",t.sold],["حجوزات قيد المراجعة",t.review],["تذاكر مرفوضة",t.rejected],["دخلت فعلاً",t.entered]] as [string,number][]).map(x=><div key={x[0]}><span>{x[0]}</span><b>{x[1].toLocaleString("en-US")}</b></div>)}</div></section>
      <section className={s.section}><h2>جدول الفئات</h2>{tableOverflow&&<p className={s.tableHint}>اسحب الجدول أفقيًا لعرض جميع الأعمدة</p>}<div className={s.tableWrap} ref={tableWrapRef}><table className={s.table}><thead><tr>{["الفئة","السعر","المتاح","المباع","مرفوض","الداخل","المبيعات"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{e.categories.map(c=><tr key={c.id}><td>{c.name}</td><td>{money(c.price)}</td><td>{c.available===null?"غير محدود*":c.available}</td><td>{c.sold}</td><td>{c.rejected}</td><td>{c.entered}</td><td>{money(c.sold*c.price)}</td></tr>)}<tr className={s.total}><th>الإجمالي</th><td>—</td><td>{t.capacity}*</td><td>{t.sold}</td><td>{t.rejected}</td><td>{t.entered}</td><td>{money(t.sales)}</td></tr></tbody></table></div><p className={s.note}>* المتاح الإجمالي يستثني الفئات غير المحدودة.</p></section>
      <section className={s.section}><h2>المباع مقابل المتاح</h2><div className={s.bars}>{e.categories.map(c=><div className={s.bar} key={c.id}><div><b>{c.name}</b><span dir="ltr">{c.available===null?c.sold+" مباع · غير محدود":c.sold+" / "+c.available}</span></div>{c.available===null?<p className={s.unlimited} aria-hidden="true"/>:<div className={s.track}><i style={{width:Math.min(100,c.sold/c.available*100)+"%"}}/></div>}</div>)}</div></section>
      <section className={s.calc}><h2>طريقة الحساب</h2><p>إجمالي المبيعات يحتسب الحجوزات المعتمدة فقط. التذاكر الصادرة تُنشأ عند اعتماد الحجز، والداخلة فعلاً هي التي مسحها البوابة. نسبة الحضور هي التذاكر التي دخلت مقسومة على التذاكر المعتمدة. قيمة الحجوزات قيد المراجعة {money(t.pendingValue)} وغير محتسبة في المبيعات. نسبة المنصة تُدخلها الإدارة لكل فعالية وتُحسب من المبيعات المعتمدة فقط، وصافي الفعالية هو المبيعات ناقص نسبة المنصة.</p></section>
      <footer className={s.footer}><div dir="ltr">haddir.net · facebook.com/haddir.ticket · tiktok.com/@haddir.ticket · haddir.ticket@gmail.com</div><p><Link href="/terms">الشروط والأحكام</Link> | <Link href="/privacy">سياسة الخصوصية</Link></p></footer>
    </main>
  </>;
}
