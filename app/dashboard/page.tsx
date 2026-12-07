"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { logout } from "@/app/login/actions";
import type { OrderChange, OwnerOrder } from "@/lib/order-status";
import { createRealtimeClient } from "@/lib/supabase-browser";
import { Queue, type RealtimeStatus } from "./queue";

function sortOrders(list: OwnerOrder[]): OwnerOrder[] {
  return [...list].sort((a, b) => {
    const timeDiff = Date.parse(a.created_at) - Date.parse(b.created_at);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

function upsertOrder(list: OwnerOrder[] | null, nextOrder: OwnerOrder): OwnerOrder[] {
  if (!list) return [nextOrder];
  const exists = list.some((item) => item.id === nextOrder.id);
  const updated = exists
    ? list.map((item) => (item.id === nextOrder.id ? nextOrder : item))
    : [...list, nextOrder];
  return sortOrders(updated);
}

export default function OwnerDashboard() {
  const router = useRouter();
  const [orders, setOrders] = useState<OwnerOrder[] | null>(null);
  const [shopOpen, setShopOpen] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<OwnerOrder["id"] | null>(null);
  const [downloadingId, setDownloadingId] = useState<OwnerOrder["id"] | null>(null);
  const [shopBusy, setShopBusy] = useState(false);
  const [liveStatus, setLiveStatus] = useState<RealtimeStatus>("connecting");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const tokenCacheRef = useRef<{ token: string; fetchedAt: number } | null>(null);

  const getRealtimeToken = useCallback(async () => {
    const cached = tokenCacheRef.current;
    if (cached && Date.now() - cached.fetchedAt < 40 * 60 * 1000) {
      return cached.token;
    }

    const response = await fetch("/api/owner/realtime-token", { cache: "no-store" });
    if (response.status === 401 || response.status === 403) {
      router.replace("/login");
      return null;
    }
    if (!response.ok) return null;
    const body: { accessToken?: string | null } = await response.json();
    if (!body.accessToken) return null;
    tokenCacheRef.current = { token: body.accessToken, fetchedAt: Date.now() };
    return body.accessToken;
  }, [router]);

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
        const body: { orders: OwnerOrder[]; shopOpen: boolean | null; realtimeToken?: string | null } =
          await response.json();
        if (body.realtimeToken) {
          tokenCacheRef.current = { token: body.realtimeToken, fetchedAt: Date.now() };
        }
        setOrders(body.orders);
        setShopOpen(body.shopOpen);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Tempahan gagal dimuatkan.");
      }
    }
    void load();
    return () => controller.abort();
  }, [router, revision]);

  const isReady = orders !== null;

  useEffect(() => {
    if (!isReady) return;
    const supabase = createRealtimeClient(getRealtimeToken);
    if (!supabase) return;

    const channel = supabase
      .channel("owner-orders-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string } | null)?.id;
            if (!deletedId) return;
            setOrders((current) => (current ? current.filter((item) => item.id !== deletedId) : null));
            return;
          }
          const nextOrder = payload.new as OwnerOrder | null;
          if (!nextOrder?.id) return;
          setOrders((current) => upsertOrder(current, nextOrder));
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "shop", filter: "id=eq.1" },
        (payload) => {
          const nextOpen = (payload.new as { open?: unknown } | null)?.open;
          if (typeof nextOpen === "boolean") setShopOpen(nextOpen);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLiveStatus("live");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          tokenCacheRef.current = null;
          setLiveStatus("offline");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isReady, getRealtimeToken]);

  useEffect(() => {
    if (!isReady) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/owner/orders", { cache: "no-store" });
        if (!response.ok) return;
        const body: { orders: OwnerOrder[]; shopOpen: boolean | null } = await response.json();
        setOrders(body.orders);
        setShopOpen(body.shopOpen);
      } catch {
        // abaikan, cuba lagi pusingan seterusnya
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [isReady]);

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
      setOrders((current) => upsertOrder(current, order));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Status gagal dikemas kini.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleShop() {
    if (shopOpen === null) return;
    setShopBusy(true);
    setError("");
    try {
      const response = await fetch("/api/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ open: !shopOpen }),
      });
      if (response.status === 401 || response.status === 403) {
        setOrders(null);
        router.replace("/login");
        return;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Status kedai gagal dikemas kini.");
      setShopOpen(body.shopOpen);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Status kedai gagal dikemas kini.");
    } finally {
      setShopBusy(false);
    }
  }

  async function downloadFile(order: OwnerOrder) {
    setDownloadingId(order.id);
    setError("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.id)}/file`, {
        cache: "no-store",
      });
      if (response.status === 401 || response.status === 403) {
        setOrders(null);
        router.replace("/login");
        return;
      }
      const body = await response.json();
      if (!response.ok || !body.url) {
        throw new Error(body.error || "Fail gagal dimuat turun.");
      }
      const anchor = document.createElement("a");
      anchor.href = body.url;
      anchor.download = body.fileName || "dokumen";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Fail gagal dimuat turun.");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <Queue
      orders={orders}
      busy={busy}
      downloadingId={downloadingId}
      shopOpen={shopOpen}
      shopBusy={shopBusy}
      liveStatus={liveStatus}
      update={updateStatus}
      toggleShop={toggleShop}
      downloadFile={downloadFile}
      error={error}
    >
      {orders && (
        <form action={logout} className="owner-queue-logout">
          <button className="owner-queue-button owner-queue-alt">Log keluar</button>
        </form>
      )}
      {!orders &&
        (error ? (
          <button
            className="mb-3 underline"
            onClick={() => {
              setError("");
              setRevision((value) => value + 1);
            }}
          >
            Cuba lagi
          </button>
        ) : (
          <p role="status">Menyemak akses owner…</p>
        ))}
    </Queue>
  );
}
