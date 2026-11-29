# FinTrack — Frontend UI Prototype

Paket ini berisi rancangan dan frontend statis FinTrack untuk dipreview sebelum diintegrasikan ke ASP.NET Core MVC.

## Halaman yang tersedia

- `index.html` — Dashboard
- `transactions.html` — Transaksi, tambah/edit/hapus, pencarian, filter, pagination, ekspor CSV
- `wallets.html` — Rekening & dompet, saldo, ringkasan transfer
- `budgets.html` — Anggaran bulanan per kategori
- `goals.html` — Target tabungan, tambah/edit/hapus target, pencatatan kontribusi, dan riwayat setoran
- `bills.html` — Tagihan & pengingat (tambah/edit/hapus, status pembayaran, pengingat jatuh tempo, filter, ekspor CSV)
- `reports.html` — Laporan dan visualisasi keuangan
- `settings.html` — Profil, preferensi, kategori, keamanan, notifikasi
- `login.html`, `register.html`, `forgot-password.html` — Halaman autentikasi

## Cara menjalankan

1. Ekstrak folder ini.
2. Buka `index.html` dengan browser. Untuk pengalaman terbaik, gunakan ekstensi Live Server pada VS Code atau server statis lokal.
3. Gunakan sidebar untuk berpindah halaman.
4. Klik ikon bulan/matahari untuk mengganti tema. Pilihan tema tersimpan di browser.
5. Pada halaman Transaksi, coba kedua tombol Tambah transaksi, lalu tambah, edit, dan hapus transaksi; pencarian; filter jenis/kategori/bulan; pagination; serta ekspor CSV.
6. Transaksi disimpan di `localStorage` browser menggunakan key `fintrack-transactions-v1`, jadi data demo tetap tersedia setelah halaman di-refresh pada browser dan alamat lokal yang sama.
7. Tagihan disimpan di `fintrack-bills-v1`. Saat tagihan ditandai lunas, FinTrack membuat transaksi pengeluaran kategori `Tagihan` pada rekening yang dipilih sehingga saldo rekening dan anggaran ikut berubah. Membatalkan pembayaran menghapus transaksi terkait dan mengembalikan saldo.

## Teknologi

- HTML5, CSS3, JavaScript
- Bootstrap 5.3.9 (CDN)
- Bootstrap Icons 1.13.1 (CDN)
- Google Fonts: DM Sans dan Manrope

Koneksi internet diperlukan untuk memuat library dan font melalui CDN.

## Catatan penting

Ini adalah **prototype frontend**, belum merupakan aplikasi keuangan siap produksi. Menu Transaksi sudah memiliki CRUD frontend (tambah, lihat, edit, hapus), pencarian, filter, pagination, ekspor CSV, modal tambah/edit dengan pemicu JavaScript eksplisit, dan penyimpanan lokal melalui `localStorage`. Modal diletakkan langsung di bawah `<body>` dan memiliki fallback jika Bootstrap JavaScript tidak tersedia. Data tersebut hanya berada di browser/perangkat yang sama dan belum tersimpan di SQL Server.

Jangan gunakan prototype ini untuk menyimpan catatan atau informasi keuangan sensitif yang sesungguhnya. Autentikasi, otorisasi, validasi server, database SQL Server, ekspor PDF/Excel, notifikasi terjadwal, dan transaksi berulang akan dibangun pada tahap backend ASP.NET Core MVC.

## Rencana integrasi ASP.NET Core MVC

Pemetaan folder yang disarankan:

- File CSS → `wwwroot/css/fintrack.css`
- File JavaScript → `wwwroot/js/fintrack.js`
- Halaman dashboard → `Views/Dashboard/Index.cshtml`
- Transaksi → `Views/Transactions/Index.cshtml`
- Rekening → `Views/Wallets/Index.cshtml`
- Anggaran → `Views/Budgets/Index.cshtml`
- Target tabungan → `Views/SavingsGoals/Index.cshtml` (logika prototype saat ini ada di `assets/js/goals.js`)
- Tagihan → `Views/BillReminders/Index.cshtml`
- Laporan → `Views/Reports/Index.cshtml`
- Pengaturan → `Views/Settings/Index.cshtml`

