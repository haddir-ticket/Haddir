"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import { ArrowLeft, Flashlight, FlashlightOff, Keyboard, ScanLine, X, Delete, Check, Clock3, RotateCw } from "lucide-react";
import { ROLE_LABELS, canUseDashboard, isUserRole, type UserRole } from "@/lib/roles";
import { useResource } from "@/lib/use-resource";
import ScreenState from "@/components/ScreenState";
import styles from "./role.module.css";

type MockEvent = { id: string; name: string; owner: string; date: string; place: string };
type NetworkState = "good" | "unstable" | "offline";
type ResultKind = "valid" | "used" | "invalid" | "other-event" | "weak";
type ScanResult = { kind: ResultKind; ticket: string; holder?: string; people?: number; type?: "عادي" | "VIP"; firstEntry?: string };
const EVENTS: MockEvent[] = [
 {id:"e1",name:"ليلة الخرطوم الموسيقية",owner:"سارة محمد",date:"الجمعة، ١٢ ديسمبر",place:"قاعة الصداقة"},
 {id:"e2",name:"مهرجان النيل",owner:"أحمد الطيب",date:"السبت، ١٣ ديسمبر",place:"حدائق المقرن"},
];
const TICKETS: Record<string,{holder:string;people:number;type:"عادي"|"VIP"}> = {
 "1001":{holder:"معتز عبد الله",people:2,type:"عادي"},
 "1006":{holder:"ريم خالد",people:1,type:"VIP"},
 "2001":{holder:"مريم حسن",people:3,type:"VIP"},
};
const USED:Record<string,string>={"1002":"08:31","2002":"07:55"};

async function loadSessionRole(): Promise<{ role: UserRole | null }> {
 const response = await fetch("/api/admin/authorization", { cache: "no-store" });
 const payload = await response.json().catch(() => null);
 const value = payload && typeof payload === "object" ? (payload as { role?: unknown }).role : null;
 return { role: isUserRole(value) ? value : null };
}

export default function RolePage(){
 const params=useParams<{role:string}>(); const role=params.role;
 if(!isUserRole(role)||role==="customer") notFound();
 const gate=useResource<{ role: UserRole | null }>("session-role",loadSessionRole);
 if(gate.status==="loading") return <ScreenState status="loading" label="جارٍ التحقق من صلاحيتك…"/>;
 if(gate.status==="error") return <ScreenState status="error" error={gate.error} onRetry={gate.reload}/>;
 const viewer=gate.data?.role??null;
 if(!viewer) return <GateCard title="سجّل الدخول أولاً" body="هذه الصفحة تحتاج حساب حاضر مسجّل دخول."/>;
 if(viewer!==role&&!canUseDashboard(viewer)) return <GateCard title="ما عندك صلاحية لهذه الصفحة" body={"هذه الصفحة مخصّصة لـ"+ROLE_LABELS[role]+" فقط."}/>;
 if(role!=="organizer"){
  const copy:Partial<Record<UserRole,string>>={owner:"ستتيح هذه الصفحة إدارة المنصة ومتابعة إعداداتها العامة.",admin_supervisor:"ستتيح هذه الصفحة إدارة المنصة ومتابعة إعداداتها العامة.",event_supervisor:"ستتيح هذه الصفحة مراجعة الحجوزات ومتابعة حالتها.",advertiser:"ستتيح هذه الصفحة متابعة الحملات الإعلانية ونتائجها."};
  return <main className={styles.page} dir="rtl"><section className={styles.card}><h1>{ROLE_LABELS[role]}</h1><p>{copy[role]}</p><span className={styles.tag}>واجهة تجريبية فقط</span></section></main>;
 }
 return <Scanner/>;
}

function GateCard({title,body}:{title:string;body:string}){
 return <main className={styles.page} dir="rtl"><section className={styles.card}><h1>{title}</h1><p>{body}</p><Link className={styles.tag} href="/">الرجوع للرئيسية</Link></section></main>;
}

