"use client";

import { useState } from "react";
import { isOrderStatus, nextOrderStatus, statusLabels, type OrderChange, type OwnerOrder } from "@/lib/order-status";
import { buildReadyWhatsAppUrl } from "@/lib/whatsapp";
import "./queue.css";

const statuses = ["baru", "print", "siap"] as const;
const date = new Intl.DateTimeFormat("ms-MY", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kuala_Lumpur",
});
const currency = new Intl.NumberFormat("ms-MY", { style: "currency", currency: "MYR" });

export type RealtimeStatus = "connecting" | "live" | "offline";

export function Queue({
  orders,
  busy,
  downloadingId,
  shopOpen,
  shopBusy,
  liveStatus,
  update,
  toggleShop,
  downloadFile,
  children,
  error,
}: {
  orders: OwnerOrder[] | null;
  busy: string | null;
  downloadingId: string | null;
  shopOpen: boolean | null;
  shopBusy: boolean;
  liveStatus: RealtimeStatus;
  update: (id: string, change: OrderChange) => void;
  toggleShop: () => void;
  downloadFile: (order: OwnerOrder) => void;
  children?: React.ReactNode;
  error?: string;
}) {
  const [confirmCompleteId, setConfirmCompleteId] = useState<string | null>(null);
  const active = orders?.filter((order) => order.status !== "selesai");

  return (
    <main lang="ms" className="owner-queue-owner">
      <div className="owner-queue-wrap">
        <header className="owner-queue-header">
          <h1>🖨️ Cetak Kolej · Dashboard owner</h1>
          <span className="owner-queue-live" data-state={liveStatus}>
            {liveStatus === "live" ? "● Live" : liveStatus === "connecting" ? "Menyambung…" : "○ Luar talian"}
          </span>
        </header>
        {error && <p className="owner-queue-banner" role="alert">{error}</p>}
        {active && <>
          <section className="owner-queue-card owner-queue-shop" aria-label="Status kedai">
            <div>
              <strong>{shopOpen === null ? "Status kedai tidak tersedia" : shopOpen ? "🟢 Service BUKA" : "🔴 Service TUTUP"}</strong>
              <p>Bila tutup, pelanggan tak boleh hantar order.</p>
            </div>
            {shopOpen !== null && (
              <button
                className={`owner-queue-button ${shopOpen ? "owner-queue-alt" : ""}`}
                type="button"
                disabled={shopBusy}
                onClick={toggleShop}
              >
                {shopBusy ? "Menyimpan…" : shopOpen ? "Tutup kedai" : "Buka kedai"}
              </button>
            )}
          </section>
          <section aria-label="Ringkasan status" className="owner-queue-stats">
            {statuses.map((status) => <div className="owner-queue-stat" key={status}>
              <strong>{active.filter((order) => order.status === status).length}</strong>
              {status === "print" ? "Sedang print" : statusLabels[status]}
            </div>)}
          </section>
          <section aria-label="Tempahan aktif">
            {active.length === 0 && <p className="owner-queue-banner">Tiada order aktif. Order baru akan muncul di sini ikut siapa hantar dulu.</p>}
            {active.map((order) => {
              const status = isOrderStatus(order.status) ? order.status : undefined;
              const next = status ? nextOrderStatus[status] : undefined;
              const waUrl = status === "siap" ? buildReadyWhatsAppUrl(order) : null;
              const hantarLabel =
                order.hantar_jenis === "bilik"
                  ? " (Sampai bilik)"
                  : order.hantar_jenis === "bawah"
                    ? " (Bawah blok)"
                    : "";
              const isConfirming = confirmCompleteId === order.id;

              return (
                <article className="owner-queue-card" data-status={status} key={order.id}>
                  <div className="owner-queue-top">
                    <div>
                      <h2>#{order.kod} · {order.nama} · {order.wa}</h2>
                      <p>{order.file_name || "Fail tidak tersedia"} · {order.pages} muka surat × {order.copies}</p>
                      <p>{order.color === "color" ? "Warna" : "Hitam putih"} · {order.sides === 2 ? "Depan belakang" : "Satu muka"}</p>
                      <p>{order.delivery === "hantar" ? "Hantar" + (order.blok ? " · Blok " + order.blok + hantarLabel : "") : "Ambil sendiri"}</p>
                      {order.note && <p>Nota: {order.note}</p>}
                      <p>{date.format(new Date(order.created_at))} · {currency.format(order.price)} · {order.paid ? "Dah bayar" : "Belum bayar"}</p>
                    </div>
                    <span className="owner-queue-chip">{status ? statusLabels[status] : order.status}</span>
                  </div>
                  <div className="owner-queue-actions">
                    {next && (
                      <button
                        className="owner-queue-button"
                        type="button"
                        disabled={busy !== null}
                        onClick={() => {
                          if (next.status === "selesai" && !order.paid) {
                            setConfirmCompleteId(order.id);
                            return;
                          }
                          update(order.id, { status: next.status });
                        }}
                      >
                        {busy === order.id ? "Menyimpan…" : next.label}
                      </button>
                    )}
                    <button
                      className="owner-queue-button owner-queue-alt"
                      type="button"
                      disabled={busy !== null}
                      onClick={() => {
                        if (isConfirming) setConfirmCompleteId(null);
                        update(order.id, { paid: !order.paid });
                      }}
                    >
                      {order.paid ? "Batal bayar" : "Tanda dah bayar"}
                    </button>
                    {order.file_path && (
                      <button
                        className="owner-queue-button owner-queue-alt"
                        type="button"
                        disabled={downloadingId === order.id}
                        onClick={() => downloadFile(order)}
                      >
                        {downloadingId === order.id ? "Menyediakan…" : "Muat turun fail"}
                      </button>
                    )}
                    {waUrl && (
                      <a
                        className="owner-queue-button owner-queue-wa"
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Maklumkan siap
                      </a>
                    )}
                  </div>
                  {isConfirming && (
                    <div className="owner-queue-confirm" role="alert">
                      <p>Order ini belum dibayar. Pasti nak tanda selesai dan padam fail?</p>
                      <div className="owner-queue-actions">
                        <button
                          className="owner-queue-button owner-queue-danger"
                          type="button"
                          disabled={busy !== null}
                          onClick={() => {
                            setConfirmCompleteId(null);
                            update(order.id, { status: "selesai" });
                          }}
                        >
                          Ya, selesaikan
                        </button>
                        <button
                          className="owner-queue-button owner-queue-alt"
                          type="button"
                          onClick={() => setConfirmCompleteId(null)}
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
          <p className="owner-queue-footer" aria-live="polite">{(orders?.length ?? 0) - active.length} order dah selesai.</p>
        </>}
        {children}
      </div>
    </main>
  );
}
