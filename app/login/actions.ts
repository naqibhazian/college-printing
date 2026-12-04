"use server";

import { redirect } from "next/navigation";
import { ownerAuth } from "@/lib/owner-auth";

export async function login(_previous: string | null, form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    return "Masukkan e-mel dan kata laluan.";
  }

  const auth = await ownerAuth();
  if (!auth) return "Log masuk belum dikonfigurasi.";
  const { data, error } = await auth.client.auth.signInWithPassword({ email: email.trim(), password });
  if (error || data.user?.id !== auth.ownerId) {
    if (data.session) await auth.client.auth.signOut({ scope: "local" });
    return "E-mel atau kata laluan owner tidak sah.";
  }
  redirect("/dashboard");
}

export async function logout() {
  const auth = await ownerAuth();
  if (auth) await auth.client.auth.signOut({ scope: "local" });
  redirect("/login");
}
