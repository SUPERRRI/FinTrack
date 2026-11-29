# FinTrack.Web — Aplikasi Web Keuangan Pribadi

Project utama **FinTrack** berbasis ASP.NET Core MVC (.NET 10), ASP.NET Core Identity, Entity Framework Core 10, dan PostgreSQL (`Npgsql`).

## Modul & Controller Utama

- `DashboardController` — Ringkasan keuangan, grafik arus kas & kategori, tagihan mendatang, target tabungan, dan sinkronisasi notifikasi.
- `TransactionsController` — CRUD transaksi pemasukan/pengeluaran, filter, pagination, validasi saldo rekening, serta pengelolaan kategori.
- `WalletsController` — CRUD rekening/dompet, arsip/pulihkan, transfer antar rekening (`Serializable`), dan validasi perubahan saldo awal.
- `BudgetsController` — Pengelolaan anggaran bulanan per kategori pengeluaran.
- `SavingsGoalsController` — CRUD target tabungan, setoran dari rekening, riwayat kontribusi, serta arsip/pulihkan.
- `BillRemindersController` — Pengingat tagihan, pelunasan (`MarkPaid`), pembatalan pelunasan (`UnmarkPaid`), arsip/pulihkan, dan tagihan berulang.
- `ReportsController` — Laporan keuangan lintas periode (maks. 5 tahun) dan ekspor PDF (`QuestPDF`) serta Excel (`ClosedXML`).
- `NotificationsController` — Penandaan notifikasi sudah dibaca (`MarkAsRead` & `MarkAllAsRead`).
- `SettingsController` — Pengaturan profil, upload avatar (JPG/PNG/WebP), tema, format mata uang, *reduce motion*, preferensi notifikasi, dan ubah kata sandi.
- `HelpController` — Pusat bantuan dan kontak dukungan.

## Menjalankan dari Folder `FinTrack.Web`

```powershell
dotnet tool restore
dotnet restore
dotnet ef database update
dotnet run
```

Untuk menjalankan unit test dari folder root solution:

```powershell
dotnet test FinTrack.Tests\FinTrack.Tests.csproj
```

## Konfigurasi Database & Deploy

`appsettings.json` secara default mengarah ke PostgreSQL lokal (`Host=localhost;Port=5432;Database=fintrack;Username=postgres;Password=postgres`). Untuk production/cloud (seperti Neon.tech + Render/Koyeb), atur environment variable `DATABASE_URL` (format `postgresql://...`) atau `ConnectionStrings__DefaultConnection`, lalu build menggunakan `Dockerfile` di folder root.
