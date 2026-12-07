"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  MAX_FILE_SIZE_BYTES,
  STORAGE_BUCKET,
  getFileExtension,
  isValidFileType,
} from "@/lib/file-validation";
import { isOrderStatus, statusLabels, type OwnerOrder } from "@/lib/order-status";
import { HANTAR, RATE, kiraHarga } from "@/lib/pricing";
import { formatMalaysiaWhatsApp } from "@/lib/whatsapp";

type BlokOption = "Kasturi" | "Tuah" | "Jebat";
type HantarJenis = "bawah" | "bilik";
type SubmitStage = "idle" | "uploading" | "submitting";

type UploadedFileRef = {
  signature: string;
  path: string;
  name: string;
};

const BLOK_OPTIONS: { value: BlokOption; label: string; hint: string }[] = [
  { value: "Kasturi", label: "Kasturi", hint: "Penghantaran percuma" },
  { value: "Tuah", label: "Tuah", hint: "Caj bawah/bilik" },
  { value: "Jebat", label: "Jebat", hint: "Caj bawah/bilik" },
];

const currency = new Intl.NumberFormat("ms-MY", {
  style: "currency",
  currency: "MYR",
});

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileSignature(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function getNormalizedMimeType(file: File): string {
  const mime = file.type.split(";")[0].trim().toLowerCase();
  return mime === "application/octet-stream" ? "" : mime;
}

function needsHantarJenis(blok: BlokOption): boolean {
  return blok === "Tuah" || blok === "Jebat";
}

function formatBlokDisplay(blok: string | null, hantarJenis: string | null): string {
  if (!blok) return "Penghantaran";
  const jenisLabel =
    hantarJenis === "bilik"
      ? " (Sampai bilik)"
      : hantarJenis === "bawah"
        ? " (Bawah blok)"
        : "";
  return `Blok ${blok}${jenisLabel}`;
}

async function detectPdfPageCount(file: File): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const buffer = await file.arrayBuffer();
  const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
  return pdf.getPageCount();
}

async function uploadToSignedStorage(
  file: File,
  uploadInfo: { signedUrl: string; token: string; path: string },
  normalizedMime: string,
): Promise<void> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .uploadToSignedUrl(uploadInfo.path, uploadInfo.token, file, {
        contentType: normalizedMime || undefined,
      });
    if (error) {
      throw new Error(error.message || "Gagal memuat naik fail ke storan.");
    }
    return;
  }

  const formData = new FormData();
  formData.append("cacheControl", "3600");
  formData.append("", file);

  const response = await fetch(uploadInfo.signedUrl, {
    method: "PUT",
    headers: { "x-upsert": "false" },
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Gagal memuat naik fail ke storan.");
  }
}

