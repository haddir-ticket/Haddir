"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

function cubicBezierProgress(progress: number, x1: number, y1: number, x2: number, y2: number) {
  const coordinate = (t: number, a: number, b: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let low = 0;
  let high = 1;
  let t = progress;
  for (let i = 0; i < 12; i++) {
    const x = coordinate(t, x1, x2);
    if (Math.abs(x - progress) < 0.001) break;
    if (x < progress) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return coordinate(t, y1, y2);
}

export default function useCapsuleDrag(activeNavClass: string) {
  const pathname = usePathname();
  const router = useRouter();
  const capsulePathnameRef = useRef(pathname);
  const capsuleCleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [capsuleDragging, setCapsuleDragging] = useState(false);
  const bottomNavRef = useRef<HTMLElement | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const capsuleRafRef = useRef<number | null>(null);
  const pointerRef = useRef<{
    pointerId: number;
    startX: number;
    startShift: number;
    currentShift: number;
    originalIndex: number;
    capsuleWidth: number;
    started: boolean;
  } | null>(null);
  const suppressNavClickRef = useRef(false);

  useEffect(() => {
    if (capsulePathnameRef.current === pathname) return;
    capsulePathnameRef.current = pathname;
    if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
    capsuleCleanupTimerRef.current = null;
    bottomNavRef.current?.style.removeProperty("--capsule-translate");
    setCapsuleDragging(false);
  }, [pathname]);

  const getCurrentNavIndex = () =>
    pathname.startsWith("/tickets") ? 1 : pathname.startsWith("/favorites") ? 2 : 0;

  const clearCapsuleHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
  };

  const writeCapsuleShift = (shift: number) => {
    const nav = bottomNavRef.current;
    if (!nav) return;
    if (capsuleRafRef.current !== null) cancelAnimationFrame(capsuleRafRef.current);
    capsuleRafRef.current = requestAnimationFrame(() => {
      nav.style.setProperty("--capsule-translate", `${shift}px`);
      capsuleRafRef.current = null;
    });
  };

  const finishCapsule = (targetIndex: number, navigate: boolean) => {
    const nav = bottomNavRef.current;
    const targetPath = ["/", "/tickets", "/favorites"][targetIndex];
    pointerRef.current = null;
    if (!navigate || targetPath === pathname) {
      if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
      capsuleCleanupTimerRef.current = null;
      setCapsuleDragging(false);
      if (nav) nav.style.removeProperty("--capsule-translate");
      return;
    }

    if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
    capsuleCleanupTimerRef.current = setTimeout(() => {
      capsuleCleanupTimerRef.current = null;
      if (capsulePathnameRef.current === pathname) {
        nav?.style.removeProperty("--capsule-translate");
        setCapsuleDragging(false);
      }
    }, 1200);

    try {
      router.push(targetPath);
    } catch {
      if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
      capsuleCleanupTimerRef.current = null;
      setCapsuleDragging(false);
      if (nav) nav.style.removeProperty("--capsule-translate");
    }
  };

  const settleCapsule = (targetIndex: number, navigate: boolean) => {
    const nav = bottomNavRef.current;
    const pointer = pointerRef.current;
    if (!nav || !pointer) {
      pointerRef.current = null;
      setCapsuleDragging(false);
      return;
    }
    clearCapsuleHold();
    if (capsuleRafRef.current !== null) cancelAnimationFrame(capsuleRafRef.current);
    capsuleRafRef.current = null;
    const startShift = pointer.currentShift;
    const targetShift = -targetIndex * pointer.capsuleWidth;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || Math.abs(targetShift - startShift) < 0.5) {
      nav.style.setProperty("--capsule-translate", `${targetShift}px`);
      finishCapsule(targetIndex, navigate);
      return;
    }
    const startedAt = performance.now();
    const duration = 200;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = cubicBezierProgress(progress, 0.25, 0.1, 0.25, 1);
      const shift = startShift + (targetShift - startShift) * eased;
      nav.style.setProperty("--capsule-translate", `${shift}px`);
      pointer.currentShift = shift;
      if (progress < 1) capsuleRafRef.current = requestAnimationFrame(animate);
      else {
        capsuleRafRef.current = null;
        finishCapsule(targetIndex, navigate);
      }
    };
    capsuleRafRef.current = requestAnimationFrame(animate);
  };

  const onBottomPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || capsuleDragging) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const activeLink = target.closest("a");
    if (!activeLink || !activeLink.classList.contains(activeNavClass)) return;
    const nav = bottomNavRef.current;
    if (!nav) return;
    clearCapsuleHold();
    const index = getCurrentNavIndex();
    const rect = nav.getBoundingClientRect();
    const capsuleWidth = (rect.width - 16) / 3;
    const baseShift = -index * capsuleWidth;
    pointerRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startShift: baseShift,
      currentShift: baseShift,
      originalIndex: index,
      capsuleWidth,
      started: false,
    };
    holdTimerRef.current = setTimeout(() => {
      const pointer = pointerRef.current;
      if (!pointer || pointer.pointerId !== event.pointerId) return;
      pointer.started = true;
      setCapsuleDragging(true);
      nav.setPointerCapture(event.pointerId);
      nav.style.setProperty("--capsule-translate", `${pointer.startShift}px`);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        try { navigator.vibrate?.(10); } catch {}
      }
    }, 150);
  };

  const onBottomPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    const nav = bottomNavRef.current;
    if (!pointer || !pointer.started || pointer.pointerId !== event.pointerId || !nav) return;
    event.preventDefault();
    const rawShift = pointer.startShift + event.clientX - pointer.startX;
    pointer.currentShift = Math.max(-2 * pointer.capsuleWidth, Math.min(0, rawShift));
    writeCapsuleShift(pointer.currentShift);
  };

  const onBottomPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    clearCapsuleHold();
    if (!pointer.started) {
      pointerRef.current = null;
      return;
    }
    suppressNavClickRef.current = true;
    const nearestIndex = Math.max(0, Math.min(2, Math.round(-pointer.currentShift / pointer.capsuleWidth)));
    settleCapsule(nearestIndex, true);
  };

  const onBottomPointerCancel = (event: React.PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    clearCapsuleHold();
    suppressNavClickRef.current = false;
    if (pointer.started) settleCapsule(pointer.originalIndex, false);
    else pointerRef.current = null;
  };

  const onBottomClickCapture = (event: React.MouseEvent<HTMLElement>) => {
    if (!suppressNavClickRef.current) return;
    suppressNavClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  useEffect(() => () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
    capsuleCleanupTimerRef.current = null;
    if (capsuleRafRef.current !== null) cancelAnimationFrame(capsuleRafRef.current);
  }, []);

  return {
    bottomNavRef,
    capsuleDragging,
    onBottomPointerDown,
    onBottomPointerMove,
    onBottomPointerUp,
    onBottomPointerCancel,
    onBottomClickCapture,
  };
}
