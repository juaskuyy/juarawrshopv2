# Juarawr Shop — Versi Cloudflare (gratis, tanpa VPS)

Toko + admin berjalan di **Cloudflare Workers + D1**, kode disimpan di **GitHub** dan otomatis tayang setiap kali Anda memperbarui kode.
Toko: `https://domainanda.com` · Admin: `https://domainanda.com/#/admin`

## Langkah pasang (sekitar 15 menit)

### 1. Simpan kode ke GitHub
1. Buat akun di github.com, lalu **New repository** (misalnya `juarawr-shop`, boleh Private).
2. Ekstrak zip ini, lalu unggah seluruh isinya (folder `public`, `worker`, `wrangler.jsonc`, `package.json`, dst.) lewat **Add file → Upload files**.

### 2. Buat database D1
1. Masuk ke dash.cloudflare.com (buat akun gratis jika belum punya).
2. Menu **Storage & databases → D1 SQL database → Create database**. Nama: `juarawr-shop`.
3. Salin **Database ID** (kode panjang).
4. Di GitHub, buka file `wrangler.jsonc`, klik ikon pensil, ganti `GANTI_DENGAN_DATABASE_ID_D1_ANDA` dengan Database ID tadi, lalu **Commit changes**.
Tabel dan produk contoh dibuat otomatis saat toko pertama kali dibuka, jadi tidak perlu menjalankan perintah apa pun.

### 3. Hubungkan GitHub ke Cloudflare
1. **Workers & Pages → Create → Import a repository** (atau "Connect to Git"), izinkan akses GitHub, pilih repo `juarawr-shop`.
2. Biarkan pengaturan bawaan (deploy command `npx wrangler deploy`, build command kosong), lalu **Save and Deploy**.
3. Setiap Anda mengubah kode di GitHub, toko ter-update sendiri.

### 4. Atur password admin
Buka Worker `juarawr-shop` → **Settings → Variables and Secrets → Add** → tipe **Secret**, nama `ADMIN_PASSWORD`, isi password kuat (minimal 12 karakter), lalu deploy ulang jika diminta.
Setelah login pertama, Anda bisa menggantinya di Admin → Pengaturan.

### 5. Pasang domain Anda
1. Di Cloudflare, **Add a domain** dan masukkan domain Anda (paket Free). Ganti nameserver di tempat Anda membeli domain sesuai yang ditunjukkan Cloudflare, lalu tunggu aktif.
2. Buka Worker → **Settings → Domains & Routes → Add → Custom domain**, isi `domainanda.com` (dan `www.domainanda.com`). HTTPS dibuat otomatis.

### 6. Isi toko
Buka `https://domainanda.com/#/admin` → login → **Pengaturan**: isi nomor WhatsApp (format 628xxx), info pembayaran, dan QRIS. Lalu atur warna di **Tampilan** dan tambah produk Anda.

## Catatan
- Alamat sementara tanpa domain: `juarawr-shop.<akun-anda>.workers.dev`.
- Batas paket gratis Cloudflare (permintaan harian dan ukuran database) bisa berubah, cek di dokumentasi Cloudflare. File tampilan toko (HTML/CSS/JS) disajikan sebagai aset statis, sedangkan data produk, pesanan, dan gambar lewat Worker dan D1.
- Foto produk disimpan di D1 setelah dikecilkan otomatis oleh admin panel. Gunakan foto secukupnya agar database tetap ringan.
- Backup: di Cloudflare → D1 → database Anda → **Export** secara berkala.
- Pembayaran tetap manual lewat WhatsApp: admin mengonfirmasi dan mengubah status di menu Pesanan.
- Uji lokal (opsional): `npm install` lalu `npx wrangler dev` (butuh Node.js 18+).