Saat integrasi, pindahkan sidebar, topbar, toast, dan referensi CSS/JS ke `Views/Shared/_Layout.cshtml`. Isi setiap halaman menjadi partial/view sesuai controller. Ubah tautan `.html` menjadi route MVC atau tag helper `asp-controller` dan `asp-action`. Semua angka, tabel, dan identitas pengguna harus diganti dengan data dari ViewModel/database, bukan hard-coded.

## Catatan keamanan dan akurasi

- Autentikasi harus menggunakan ASP.NET Core Identity.
- Setiap query transaksi/rekening/anggaran harus difilter berdasarkan `UserId` pengguna yang sedang login.
- Perhitungan saldo dan transfer wajib dilakukan di server dalam transaksi database atomik.
- Jangan menyimpan password atau data sensitif di localStorage.
- Jangan menggunakan prototype ini sebagai layanan finansial sungguhan sebelum backend, validasi, authorization, audit, dan pengujian selesai.


### Perbaikan Dark Mode tabel

Jika sebelumnya tabel masih tampil terang saat Dark Mode aktif, gunakan versi paket terbaru ini. Variabel warna tabel Bootstrap sekarang mengikuti tema gelap FinTrack, dan elemen ringkasan transaksi memakai nama class khusus `transaction-primary` agar tidak bentrok dengan utility `.table-primary` milik Bootstrap. Setelah mengganti file, lakukan hard refresh di browser (Ctrl+Shift+R).

## Pembaruan menu aksi transaksi

Menu titik tiga pada setiap baris transaksi kini menggunakan dropdown khusus FinTrack. Menu menyediakan aksi **Edit** dan **Hapus**, ditampilkan di luar area tabel agar tidak terpotong oleh scroll horizontal, serta dapat ditutup dengan klik di luar menu atau tombol Escape. Menu ini tidak bergantung pada Dropdown Bootstrap.

## Pembaruan Rekening & Dompet (frontend interaktif)

Halaman `wallets.html` sekarang memiliki fungsi frontend berikut:

- Menampilkan kartu setiap rekening/dompet serta menghitung saldo berjalan.
- Menambah rekening/dompet dengan nama, jenis, saldo awal, 4 digit akhir opsional, dan catatan.
- Mengedit informasi rekening. Jika nama rekening diubah, nama rekening pada riwayat transaksi terkait ikut diperbarui agar referensi tidak terputus.
- Menghapus rekening/dompet dengan konfirmasi dampak. Jika rekening memiliki transaksi atau transfer terkait, data riwayat tersebut ikut dihapus agar tidak menjadi referensi yang rusak; saldo rekening lain dihitung ulang. Pengguna dapat menghapus rekening terakhir dan menambahkan rekening baru kembali melalui empty state.
- Membuat transfer antar-rekening dengan validasi rekening asal/tujuan, nominal positif, dan saldo sumber yang mencukupi.
- Menampilkan riwayat transfer dan menghapus riwayat transfer dengan konfirmasi.
- Memperbarui total saldo, jumlah rekening, dan ringkasan transfer bulan berjalan.
- Mengisi pilihan rekening pada form Transaksi dari daftar rekening yang tersimpan.

### Penyimpanan lokal

- `fintrack-wallets-v1` — rekening/dompet dan saldo awal.
- `fintrack-transactions-v1` — riwayat pemasukan/pengeluaran (digunakan bersama halaman Transaksi).
- `fintrack-transfers-v1` — riwayat transfer antar-rekening.

Saldo berjalan dihitung menggunakan saldo awal ditambah pemasukan, dikurangi pengeluaran, ditambah transfer masuk, dan dikurangi transfer keluar. Transfer tidak dihitung sebagai pemasukan/pengeluaran. Data demo awal menampilkan tiga rekening dan dua transfer contoh.

