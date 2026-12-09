"use client";
import { useSyncExternalStore } from "react";
import { mockEvents, type EventItem } from "./mock-events";
export type EventDraft = Omit<EventItem, "id">;
let events = mockEvents.map(event => ({...event,paymentMethods:event.paymentMethods.map(method=>({...method})),ticketTiers:event.ticketTiers.map(tier=>({...tier}))}));
const listeners=new Set<()=>void>();
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>listeners.delete(listener);};
const getSnapshot=()=>events;
const notify=()=>listeners.forEach(listener=>listener());
// Session-only client state; persistence is pending a backend.
export function useAdminEvents(){return useSyncExternalStore(subscribe,getSnapshot,getSnapshot);}
export function addAdminEvent(draft:EventDraft){const id=Math.max(0,...events.map(event=>event.id))+1;events=[...events,{...draft,id}];notify();}
export function updateAdminEvent(id:number,draft:EventDraft){events=events.map(event=>event.id===id?{...draft,id}:event);notify();}
export function deleteAdminEvent(id:number){events=events.filter(event=>event.id!==id);notify();}
