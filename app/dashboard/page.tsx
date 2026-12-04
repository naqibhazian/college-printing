"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logout } from "@/app/login/actions";
import { isOrderStatus, nextOrderStatus, statusLabels, type OrderStatus, type OwnerOrder } from "@/lib/order-status";

const statuses = Object.keys(statusLabels).filter(isOrderStatus);
const date = new Intl.DateTimeFormat("ms-MY", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kuala_Lumpur",
});

export default function OwnerDashboard() {
  const router = useRouter();
  const [orders, setOrders] = useState<OwnerOrder[] | null>(null);
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const [busy, setBusy] = useState<OwnerOrder["id"] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/owner/orders", { cache: "no-store", signal: controller.signal });
        if (response.status === 401 || response.status === 403) {
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error();
        const body: { orders: OwnerOrder[] } = await response.json();
        setOrders(body.orders);
      } catch {
        if (!controller.signal.aborted) setError("Tempahan gagal dimuatkan. Cuba lagi.");
      }
    }
    void load();
    return () => controller.abort();
  }, [router, revision]);

  async function updateStatus(id: OwnerOrder["id"], status: OrderStatus) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/orders/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (response.status === 401 || response.status === 403) {
        setOrders(null);
        router.replace("/login");
        return;
      }
      const body = await response.json();
      if (response.status === 409) setRevision((value) => value + 1);
      if (!response.ok) throw new Error(body.error || "Status gagal dikemas kini.");
      const order: OwnerOrder = body.order;
      setOrders((current) => current?.map((item) => item.id === id ? order : item) ?? null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Status gagal dikemas kini.");
    } finally {
      setBusy(null);
    }
  }

  const visible = orders?.filter((order) => filter === "all" || filter === order.status);
  return (
    <main className="min-h-screen bg-emerald-50/70 px-4 py-6 text-emerald-950 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-emerald-950 px-6 py-8 text-white sm:px-9">
          <div>
            <p className="font-semibold text-emerald-200">cetak.kolej</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Dashboard owner</h1>
            <p className="mt-2 text-emerald-100">Urus tempahan cetakan kolej.</p>
          </div>
          {orders && <form action={logout}><button className="rounded-xl border border-emerald-300/50 px-4 py-2 hover:bg-emerald-900">Log keluar</button></form>}
        </header>

        {orders && <>
          <section aria-label="Ringkasan status" className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statuses.map((status) => (
              <div key={status} className="rounded-2xl border border-emerald-100 bg-white p-4">
                <p className="text-sm font-medium text-emerald-800">{statusLabels[status]}</p>
                <p className="mt-1 text-2xl font-bold">{orders.filter((order) => order.status === status).length}</p>
              </div>
            ))}
          </section>
          <section className="rounded-3xl border border-emerald-100 bg-white p-5 sm:p-7">
            <h2 className="text-xl font-bold">Senarai tempahan</h2>
            <div aria-label="Tapis status" className="my-4 flex flex-wrap gap-2">
              {(["all", ...statuses] as const).map((status) => (
                <button key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}
                  className="rounded-full border border-emerald-200 px-3 py-2 text-sm font-semibold aria-pressed:bg-emerald-800 aria-pressed:text-white">
                  {status === "all" ? "Semua" : statusLabels[status]}
                </button>
              ))}
            </div>
            {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
            {visible?.length === 0 && <p className="p-3 text-emerald-950/70">Tiada tempahan untuk paparan ini.</p>}
            <ul className="space-y-3">
              {visible?.map((order) => {
                const current = isOrderStatus(order.status) ? order.status : null;
                const next = current ? nextOrderStatus[current] : undefined;
                return (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 p-4">
                    <div className="min-w-0">
                      <p className="break-all font-semibold">Tempahan #{order.kod}</p>
                      <p className="mt-1 break-words">{order.nama}</p>
                      <p className="mt-1 text-sm text-emerald-950/70">{date.format(new Date(order.created_at))}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-medium">{current ? statusLabels[current] : order.status}</span>
                      {next && <button disabled={busy !== null} onClick={() => updateStatus(order.id, next.status)}
                        className="rounded-lg bg-emerald-800 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
                        {busy === order.id ? "Menyimpan…" : next.label}
                      </button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>}
        {!orders && (error ? (
          <div className="mt-5 rounded-2xl bg-white p-4">
            <p role="alert">{error}</p>
            <button className="mt-2 font-semibold underline" onClick={() => { setError(""); setRevision((value) => value + 1); }}>Cuba lagi</button>
          </div>
        ) : <p className="mt-5" role="status">Menyemak akses owner…</p>)}
      </div>
    </main>
  );
}