**Catatan:** data masih disimpan di `localStorage` browser, bukan SQL Server. Gunakan hanya untuk pengujian prototype dan jangan memasukkan informasi rekening atau keuangan pribadi yang sensitif. Perhitungan dan validasi wajib dipindahkan ke backend dan database ketika FinTrack diintegrasikan dengan ASP.NET Core MVC.

### Menguji fitur rekening

1. Jalankan `wallets.html` melalui Live Server.
2. Tambahkan rekening baru, isi saldo awal, lalu simpan.
3. Ubah nama atau jenis rekening melalui tombol edit pada kartu.
4. Buat transfer dari satu rekening ke rekening lain. Pastikan saldo kedua rekening berubah.
5. Hapus riwayat transfer melalui ikon hapus pada tabel; saldo akan dihitung ulang.
6. Coba hapus rekening yang masih digunakan transaksi/transfer. Sistem harus menolak penghapusan dan memberi penjelasan.
7. Buka `transactions.html`; rekening baru harus tersedia pada pilihan Rekening di form transaksi.


### Pembaruan penghapusan rekening

Tombol **Hapus rekening** kini dapat menghapus rekening yang memiliki riwayat. Sebelum melanjutkan, browser menampilkan konfirmasi yang merangkum saldo rekening, jumlah transaksi terkait, dan jumlah transfer terkait. Jika disetujui, rekening, transaksi yang memakai nama/ID rekening tersebut, dan transfer yang melibatkan rekening tersebut dihapus bersama. Saldo rekening lain dihitung ulang dari riwayat yang tersisa.

Penghapusan ini permanen pada prototype `localStorage`; gunakan data dummy saat pengujian. Dalam versi backend, aturan penghapusan perlu ditinjau kembali (misalnya arsip/nonaktifkan rekening atau soft delete) agar riwayat keuangan tetap dapat diaudit.

## Pembaruan Anggaran (frontend interaktif)

Halaman `budgets.html` sekarang memiliki fitur manajemen anggaran per kategori dan per bulan:

- Membuat anggaran dengan kategori pengeluaran, bulan, batas nominal, dan catatan opsional.
- Mengedit kategori/periode/batas anggaran.
- Menghapus anggaran dengan konfirmasi. Penghapusan anggaran tidak menghapus transaksi.
- Mencegah dua anggaran untuk kategori yang sama pada bulan yang sama.
- Menghitung pengeluaran otomatis dari data `fintrack-transactions-v1` yang bertipe `expense`, dengan kategori dan bulan yang sama.
- Menampilkan total batas, total pemakaian untuk kategori yang dianggarkan, sisa/kelebihan anggaran, persentase, dan indikator status (Aman, Perlu perhatian, atau Melebihi batas).
- Memfilter tampilan menurut bulan. Anggaran dapat dibuat untuk bulan yang dipilih.
- Menampilkan empty state saat belum ada anggaran pada bulan yang dipilih.
- Mendukung tema Light/Dark dan tampilan responsif.

Data anggaran disimpan di `localStorage` dengan key `fintrack-budgets-v1`. Saat pertama kali dibuka, halaman menyiapkan enam anggaran contoh pada bulan berjalan. Data pengeluaran dibaca dari key transaksi bersama, `fintrack-transactions-v1`; transaksi tidak disalin atau diubah oleh fitur anggaran. Jika jumlah transaksi berubah pada menu Transaksi, perhitungan anggaran akan mengikuti data terbaru saat halaman Anggaran dibuka atau dimuat ulang.

### Menguji fitur anggaran

1. Buka `budgets.html` melalui Live Server.
2. Pastikan anggaran contoh muncul untuk bulan berjalan dan total terpakai dihitung dari transaksi pengeluaran.
3. Klik **Buat anggaran**, pilih kategori, bulan, dan batas nominal, lalu simpan. Kartu anggaran baru harus muncul.
4. Klik ikon pensil pada kartu, ubah nominal atau catatan, lalu simpan perubahan.
5. Klik ikon tempat sampah dan konfirmasi. Anggaran terhapus, tetapi transaksi pada kategori tersebut harus tetap ada.
6. Ganti bulan melalui filter bulan. Sistem hanya menampilkan anggaran pada bulan yang dipilih.
7. Refresh halaman. Anggaran yang sudah dibuat harus tetap tersimpan di browser dan muncul kembali.