export default function CustomerOrderPage() {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileParseSeqRef = useRef(0);

  const [shopOpen, setShopOpen] = useState<boolean | null>(null);
  const [shopError, setShopError] = useState("");
  const [checkingShop, setCheckingShop] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [uploadedFile, setUploadedFile] = useState<UploadedFileRef | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [countingPages, setCountingPages] = useState(false);
  const [pageDetectNote, setPageDetectNote] = useState("");
  const [fileError, setFileError] = useState("");

  const [pagesInput, setPagesInput] = useState("1");
  const [copiesInput, setCopiesInput] = useState("1");
  const [color, setColor] = useState<"bw" | "color">("bw");
  const [sides, setSides] = useState<1 | 2>(1);

  const [delivery, setDelivery] = useState<"pickup" | "hantar">("pickup");
  const [blok, setBlok] = useState<BlokOption>("Kasturi");
  const [hantarJenis, setHantarJenis] = useState<HantarJenis>("bawah");

  const [nama, setNama] = useState("");
  const [wa, setWa] = useState("");
  const [note, setNote] = useState("");

  const [submitStage, setSubmitStage] = useState<SubmitStage>("idle");
  const [submitError, setSubmitError] = useState("");
  const [submittedOrder, setSubmittedOrder] = useState<OwnerOrder | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchShopStatus = useCallback(async (signal?: AbortSignal): Promise<boolean> => {
    const response = await fetch("/api/orders", {
      cache: "no-store",
      signal,
    });
    const body: { shop?: { open?: boolean }; error?: string } =
      await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body.error || "Gagal menyemak status kedai.");
    }
    return Boolean(body.shop?.open);
  }, []);

  const refreshShopStatus = useCallback(async () => {
    setCheckingShop(true);
    setShopError("");
    try {
      const open = await fetchShopStatus();
      setShopOpen(open);
    } catch (failure) {
      setShopOpen(null);
      setShopError(
        failure instanceof Error ? failure.message : "Gagal menyemak status kedai.",
      );
    } finally {
      setCheckingShop(false);
    }
  }, [fetchShopStatus]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const open = await fetchShopStatus(controller.signal);
        setShopOpen(open);
        setShopError("");
      } catch (failure) {
        if (controller.signal.aborted) return;
        setShopOpen(null);
        setShopError(
          failure instanceof Error ? failure.message : "Gagal menyemak status kedai.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setCheckingShop(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [fetchShopStatus]);

  const parsedPages = Number.parseInt(pagesInput, 10);
  const parsedCopies = Number.parseInt(copiesInput, 10);
  const validPages =
    Number.isInteger(parsedPages) && parsedPages >= 1 && parsedPages <= 10000
      ? parsedPages
      : 0;
  const validCopies =
    Number.isInteger(parsedCopies) && parsedCopies >= 1 && parsedCopies <= 1000
      ? parsedCopies
      : 0;

  const activeBlok = delivery === "hantar" ? blok : undefined;
  const activeHantarJenis =
    delivery === "hantar" && needsHantarJenis(blok) ? hantarJenis : undefined;

  const sheets = validPages > 0 ? (sides === 2 ? Math.ceil(validPages / 2) : validPages) : 0;
  const printSubtotal =
    validPages > 0 && validCopies > 0
      ? Math.round(sheets * validCopies * RATE[color][sides] * 100) / 100
      : 0;
  const deliveryFee = activeHantarJenis ? HANTAR[activeHantarJenis] : 0;
  const estimatedTotal =
    validPages > 0 && validCopies > 0
      ? kiraHarga({
          pages: validPages,
          copies: validCopies,
          color,
          sides,
          blok: activeBlok,
          hantar_jenis: activeHantarJenis,
        })
      : deliveryFee;

  const cleanedWaDigits = wa.trim().replace(/[\s\-+]/g, "");
  const isWaDigitsValid = /^\d{9,15}$/.test(cleanedWaDigits);
  const isMalaysiaWa = Boolean(formatMalaysiaWhatsApp(wa));

  const isBusy = submitStage !== "idle";
  const formDisabled = shopOpen !== true || isBusy;

  async function handleFileSelection(selected: File | null) {
    setFileError("");
    setSubmitError("");
    setPageDetectNote("");
    setUploadedFile(null);

    if (!selected) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const ext = getFileExtension(selected.name);
    if (!ext || !isValidFileType(selected.name, selected.type, { allowOctetStream: true })) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFileError("Jenis fail tidak disokong. Sila pilih fail PDF, DOC, atau DOCX sahaja.");
      return;
    }

    if (selected.size <= 0) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFileError("Fail ini kosong. Sila pilih fail dokumen yang sah.");
      return;
    }

    if (selected.size > MAX_FILE_SIZE_BYTES) {
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFileError("Saiz fail melebihi had maksimum 50MB.");
      return;
    }

    setFile(selected);

    if (ext === ".pdf") {
      const seq = ++fileParseSeqRef.current;
      setCountingPages(true);
      try {
        const count = await detectPdfPageCount(selected);
        if (fileParseSeqRef.current !== seq) return;
        if (count > 0) {
          setPagesInput(String(count));
          setPageDetectNote(`✓ ${count} muka surat dikesan secara automatik daripada PDF.`);
        } else {
          setPageDetectNote("Tidak dapat mengesan muka surat PDF. Sila masukkan secara manual.");
        }
      } catch {
        if (fileParseSeqRef.current !== seq) return;
        setPageDetectNote(
          "Fail PDF mungkin dilindungi kata laluan. Sila masukkan bilangan muka surat secara manual.",
        );
      } finally {
        if (fileParseSeqRef.current === seq) {
          setCountingPages(false);
        }
      }
    } else {
      fileParseSeqRef.current += 1;
      setCountingPages(false);
      setPageDetectNote(
        `Fail ${ext.toUpperCase().slice(1)} dipilih — sila pastikan bilangan muka surat tepat.`,
      );
    }
  }

  function resetFormForNewOrder() {
    fileParseSeqRef.current += 1;
    setSubmittedOrder(null);
    setCopiedCode(false);
    setFile(null);
    setUploadedFile(null);
    setCountingPages(false);
    setPageDetectNote("");
    setFileError("");
    setPagesInput("1");
    setCopiesInput("1");
    setColor("bw");
    setSides(1);
    setDelivery("pickup");
    setBlok("Kasturi");
    setHantarJenis("bawah");
    setNote("");
    setSubmitError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    void refreshShopStatus();
  }

  async function handleCopyCode(kod: string) {
    try {
      await navigator.clipboard.writeText(kod);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setCopiedCode(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");

    if (shopOpen !== true) {
      setSubmitError("Kedai sedang tutup buat masa ini.");
      return;
    }

    if (!file) {
      setSubmitError("Sila muat naik fail dokumen (PDF, DOC, atau DOCX) terlebih dahulu.");
      return;
    }

    if (countingPages) {
      setSubmitError("Sila tunggu sebentar sementara muka surat PDF dikira.");
      return;
    }

    if (!validPages) {
      setSubmitError("Bilangan muka surat mestilah nombor bulat antara 1 hingga 10,000.");
      return;
    }

    if (!validCopies) {
      setSubmitError("Bilangan salinan mestilah nombor bulat antara 1 hingga 1,000.");
      return;
    }

    const trimmedNama = nama.trim();
    if (!trimmedNama || trimmedNama.length > 100) {
      setSubmitError("Sila masukkan nama anda (maksimum 100 aksara).");
      return;
    }

    const trimmedWa = wa.trim();
    if (!isWaDigitsValid) {
      setSubmitError("Sila masukkan nombor WhatsApp yang sah (9 hingga 15 digit, cth: 0123456789).");
      return;
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length > 500) {
      setSubmitError("Nota tambahan terlalu panjang (maksimum 500 aksara).");
      return;
    }

    try {
      const signature = getFileSignature(file);
      let fileRef = uploadedFile && uploadedFile.signature === signature ? uploadedFile : null;

      if (!fileRef) {
        setSubmitStage("uploading");
        const normalizedMime = getNormalizedMimeType(file);
        const uploadMetaRes = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: normalizedMime,
            fileSize: file.size,
          }),
        });

        const uploadMeta: {
          signedUrl?: string;
          token?: string;
          path?: string;
          error?: string;
        } = await uploadMetaRes.json().catch(() => ({}));

        if (uploadMetaRes.status === 403) {
          setShopOpen(false);
        }
        if (!uploadMetaRes.ok || !uploadMeta.signedUrl || !uploadMeta.token || !uploadMeta.path) {
          throw new Error(uploadMeta.error || "Gagal menyediakan muat naik fail.");
        }

        await uploadToSignedStorage(
          file,
          {
            signedUrl: uploadMeta.signedUrl,
            token: uploadMeta.token,
            path: uploadMeta.path,
          },
          normalizedMime,
        );

        fileRef = {
          signature,
          path: uploadMeta.path,
          name: file.name,
        };
        setUploadedFile(fileRef);
      }

      setSubmitStage("submitting");
      const orderRes = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: trimmedNama,
          wa: trimmedWa,
          file_path: fileRef.path,
          file_name: fileRef.name,
          pages: validPages,
          copies: validCopies,
          color,
          sides,
          delivery,
          ...(delivery === "hantar" ? { blok } : {}),
          ...(activeHantarJenis ? { hantar_jenis: activeHantarJenis } : {}),
          ...(trimmedNote ? { note: trimmedNote } : {}),
        }),
      });

      const orderBody: { order?: OwnerOrder; error?: string } = await orderRes
        .json()
        .catch(() => ({}));

      if (orderRes.status === 403) {
        setShopOpen(false);
      }
      if (!orderRes.ok || !orderBody.order) {
        throw new Error(orderBody.error || "Tempahan gagal dihantar. Sila cuba lagi.");
      }

      setSubmittedOrder(orderBody.order);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (failure) {
      setSubmitError(
        failure instanceof Error
          ? failure.message
          : "Tempahan gagal dihantar. Sila cuba lagi.",
      );
    } finally {
      setSubmitStage("idle");
    }
  }

  return (
    <main
      lang="ms"
      className="min-h-screen bg-[#f7f4ee] text-[#1d2b2a] dark:bg-[#121a19] dark:text-[#eef3f2]"
    >
      <div className="mx-auto max-w-[720px] px-4 py-6 sm:py-8">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[1.45rem] font-extrabold tracking-tight">
              🖨️ Cetak Kolej
            </h1>
            <p className="text-sm text-[#596763] dark:text-[#9bb0ad]">
              Hantar fail dokumen untuk cetakan kolej dengan cepat.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-live="polite"
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                shopOpen === true
                  ? "border-[#15803d] bg-white text-[#15803d] dark:bg-[#1b2625] dark:text-[#4ade80]"
                  : shopOpen === false
                    ? "border-[#b45309] bg-white text-[#b45309] dark:bg-[#1b2625] dark:text-[#fbbf24]"
                    : "border-[#e2ddd1] bg-white text-[#596763] dark:border-[#2d3b39] dark:bg-[#1b2625] dark:text-[#9bb0ad]"
              }`}
            >
              {checkingShop
                ? "Menyemak kedai…"
                : shopOpen === true
                  ? "● Service BUKA"
                  : shopOpen === false
                    ? "○ Service TUTUP"
                    : "Status tidak diketahui"}
            </span>
          </div>
        </header>

        {shopError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#b45309] bg-white px-4 py-3 text-sm text-[#92400e] dark:bg-[#1b2625] dark:text-[#fbbf24]"
          >
            <span>{shopError}</span>
            <button
              type="button"
              onClick={() => void refreshShopStatus()}
              className="cursor-pointer rounded-lg border border-[#e2ddd1] bg-[#f7f4ee] px-3 py-1.5 text-xs font-bold text-[#1d2b2a] dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
            >
              Cuba lagi
            </button>
          </div>
        )}

        {shopOpen === false && !submittedOrder && (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2ddd1] border-l-[5px] border-l-[#b45309] bg-white p-4 dark:border-[#2d3b39] dark:bg-[#1b2625]"
          >
            <div>
              <p className="font-bold">🔴 Kedai sedang tutup buat masa ini</p>
              <p className="mt-1 text-sm text-[#596763] dark:text-[#9bb0ad]">
                Tempahan baharu tidak dapat dihantar ketika kedai tutup. Sila semak semula sebentar lagi.
              </p>
            </div>
            <button
              type="button"
              disabled={checkingShop}
              onClick={() => void refreshShopStatus()}
              className="cursor-pointer rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] px-3.5 py-2 text-sm font-bold text-[#1d2b2a] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
            >
              {checkingShop ? "Menyemak…" : "Semak semula"}
            </button>
          </div>
        )}

        {submittedOrder ? (
          <section
            aria-label="Pengesahan tempahan"
            className="rounded-2xl border border-[#e2ddd1] border-l-[5px] border-l-[#15803d] bg-white p-5 shadow-xs dark:border-[#2d3b39] dark:bg-[#1b2625]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-wide text-[#15803d] uppercase dark:text-[#4ade80]">
                  Tempahan Diterima
                </p>
                <h2 className="mt-1 text-xl font-extrabold">
                  ✅ Tempahan anda berjaya dihantar!
                </h2>
              </div>
              <span className="rounded-full border border-[#a7540d] px-3 py-1 text-xs font-bold text-[#a7540d] dark:border-[#fbbf24] dark:text-[#fbbf24]">
                {isOrderStatus(submittedOrder.status)
                  ? statusLabels[submittedOrder.status]
                  : submittedOrder.status}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] p-4 dark:border-[#2d3b39] dark:bg-[#121a19]">
              <div>
                <p className="text-xs font-semibold text-[#596763] dark:text-[#9bb0ad]">
                  Kod Tempahan Anda
                </p>
                <p className="font-mono text-2xl font-extrabold tracking-widest text-[#0f766e] dark:text-[#2dd4bf]">
                  #{submittedOrder.kod}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode(submittedOrder.kod)}
                className="cursor-pointer rounded-xl border border-[#e2ddd1] bg-white px-3.5 py-2 text-sm font-bold text-[#1d2b2a] hover:bg-[#f7f4ee] dark:border-[#2d3b39] dark:bg-[#1b2625] dark:text-[#eef3f2]"
              >
                {copiedCode ? "✓ Disalin!" : "Salin kod"}
              </button>
            </div>

            <dl className="mt-4 grid gap-2.5 text-sm sm:grid-cols-2">
              <div className="rounded-xl border border-[#e2ddd1] p-3 dark:border-[#2d3b39]">
                <dt className="text-xs text-[#596763] dark:text-[#9bb0ad]">Nama & WhatsApp</dt>
                <dd className="mt-0.5 font-semibold break-words">
                  {submittedOrder.nama} · {submittedOrder.wa}
                </dd>
              </div>
              <div className="rounded-xl border border-[#e2ddd1] p-3 dark:border-[#2d3b39]">
                <dt className="text-xs text-[#596763] dark:text-[#9bb0ad]">Fail Dokumen</dt>
                <dd className="mt-0.5 font-semibold break-all">
                  {submittedOrder.file_name || "Dokumen"}
                </dd>
              </div>
              <div className="rounded-xl border border-[#e2ddd1] p-3 dark:border-[#2d3b39]">
                <dt className="text-xs text-[#596763] dark:text-[#9bb0ad]">Tetapan Cetakan</dt>
                <dd className="mt-0.5 font-semibold">
                  {submittedOrder.pages} muka surat × {submittedOrder.copies} salinan ·{" "}
                  {submittedOrder.color === "color" ? "Warna" : "Hitam putih"} ·{" "}
                  {submittedOrder.sides === 2 ? "Depan belakang" : "Satu muka"}
                </dd>
              </div>
              <div className="rounded-xl border border-[#e2ddd1] p-3 dark:border-[#2d3b39]">
                <dt className="text-xs text-[#596763] dark:text-[#9bb0ad]">Penerimaan</dt>
                <dd className="mt-0.5 font-semibold">
                  {submittedOrder.delivery === "hantar"
                    ? formatBlokDisplay(submittedOrder.blok, submittedOrder.hantar_jenis)
                    : "Ambil sendiri (Pickup)"}
                </dd>
              </div>
            </dl>

            {submittedOrder.note && (
              <div className="mt-3 rounded-xl border border-[#e2ddd1] p-3 text-sm dark:border-[#2d3b39]">
                <p className="text-xs text-[#596763] dark:text-[#9bb0ad]">Nota</p>
                <p className="mt-0.5 break-words">{submittedOrder.note}</p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0f766e]/10 px-4 py-3 dark:bg-[#2dd4bf]/10">
              <div>
                <p className="text-xs font-semibold text-[#596763] dark:text-[#9bb0ad]">
                  Jumlah Perlu Dibayar ({submittedOrder.paid ? "Sudah dibayar" : "Belum dibayar"})
                </p>
                <p className="text-xl font-extrabold text-[#0f766e] dark:text-[#2dd4bf]">
                  {currency.format(submittedOrder.price)}
                </p>
              </div>
              <p className="text-xs text-[#596763] dark:text-[#9bb0ad]">
                Simpan kod <strong>#{submittedOrder.kod}</strong>. Owner akan WhatsApp apabila siap.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={resetFormForNewOrder}
                className="cursor-pointer rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0d655e]"
              >
                Buat tempahan lain
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* 1. Muat Naik Dokumen */}
            <section className="rounded-2xl border border-[#e2ddd1] bg-white p-4 sm:p-5 dark:border-[#2d3b39] dark:bg-[#1b2625]">
              <h2 className="text-base font-bold">1. Muat naik fail dokumen</h2>
              <p className="mt-0.5 text-xs text-[#596763] dark:text-[#9bb0ad]">
                Format disokong: PDF, DOC, DOCX · Saiz maksimum 50MB
              </p>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!formDisabled) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (formDisabled) return;
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  void handleFileSelection(dropped);
                }}
                className={`mt-3 rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? "border-[#0f766e] bg-[#0f766e]/5"
                    : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                } ${formDisabled ? "opacity-60" : ""}`}
              >
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  disabled={formDisabled}
                  onChange={(e) => {
                    const selected = e.target.files?.[0] ?? null;
                    void handleFileSelection(selected);
                  }}
                  className="sr-only"
                />

                {!file ? (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">
                      Seret & lepaskan fail di sini, atau
                    </p>
                    <label
                      htmlFor={fileInputId}
                      className={`inline-flex items-center rounded-xl bg-[#0f766e] px-4 py-2 text-sm font-bold text-white ${
                        formDisabled ? "pointer-events-none" : "cursor-pointer hover:bg-[#0d655e]"
                      }`}
                    >
                      Pilih fail
                    </label>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-left">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{file.name}</p>
                      <p className="text-xs text-[#596763] dark:text-[#9bb0ad]">
                        {formatFileSize(file.size)}
                        {countingPages ? " · Mengira muka surat PDF…" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={fileInputId}
                        className={`rounded-lg border border-[#e2ddd1] bg-white px-3 py-1.5 text-xs font-bold text-[#1d2b2a] dark:border-[#2d3b39] dark:bg-[#1b2625] dark:text-[#eef3f2] ${
                          formDisabled ? "pointer-events-none opacity-60" : "cursor-pointer"
                        }`}
                      >
                        Tukar fail
                      </label>
                      <button
                        type="button"
                        disabled={formDisabled}
                        onClick={() => void handleFileSelection(null)}
                        className="cursor-pointer rounded-lg border border-[#e2ddd1] bg-white px-3 py-1.5 text-xs font-bold text-[#b45309] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#1b2625] dark:text-[#fbbf24]"
                      >
                        Buang
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {pageDetectNote && (
                <p className="mt-2 text-xs font-medium text-[#0f766e] dark:text-[#2dd4bf]">
                  {pageDetectNote}
                </p>
              )}
              {fileError && (
                <p role="alert" className="mt-2 text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">
                  {fileError}
                </p>
              )}
            </section>

            {/* 2. Tetapan Cetakan */}
            <section className="rounded-2xl border border-[#e2ddd1] bg-white p-4 sm:p-5 dark:border-[#2d3b39] dark:bg-[#1b2625]">
              <h2 className="text-base font-bold">2. Tetapan cetakan</h2>

              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold">
                  <span>Bilangan muka surat</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={10000}
                    step={1}
                    required
                    disabled={formDisabled}
                    value={pagesInput}
                    onChange={(e) => setPagesInput(e.target.value)}
                    className="w-full rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] px-3 py-2.5 font-normal text-[#1d2b2a] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
                  />
                  <span className="text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                    {validPages > 0
                      ? `${sheets} helai kertas (${sides === 2 ? "depan belakang" : "satu muka"})`
                      : "Masukkan bilangan muka surat (1–10,000)"}
                  </span>
                </label>

                <div className="grid gap-1 text-sm font-semibold">
                  <label htmlFor="copies-input">Bilangan salinan (set)</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Kurangkan salinan"
                      disabled={formDisabled || validCopies <= 1}
                      onClick={() =>
                        setCopiesInput(String(Math.max(1, (validCopies || 1) - 1)))
                      }
                      className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] text-lg font-bold disabled:opacity-50 dark:border-[#2d3b39] dark:bg-[#121a19]"
                    >
                      −
                    </button>
                    <input
                      id="copies-input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={1000}
                      step={1}
                      required
                      disabled={formDisabled}
                      value={copiesInput}
                      onChange={(e) => setCopiesInput(e.target.value)}
                      className="w-full rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] px-3 py-2.5 text-center font-normal text-[#1d2b2a] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
                    />
                    <button
                      type="button"
                      aria-label="Tambahkan salinan"
                      disabled={formDisabled || validCopies >= 1000}
                      onClick={() =>
                        setCopiesInput(String(Math.min(1000, (validCopies || 0) + 1)))
                      }
                      className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] text-lg font-bold disabled:opacity-50 dark:border-[#2d3b39] dark:bg-[#121a19]"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                    Bilangan set salinan (1–1,000)
                  </span>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <fieldset disabled={formDisabled} className="space-y-2">
                  <legend className="text-sm font-semibold">Warna cetakan</legend>
                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                        color === "bw"
                          ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                          : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="color"
                        value="bw"
                        checked={color === "bw"}
                        onChange={() => setColor("bw")}
                        className="sr-only"
                      />
                      <span className="block">Hitam putih</span>
                      <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                        {currency.format(RATE.bw[sides])} / helai
                      </span>
                    </label>

                    <label
                      className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                        color === "color"
                          ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                          : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="color"
                        value="color"
                        checked={color === "color"}
                        onChange={() => setColor("color")}
                        className="sr-only"
                      />
                      <span className="block">Warna</span>
                      <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                        {currency.format(RATE.color[sides])} / helai
                      </span>
                    </label>
                  </div>
                </fieldset>

                <fieldset disabled={formDisabled} className="space-y-2">
                  <legend className="text-sm font-semibold">Muka cetakan</legend>
                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                        sides === 1
                          ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                          : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="sides"
                        value="1"
                        checked={sides === 1}
                        onChange={() => setSides(1)}
                        className="sr-only"
                      />
                      <span className="block">Satu muka</span>
                      <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                        {currency.format(RATE[color][1])} / helai
                      </span>
                    </label>

                    <label
                      className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                        sides === 2
                          ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                          : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name="sides"
                        value="2"
                        checked={sides === 2}
                        onChange={() => setSides(2)}
                        className="sr-only"
                      />
                      <span className="block">Depan belakang</span>
                      <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                        {currency.format(RATE[color][2])} / helai
                      </span>
                    </label>
                  </div>
                </fieldset>
              </div>
            </section>

            {/* 3. Pengambilan / Penghantaran */}
            <section className="rounded-2xl border border-[#e2ddd1] bg-white p-4 sm:p-5 dark:border-[#2d3b39] dark:bg-[#1b2625]">
              <h2 className="text-base font-bold">3. Pengambilan / penghantaran</h2>

              <fieldset disabled={formDisabled} className="mt-3">
                <legend className="sr-only">Pilih cara pengambilan atau penghantaran</legend>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                      delivery === "pickup"
                        ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                        : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="delivery"
                      value="pickup"
                      checked={delivery === "pickup"}
                      onChange={() => setDelivery("pickup")}
                      className="sr-only"
                    />
                    <span className="block">Ambil sendiri</span>
                    <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                      Pickup · Percuma
                    </span>
                  </label>

                  <label
                    className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                      delivery === "hantar"
                        ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                        : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="delivery"
                      value="hantar"
                      checked={delivery === "hantar"}
                      onChange={() => setDelivery("hantar")}
                      className="sr-only"
                    />
                    <span className="block">Hantar ke blok</span>
                    <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                      Kasturi / Tuah / Jebat
                    </span>
                  </label>
                </div>
              </fieldset>

              {delivery === "hantar" && (
                <div className="mt-4 space-y-4">
                  <fieldset disabled={formDisabled} className="space-y-2">
                    <legend className="text-sm font-semibold">Pilih blok kolej</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {BLOK_OPTIONS.map((item) => (
                        <label
                          key={item.value}
                          className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                            blok === item.value
                              ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                              : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                          }`}
                        >
                          <input
                            type="radio"
                            name="blok"
                            value={item.value}
                            checked={blok === item.value}
                            onChange={() => setBlok(item.value)}
                            className="sr-only"
                          />
                          <span className="block">{item.label}</span>
                          <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                            {item.hint}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {needsHantarJenis(blok) && (
                    <fieldset disabled={formDisabled} className="space-y-2">
                      <legend className="text-sm font-semibold">
                        Jenis penghantaran (Blok {blok})
                      </legend>
                      <div className="grid grid-cols-2 gap-2">
                        <label
                          className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                            hantarJenis === "bawah"
                              ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                              : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                          }`}
                        >
                          <input
                            type="radio"
                            name="hantar_jenis"
                            value="bawah"
                            checked={hantarJenis === "bawah"}
                            onChange={() => setHantarJenis("bawah")}
                            className="sr-only"
                          />
                          <span className="block">Bawah blok</span>
                          <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                            +{currency.format(HANTAR.bawah)}
                          </span>
                        </label>

                        <label
                          className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors ${
                            hantarJenis === "bilik"
                              ? "border-[#0f766e] bg-[#0f766e]/10 font-bold"
                              : "border-[#e2ddd1] bg-[#f7f4ee]/60 dark:border-[#2d3b39] dark:bg-[#121a19]/60"
                          }`}
                        >
                          <input
                            type="radio"
                            name="hantar_jenis"
                            value="bilik"
                            checked={hantarJenis === "bilik"}
                            onChange={() => setHantarJenis("bilik")}
                            className="sr-only"
                          />
                          <span className="block">Sampai bilik</span>
                          <span className="mt-0.5 block text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                            +{currency.format(HANTAR.bilik)}
                          </span>
                        </label>
                      </div>
                    </fieldset>
                  )}
                </div>
              )}
            </section>

            {/* 4. Maklumat Pelanggan */}
            <section className="rounded-2xl border border-[#e2ddd1] bg-white p-4 sm:p-5 dark:border-[#2d3b39] dark:bg-[#1b2625]">
              <h2 className="text-base font-bold">4. Maklumat pelanggan</h2>

              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold">
                  <span>Nama penuh / panggilan</span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Contoh: Ahmad Ali"
                    disabled={formDisabled}
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="w-full rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] px-3 py-2.5 font-normal text-[#1d2b2a] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
                  />
                </label>

                <label className="grid gap-1 text-sm font-semibold">
                  <span>Nombor WhatsApp</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    placeholder="Contoh: 0123456789"
                    disabled={formDisabled}
                    value={wa}
                    onChange={(e) => setWa(e.target.value)}
                    className="w-full rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] px-3 py-2.5 font-normal text-[#1d2b2a] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
                  />
                  <span className="text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                    {wa.trim() && isWaDigitsValid && !isMalaysiaWa
                      ? "Nota: Format nombor bukan Malaysia (01x / 601x); pastikan boleh dihubungi via WhatsApp."
                      : "Owner akan maklumkan melalui WhatsApp apabila cetakan siap."}
                  </span>
                </label>
              </div>

              <label className="mt-4 grid gap-1 text-sm font-semibold">
                <div className="flex items-center justify-between">
                  <span>Nota tambahan (pilihan)</span>
                  <span className="text-xs font-normal text-[#596763] dark:text-[#9bb0ad]">
                    {note.length}/500
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={500}
                  disabled={formDisabled}
                  placeholder={
                    delivery === "hantar"
                      ? "Contoh: No. bilik 3-12, staple tepi kiri, atau arahan khas"
                      : "Contoh: Staple tepi kiri, atau ambil selepas pukul 5 petang"
                  }
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl border border-[#e2ddd1] bg-[#f7f4ee] px-3 py-2.5 font-normal text-[#1d2b2a] disabled:opacity-60 dark:border-[#2d3b39] dark:bg-[#121a19] dark:text-[#eef3f2]"
                />
              </label>
            </section>

            {/* 5. Ringkasan Harga & Hantar */}
            <section
              aria-label="Ringkasan harga"
              className="rounded-2xl border border-[#e2ddd1] border-l-[5px] border-l-[#0f766e] bg-white p-4 sm:p-5 dark:border-[#2d3b39] dark:bg-[#1b2625]"
            >
              <h2 className="text-base font-bold">Ringkasan harga</h2>

              <div className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-2 text-[#596763] dark:text-[#9bb0ad]">
                  <span>
                    Cetakan ({sheets} helai × {validCopies} salinan ×{" "}
                    {currency.format(RATE[color][sides])})
                  </span>
                  <span className="font-semibold text-[#1d2b2a] dark:text-[#eef3f2]">
                    {currency.format(printSubtotal)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#596763] dark:text-[#9bb0ad]">
                  <span>
                    {delivery === "hantar"
                      ? formatBlokDisplay(blok, activeHantarJenis ?? null)
                      : "Ambil sendiri (Pickup)"}
                  </span>
                  <span className="font-semibold text-[#1d2b2a] dark:text-[#eef3f2]">
                    {deliveryFee > 0 ? currency.format(deliveryFee) : "Percuma"}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-t border-[#e2ddd1] pt-2.5 dark:border-[#2d3b39]">
                  <span className="font-bold">Jumlah anggaran</span>
                  <span className="text-2xl font-extrabold text-[#0f766e] dark:text-[#2dd4bf]">
                    {currency.format(estimatedTotal)}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-xs text-[#596763] dark:text-[#9bb0ad]">
                Bayaran dibuat secara tunai atau QR semasa ambil atau terima cetakan.
              </p>

              {submitError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-dashed border-[#b45309] bg-[#f7f4ee] px-3 py-2.5 text-sm font-semibold text-[#b45309] dark:bg-[#121a19] dark:text-[#fbbf24]"
                >
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={formDisabled || countingPages}
                className="mt-4 w-full cursor-pointer rounded-xl bg-[#0f766e] px-5 py-3 text-base font-bold text-white transition-colors hover:bg-[#0d655e] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitStage === "uploading"
                  ? "Memuat naik fail…"
                  : submitStage === "submitting"
                    ? "Menghantar tempahan…"
                    : "Hantar tempahan"}
              </button>
            </section>
          </form>
        )}

        <footer className="mt-6 flex items-center justify-between text-xs text-[#596763] dark:text-[#9bb0ad]">
          <span>Cetak Kolej</span>
          <Link href="/login" className="font-semibold underline hover:text-[#1d2b2a] dark:hover:text-[#eef3f2]">
            Log masuk owner
          </Link>
        </footer>
      </div>
    </main>
  );
}
