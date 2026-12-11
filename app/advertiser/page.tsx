"use client";
import {useEffect,useState} from "react";
import {ArrowRight,CalendarDays,ChevronLeft,Info} from "lucide-react";
import {useRouter} from "next/navigation";
import {fetchAdvertiserEvents,statusLabels,type AdvertiserEvent} from "./owner-data";
import s from "./owner.module.css";
import BackToSite from "@/components/BackToSite";
export default function OwnerPage(){
  const router=useRouter();
  const [events,setEvents]=useState<AdvertiserEvent[]|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{let live=true;fetchAdvertiserEvents().then(list=>{if(live)setEvents(list);}).catch(e=>{if(live)setError(e instanceof Error?e.message:"تعذّر تحميل فعالياتك");});return()=>{live=false;};},[]);
  useEffect(()=>{if(events&&events.length===1)router.replace("/advertiser/"+events[0].id)},[events,router]);
  return <main className={s.page} dir="rtl">
    <header className={s.header}><button className={s.back} onClick={()=>router.back()} aria-label="رجوع"><ArrowRight/></button><h1>لوحة المعلن</h1><BackToSite /></header>
    <p className={s.intro}>اختر الفعالية لعرض ملخص المبيعات والحضور.</p>
    <section className={s.section}>
      <div className={s.heading}><h2>الفعاليات المسندة إليك</h2></div>
      {error?<p className={s.note}>{error}</p>:events===null?<p className={s.note}>جارٍ التحميل…</p>:events.length?<div className={s.statuses}>{events.map(e=><div className={s.statusCard} key={e.id}><span>{e.date}{e.place?" · "+e.place:""}</span><b>{e.name}</b></div>)}</div>:<p className={s.note}>ما في فعاليات مسندة لك. تواصل مع الإدارة.</p>}
      <p className={s.note}><Info/> الأرقام داخل كل فعالية تُقرأ من قاعدة البيانات لحظة الفتح: حجوزات معتمدة وقيد المراجعة ومرفوضة، تذاكر صادرة، وتذاكر دخلت فعلاً من مسح البوابة.</p>
    </section>
    <section className={s.list}>
      {(events??[]).map(e=><button className={s.event} key={e.id} onClick={()=>router.push("/advertiser/"+e.id)}><span className={s.icon}><CalendarDays/></span><span className={s.info}><b>{e.name}</b><small>{e.date}</small></span><span className={s.status+" "+s[e.status]}>{statusLabels[e.status]}</span><ChevronLeft className={s.chevron}/></button>)}
      {events===null&&!error?<p className={s.note}>جارٍ التحميل…</p>:null}
    </section>
  </main>}