**Catatan:** perhitungan ini masih berjalan di browser menggunakan `localStorage`. Untuk versi produksi, validasi batas anggaran, perhitungan pengeluaran, kepemilikan data, serta penyimpanan harus dipindahkan ke ASP.NET Core MVC dan SQL Server.

## Fitur Tagihan & Pengingat

- Tambah, edit, dan hapus tagihan.
- Pengaturan pengingat 0, 1, 3, atau 7 hari sebelum jatuh tempo, dengan opsi mengaktifkan/menonaktifkan pengingat per tagihan.
- Ringkasan total tagihan, belum dibayar, sudah dibayar, dan terlambat.
- Panel pengingat menampilkan tagihan yang sudah jatuh tempo atau memasuki periode pengingat ketika halaman dibuka.
- Pencarian dan filter status, kategori, serta bulan jatuh tempo.
- Ekspor daftar yang sedang difilter ke CSV.
- Tandai lunas membuat transaksi pengeluaran kategori `Tagihan` di `fintrack-transactions-v1`, memakai rekening yang dipilih. Karena transaksi bersama berubah, saldo pada menu Rekening & Dompet dan perhitungan Anggaran ikut diperbarui saat halaman terkait dibuka.
- Batalkan pembayaran menghapus transaksi pengeluaran yang terkait dan mengembalikan status tagihan menjadi belum dibayar.
- Menghapus tagihan yang sudah lunas tidak menghapus transaksi pembayaran dari riwayat transaksi.

Pengingat pada prototype ini bersifat **in-app**: status jatuh tempo dan panel pengingat dihitung saat halaman Tagihan dibuka atau dirender ulang. Browser belum mengirim push notification, email, atau pengingat terjadwal di background. Fitur tersebut memerlukan backend dan layanan penjadwalan/notifikasi.


### Perbaikan modal Tagihan & Pengingat
Form Tambah Tagihan dan Edit Tagihan menggunakan area isi yang dapat di-scroll secara vertikal. Judul modal dan tombol Batal/Simpan tetap terlihat saat formulir melebihi tinggi layar, termasuk pada viewport yang lebih pendek dan perangkat mobile.


## Pembaruan Laporan Keuangan (frontend interaktif)

Halaman `reports.html` kini membaca data bersama dari `localStorage`:

- `fintrack-transactions-v1` untuk pemasukan dan pengeluaran.
- `fintrack-wallets-v1` untuk daftar rekening pada filter.
- `fintrack-budgets-v1` untuk realisasi anggaran bulanan.
- `fintrack-transfers-v1` tersedia sebagai data transfer, tetapi transfer tidak dijumlahkan sebagai pemasukan/pengeluaran.

Fitur laporan:

- Filter berdasarkan bulan dan rekening/dompet.
- Ringkasan total pemasukan, pengeluaran, selisih bersih, dan perbandingan dengan bulan sebelumnya.
- Grafik tren pemasukan/pengeluaran selama tujuh bulan sampai bulan yang dipilih.
- Komposisi pengeluaran berdasarkan kategori dan tabel ringkasan kategori.
- Perbandingan anggaran dengan realisasi. Anggaran dihitung untuk seluruh rekening, sama seperti menu Anggaran, karena anggaran prototype tidak ditautkan ke rekening tertentu.
- Rincian seluruh transaksi pada bulan dan rekening terpilih.
- Ekspor Excel `.xlsx` dengan sheet Ringkasan, Kategori, Anggaran, dan Transaksi (menggunakan SheetJS CDN).
- Ekspor PDF dengan tabel ringkasan, anggaran, dan transaksi (menggunakan jsPDF + AutoTable CDN).
- Responsif dan mengikuti tema Light/Dark.

