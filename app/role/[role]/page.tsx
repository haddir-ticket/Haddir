"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, notFound, useRouter } from "next/navigation";
import jsQR from "jsqr";
import { ArrowLeft, Flashlight, FlashlightOff, Keyboard, ScanLine, X, Delete, Check, Clock3, RotateCw, SwitchCamera } from "lucide-react";
import { ROLE_LABELS, canUseDashboard, isUserRole, roleHome, type UserRole } from "@/lib/roles";
import { moment } from "@/lib/format";
import { useResource, invalidateResource } from "@/lib/use-resource";
import { formatEntryCode } from "@/lib/ticket-qr";
import ScreenState from "@/components/ScreenState";
import styles from "./role.module.css";
import BackToSite from "@/components/BackToSite";

type OrganizerEvent = { id: string; title: string; date: string; time: string; place: string; image?: string; startDate: string };
type ResultKind = "valid" | "used" | "invalid" | "other-event" | "not-assigned" | "event-required" | "weak";
type ScanResult = { kind: ResultKind; ticket: string; holder?: string; people?: number; tier?: string; event?: string; usedAt?: string; usedBy?: string };
type ScanResponse = { status?: ResultKind; ticket?: string; holder?: string; people?: number; tier?: string; event?: string; usedAt?: string; usedBy?: string; error?: string };

const SELECTED_EVENT_KEY = "haddir:scan-event";

async function loadSessionRole(): Promise<{ role: UserRole | null }> {
 const response = await fetch("/api/admin/authorization", { cache: "no-store" });
 const payload = await response.json().catch(() => null);
 const value = payload && typeof payload === "object" ? (payload as { role?: unknown }).role : null;
 return { role: isUserRole(value) ? value : null };
}

async function loadEvents(): Promise<OrganizerEvent[]> {
 const response = await fetch("/api/organizer/events", { cache: "no-store" });
 if (!response.ok) throw new Error(response.status === 403 ? "ما عندك صلاحية لمسح التذاكر" : "تعذّر تحميل الفعاليات");
 const data = await response.json();
 return Array.isArray(data) ? data : [];
}

export default function RolePage(){
 const params=useParams<{role:string}>(); const role=params.role;
 if(!isUserRole(role)||role==="customer") notFound();
 const gate=useResource<{ role: UserRole | null }>("session-role",loadSessionRole);
 if(gate.status==="loading") return <ScreenState status="loading" label="جارٍ التحقق من صلاحيتك…"/>;
 if(gate.status==="error") return <ScreenState status="error" error={gate.error} onRetry={gate.reload}/>;
 const viewer=gate.data?.role??null;
 if(!viewer) return <GateCard title="سجّل الدخول أولاً" body="هذه الصفحة تحتاج حساب حاضر مسجّل دخول."/>;
 if(viewer!==role&&!canUseDashboard(viewer)) return <WrongRoleCard viewer={viewer} current={"/role/"+role} title="ما عندك صلاحية لهذه الصفحة" body={"هذه الصفحة مخصّصة لـ"+ROLE_LABELS[role]+" فقط."}/>;
 if(role!=="organizer"&&role!=="event_supervisor"){
  const copy:Partial<Record<UserRole,string>>={owner:"ستتيح هذه الصفحة إدارة المنصة ومتابعة إعداداتها العامة.",admin_supervisor:"ستتيح هذه الصفحة إدارة المنصة ومتابعة إعداداتها العامة.",event_supervisor:"ستتيح هذه الصفحة مراجعة الحجوزات ومتابعة حالتها.",advertiser:"ستتيح هذه الصفحة متابعة الحملات الإعلانية ونتائجها."};
  return <main className={styles.page} dir="rtl"><section className={styles.card}><h1>{ROLE_LABELS[role]}</h1><p>{copy[role]}</p><span className={styles.tag}>واجهة تجريبية فقط</span></section></main>;
 }
 return <Scanner/>;
}

/**
 * A screen for another role: send them to their own screen instead of parking
 * them on a message. The message stays for the case with nowhere to go, or when
 * their screen is this one, which would otherwise loop.
 */