function Scanner(){
 const [event,setEvent]=useState<MockEvent|null>(EVENTS.length===1?EVENTS[0]:null);
 const [network,setNetwork]=useState<NetworkState>("good");
 const [flash,setFlash]=useState(false); const [manual,setManual]=useState(false);
 const [number,setNumber]=useState(""); const [result,setResult]=useState<ScanResult|null>(null);
 const [entered,setEntered]=useState(0); const [duplicate,setDuplicate]=useState(0); const [rejected,setRejected]=useState(0); const [scanIndex,setScanIndex]=useState(0);
 const counted=useRef<Record<string,string>>({}); const pending=useRef(""); const lock=useRef<{release:()=>Promise<void>}|null>(null);
 const sample=["1001","1001","1002","1003","1004","1005","1006"];
 useEffect(()=>{
  let active=true;
  const request=async()=>{try{const n=navigator as Navigator&{wakeLock?:{request:(t:"screen")=>Promise<{release:()=>Promise<void>}>}};if(active&&n.wakeLock)lock.current=await n.wakeLock.request("screen");}catch{/* Wake Lock is optional. */}};
  void request();const vis=()=>{if(document.visibilityState==="visible")void request();};document.addEventListener("visibilitychange",vis);
  return()=>{active=false;document.removeEventListener("visibilitychange",vis);void lock.current?.release();lock.current=null;};
 },[]);
 const feedback=(kind:ResultKind)=>{
  try{if("vibrate"in navigator)navigator.vibrate(kind==="valid"?[70,35,90]:kind==="weak"?[35,50,35]:180);}catch{}
  try{const AC=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!AC)return;const c=new AC(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=kind==="valid"?880:kind==="weak"?330:220;g.gain.setValueAtTime(.08,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.16);o.start();o.stop(c.currentTime+.17);o.onended=()=>void c.close();}catch{}
 };
 const verify=useCallback((code:string)=>{
  pending.current=code;let next:ScanResult;
  if(network!=="good")next={kind:"weak",ticket:code};
  else if((event?.id==="e1"&&["2001","2002"].includes(code))||(event?.id==="e2"&&["1001","1002"].includes(code))){next={kind:"other-event",ticket:code};setRejected(v=>v+1);}
  else if(USED[code]||counted.current[code]){next={kind:"used",ticket:code,firstEntry:USED[code]||counted.current[code]};setDuplicate(v=>v+1);}
  else if(TICKETS[code]){next={kind:"valid",ticket:code,...TICKETS[code]};counted.current[code]=new Date().toLocaleTimeString("ar-SD",{hour:"2-digit",minute:"2-digit"});setEntered(v=>v+1);}
  else{next={kind:"invalid",ticket:code};setRejected(v=>v+1);}
  setResult(next);setManual(false);setNumber("");feedback(next.kind);
 },[event,network]);
 const retry=()=>{if(network==="good")verify(pending.current);else{setResult({kind:"weak",ticket:pending.current});feedback("weak");}};
 const keypad=(key:string)=>setNumber(v=>(v+key).slice(0,16));
 if(!event)return <main className={styles.scannerPage} dir="rtl"><header className={styles.pickHeader}><span className={styles.brandMark}>حاضر</span><h1>اختر الفعالية</h1><p>الفعاليات المعيّن عليها منظّم الدخول</p></header><section className={styles.eventList}>{EVENTS.map(e=><button type="button" className={styles.eventCard} key={e.id} onClick={()=>setEvent(e)}><span className={styles.eventCardTop}><span className={styles.eventBadge}>فعالية</span><ArrowLeft size={18}/></span><strong>{e.name}</strong><span className={styles.eventOwner}>المالك: {e.owner}</span><span className={styles.eventMeta}><span>{e.date}</span><span>{e.place}</span></span></button>)}</section></main>;
 const titles:Record<ResultKind,string>={valid:"تذكرة صالحة",used:"مستخدمة من قبل",invalid:"تذكرة غير صالحة","other-event":"تذكرة لفعالية تانية",weak:"تعذر التحقق، النت ضعيف"};
 const descriptions:Record<ResultKind,string>={valid:"تم التحقق بنجاح",used:"تم تسجيل دخول هذه التذكرة مسبقاً",invalid:"لم يتم العثور على تذكرة بهذا الرقم","other-event":"هذه التذكرة ليست للفعالية المختارة",weak:"تأكد من الاتصال وحاول مرة أخرى"};
 return <main className={styles.scannerPage} dir="rtl">
 <header className={styles.scanTopbar}><div className={styles.topbarEvent}><span className={styles.brandMark}>حاضر</span><div className={styles.eventTitleBlock}><strong>{event.name}</strong><small>المالك: {event.owner}</small></div></div><button type="button" className={styles.networkButton+" "+styles["network_"+network]} aria-label="تغيير حالة الشبكة التجريبية" title="حالة الشبكة التجريبية" onClick={()=>setNetwork(v=>v==="good"?"unstable":v==="unstable"?"offline":"good")}><span className={styles.networkDot}/></button></header>
 <section className={styles.counterRow} aria-label="إحصاءات الدخول"><div aria-label={"دخلوا: "+entered}><strong>{entered}</strong><span className={styles.counterLabel}>دخلوا</span></div><div aria-label={"مكررة: "+duplicate}><strong>{duplicate}</strong><span className={styles.counterLabel}>مكررة</span></div><div aria-label={"مرفوضة: "+rejected}><strong>{rejected}</strong><span className={styles.counterLabel}>مرفوضة</span></div></section>
 <section className={styles.cameraArea}><div className={styles.cameraWash+(flash?" "+styles.flashOn:"")}/><div className={styles.scanFrame} aria-label="إطار المسح التجريبي"><span/><span/><span/><span/><ScanLine className={styles.scanGlyph}/></div><div className={styles.cameraHint}>وجّه التذكرة داخل الإطار</div><button type="button" className={styles.mockScanButton} onClick={()=>{const code=sample[scanIndex%sample.length];setScanIndex(v=>v+1);verify(code);}}><ScanLine size={20}/> محاكاة مسح تذكرة</button><button type="button" className={styles.flashButton} aria-pressed={flash} aria-label={flash?"إيقاف الكشاف":"تشغيل الكشاف"} onClick={()=>setFlash(v=>!v)}>{flash?<FlashlightOff/>:<Flashlight/>}<span>{flash?"إيقاف":"كشاف"}</span></button></section>
 <footer className={styles.scanActions}><button type="button" className={styles.manualButton} onClick={()=>setManual(true)}><Keyboard size={20}/> إدخال يدوي</button><span className={styles.mockNote}>واجهة تجريبية · لا تستخدم كاميرا حقيقية</span></footer>
 {manual&&<div className={styles.sheetBackdrop} onClick={()=>setManual(false)}><section className={styles.manualSheet} role="dialog" aria-modal="true" aria-labelledby="manual-title" onClick={e=>e.stopPropagation()}><div className={styles.sheetHandle}/><div className={styles.sheetHeading}><h2 id="manual-title">إدخال يدوي</h2><button type="button" aria-label="إغلاق" onClick={()=>setManual(false)}><X/></button></div><label className={styles.ticketInputLabel} htmlFor="ticket-number">رقم التذكرة</label><input id="ticket-number" className={styles.ticketInput} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={number} onChange={e=>setNumber(e.target.value.replace(/\D/g,"").slice(0,16))} placeholder="أدخل رقم التذكرة" dir="ltr"/><div className={styles.keypad} dir="ltr">{["1","2","3","4","5","6","7","8","9","","0","back"].map((k,i)=>k==="back"?<button type="button" className={styles.backspaceKey} key={k} aria-label="حذف آخر رقم" onClick={()=>setNumber(v=>v.slice(0,-1))}><Delete/></button>:k===""?<span className={styles.emptyKey} aria-hidden="true" key={"blank"+i}/>:<button type="button" key={k} onClick={()=>keypad(k)}>{k}</button>)}</div><div className={styles.sheetActions}><button type="button" className={styles.verifyButton} disabled={!number} onClick={()=>verify(number)}>تحقق</button><button type="button" className={styles.cancelButton} onClick={()=>setManual(false)}>إلغاء</button></div></section></div>}
 {result&&<div className={styles.resultBackdrop}><section className={styles.resultDialog+" "+styles["result_"+result.kind]} role="dialog" aria-modal="true" aria-labelledby="result-title"><div className={styles.resultIcon}>{result.kind==="valid"?"✓":result.kind==="weak"?"⌁":result.kind==="used"?"↻":"!"}</div><h2 id="result-title">{titles[result.kind]}</h2><p>{descriptions[result.kind]}</p>{result.kind==="valid"&&<><strong className={styles.holderName}>{result.holder}</strong><div className={styles.ticketDetails}><span><b>{result.people}</b> أشخاص</span><span className={styles.ticketType}>{result.type}</span></div></>}{result.kind==="used"&&<div className={styles.timeDetail}><Clock3 size={20}/><b>أول دخول: {result.firstEntry}</b></div>}<div className={styles.resultButtons}>{result.kind==="weak"&&<button type="button" className={styles.retryButton} onClick={retry}><RotateCw size={18}/> حاول تاني</button>}<button type="button" className={styles.confirmButton} onClick={()=>setResult(null)}><Check size={18}/> تأكيد</button></div></section></div>}
 </main>;
}
