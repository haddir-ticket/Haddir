"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { toBlob } from "html-to-image";

/**
 * The save action on the ticket link page, doing exactly what «حفظ التذكرة كصورة»
 * does in «تذاكري»: a 2x PNG of the ticket cards on a white background, then a
 * download, or a share sheet where the browser ignores the download attribute
 * (iOS Safari). The cards themselves stay server-rendered; this only wraps them
 * and holds the ref that gets captured.
 */
export default function TicketLinkSave({ fileName, children }: { fileName: string; children: ReactNode }) {
  const shotRef = useRef<HTMLDivElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState("");

  const save = useCallback(async () => {
    if (!shotRef.current) return;
    setSaving(true);
    setSaved(false);
    setNote("");
    try {
      await document.fonts.ready;
      const blob = await toBlob(shotRef.current, {
        pixelRatio: 2,
        backgroundColor: "var(--light-white)",
        cacheBust: true,
      });
      if (!blob) throw new Error("PNG conversion failed");

      const file = new File([blob], fileName, { type: "image/png" });
      const canShareFile = typeof navigator.share === "function"
        && typeof navigator.canShare === "function"
        && navigator.canShare({ files: [file] });
      const supportsDownload = "download" in HTMLAnchorElement.prototype;

      if (!supportsDownload && canShareFile) {
        await navigator.share({ files: [file], title: "تذكرتي" });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }

      setSaved(true);
      setNote("تم حفظ التذكرة");
    } catch {
      setNote("تعذر حفظ التذكرة، جرّب مرة تانية");
    } finally {
      setSaving(false);
    }
  }, [fileName]);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div ref={shotRef} style={{ display: "grid", gap: 16, background: "var(--light-white)", padding: 12, borderRadius: 22 }}>
        {children}
      </div>
      <button
        type="button"
        onClick={() => { void save(); }}
        disabled={saving}
        style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
          minHeight: 46, width: "100%", border: 0, borderRadius: 14,
          background: "var(--brand-blue)", color: "var(--light-white)", font: "inherit", fontSize: 14, fontWeight: 800,
          cursor: saving ? "default" : "pointer", opacity: saving ? 0.7 : 1,
        }}
      >
        <Download aria-hidden="true" style={{ width: 18, height: 18 }} />
        {saving ? "جارٍ الحفظ…" : saved ? "تم حفظ التذكرة" : "حفظ التذكرة كصورة"}
      </button>
      {note ? <p style={{ margin: 0, fontSize: 12, lineHeight: 1.8, color: "var(--ink-faint)", textAlign: "center" }}>{note}</p> : null}
    </div>
  );
}