function WrongRoleCard({viewer,current,title,body}:{viewer:UserRole;current:string;title:string;body:string}){
 const router=useRouter();
 const destination=roleHome(viewer);
 const moving=Boolean(destination)&&destination!==current;
 useEffect(()=>{if(moving&&destination)router.replace(destination);},[moving,destination,router]);
 if(moving) return <ScreenState status="loading" label="جارٍ تحويلك إلى صفحتك…"/>;
 return <GateCard title={title} body={body}/>;
}

function GateCard({title,body}:{title:string;body:string}){
 return <main className={styles.page} dir="rtl"><section className={styles.card}><h1>{title}</h1><p>{body}</p><Link className={styles.tag} href="/">الرجوع للرئيسية</Link></section></main>;
}

function Scanner(){
 const eventsResource=useResource<OrganizerEvent[]>("organizer-events",loadEvents);
 const [event,setEvent]=useState<OrganizerEvent|null>(null);
 const [online,setOnline]=useState(true);
 const [manual,setManual]=useState(false);
 const [number,setNumber]=useState(""); const [result,setResult]=useState<ScanResult|null>(null);
 const [busy,setBusy]=useState(false); const [entered,setEntered]=useState(0); const [duplicate,setDuplicate]=useState(0); const [rejected,setRejected]=useState(0);
 const lastCode=useRef(""); const lastAt=useRef(0); const pending=useRef("");

 useEffect(()=>{
  const sync=()=>setOnline(navigator.onLine!==false);
  sync(); window.addEventListener("online",sync); window.addEventListener("offline",sync);
  return ()=>{window.removeEventListener("online",sync);window.removeEventListener("offline",sync);};
 },[]);

 const events=eventsResource.data??[];
 // Restore the saved event once per page load. Running it on every change of
 // `event` is what made «تغيير الفعالية» look dead: the button clears the
 // selection, and this put the same event straight back.
 const restored=useRef(false);
 useEffect(()=>{
  if(event||!events.length||restored.current) return;
  restored.current=true;
  const saved=typeof window==="undefined"?null:window.localStorage.getItem(SELECTED_EVENT_KEY);
  const match=events.find((item)=>item.id===saved);
  if(match) setEvent(match);
 },[events,event]);

 const chooseEvent=(next:OrganizerEvent)=>{
  setEvent(next); setResult(null); setEntered(0); setDuplicate(0); setRejected(0);
  try{window.localStorage.setItem(SELECTED_EVENT_KEY,next.id);}catch{}
 };

 const feedback=(kind:ResultKind)=>{
  try{if("vibrate"in navigator)navigator.vibrate(kind==="valid"?[70,35,90]:kind==="weak"?[35,50,35]:180);}catch{}
  try{const AC=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!AC)return;const c=new AC(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=kind==="valid"?880:kind==="weak"?330:220;g.gain.setValueAtTime(.08,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.16);o.start();o.stop(c.currentTime+.17);o.onended=()=>void c.close();}catch{}
 };

 const verify=useCallback(async (code:string)=>{
  if(!event) return;
  const now=Date.now();
  if(code===lastCode.current&&now-lastAt.current<4000) return;
  lastCode.current=code; lastAt.current=now; pending.current=code;
  setManual(false); setNumber(""); setBusy(true);
  try{
   const response=await fetch("/api/organizer/scan",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,eventId:event.id})});
   const payload:ScanResponse|null=await response.json().catch(()=>null);
   if(!payload||!payload.status) throw new Error(payload?.error||"فشل التحقق");
   // The database names its answers with underscores; the screen keys them with
   // dashes. Without this, other_event and not_assigned landed on a dialog with
   // no title and no text.
   const kind:ResultKind=String(payload.status).replace(/_/g,"-") as ResultKind;
   if(!response.ok&&kind!=="event-required") throw new Error(payload.error||"فشل التحقق");
   if(kind==="valid") setEntered(v=>v+1);
   else if(kind==="used") setDuplicate(v=>v+1);
   else setRejected(v=>v+1);
   setResult({kind,ticket:payload.ticket||code,holder:payload.holder,people:payload.people,tier:payload.tier,event:payload.event,usedAt:payload.usedAt,usedBy:payload.usedBy});
   feedback(kind);
   if(kind==="valid") invalidateResource(["tickets","notifications","admin-bookings"]);
  }catch{
   setResult({kind:"weak",ticket:code}); feedback("weak");
  }finally{setBusy(false);}
 },[event]);

 const retry=()=>{ if(pending.current) void verify(pending.current); };
 const keypad=(key:string)=>setNumber(v=>(v+key).slice(0,10));

 if(eventsResource.status==="loading") return <ScreenState status="loading" label="جارٍ تحميل الفعاليات…"/>;
 if(eventsResource.status==="error") return <ScreenState status="error" error={eventsResource.error} onRetry={eventsResource.reload}/>;

 if(!event) return <main className={styles.scannerPage} dir="rtl"><header className={styles.pickHeader}><img className={styles.brandLogo} src="/logo/haddir-logo-dark.png" alt="حاضر" /><div className={styles.pickTitle}><h1>اختر الفعالية</h1><p>افتح البوابة على الفعالية اللي تقف عليها</p></div></header>{events.length?<section className={styles.eventList}>{events.map(e=><button type="button" className={styles.eventCard} key={e.id} onClick={()=>chooseEvent(e)}><span className={styles.eventCardTop}><span className={styles.eventBadge}>فعالية</span><ArrowLeft size={18}/></span><strong>{e.title}</strong><span className={styles.eventMeta}><span>{e.date}</span><span>{e.time}</span>{e.place?<span>{e.place}</span>:null}</span></button>)}</section>:<section className={styles.eventList}><p className={styles.cameraHint}>ما في فعاليات مسندة لك. تواصل مع الإدارة لإسنادك على فعالية.</p></section>}</main>;

 const titles:Record<ResultKind,string>={valid:"تذكرة صالحة",used:"مستخدمة من قبل",invalid:"تذكرة غير صالحة","other-event":"هذه التذكرة تخص فعالية أخرى","not-assigned":"ما عندك صلاحية على هذه الفعالية","event-required":"لازم تحدد الفعالية",weak:"تعذر التحقق"};
 const descriptions:Record<ResultKind,string>={valid:"تم التحقق من التذكرة وتسجيل الدخول",used:"هذه التذكرة دخلت قبل كذا، ما تتكرر",invalid:"ما في تذكرة بهذا الرمز في قاعدة البيانات","other-event":"التذكرة صالحة، لكن لفعالية غير التي تمسحها الآن","not-assigned":"حسابك غير مسند لهذه الفعالية، تواصل مع الإدارة","event-required":"افتح البوابة على الفعالية اللي تقف عليها، وبعدها امسح التذكرة",weak:"تأكد من الاتصال وحاول مرة أخرى"};
 return <main className={styles.scannerPage} dir="rtl">
 <header className={styles.scanTopbar}><div className={styles.topbarEvent}><img className={styles.brandLogo} src="/logo/haddir-logo-dark.png" alt="حاضر" /><div className={styles.eventTitleBlock}><strong>{event.title}</strong><small>{event.date} · {event.time}</small></div></div><button type="button" className={styles.switchEventTop} onClick={()=>setEvent(null)} aria-label="تغيير الفعالية"><SwitchCamera size={16}/><span>تغيير</span></button><button type="button" className={styles.networkButton+" "+styles["network_"+(online?"good":"offline")]} aria-label={online?"متصل بالإنترنت":"لا يوجد اتصال"} title={online?"متصل بالإنترنت":"لا يوجد اتصال"}><span className={styles.networkDot}/></button><BackToSite /></header>
 <section className={styles.counterRow} aria-label="إحصاءات الدخول"><div aria-label={"دخلوا: "+entered}><strong>{entered}</strong><span className={styles.counterLabel}>دخلوا</span></div><div aria-label={"مكررة: "+duplicate}><strong>{duplicate}</strong><span className={styles.counterLabel}>مكررة</span></div><div aria-label={"مرفوضة: "+rejected}><strong>{rejected}</strong><span className={styles.counterLabel}>مرفوضة</span></div></section>
 <CameraFeed paused={Boolean(result)||busy} onCode={(code)=>{ void verify(code); }}/>
 <footer className={styles.scanActions}><button type="button" className={styles.manualButton} onClick={()=>setManual(true)}><Keyboard size={20}/> إدخال يدوي</button><button type="button" className={styles.switchEvent} onClick={()=>setEvent(null)}><SwitchCamera size={15}/> تغيير الفعالية</button></footer>
 {manual&&<div className={styles.sheetBackdrop} onClick={()=>setManual(false)}><section className={styles.manualSheet} role="dialog" aria-modal="true" aria-labelledby="manual-title" onClick={e=>e.stopPropagation()}><div className={styles.sheetHandle}/><div className={styles.sheetHeading}><h2 id="manual-title">إدخال يدوي</h2><button type="button" aria-label="إغلاق" onClick={()=>setManual(false)}><X/></button></div><label className={styles.ticketInputLabel} htmlFor="ticket-number">كود الدخول (١٠ أرقام)</label><input id="ticket-number" className={styles.ticketInput} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={number} onChange={e=>setNumber(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="أدخل كود التذكرة" dir="ltr"/><div className={styles.keypad} dir="ltr">{["1","2","3","4","5","6","7","8","9","","0","back"].map((k,i)=>k==="back"?<button type="button" className={styles.backspaceKey} key={k} aria-label="حذف آخر رقم" onClick={()=>setNumber(v=>v.slice(0,-1))}><Delete/></button>:k===""?<span className={styles.emptyKey} aria-hidden="true" key={"blank"+i}/>:<button type="button" key={k} onClick={()=>keypad(k)}>{k}</button>)}</div><div className={styles.sheetActions}><button type="button" className={styles.verifyButton} disabled={number.length!==10||busy} onClick={()=>{void verify(number);}}>تحقق</button><button type="button" className={styles.cancelButton} onClick={()=>setManual(false)}>إلغاء</button></div></section></div>}
 {result&&<div className={styles.resultBackdrop}><section className={styles.resultDialog+" "+styles["result_"+result.kind]} role="dialog" aria-modal="true" aria-labelledby="result-title"><div className={styles.resultIcon}>{result.kind==="valid"?"✓":result.kind==="weak"?"⌁":result.kind==="used"?"↻":"!"}</div><h2 id="result-title">{titles[result.kind]}</h2><p>{descriptions[result.kind]}</p>{result.kind==="valid"&&<><strong className={styles.holderName}>{result.holder||"زائر"}</strong>{result.event?<p className={styles.scannedEvent}>{result.event}</p>:null}<div className={styles.ticketDetails}><span><b>{result.people??1}</b> أشخاص</span>{result.tier?<span className={styles.ticketType}>{result.tier}</span>:null}</div></>}{result.kind==="used"&&<div className={styles.timeDetail}><Clock3 size={20}/><b>أول دخول: {moment(result.usedAt)||"غير مسجّل"}</b></div>}{result.kind==="used"&&result.usedBy?<p className={styles.scannedBy}>سجّلها: {result.usedBy}</p>:null}{result.kind==="other-event"&&<><p className={styles.scannedEvent}>التذكرة لفعالية: {result.event||"غير معروفة"}</p><p className={styles.scannedBy}>الفعالية المفتوحة الآن: {event.title}</p></>}{(result.kind==="invalid"||result.kind==="not-assigned")&&result.ticket?<p className={styles.scannedBy} dir="ltr">{result.ticket}</p>:null}<div className={styles.resultButtons}>{result.kind==="weak"&&<button type="button" className={styles.retryButton} onClick={retry}><RotateCw size={18}/> حاول تاني</button>}<button type="button" className={styles.confirmButton} onClick={()=>setResult(null)}><Check size={18}/> تأكيد</button></div></section></div>}
 </main>;
}

function CameraFeed({paused,onCode}:{paused:boolean;onCode:(code:string)=>void}){
 const videoRef=useRef<HTMLVideoElement|null>(null);
 const streamRef=useRef<MediaStream|null>(null);
 const onCodeRef=useRef(onCode); onCodeRef.current=onCode;
 const pausedRef=useRef(paused); pausedRef.current=paused;
 const [state,setState]=useState<"starting"|"on"|"denied"|"unsupported">("starting");
 const [torchOn,setTorchOn]=useState(false); const [torchable,setTorchable]=useState(false);
 const [attempt,setAttempt]=useState(0);

 useEffect(()=>{
  let cancelled=false; let raf=0; let last=0;
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const tick=(time:number)=>{
   if(cancelled) return;
   raf=requestAnimationFrame(tick);
   const video=videoRef.current;
   if(!video||!ctx||video.readyState<2||pausedRef.current) return;
   if(time-last<140) return; last=time;
   const vw=video.videoWidth||0, vh=video.videoHeight||0;
   if(!vw||!vh) return;
   const width=Math.min(480,vw);
   const height=Math.max(1,Math.round(vh*width/vw));
   canvas.width=width; canvas.height=height;
   ctx.drawImage(video,0,0,width,height);
   const frame=ctx.getImageData(0,0,width,height);
   const found=jsQR(frame.data,width,height,{inversionAttempts:"dontInvert"});
   if(found&&found.data) onCodeRef.current(found.data);
  };
  setState("starting"); setTorchOn(false);
  void (async()=>{
   if(!navigator.mediaDevices?.getUserMedia){ setState("unsupported"); return; }
   try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
    if(cancelled){stream.getTracks().forEach(track=>track.stop());return;}
    streamRef.current=stream;
    const video=videoRef.current;
    if(!video){stream.getTracks().forEach(track=>track.stop());return;}
    video.srcObject=stream;
    await video.play().catch(()=>{});
    const track=stream.getVideoTracks()[0];
    const caps=track&&typeof track.getCapabilities==="function"?(track.getCapabilities() as MediaTrackCapabilities&{torch?:boolean}):undefined;
    setTorchable(Boolean(caps?.torch));
    setState("on");
    raf=requestAnimationFrame(tick);
   }catch(error){
    setState(error instanceof DOMException&&(error.name==="NotAllowedError"||error.name==="SecurityError")?"denied":"unsupported");
   }
  })();
  return ()=>{cancelled=true;cancelAnimationFrame(raf);streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;};
 },[attempt]);

 const toggleTorch=async()=>{
  const track=streamRef.current?.getVideoTracks()[0];
  if(!track) return;
  try{await track.applyConstraints({advanced:[{torch:!torchOn}] as unknown as MediaTrackConstraintSet[]});setTorchOn(v=>!v);}catch{setTorchable(false);}
 };

 const hint=state==="on"?"وجّه التذكرة داخل الإطار":state==="denied"?"المتصفح ما عنده صلاحية الكاميرا — اسمح بالوصول من إعدادات الموقع، أو استخدم الإدخال اليدوي":state==="unsupported"?"الكاميرا غير متاحة على هذا الجهاز — استخدم الإدخال اليدوي":"جارٍ تشغيل الكاميرا…";
 return <section className={styles.cameraArea}>
  <video ref={videoRef} className={styles.cameraVideo} playsInline muted autoPlay aria-label="كاميرا مسح التذاكر"/>
  <div className={styles.cameraWash+(torchOn?" "+styles.flashOn:"")}/>
  <div className={styles.scanFrame} aria-hidden="true"><span/><span/><span/><span/><ScanLine className={styles.scanGlyph}/></div>
  <div className={styles.cameraHint}>{hint}</div>
  {state!=="on"&&<button type="button" className={styles.cameraRetry} onClick={()=>setAttempt(v=>v+1)}><RotateCw size={16}/> حاول تشغيل الكاميرا</button>}
  {torchable&&<button type="button" className={styles.flashButton} aria-pressed={torchOn} aria-label={torchOn?"إيقاف الكشاف":"تشغيل الكشاف"} onClick={()=>{void toggleTorch();}}>{torchOn?<FlashlightOff/>:<Flashlight/>}<span>{torchOn?"إيقاف":"كشاف"}</span></button>}
 </section>;
}
