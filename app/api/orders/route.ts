import { randomInt } from "node:crypto";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import {
  MAX_FILE_SIZE_BYTES,
  STORAGE_BUCKET,
  getFileExtension,
  isValidFileType,
  isValidStoragePath,
} from "@/lib/file-validation";
import { ownerOrderColumns } from "@/lib/order-status";
import { kiraHarga } from "@/lib/pricing";
import { checkShopOpen } from "@/lib/shop";
import { getSupabaseAdmin } from "@/lib/supabase-server";

const ALLOWED_BLOKS = new Set(["Kasturi", "Tuah", "Jebat"]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Tiada O, 0, I, 1
const CODE_LENGTH = 6;
const MAX_CODE_ATTEMPTS = 5;

function generateOrderCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

export async function GET() {
  await connection();
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  const { data, error } = await db.from("shop").select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ shop: data });
}

export async function POST(request: Request) {
  const db = getSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  }

  const shopCheck = await checkShopOpen(db);
  if (!shopCheck.ok) {
    return NextResponse.json({ error: shopCheck.error }, { status: shopCheck.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Data tempahan tidak sah." }, { status: 400 });
  }

  const nama = typeof body.nama === "string" ? body.nama.trim() : "";
  const wa = typeof body.wa === "string" ? body.wa.trim() : "";
  const waDigits = wa.replace(/[\s\-+]/g, "");
  const filePath = typeof body.file_path === "string" ? body.file_path.trim() : "";
  const fileName = typeof body.file_name === "string" ? body.file_name.trim() : "";
  const pages = typeof body.pages === "number" ? body.pages : Number.NaN;
  const copies = typeof body.copies === "number" ? body.copies : Number.NaN;
  const color = body.color === "bw" || body.color === "color" ? body.color : null;
  const sides = body.sides === 1 || body.sides === 2 ? body.sides : null;
  const delivery = body.delivery === "pickup" || body.delivery === "hantar" ? body.delivery : null;
  const rawBlok = typeof body.blok === "string" ? body.blok.trim() : "";
  const rawHantarJenis = body.hantar_jenis === "bawah" || body.hantar_jenis === "bilik" ? body.hantar_jenis : null;
  const rawNote = typeof body.note === "string" ? body.note.trim() : "";

  if (!nama || nama.length > 100) {
    return NextResponse.json({ error: "Sila masukkan nama yang sah." }, { status: 400 });
  }
  if (!/^\d{9,15}$/.test(waDigits)) {
    return NextResponse.json({ error: "Nombor WhatsApp tidak sah." }, { status: 400 });
  }
  if (!filePath || !isValidStoragePath(filePath)) {
    return NextResponse.json({ error: "Laluan fail tidak sah." }, { status: 400 });
  }
  if (!fileName || fileName.length > 255 || getFileExtension(fileName) !== getFileExtension(filePath)) {
    return NextResponse.json({ error: "Nama atau jenis fail tidak sah." }, { status: 400 });
  }
  if (!Number.isInteger(pages) || pages < 1 || pages > 10000) {
    return NextResponse.json({ error: "Bilangan muka surat tidak sah." }, { status: 400 });
  }
  if (!Number.isInteger(copies) || copies < 1 || copies > 1000) {
    return NextResponse.json({ error: "Bilangan salinan tidak sah." }, { status: 400 });
  }
  if (!color) {
    return NextResponse.json({ error: "Pilihan warna tidak sah." }, { status: 400 });
  }
  if (!sides) {
    return NextResponse.json({ error: "Pilihan muka cetakan tidak sah." }, { status: 400 });
  }
  if (!delivery) {
    return NextResponse.json({ error: "Pilihan pengambilan/penghantaran tidak sah." }, { status: 400 });
  }

  let blok: string | null = null;
  let hantarJenis: "bawah" | "bilik" | null = null;

  if (delivery === "hantar") {
    if (!ALLOWED_BLOKS.has(rawBlok)) {
      return NextResponse.json({ error: "Sila pilih blok penghantaran yang sah." }, { status: 400 });
    }
    blok = rawBlok;
    if (blok === "Tuah" || blok === "Jebat") {
      if (!rawHantarJenis) {
        return NextResponse.json(
          { error: "Sila pilih jenis penghantaran (bawah atau bilik) untuk blok Tuah/Jebat." },
          { status: 400 },
        );
      }
      hantarJenis = rawHantarJenis;
    }
  }

  if (rawNote.length > 500) {
    return NextResponse.json({ error: "Nota terlalu panjang (maksimum 500 aksara)." }, { status: 400 });
  }
  const note = rawNote || null;

  const { data: fileInfo, error: fileError } = await db.storage
    .from(STORAGE_BUCKET)
    .info(filePath);

  if (fileError || !fileInfo) {
    return NextResponse.json(
      { error: "Fail tidak dijumpai di storan. Sila muat naik fail dahulu." },
      { status: 400 },
    );
  }
  if (typeof fileInfo.size !== "number" || fileInfo.size <= 0 || fileInfo.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Saiz fail tidak sah atau melebihi had maksimum 50MB." },
      { status: 400 },
    );
  }
  if (!isValidFileType(filePath, fileInfo.contentType, { allowOctetStream: true })) {
    return NextResponse.json(
      { error: "Jenis fail di storan tidak disokong. Sila muat naik fail PDF, DOC, atau DOCX." },
      { status: 400 },
    );
  }

  const price = kiraHarga({
    pages,
    copies,
    color,
    sides,
    blok: blok ?? undefined,
    hantar_jenis: hantarJenis ?? undefined,
  });

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const kod = generateOrderCode();
    const { data: existing, error: lookupError } = await db
      .from("orders")
      .select("id")
      .eq("kod", kod)
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json({ error: "Gagal menyemak kod tempahan." }, { status: 500 });
    }
    if (existing) continue;

    const { data: order, error: insertError } = await db
      .from("orders")
      .insert({
        kod,
        nama,
        wa,
        file_path: filePath,
        file_name: fileName,
        pages,
        copies,
        color,
        sides,
        delivery,
        blok,
        hantar_jenis: hantarJenis,
        note,
        price,
        status: "baru",
        paid: false,
      })
      .select(ownerOrderColumns)
      .single();

    if (insertError?.code === "23505") continue;
    if (insertError || !order) {
      return NextResponse.json({ error: "Tempahan gagal disimpan." }, { status: 500 });
    }

    return NextResponse.json({ order }, { status: 201 });
  }

  return NextResponse.json(
    { error: "Gagal menjana kod tempahan unik. Sila cuba lagi." },
    { status: 500 },
  );
}
