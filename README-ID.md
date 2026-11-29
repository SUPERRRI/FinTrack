# FinTrack — Personal Finance Management (.NET 10 + ASP.NET Core MVC + PostgreSQL)

Aplikasi manajemen keuangan pribadi berbasis **ASP.NET Core MVC**, **ASP.NET Core Identity**, **Entity Framework Core 10**, dan **PostgreSQL (Npgsql)**. Seluruh fitur utama sudah terintegrasi penuh dengan Razor Views, dan siap di-deploy ke cloud gratis menggunakan `Dockerfile` (misalnya Render / Koyeb) + PostgreSQL gratis (misalnya Neon / Supabase).

## Stack yang dipakai

- .NET 10 (`net10.0`)
- ASP.NET Core MVC
- ASP.NET Core Identity
- Entity Framework Core 10 + `Npgsql.EntityFrameworkCore.PostgreSQL`
- PostgreSQL (lokal maupun cloud seperti Neon.tech / Supabase)

Versi paket EF Core SQL Server 10.0.15 mengikuti patch stabil yang tersedia per 10 November 2026. Jangan campur paket EF Core 10 dengan runtime .NET yang lebih lama.

## 1. Persiapan komputer Windows

### A. .NET SDK

Pasang .NET 10 SDK. Per 10 November 2026, unduhan resmi menampilkan SDK 10.0.404 dan runtime 10.0.15:

- https://dotnet.microsoft.com/download/dotnet/10.0

Setelah instalasi, tutup dan buka lagi terminal lalu jalankan:

```powershell
dotnet --version
```

Versi yang diharapkan dimulai dengan `10.0.`.

### B. Editor

Bisa memakai Visual Studio Code dengan extension **C# Dev Kit**. Jika memakai Visual Studio, .NET 10 membutuhkan Visual Studio 2026 versi 18.0 atau lebih baru.

### C. PostgreSQL (Lokal atau Cloud Gratis)

`FinTrack.Web/appsettings.json` secara default mengarah ke PostgreSQL lokal:

```text
Host=localhost;Port=5432;Database=fintrack;Username=postgres;Password=postgres
```

Jika menggunakan **cloud PostgreSQL gratis** (seperti **Neon.tech** atau **Supabase**), kamu tidak perlu install PostgreSQL di komputer:
- Cukup salin connection string `postgresql://...` dari Neon/Supabase ke environment variable `DATABASE_URL` atau `ConnectionStrings__DefaultConnection`.
- Aplikasi otomatis menjalankan `db.Database.Migrate()` saat startup sehingga seluruh tabel langsung dibuat.

## 2. Buka project

1. Ekstrak ZIP.
2. Buka folder `FinTrack.Web` di VS Code (folder yang berisi `FinTrack.Web.csproj`).
3. Buka Terminal > New Terminal.
4. Pastikan terminal berada di folder `FinTrack.Web`.

## 3. Pulihkan package dan buat database

Jalankan satu per satu:

```powershell
dotnet tool restore
dotnet restore
dotnet ef database update
```

Penjelasan:

- `dotnet tool restore`: memasang tool `dotnet-ef` lokal project.
- `dotnet restore`: mengunduh package NuGet.
- `database update`: menjalankan migration yang tersedia di `Migrations/` dan membuat `FinTrackDb` di SQL Server.

Jika migration berhasil, buka SQL Server Management Studio atau Visual Studio SQL Server Object Explorer dan cek database `FinTrackDb`. Tabel Identity dan tabel domain FinTrack seharusnya muncul.

## 4. Jalankan aplikasi

```powershell
dotnet run
```

Buka URL yang muncul di terminal, biasanya `https://localhost:7184` atau `http://localhost:5184`.

- Beranda: `/`
- Daftar akun: `/Identity/Account/Register`
- Login: `/Identity/Account/Login`
- Dashboard terlindungi: `/Dashboard/Index`

Untuk tahap pertama, buat akun uji dengan email milik sendiri dan password yang kuat. Belum ada email confirmation karena layanan email belum disiapkan.

## 5. Struktur inti

