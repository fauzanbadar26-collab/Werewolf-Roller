# The Werewolf Lobby — Setup Guide

Starter website untuk role distributor Werewolf. Hosting: GitHub Pages. Backend: Supabase.

## Fitur v1
- Moderator membuat game dengan jumlah pemain dan daftar role.
- Setiap role name harus unik dalam satu game (contoh: Werewolf + Alpha Wolf boleh, dua Werewolf tidak).
- Pemain bergabung dengan kode game dan nama.
- Moderator memulai game setelah lobby penuh.
- Role diacak dan hanya dapat dibaca menggunakan token privat pemain.
- Tidak ada role yang dibagikan ke dua pemain.

## A. Buat backend Supabase
1. Buat project gratis di https://supabase.com/
2. Buka **SQL Editor**.
3. Salin seluruh isi `supabase_schema.sql`, lalu klik **Run**.
4. Buka **Project Settings → API**.
5. Salin **Project URL** dan **anon/public key**.

## B. Hubungkan website
1. Buka `app.js`.
2. Ganti `YOUR_SUPABASE_URL` dan `YOUR_SUPABASE_ANON_KEY`.
3. Jangan pernah memasukkan `service_role` key ke website publik.

## C. Publish dengan GitHub Pages
1. Buat repository GitHub bernama `werewolf-roller`.
2. Upload `index.html`, `style.css`, `app.js`.
3. Buka **Settings → Pages**.
4. Pada Build and deployment pilih **Deploy from a branch**, branch `main`, folder `/root`.
5. Simpan. Website akan tersedia di `https://USERNAME.github.io/werewolf-roller/`.

## Cara bermain
1. Moderator buka website dan pilih **Buat Game**.
2. Isi jumlah pemain. Edit/tambah role sampai jumlah role tepat sama dengan jumlah pemain.
3. Pastikan nama role unik. `Werewolf` dan `Alpha Wolf` dianggap berbeda; dua role bernama `Werewolf` ditolak.
4. Buat lobby dan bagikan kode game.
5. Pemain buka website, pilih **Gabung Game**, masukkan kode dan nama.
6. Setelah jumlah pemain terpenuhi, moderator klik **START GAME**.
7. Pemain yang sudah bergabung akan melihat role dan deskripsinya pada perangkat masing-masing.

## Catatan penting
- Ini adalah starter MVP. Untuk pemakaian publik yang lebih kuat, tambahkan masa berlaku game, pembatasan percobaan kode, moderasi nama, dan mekanisme pemulihan sesi moderator/pemain.
- Token moderator dan pemain disimpan sementara di memori tab browser. Jangan refresh tab sebelum permainan selesai, karena token sesi belum memiliki mekanisme pemulihan.
- Kode lobby bukan password. Keamanan role berasal dari token acak privat dan RPC Supabase, bukan dari menyembunyikan elemen tampilan.
- Jika ingin pemain membuka link undangan dengan kode otomatis, versi berikutnya bisa menambahkan URL `?game=WOLF-XXXX`.
