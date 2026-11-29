# Implementasi Tagihan & Pengingat

Perubahan ini menambahkan menu Tagihan & Pengingat ke FinTrack.

## Fitur
- Tagihan manual dengan nama, kategori, rekening, nominal, tanggal jatuh tempo, catatan, dan pengaturan pengingat.
- Tagihan berulang harian, mingguan, bulanan, atau tahunan.
- Tagihan periode berikutnya dibuat otomatis ketika tagihan berjalan ditandai lunas. Tidak membutuhkan background worker.
- Pembayaran membuat transaksi Expense berkategori `Tagihan` dan terhubung ke BillReminder sehingga pengelolaannya tetap melalui menu ini.
- Status menunggu, lunas, terlambat, dan dibatalkan.
- Arsip dan pemulihan tagihan tanpa menghapus riwayat pembayaran.
- Pengingat hanya di dalam aplikasi melalui dashboard.

## Terapkan perubahan database

Dari folder `FinTrack.Web`, jalankan:

```powershell
dotnet ef database update
```

Migration `20261127090000_AddBillReminderRecurrenceAndArchive` menambahkan kolom pengulangan dan arsip beserta indeksnya. Migration ini belum dijalankan ke database.

## Skenario uji manual

1. Tambah tagihan manual, pilih rekening aktif, isi nominal dan tanggal jatuh tempo. Pastikan tampil di daftar tagihan.
2. Tandai lunas. Pastikan status menjadi LUNAS, transaksi Expense bernama sama muncul di menu Transaksi, dan saldo rekening berkurang sebesar nominal tagihan.
3. Coba tandai lunas sekali lagi. Sistem harus menolak pembayaran kedua.
4. Tambah tagihan berulang bulanan. Tandai lunas dan pastikan satu tagihan baru muncul dengan jatuh tempo satu bulan setelah tanggal jatuh tempo sebelumnya.
5. Tandai tagihan berulang lunas lagi. Pastikan hanya satu periode berikutnya dibuat.
6. Arsipkan tagihan dan pulihkan kembali dari bagian Arsip tagihan.
7. Batalkan tagihan tertunda dan pastikan tagihan tidak bisa dibayar setelah dibatalkan.
8. Pastikan pengingat aktif tampil pada dashboard dan pengingat nonaktif tidak ditampilkan.