Laporan tidak membuat seed transaksi baru dan tidak mengubah data. Jika browser belum memiliki data transaksi, halaman menampilkan kondisi kosong. Ekspor memakai library CDN sehingga koneksi internet diperlukan ketika halaman laporan dibuka.

**Batasan prototype:** data masih dibaca dari `localStorage` pada browser/perangkat yang sama. Untuk versi ASP.NET Core MVC, pemfilteran, perhitungan, dan ekspor perlu dipindahkan ke backend dan data SQL Server.

### Menguji Laporan Keuangan

1. Buka `reports.html` lewat Live Server yang sama dengan halaman FinTrack lainnya.
2. Pilih bulan melalui filter periode dan pastikan ringkasan berubah.
3. Pilih satu rekening, lalu pastikan total, grafik, rincian, dan komposisi hanya menampilkan transaksi dari rekening tersebut.
4. Buat pemasukan/pengeluaran di menu Transaksi, lalu buka ulang laporan untuk melihat perubahannya.
5. Buat atau ubah anggaran pada menu Anggaran; tabel realisasi laporan harus mengikuti datanya.
6. Unduh PDF dan Excel. Workbook Excel berisi empat sheet: Ringkasan, Kategori, Anggaran, dan Transaksi.
7. Uji Light Mode, Dark Mode, serta tampilan mobile.

## Pengaturan (frontend interaktif)

Halaman `settings.html` menyediakan:
- Simpan nama lengkap, alamat email, dan nomor telepon pada `fintrack-profile-v1`; nama dan inisial juga diperbarui di navigasi halaman FinTrack.
- Unggah foto profil demo (gambar maksimal 1 MB) yang disimpan lokal di browser pada `fintrack-profile-photo-v1`.
- Pilihan Light/Dark Mode yang tetap disimpan melalui `fintrack-theme`.
- Kelola kategori pemasukan, pengeluaran, dan tagihan (tambah, edit, hapus) melalui `fintrack-categories-v1`.
- Kategori khusus dipakai pada pilihan kategori menu Transaksi, Anggaran, dan Tagihan. Saat kategori diganti nama, referensi yang sudah ada pada transaksi/anggaran/tagihan ikut diperbarui. Kategori yang masih digunakan tidak dapat dihapus.
- Preferensi pengingat tagihan, peringatan anggaran, dan ringkasan bulanan disimpan pada `fintrack-notification-settings-v1`.

Penggantian kata sandi dan verifikasi email belum diaktifkan karena prototype belum memiliki autentikasi sungguhan. Fitur keamanan harus diimplementasikan melalui ASP.NET Core Identity setelah backend tersedia. Foto profil dan data profil pada localStorage hanya untuk demonstrasi lokal, bukan penyimpanan akun produksi.

### Menguji Pengaturan
1. Buka `settings.html` melalui Live Server yang sama dengan halaman lainnya.
2. Ubah nama dan email pada bagian Profil pribadi, simpan, lalu buka Dashboard dan pastikan nama serta inisial ikut berubah.
3. Tambah kategori pengeluaran misalnya `Perawatan diri`; buka menu Transaksi dan Anggaran, pastikan kategori itu tersedia.
4. Tambah kategori tagihan, lalu buka Tagihan & Pengingat dan pastikan kategori tersedia pada form tambah tagihan.
5. Edit nama kategori yang sudah dipakai; pastikan referensi transaksi/anggaran/tagihan ikut berubah.
6. Coba hapus kategori yang masih digunakan (harus ditolak), lalu hapus kategori yang belum digunakan (harus meminta konfirmasi dan dapat dihapus).
7. Ubah preferensi notifikasi dan refresh halaman; pilihan harus tetap tersimpan.
8. Uji pergantian Light/Dark Mode dan unggah foto profil ukuran maksimal 1 MB.
- Preferensi `Pengingat tagihan` mengendalikan panel pengingat di halaman Tagihan; `Peringatan anggaran` mengendalikan panel peringatan saat penggunaan anggaran mencapai 80% atau lebih. `Ringkasan bulanan` disimpan sebagai preferensi untuk fitur penjadwalan backend dan belum mengirim email/notifikasi otomatis pada prototype.