```text
FinTrack.Web/
├── Controllers/       # MVC controllers
├── Data/               # FinTrackDbContext
├── Models/             # Identity user dan entitas data
├── Services/           # Current user context
├── ViewModels/         # Data untuk Razor Views
├── Views/              # Razor Views
├── wwwroot/            # File statis MVC
├── appsettings.json    # Connection string development
└── Program.cs          # Dependency injection dan middleware

Frontend-Prototype/     # Salinan frontend HTML/JS terakhir, hanya referensi
```

## 6. Model database yang disiapkan

- `AspNetUsers` dan tabel Identity: akun, password hash, email, nomor telepon, dan keamanan login.
- `Wallets`: rekening dan dompet.
- `Categories`: kategori pemasukan, pengeluaran, dan tagihan.
- `Transactions`: pemasukan dan pengeluaran.
- `Transfers`: perpindahan saldo antar-wallet.
- `Budgets`: batas pengeluaran per kategori dan bulan.
- `SavingsGoals` dan `GoalContributions`: target serta riwayat setoran.
- `BillReminders`: tagihan, jatuh tempo, dan status pembayaran.
- `RecurringTransactionTemplates`: pola transaksi berkala.
- `Notifications`: notifikasi dalam aplikasi.

Nominal menggunakan `decimal(18,2)`, bukan `float`. Tanggal transaksi memakai tipe SQL `date`.

## 7. Isolasi data multi-user

Semua entitas keuangan turunan `UserOwnedEntity` memiliki `UserId`. `FinTrackDbContext` menerapkan EF Core global query filter berdasarkan ID pengguna yang sedang login, dan relasi wallet/category/goal memakai pasangan ID + UserId agar baris milik pengguna lain tidak bisa dipakai silang secara tidak sengaja.

Global filter adalah lapisan perlindungan tambahan, bukan pengganti authorization dan validasi pada setiap service/action. Saat menambah controller CRUD, tetap ambil `UserId` dari klaim pengguna yang login—jangan percaya `UserId` dari form atau URL.

## 8. Fitur yang sudah tersedia & rencana lanjutan

Fitur yang sudah aktif di `FinTrack.Web`:

- **Autentikasi Identity (`Areas/Identity`):** Daftar akun, masuk, keluar, lockout percobaan login gagal.
- **Dashboard (`DashboardController`):** Ringkasan saldo, arus kas 7/12 bulan, kategori pengeluaran, transaksi terbaru, tagihan mendatang, target tabungan unggulan, dan notifikasi.
- **Transaksi & Kategori (`TransactionsController`):** CRUD transaksi pemasukan/pengeluaran, filter, pencarian, pagination, validasi saldo rekening, serta CRUD kategori.
- **Rekening & Transfer (`WalletsController`):** CRUD rekening, arsip/pulihkan rekening, transfer antar rekening dalam transaksi `Serializable`, dan validasi saldo akhir.
- **Anggaran (`BudgetsController`):** Anggaran bulanan per kategori pengeluaran dan pelacakan realisasi otomatis.
- **Target Tabungan (`SavingsGoalsController`):** CRUD target tabungan, setoran dari rekening, riwayat setoran, dan arsip/pulihkan.
- **Tagihan & Pengingat (`BillRemindersController`):** CRUD tagihan, tandai lunas / batalkan lunas, pengingat `ReminderDaysBefore`, arsip/pulihkan, serta jadwal berulang.
- **Laporan & Ekspor (`ReportsController`):** Laporan arus kas, kategori, anggaran, saldo rekening, serta ekspor PDF (QuestPDF) dan Excel (ClosedXML).
- **Notifikasi (`NotificationsController` & `NotificationService`):** Pembuatan notifikasi tagihan, peringatan anggaran, ringkasan bulanan, serta tandai sudah dibaca.
- **Pengaturan & Bantuan (`SettingsController`, `HelpController`):** Profil, upload avatar dengan validasi signature file, tema terang/gelap, format mata uang, *reduce motion*, preferensi notifikasi, dan ubah kata sandi.

Pengembangan lanjutan yang belum diaktifkan:
- Integrasi layanan pengiriman email untuk fitur reset kata sandi (`ForgotPassword`).
- Penjadwalan otomatis / UI untuk `RecurringTransactionTemplate`.
