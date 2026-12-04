"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "./actions";
import "../dashboard/queue.css";

export default function LoginPage() {
  const [error, submit, pending] = useActionState(login, null);

  return (
    <main lang="ms" className="owner-queue-owner">
      <div className="owner-queue-wrap owner-queue-login">
        <header className="owner-queue-header"><h1>🖨️ Cetak Kolej</h1><Link href="/">Hantar Order</Link></header>
        <form action={submit} className="owner-queue-card owner-queue-shop">
          <h2>Log masuk owner</h2>
          <label className="owner-queue-field">E-mel
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className="owner-queue-field">Kata laluan
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && <p className="owner-queue-banner" role="alert">{error}</p>}
          <button disabled={pending} className="owner-queue-button">{pending ? "Sedang log masuk…" : "Log masuk"}</button>
        </form>
      </div>
    </main>
  );
}
