"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [error, submit, pending] = useActionState(login, null);
  const field = "mt-2 w-full rounded-xl border border-emerald-900/20 px-4 py-3 focus-visible:outline-2 focus-visible:outline-emerald-700";

  return (
    <main className="grid min-h-screen place-items-center bg-emerald-50 px-4 py-10 text-emerald-950">
      <form action={submit} className="w-full max-w-md space-y-5 rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm sm:p-9">
        <div>
          <p className="font-bold text-emerald-800">cetak.kolej</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Log masuk owner</h1>
          <p className="mt-2 text-emerald-950/70">Urus tempahan cetakan kolej.</p>
        </div>
        <label className="block font-medium">E-mel
          <input name="email" type="email" autoComplete="username" className={field} required />
        </label>
        <label className="block font-medium">Kata laluan
          <input name="password" type="password" autoComplete="current-password" className={field} required />
        </label>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button disabled={pending} className="w-full rounded-xl bg-emerald-800 px-4 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
          {pending ? "Sedang log masuk…" : "Log masuk"}
        </button>
      </form>
    </main>
  );
}
