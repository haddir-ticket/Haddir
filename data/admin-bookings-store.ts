"use client";
import { useSyncExternalStore } from "react";
import { mockEvents } from "./mock-events";
type B={id:string;ticket:string;event:string;category:string;count:number;amount:number;receiptAmount:number;receiptTime:string;bookedAt:string;name:string;email:string;initials:string;paymentMethod:{id:string;bank:string;beneficiary:string;account:string};status:"pending"|"confirmed"|"unconfirmed";late?:boolean;mine?:boolean;reviewer?:string;duplicate?:string};
const events=["ليالي الخرطوم","موسيقى النيل","مهرجان الطعام السوداني","معرض الحرف","أمسية شعرية"],names=["آمنة عبد الله","محمد النور","سارة أحمد","عمر حسن","مريم خالد","نادر يوسف","ريم عبدالله","أحمد عمر","سلمى محمود","ليلى محمد","هبة صالح","مصعب عثمان"],initials=["آع","من","سأ","عح","مخ","نيو","رع","أع","سم","لم","هص","مع"];
const times=Array.from({length:23},(_,i)=>`09 ديسمبر 2026، ${String(8+Math.floor((12+i*7)/60)).padStart(2,"0")}:${String((12+i*7)%60).padStart(2,"0")} ص`);
const pending:B[]=Array.from({length:23},(_,i)=>{const amount=[35000,20000,15000,50000][i%4]*(i%3===0?2:1);return{id:`HD-${24801-i}`,ticket:`TK-${61001+i}`,event:events[i%5],paymentMethod:paymentMethodFor(events[i%5],i),category:["VIP","عادي","مميز"][i%3],count:i%3===0?2:1,amount,receiptAmount:i===7?amount-5000:amount,receiptTime:times[i],bookedAt:times[i],name:names[i%12],email:["amnah@example.com","mohamed@example.com","sara@example.com","omar@example.com","mariam@example.com"][i%5],initials:initials[i%12],status:"pending" as const,late:i<9,mine:i===9,reviewer:["فاطمة","عبد الرحمن","سارة"][i%3],duplicate:i===4?"HD-24790":undefined};});
const confirmed:B[]=Array.from({length:156},(_,i)=>({...pending[i%pending.length],id:`HD-${24720-i}`,status:"confirmed" as const,late:false,mine:false}));
const unconfirmed:B[]=Array.from({length:12},(_,i)=>({...pending[i%pending.length],id:`HD-${24680-i}`,status:"unconfirmed" as const,late:false,mine:false}));
function paymentMethodFor(eventName:string,index:number):B["paymentMethod"]{const eventIndex=eventName==="مهرجان الطعام السوداني"?7:eventName==="معرض الحرف"?3:eventName==="أمسية شعرية"?4:eventName==="موسيقى النيل"?0:0;const methods=mockEvents[eventIndex].paymentMethods;const method=methods[index%methods.length];return{id:method.id,bank:method.bank,beneficiary:method.beneficiary,account:method.account};}

let bookings:B[]=[...pending,...confirmed,...unconfirmed];
const listeners=new Set<()=>void>();
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>listeners.delete(listener);};
const getSnapshot=()=>bookings;
const notify=()=>listeners.forEach(listener=>listener());
// Session-only client state; persistence is pending a backend.
export function useAdminBookings(){return useSyncExternalStore(subscribe,getSnapshot,getSnapshot);}
export function updateAdminBookingStatus(id:string,status:B["status"]){bookings=bookings.map(booking=>booking.id===id?{...booking,status,late:false,mine:false}:booking);notify();}
export type AdminBooking=B;
