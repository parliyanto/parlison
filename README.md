<p align="center"><img src=".github/assets/banner.svg" alt="Parlison: simpan JSON, dapat link, selesai" width="100%"></p>

<p align="center">
  <a href="https://parlison-pi.vercel.app"><img src=".github/assets/btn-demo.svg" alt="Buka aplikasi" height="56"></a>
  <a href="https://parlison-pi.vercel.app/api"><img src=".github/assets/btn-api.svg" alt="Dokumentasi API" height="56"></a>
  <a href="https://parlison-pi.vercel.app/sql"><img src=".github/assets/btn-sql.svg" alt="SQL Editor" height="56"></a>
</p>

**Parlison** adalah editor JSON online. Tulis JSON, klik Save, dan kamu dapat link untuk dibagikan atau dipanggil lewat API. Tidak perlu akun. Terinspirasi dari [JSONBlob](https://github.com/tburch/jsonblob).

<img src=".github/assets/h-fitur.svg" alt="Fitur" height="56">

<img src=".github/assets/features.svg" alt="Editor kode dan tree, share lewat link, REST API, SQL di browser, kirim request, upload dan download file" width="100%">

Tiap JSON bisa diberi judul, dan halaman [My JSON](https://parlison-pi.vercel.app/my) menampilkan semua yang pernah kamu simpan atau buka di browser itu.

<img src=".github/assets/h-tampilan.svg" alt="Tampilan" height="56">

<img src=".github/assets/home.png" alt="Editor kode di kiri dan tree di kanan" width="49%"> <img src=".github/assets/sql.png" alt="SQL Editor dengan tabel hasil query" width="49%">

<img src=".github/assets/h-api.svg" alt="REST API" height="56">

| Method | URL | Hasil |
| --- | --- | --- |
| `POST` | `/api/jsonBlob` | Simpan JSON baru. Link-nya ada di header `Location` |
| `GET` | `/api/jsonBlob/<id>` | Ambil JSON |
| `GET` | `/api/jsonBlob?ids=<id>,<id>` | Judul, ukuran, dan waktu beberapa JSON |
| `PUT` | `/api/jsonBlob/<id>` | Ganti isi JSON |
| `DELETE` | `/api/jsonBlob/<id>` | Hapus JSON |

```bash
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"nama":"budi"}' https://parlison-pi.vercel.app/api/jsonBlob
```

`GET`, `PUT`, dan `DELETE` juga menerima URL bebas seperti `/api/toko/<id>/produk`, atau id lewat header `X-jsonblob`. Judul dikirim lewat header `X-jsonblob-title` (percent-encoded).

<img src=".github/assets/h-jalan.svg" alt="Jalankan sendiri" height="56">

Butuh Node.js 22.9 sampai 24.

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Tanpa pengaturan apa pun, JSON disimpan sebagai file di folder `data/`.

**Pakai Supabase:** jalankan [`server/supabase.sql`](server/supabase.sql) di SQL Editor Supabase, salin `.env.example` menjadi `.env`, isi nilainya, lalu cek dengan `npm run check:supabase`.

**Deploy ke Vercel:** import repo ini, lalu isi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di Environment Variables.

**Tes API:** `npm run test:api`

<img src=".github/assets/h-tahu.svg" alt="Perlu tahu" height="56">

- **Siapa pun yang punya link bisa membaca, mengubah, dan menghapus JSON-nya.** Jangan simpan data rahasia.
- `SUPABASE_SERVICE_ROLE_KEY` hanya untuk server. Jangan ditaruh di `src/`.
- Ukuran maksimal 1 MB per JSON, dengan 30 penyimpanan dan 300 pembacaan per menit. Di Vercel angka ini perkiraan, karena tiap salinan server menghitung sendiri.

**Dibuat dengan** React, JSONEditor, Ace, Express, Supabase, dan sql.js.