## Pembaruan Pengaturan v2 — sinkronisasi profil dan preferensi yang aktif

Pengaturan diperbarui agar perubahan profil dan avatar dipakai bersama oleh halaman FinTrack, bukan hanya ditampilkan di halaman Pengaturan.

- **Profil:** nama, email, dan nomor telepon disimpan pada `fintrack-profile-v1`. Nama dan inisial diperbarui pada topbar, sidebar, dan workspace avatar di seluruh halaman.
- **Foto profil:** gambar JPG/PNG/WebP sampai 2 MB diperkecil ke ukuran yang lebih ringan, lalu disimpan pada `fintrack-profile-photo-v1`. Foto ditampilkan pada avatar besar, topbar, sidebar, dan workspace. Foto dapat dihapus untuk kembali ke inisial.
- **Preferensi tampilan:** Light/Dark Mode tersimpan lintas halaman. Format nominal dapat dipilih antara `Rp 1.000.000`, `Rp1.000.000`, atau `1.000.000 IDR`, dan diterapkan pada tampilan nominal di Transaksi, Rekening, Anggaran, Target Tabungan, Tagihan, dan Laporan. Opsi Kurangi Animasi juga disimpan dan diterapkan secara global.
- **Kategori transaksi:** kategori khusus dapat ditambah, diedit, dan dihapus bila belum dipakai. Kategori bawaan dilindungi. Penggantian nama memperbarui referensi pada transaksi, anggaran, dan tagihan. Daftar kategori digunakan oleh form di halaman yang bersangkutan.
- **Notifikasi:** preferensi Pengingat Tagihan dan Peringatan Anggaran dibaca oleh halaman Tagihan dan Anggaran. Ringkasan Bulanan tersimpan sebagai pilihan pengguna; pengiriman terjadwal memerlukan backend.
- **Keamanan:** tombol detail menjelaskan bahwa pengubahan kata sandi dan verifikasi email belum dapat dilakukan sebelum ASP.NET Core Identity dan layanan email tersedia. Prototype tidak menyimpan kata sandi di localStorage.
- **Penyimpanan lokal:** seluruh pengaturan ini masih disimpan di browser dengan `localStorage`, bukan di SQL Server.

### Penting: jalankan dengan Live Server

Jangan membuka `settings.html` dengan klik dua kali (`file://`). Buka folder `FinTrack-Frontend` di Visual Studio Code, lalu jalankan `index.html` melalui Live Server. Gunakan alamat yang sama (misalnya `http://127.0.0.1:5500`) saat berpindah ke seluruh halaman. Browser tidak menjamin perilaku `localStorage` yang konsisten untuk halaman `file://`, sehingga data profil/foto/kategori dapat tidak terbagi dengan benar antarhalaman.

### Uji Pengaturan v2

1. Jalankan `index.html` dengan Live Server. Buka Pengaturan dan ubah nama profil. Pastikan nama/inisial berubah pada topbar dan sidebar.
2. Pilih foto profil. Pastikan foto muncul pada avatar besar, avatar kanan atas, dan avatar sidebar. Muat ulang, lalu periksa lagi. Coba Hapus foto.
3. Pada Preferensi, ubah tema, format nominal, dan opsi Kurangi Animasi. Muat ulang dan buka halaman lain untuk memeriksa penerapannya.
4. Pada Kategori Transaksi, tambah kategori Pemasukan/Pengeluaran/Tagihan. Buka form terkait di menu Transaksi, Anggaran, dan Tagihan. Uji edit nama dan hapus kategori yang belum dipakai.
5. Ubah switch Pengingat Tagihan dan Peringatan Anggaran. Buka halaman Tagihan dan Anggaran untuk memeriksa perilaku panel pengingat/peringatan.
6. Klik Lihat Detail pada Keamanan Akun. Dialog menjelaskan fitur yang memerlukan backend dan tidak mengubah password login pada prototype.


## Pengaturan v3 — perubahan profil harus disimpan dan kontrol pengaturan diaktifkan

