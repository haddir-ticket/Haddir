"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, ImagePlus, X } from "lucide-react";
import styles from "./pay.module.css";

type Props = { file: File | null; onChange: (file: File | null) => void };
const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export default function ReceiptAttachment({ file, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const chooseFile = (candidate?: File) => {
    if (!candidate) return;
    if (!allowedTypes.includes(candidate.type)) {
      setError("اختر صورة JPG أو PNG أو WEBP أو ملف PDF.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (candidate.size <= 0 || candidate.size > 5 * 1024 * 1024) {
      setError("حجم الإيصال يجب ألا يتجاوز 5 ميجابايت.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setError("");
    onChange(candidate);
  };
  return <section className={styles.attachmentSection}>
    <label className={styles.sectionLabel}>إرفاق إشعار الدفع أو الإيصال</label>
    <input ref={inputRef} className={styles.fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => chooseFile(e.currentTarget.files?.[0])} />
    {file ? <div className={styles.attachmentPreview}>
      {preview ? <img src={preview} alt="معاينة إيصال الدفع" /> : <FileText aria-hidden="true" />}
      <div className={styles.fileInfo}><strong>{file.name}</strong><span>تم إرفاق الإيصال</span></div>
      <button type="button" className={styles.removeFile} onClick={() => { onChange(null); setError(""); if (inputRef.current) inputRef.current.value = ""; }} aria-label="إزالة الإيصال"><X aria-hidden="true" /></button>
      <button type="button" className={styles.replaceFile} onClick={() => inputRef.current?.click()}>تغيير الملف</button>
    </div> : <button type="button" className={styles.uploadArea} onClick={() => inputRef.current?.click()}>
      <span className={styles.uploadIcon}><ImagePlus aria-hidden="true" /></span>
      <strong>اضغط لإرفاق صورة أو PDF</strong>
      <span>JPG أو PNG أو WEBP أو PDF · حتى 5 ميجابايت</span>
    </button>}
    {error && <p className={styles.fileError} role="alert">{error}</p>}
  </section>;
}
