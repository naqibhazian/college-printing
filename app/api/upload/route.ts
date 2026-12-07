import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  MAX_FILE_SIZE_BYTES,
  STORAGE_BUCKET,
  getFileExtension,
  isValidFileType,
  sanitizeFileName,
} from "@/lib/file-validation";
import { checkShopOpen } from "@/lib/shop";
import { getSupabaseAdmin } from "@/lib/supabase-server";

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
  const fileName = typeof body?.fileName === "string" ? body.fileName.trim() : "";
  const fileType = typeof body?.fileType === "string" ? body.fileType.trim() : "";
  const fileSize = typeof body?.fileSize === "number" ? body.fileSize : Number.NaN;

  if (!fileName || !getFileExtension(fileName)) {
    return NextResponse.json(
      { error: "Jenis fail tidak disokong. Sila muat naik fail PDF, DOC, atau DOCX sahaja." },
      { status: 400 },
    );
  }

  if (!isValidFileType(fileName, fileType)) {
    return NextResponse.json(
      { error: "Format fail tidak sepadan. Sila muat naik fail PDF, DOC, atau DOCX yang sah." },
      { status: 400 },
    );
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return NextResponse.json({ error: "Saiz fail tidak sah." }, { status: 400 });
  }

  if (fileSize > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Saiz fail melebihi had maksimum 50MB." },
      { status: 400 },
    );
  }

  const safeName = sanitizeFileName(fileName);
  const path = `${randomUUID()}/${safeName}`;

  const { data, error } = await db.storage
    .from(STORAGE_BUCKET)
    .createSignedUploadUrl(path);

  if (error || !data) {
    return NextResponse.json(
      { error: "Gagal menjana pautan muat naik fail." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path,
  });
}