Pembaruan ini memperbaiki alur agar perubahan nama, email, telepon, dan foto profil hanya diterapkan setelah tombol **Simpan perubahan** ditekan.

- **Pratinjau foto:** memilih atau menghapus foto hanya mengubah pratinjau pada halaman Pengaturan. Avatar pada topbar, sidebar, dan workspace tidak berubah sebelum penyimpanan.
- **Simpan profil:** menyimpan data profil dan foto secara berurutan dengan rollback jika salah satu operasi penyimpanan gagal. Setelah berhasil, event profil diperbarui untuk menyinkronkan avatar/nama pada halaman FinTrack.
- **Batalkan:** mengembalikan isian profil dan foto ke versi terakhir yang tersimpan.
- **Kategori:** kategori bawaan sekarang dapat diganti nama (tetap tidak bisa dihapus). Kategori khusus dapat ditambah, diedit, dan dihapus jika tidak sedang digunakan. Jenis kategori tetap terkunci jika kategori sudah memiliki data terkait.
- **Notifikasi:** switch preferensi tersimpan otomatis. Tombol Uji notifikasi mencoba mengirim notifikasi browser setelah izin pengguna diberikan; jika browser tidak mendukung atau izin ditolak, halaman menampilkan pemberitahuan alternatif. Pengingat tagihan dan peringatan anggaran dibaca oleh halaman Tagihan dan Anggaran. Ringkasan bulanan tetap hanya preferensi sampai backend/penjadwalan dibuat.
- **Keamanan:** tombol status membuka penjelasan keamanan. Penggantian password dan verifikasi email yang sebenarnya tetap memerlukan ASP.NET Core Identity dan layanan email. Password tidak disimpan di localStorage.
- **Modal:** dialog kategori dan informasi keamanan memiliki fallback pembukaan/penutupan jika Bootstrap JavaScript tidak tersedia.

### Uji Pengaturan v3

1. Ubah nama/email/nomor telepon dan pilih foto baru. Pastikan avatar header belum berubah sebelum Simpan perubahan.
2. Tekan Batalkan; pastikan field dan pratinjau foto kembali ke kondisi tersimpan.
3. Pilih foto lagi dan tekan Simpan perubahan; pastikan avatar header, sidebar, dan workspace ikut berubah.
4. Klik Edit pada kategori bawaan untuk mengganti namanya; kategori bawaan tetap tidak bisa dihapus.
5. Tambah, edit, dan hapus kategori khusus yang belum dipakai. Coba hapus kategori yang sudah dipakai; tindakan harus ditolak.
6. Ubah switch notifikasi lalu refresh. Preferensi harus tetap tersimpan. Uji tombol Uji notifikasi dan izinkan notifikasi browser jika ingin melihat notifikasi sistem.
7. Klik Lihat status di Keamanan Akun; dialog informasi harus terbuka.

Semua fitur prototype tetap menggunakan `localStorage` di browser yang sama. Jalankan project melalui Live Server dan gunakan origin/port yang sama untuk seluruh halaman.


## Dashboard terintegrasi (frontend)

Halaman `index.html` sekarang membaca koleksi data yang sama dengan halaman fitur lainnya. Dashboard tidak lagi menampilkan angka, grafik, transaksi, tagihan, atau target tabungan statis.

