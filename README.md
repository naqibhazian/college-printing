# college-printing

## Dashboard owner

1. Cipta akaun owner dengan e-mel dan kata laluan di Supabase Auth.
2. Isi `.env.local` dengan konfigurasi projek Supabase dan UUID akaun owner:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   SUPABASE_OWNER_USER_ID=
   ```

   `NEXT_PUBLIC_SUPABASE_ANON_KEY` boleh menggantikan publishable key. Simpan service role key di pelayan sahaja.
3. Jalankan `npm ci` dan `npm run dev`, kemudian buka `/login`.

Dashboard membaca jadual Supabase `public.orders` dengan lajur `id`, `kod`, `nama`, `status` dan `created_at` (timestamp). Nilai status ialah `baru` → `print` → `siap` → `selesai`. Selaraskan kontrak ini dengan skema projek Supabase sebelum menyambungkan dashboard.

`PATCH /api/orders/:id` menerima JSON seperti `{"status":"print"}`. Ia memerlukan sesi owner, menyimpan satu langkah seterusnya dan mengembalikan `{ "order": ... }`. Permintaan ulang untuk status semasa mengembalikan rekod yang sama.

Paparan owner turut membaca butiran pesanan mengikut skema kumpulan (`file_name`, `pages`, `copies`, `color`, `sides`, `delivery`, `blok`, `note`, `price`, `paid`) dan memaparkan `shop.open` untuk baris `id = 1`. Untuk tanda bayaran, hantar `{"paid":true}` atau `{"paid":false}` ke endpoint yang sama.
