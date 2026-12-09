"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowRight} from "lucide-react";
import {useParams} from "next/navigation";
import {ownerEvents,money,totals} from "../../advertiser-data";
import s from "./report.module.css";
export default function OwnerReport(){
  const p=useParams<{eventId:string}>(),e=ownerEvents.find(x=>x.id===Number(p.eventId));
  const [issuedAt,setIssuedAt]=useState("");
  const tableWrapRef=useRef<HTMLDivElement|null>(null);
  const [tableOverflow,setTableOverflow]=useState(false);
  useEffect(()=>{setIssuedAt((()=>{const d=new Date(),locale="ar-SD-u-nu-latn";return d.toLocaleDateString(locale,{day:"2-digit",month:"long",year:"numeric"})+"، "+d.toLocaleTimeString(locale,{hour:"2-digit",minute:"2-digit",hour12:true})})());},[]);
  useEffect(()=>{const el=tableWrapRef.current;if(!el)return;const update=()=>setTableOverflow(el.scrollWidth>el.clientWidth+1);update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();},[e?.id]);
  if(!e)return <main className={s.report} dir="rtl">لم نعثر على الفعالية.</main>;
  const t=totals(e),att=t.sold?Math.round(t.entered/t.sold*100):0;
  return <>
    <nav className={s.screenActions} dir="rtl" aria-label="إجراءات التقرير">
      <Link href={"/advertiser/"+e.id}><ArrowRight/>رجوع للفعالية</Link>
      <button type="button" onClick={()=>window.print()}>تحميل التقرير PDF</button>
    </nav>
    <main className={s.report} dir="rtl">
      <header className={s.header}>
        <div className={s.brand}><img src="/logo/haddir-logo-print.png" alt="حاضر"/><b>تقرير مبيعات فعالية</b></div>
        <div className={s.issued}><span>للعرض فقط</span><small>تاريخ الإصدار: {issuedAt}</small><small>آخر تحديث: {e.updatedAt}</small></div>
      </header>
      <section className={s.event}><h1>{e.name}</h1><p>{e.date}</p></section>
      <section className={s.summary}>{[["إجمالي المبيعات",money(t.sales)],["نسبة حاضر",money(t.share)+" · 10٪"],["صافي الفعالية",money(t.net)],["تاريخ آخر تحديث",e.updatedAt]].map((x,i)=><article className={s.card+(i===2?" "+s.net:"")} key={x[0]}><span>{x[0]}</span><b>{x[1]}</b></article>)}</section>
      <section className={s.section}><h2>التذاكر حسب الحالة</h2><div className={s.status}>{[["محجوزة ومعتمدة",t.sold],["قيد المراجعة",t.review],["مرفوضة",t.rejected],["دخلت فعلاً",t.entered+" · "+att+"٪"]].map(x=><div key={x[0]}><span>{x[0]}</span><b>{x[1]}</b></div>)}</div></section>
      <section className={s.section}><h2>جدول الفئات</h2>{tableOverflow&&<p className={s.tableHint}>اسحب الجدول أفقيًا لعرض جميع الأعمدة</p>}<div className={s.tableWrap} ref={tableWrapRef}><table className={s.table}><thead><tr>{["الفئة","السعر","المتاح","المباع","مرفوض","الداخل","المبيعات"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{e.categories.map(c=><tr key={c.name}><td>{c.name}</td><td>{money(c.price)}</td><td>{c.available===null?"غير محدود*":c.available}</td><td>{c.sold}</td><td>{c.rejected}</td><td>{c.entered}</td><td>{money(c.sold*c.price)}</td></tr>)}<tr className={s.total}><th>الإجمالي</th><td>—</td><td>{t.capacity}*</td><td>{t.sold}</td><td>{t.rejected}</td><td>{t.entered}</td><td>{money(t.sales)}</td></tr></tbody></table></div><p className={s.note}>* المتاح الإجمالي يستثني الفئات غير المحدودة.</p></section>
      <section className={s.section}><h2>المباع مقابل المتاح</h2><div className={s.bars}>{e.categories.map(c=><div className={s.bar} key={c.name}><div><b>{c.name}</b><span dir="ltr">{c.available===null?c.sold+" مباع · غير محدود":c.sold+" / "+c.available}</span></div>{c.available===null?<p className={s.unlimited} aria-hidden="true"/>:<div className={s.track}><i style={{width:Math.min(100,c.sold/c.available*100)+"%"}}/></div>}</div>)}</div></section>
      <section className={s.calc}><h2>طريقة الحساب</h2><p>إجمالي المبيعات يحتسب الحجوزات المعتمدة فقط. نسبة حاضر 10٪ من إجمالي المبيعات. صافي الفعالية هو المبيعات بعد خصم نسبة حاضر. نسبة الحضور هي عدد التذاكر التي دخلت فعلاً مقسوماً على عدد التذاكر المعتمدة.</p></section>
      <footer className={s.footer}><div dir="ltr">haddir.net · facebook.com/haddir.ticket · tiktok.com/@haddir.ticket · haddir.ticket@gmail.com</div><p><Link href="/terms">الشروط والأحكام</Link> | <Link href="/privacy">سياسة الخصوصية</Link></p></footer>
    </main>
  </>;
}