- **Total saldo** dihitung dari saldo awal seluruh rekening, ditambah pemasukan, dikurangi pengeluaran, serta ditambah/dikurangi transfer masuk/keluar sesuai rekening. Transfer internal tidak mengubah total gabungan saldo.
- **Pemasukan dan pengeluaran bulan ini** dihitung dari `fintrack-transactions-v1`; perbandingan bulan sebelumnya ditampilkan bila data bulan lalu tersedia.
- **Sisa anggaran** membaca `fintrack-budgets-v1` dan menghitung realisasi kategori dari transaksi pengeluaran pada bulan berjalan.
- **Grafik arus kas** menampilkan nilai pemasukan/pengeluaran per bulan untuk 7 atau 12 bulan terakhir.
- **Pengeluaran berdasarkan kategori** menampilkan komposisi transaksi pengeluaran bulan berjalan.
- **Transaksi terbaru** menampilkan lima transaksi terbaru dari koleksi transaksi bersama.
- **Tagihan mendatang** membaca tagihan berstatus belum lunas dari `fintrack-bills-v1`, mengurutkannya berdasarkan tanggal jatuh tempo, dan menandai keterlambatan.
- **Target tabungan** membaca `fintrack-savings-goals-v1` dan `fintrack-savings-contributions-v1` untuk menghitung progres target yang belum selesai. Setoran tabungan tetap merupakan catatan progres dan tidak mengubah saldo rekening.
- **Aksi cepat Tambah Transaksi** menyimpan transaksi ke `fintrack-transactions-v1`, memakai kategori dari `fintrack-categories-v1` dan rekening dari `fintrack-wallets-v1`. Setelah disimpan, KPI, grafik, komposisi kategori, dan transaksi terbaru diperbarui.
- Data yang sudah ada tidak ditimpa. Data demo awal hanya disiapkan untuk koleksi yang belum memiliki key `localStorage`; koleksi yang sudah berisi array kosong tetap dianggap data pengguna.
- Bila penyimpanan tagihan belum pernah dibuat, seed tagihan contoh yang berstatus lunas memiliki satu transaksi pengeluaran historis terkait agar saldo dan riwayat tetap konsisten. Transaksi tersebut tidak dibuat dua kali.

### Menguji Dashboard terintegrasi

1. Jalankan `index.html` melalui Live Server dengan alamat/port yang sama seperti halaman FinTrack lain.
2. Bandingkan total saldo pada Dashboard dengan jumlah saldo masing-masing rekening di menu Rekening & Dompet.
3. Tambahkan pemasukan dan pengeluaran pada menu Transaksi, lalu buka kembali Dashboard. KPI, grafik, kategori, dan transaksi terbaru harus mengikuti data tersebut.
4. Ubah atau tambah anggaran pada menu Anggaran. Sisa anggaran Dashboard harus mengikuti batas dan realisasi bulan berjalan.
5. Tambahkan atau lunasi tagihan. Daftar tagihan Dashboard harus mengikuti status terbarunya.
6. Tambah kontribusi pada Target Tabungan. Kartu target Dashboard harus memperbarui dana terkumpul dan persentasenya.
7. Pada Dashboard, gunakan tombol Tambah Transaksi atau aksi cepat pemasukan/pengeluaran. Setelah disimpan, periksa transaksi tersebut di menu Transaksi dan pastikan rekening terkait memperbarui saldo.
8. Ganti grafik ke 12 bulan terakhir dan coba Light/Dark Mode serta tampilan mobile.

**Batasan prototype:** Dashboard dan fitur lain masih menyimpan data lokal di browser melalui `localStorage`. Data belum disinkronkan antarperangkat/pengguna, dan belum tersimpan ke SQL Server. Tahap backend perlu mengganti lapisan penyimpanan ini dengan ASP.NET Core MVC, ASP.NET Core Identity, Entity Framework Core, dan SQL Server.

### Perbaikan tombol tutup modal transaksi Dashboard

Modal Tambah Pemasukan dan Tambah Pengeluaran pada Dashboard sekarang memiliki handler penutupan eksplisit untuk tombol **Batal** dan **X**. Jika Bootstrap JavaScript tersedia, modal ditutup melalui Bootstrap Modal API. Jika Bootstrap JavaScript tidak tersedia, fallback akan menyembunyikan modal, memulihkan atribut aksesibilitas, dan membersihkan status `modal-open`/backdrop. Fallback juga mendukung tombol Escape dan klik pada area backdrop. Proses penyimpanan transaksi tidak diubah.

Uji: buka modal dari aksi cepat pemasukan dan pengeluaran, lalu coba tombol Batal, tombol X, tombol Escape, dan klik area luar modal. Setiap cara harus menutup modal tanpa menyimpan transaksi.
