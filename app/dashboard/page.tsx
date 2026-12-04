"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logout } from "@/app/login/actions";
import type { OrderChange, OwnerOrder } from "@/lib/order-status";
import { Queue } from "./queue";

export default function OwnerDashboard() {
  const router = useRouter();
  const [orders, setOrders] = useState<OwnerOrder[] | null>(null);
  const [shopOpen, setShopOpen] = useState<boolean | null>(null);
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
        if (response.status === 503) throw new Error("Semak konfigurasi Supabase dan SUPABASE_OWNER_USER_ID.");
        if (!response.ok) throw new Error("Tempahan gagal dimuatkan. Cuba lagi.");
        const body: { orders: OwnerOrder[]; shopOpen: boolean | null } = await response.json();
        setOrders(body.orders);
        setShopOpen(body.shopOpen);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Tempahan gagal dimuatkan.");
      }
    }
    void load();
    return () => controller.abort();
  }, [router, revision]);

  async function updateStatus(id: OwnerOrder["id"], change: OrderChange) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/orders/" + encodeURIComponent(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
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

  return <Queue orders={orders} busy={busy} shopOpen={shopOpen} update={updateStatus} error={error}>
    {orders && <form action={logout} className="owner-queue-logout">
      <button className="owner-queue-button owner-queue-alt">Log keluar</button>
    </form>}
    {!orders && (error ? (
      <button className="mb-3 underline" onClick={() => { setError(""); setRevision((value) => value + 1); }}>
        Cuba lagi
      </button>
    ) : <p role="status">Menyemak akses owner…</p>)}
  </Queue>;
}
