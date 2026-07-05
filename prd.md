# Product Requirements Document (PRD)
**Produk:** Ekstensi Browser Web Data Scraper (Berdasarkan Analisis DOM)
**Platform:** Google Chrome / Browser berbasis Chromium (Manifest V3)
**Versi:** 1.0 (MVP)

---

## 1. Ringkasan Eksekutif
Ekstensi browser ini dirancang untuk memudahkan pengguna dalam mengekstrak data (web scraping) dari halaman web tanpa perlu kemampuan *coding*. Dengan menganalisis DOM (Document Object Model) dan struktur HTML, ekstensi ini dapat mendeteksi data berbentuk tabel atau daftar (list) berulang, memvisualisasikannya dalam bentuk tabel di dalam ekstensi, dan memungkinkan pengguna mengunduhnya dalam format CSV atau XLSX.

## 2. Tujuan Produk (Objectives)
* **Aksesibilitas:** Membuat web scraping dapat dilakukan oleh pengguna non-teknis.
* **Efisiensi:** Mengotomatiskan pengambilan data dalam jumlah besar dengan dukungan paginasi dan *infinite scroll*.
* **Keamanan & Stabilitas:** Menyediakan fitur penundaan (delay) acak untuk menghindari pemblokiran IP oleh sistem anti-bot website.

## 3. Target Pengguna
* *Data Analyst* / *Researcher* yang mengumpulkan dataset.
* Tim *Marketing* / *Sales* untuk mengumpulkan prospek (lead generation) atau ulasan produk.
* Pengguna umum yang perlu memindahkan data web ke Excel dengan cepat.

---

## 4. Fitur Utama (Berdasarkan Referensi UI)

### 4.1. DOM Analysis & Auto-Detection
* **Auto-detect Tables:** Saat ekstensi dibuka, skrip akan memindai DOM untuk mencari elemen `<table>` atau pola pengulangan (seperti kumpulan `<div>` dengan *class* yang sama, misalnya ulasan produk).
* **Table Selector:** Dropdown (UI: *"Try another table"*) untuk beralih antar tabel jika terdeteksi lebih dari satu area data di satu halaman web.

### 4.2. Konfigurasi Crawling (Scraping Settings)
* **Infinite Scroll Toggle:** Checkbox untuk memerintahkan ekstensi menggulir halaman ke bawah secara otomatis untuk memuat lebih banyak data (berlaku untuk web berbasis AJAX/Lazy Load).
* **Delay Management:** Input *Min delay* dan *Max delay* (dalam detik). Ekstensi akan mengambil jeda acak di antara rentang waktu tersebut setiap kali melakukan tindakan (scroll atau pindah halaman) untuk mensimulasikan perilaku manusia.

### 4.3. Manajemen Preset
* **Presets Selection:** Fitur (UI: *"No presets yet"*) untuk menyimpan dan memuat konfigurasi scraping (kolom apa saja yang diambil, pengaturan delay) untuk website tertentu agar bisa digunakan kembali di masa depan.

### 4.4. Eksekusi & Status Crawling
* **Tombol "Start Crawling":** Tombol utama untuk memulai proses penarikan data. Berubah menjadi "Stop" saat proses berjalan.
* **Panel Statistik Live:** Menampilkan informasi secara *real-time*:
    * *Pages scraped:* Jumlah halaman/guliran yang berhasil dilewati.
    * *Rows collected:* Total baris data yang berhasil dikumpulkan.
    * *Rows from last page:* Baris yang didapat dari aksi terakhir.
    * *Working time:* Waktu berjalan proses scraping (stopwatch).

### 4.5. Data Preview & Editing
* **Data Table:** Menampilkan data yang ditarik dalam bentuk tabel (baris dan kolom).
* **Header Berdasarkan CSS Class:** Secara *default*, nama kolom akan mengambil nama *class* CSS dari elemen HTML (contoh dari gambar: `overflow-hidden`, `text-gf-content-secondary`, `mt-1`).
* **Hapus Kolom:** Terdapat ikon silang (`x`) di setiap header kolom untuk memungkinkan pengguna menghapus kolom yang tidak relevan sebelum diekspor.

### 4.6. Opsi Ekspor Data
* **Download CSV:** Mengekspor data ke format file `.csv`.
* **Download XLSX:** Mengekspor data ke format file Excel `.xlsx` (menggunakan *library* seperti SheetJS).
* **COPY ALL:** Menyalin seluruh isi tabel ke *clipboard* komputer agar bisa langsung di-paste ke Google Sheets atau aplikasi lain.

---

## 5. Alur Pengguna (User Flow)
1.  Pengguna menavigasi ke halaman web target (misal: halaman daftar ulasan produk Gojek seperti pada gambar).
2.  Pengguna mengklik ikon ekstensi di browser.
3.  Ekstensi membuka antarmuka utama dan secara otomatis menyorot/mendeteksi data tabel di halaman tersebut.
4.  Pengguna menyesuaikan pengaturan: mengaktifkan *infinite scroll*, mengatur *min/max delay*, dan menghapus kolom data yang tidak diperlukan dari tabel *preview*.
5.  Pengguna menekan tombol **"Start crawling"**.
6.  Ekstensi mulai mengekstrak data, menggulir halaman jika diperlukan, dan memperbarui panel statistik secara langsung.
7.  Setelah selesai (atau dihentikan manual oleh pengguna), pengguna menekan tombol **CSV**, **XLSX**, atau **COPY ALL** untuk mengambil data.

---

## 6. Spesifikasi Teknis Ringkas
* **Arsitektur:** Chrome Extension Manifest V3.
* **Frontend UI:** HTML, CSS (Tailwind CSS direkomendasikan untuk desain bersih seperti gambar), JavaScript (Vanilla atau React ringan).
* **Content Script:** Bertugas berinteraksi dengan DOM halaman web target (mendeteksi elemen, melakukan *auto-scroll*, mengambil *text content*).
* **Background Service Worker:** Mengelola state (agar saat popup ditutup, scraping bisa tetap berjalan di background) dan menangani unduhan file.
* **Library Pihak Ketiga:**
    * `SheetJS` (xlsx) untuk men-generate file Excel secara lokal.
    * `PapaParse` untuk men-generate CSV (opsional, bisa dibuat native).

## 7. Metrik Kesuksesan (Success Metrics)
* **Akurasi Ekstraksi:** Persentase data yang berhasil diekstrak tanpa *parsing error*.
* **Stabilitas:** Tidak crash saat melakukan *infinite scroll* hingga ribuan baris.
* **Waktu Ekspor:** Kecepatan rendering dan pengunduhan file XLSX dengan data di atas 10.000 baris.
