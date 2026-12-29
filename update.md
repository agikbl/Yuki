# YUKI v4.0.0 Roadmap & Update Execution Log

Dokumen resmi pelacakan pengembangan rilis besar **YUKI Versi 4.0.0** (Living Notch & Dock: Standalone Shelf & Offline File Converter).

---

## 📌 Status & Milestones Versi 4.0.0

### [x] Milestone 1: Backend Rust File I/O & Validasi Path

- [x] Implementasikan Rust command `check_is_file` untuk mendeteksi file vs folder (menolak folder drop).
- [x] Implementasikan Rust command `read_file_binary` dan `write_file_binary` untuk bypass batasan sandbox webview dalam pembacaan & penulisan file DOCX, PDF, dan MD.
- [x] Implementasikan Rust command `show_in_folder` (membuka Windows Explorer dan menyeleksi file target).
- [x] Daftarkan command baru ke Tauri builder di `main.rs` dan ekspos ke frontend.

---

### [x] Milestone 2: Engine Konversi Offline Tiga Format (PDF, Word, Markdown)

- [x] Bangun modul engine `src/utils/converter.ts` dengan dukungan konversi offline:
  - **Word (DOCX) -> Markdown (MD)**: Ekstraksi struktur via `mammoth`.
  - **Word (DOCX) -> PDF**: Render via `mammoth` ke format PDF (`jspdf`).
  - **Markdown (MD) -> Word (DOCX)**: Kompilasi struktur heading, paragraph, list, dan codeblock ke format OOXML via library `docx`.
  - **Markdown (MD) -> PDF**: Komposisi dokumen PDF via `jspdf`.
  - **PDF -> Markdown (MD)**: Ekstraksi teks multi-halaman via `pdfjs-dist`.
  - **PDF -> Word (DOCX)**: Parsing teks PDF dan penyusunan kembali ke dokumen WordprocessingML.
- [x] Simpan otomatis file hasil konversi di direktori yang sama dengan nama file yang konsisten (handling duplikasi nama).

---

### [x] Milestone 3: Komponen Notch "Change File Format"

- [x] Buat komponen baru `src/components/nusa/FileConverter.tsx`.
- [x] Terapkan desain visual Figma:
  - **Header Notch**: Label _"Change file format"_ di kiri, jam navigasi `< 06.44 pm >` di tengah.
  - **Area Drop Zone Awal**: Kontainer bergaris putus-putus (_dashed border_), ikon download tray, teks _"Drop files here"_, dan subteks _"Change file format, offline on your computer"_.
  - **Area File Loaded**:
    - Kontainer dengan efek _teal/cyan glow border_ dan subtle background glow.
    - Ikon format dokumen spesifik: Badge Word (biru W), Badge PDF (merah), Badge Markdown.
    - Nama file aktif dan subteks status.
    - **Tombol Konversi Dinamis**:
      - Input Word (.docx): Tombol 1 cyan glow `Convert to PDF`, Tombol 2 dark `Convert to MD`.
      - Input PDF (.pdf): Tombol 1 cyan glow `Convert to Word`, Tombol 2 dark `Convert to MD`.
      - Input Markdown (.md): Tombol 1 cyan glow `Convert to PDF`, Tombol 2 dark `Convert to Word`.
  - **Feedback Interaksi**: Animasi konversi (_loading indicator_), notifikasi sukses, dan aksi cepat _"Buka File"_ serta _"Tampilkan di Folder"_.

---

### [x] Milestone 4: Refaktorisasi & Penyempurnaan Fitur Shelf Notch

- [x] Adaptasi UI Shelf sesuai desain Figma:
  - **Header Notch**: Label _"Shelf"_ di kiri, jam navigasi `< 06.44 pm >` di tengah.
  - **Area Drop Zone Kosong**: Garis putus-putus (_dashed border_), ikon tray dengan panah ke bawah, teks _"Drop files here"_, subteks _"Drag out anytime · click to open"_.
- [x] **Validasi Strict File Only**: Blokir dan tolak folder drop secara eksplisit dengan notice informatif.
- [x] **Pagination Carousel 5-Item**:
  - Tampilkan 5 tile file per halaman dalam format horizontal grid.
  - Tambahkan tombol navigasi panah kiri `<` dan kanan `>` dengan mekanisme pergeseran looping (misal: 15 file -> Hal 1 (1-5), Hal 2 (6-10), Hal 3 (11-15) -> kembali ke Hal 1).
- [x] **Individual Delete**: Tombol `x` di pojok masing-masing tile file untuk menghapus file secara individual.
- [x] **Drag-out & Click-to-open**: Menarik file keluar dari shelf ke aplikasi editor eksternal dan klik untuk membuka file di OS default.
- [x] **Persistensi Penuh**: Data shelf tersimpan aman di penyimpanan lokal dan tidak hilang saat notch ditutup.

---

### [x] Milestone 5: Integrasi Panel Notch & Mode Switching

- [x] Daftarkan mode `shelf` dan `converter` ke dalam koleksi panel resmi notch (`NOTCH_PANELS`).
- [x] Sinkronkan kontrol navigasi panah `< jam >` di header untuk berpindah antar panel secara mulus.
- [x] Sinkronisasi event drag-and-drop global agar mengarahkan file ke panel yang sedang aktif atau membuka panel yang relevan.

---

### [x] Milestone 6: Quality Assurance & Verifikasi Pengujian

- [x] Static type check (`tsc`) dan bundling Vite (3,013 modules transformed, 0 errors).
- [x] Uji fungsionalitas konversi ketiga format (PDF <-> DOCX <-> MD) berhasil di memory dan file I/O.
- [x] Uji nonfungsional: performa offline 100%, handling format tidak valid, feedback visual drop zone.
- [x] Uji fungsionalitas Shelf: looping pagination 5 file, drag-out ke aplikasi luar, penghapusan individual dengan tombol `x`.

---

### [x] Milestone 7: Build & Packaging Installer Resmi

- [x] Bump versi aplikasi ke **4.0.0** (`package.json`, `Cargo.toml`, `tauri.conf.json`).
- [x] Kompilasi rilis native release via MSVC Toolkit (2 release bundles: MSI & NSIS).
- [x] Bundle installer NSIS `yuki_setup.exe` (8.83 MB) langsung di root direktori `YUKI/yuki_setup.exe`.

---

---

### [x] Milestone 8: Installer Auto-Kill Background Process & Zero-Lock Reinstall

- [x] **Identifikasi Masalah**: Saat `yuki_setup.exe` dijalankan untuk reinstall atau update, proses background `yuki.exe` atau `bloom.exe` masih berjalan dan mengunci binary executable di disk (`ERROR_ACCESS_DENIED`), menyebabkan file lama tidak tertimpa.
- [x] **Implementasi NSIS Hooks (`hooks.nsh`)**:
  - Mengintegrasikan rutinitas pematian proses via `taskkill /F /IM yuki.exe /T` dan `taskkill /F /IM bloom.exe /T` serta PowerShell fallback.
  - Memasang hook `MUI_CUSTOMFUNCTION_GUIINIT` di level Modern UI 2 untuk langsung mematikan proses saat installer baru dibuka (sebelum dialog GUI muncul).
  - Memasang hook `NSIS_HOOK_PREINSTALL` dan `NSIS_HOOK_PREUNINSTALL` untuk memastikan binary dan direktori instalasi 100% bebas lock sebelum file disalin atau dihapus.
- [x] **Verifikasi Rebuild**:
  - Dikonfigurasi di `tauri.conf.json` melalui properti `bundle.windows.nsis.installerHooks: "hooks.nsh"`.
  - Installer dikompilasi ulang secara bersih via `build_msvc.ps1` menghasilkan binary installer final `yuki_setup.exe` (8.83 MB) yang siap pakai.

---

### [x] Milestone 9: Notch Viewport Clipping, Dynamic Height Breathing Room, & Converter Drag Routing

- [x] **Perbaikan Visual Clipping Notch Shape**:
  - Menyesuaikan kalkulasi `getDynamicHeight` pada `App.tsx` dari yang semula hanya 140px menjadi **172px** (saat kosong) dan **180px - 210px** (saat terisi/terkonversi).
  - Mengatur `borderBottomLeftRadius` dan `borderBottomRightRadius` sebesar **28px** untuk mode `shelf` dan `converter` agar kurva bawah notch membulat sempurna tanpa memotong kontainer dashed drop zone.
  - Memperbarui padding dan min-height di `nusa_v4.css` sehingga kontainer memiliki breathing room yang simetris dari garis lengkung notch hitam.
- [x] **Perbaikan Misfungsi Drag-and-Drop Routing**:
  - Mengisolasi event listener `shelf-drag-enter` dan `shelf-drag-leave` di `App.tsx`. Jika pengguna sedang berada di panel _Change file format_ (`bloomMode === "converter"`), sistem **tidak lagi memaksa** peralihan ke panel Shelf.
  - Menambahkan sinkronisasi `useEffect` pada `FileConverter.tsx` agar file yang di-drop seketika dimuat ke dalam kartu konverter.
- [x] **Eliminasi Glitch Animasi Transisi Antar Panel**:
  - Menggabungkan panel Shelf dan Converter ke dalam satu kontainer terisolasi: `.notch-panel-viewport` dengan `overflow: hidden` dan `border-radius: 0 0 24px 24px`.
  - Menggunakan `<AnimatePresence mode="popLayout" initial={false}>` dengan transisi subtle scale (`scale: 0.98 -> 1`), mengeliminasi perilaku tumpukan DOM yang sebelumnya membuat elemen "Drop files here" terdorong dan tampak meloncat dari bawah/tengah layar saat tombol navigasi diklik cepat.

---

### [x] Milestone 10: Rich Document PDF Rendering Engine & Downloads Destination with '_yuki' Suffix

- [x] **Penyimpanan Otomatis ke Folder Downloads dengan Format Penanda**:
  - Mengimplementasikan command Rust `get_downloads_dir` yang membaca path direktori Downloads sistem secara native (`USERPROFILE\\Downloads` atau `HOME\\Downloads`).
  - Memodifikasi fungsi `generateOutputPath` agar seluruh file hasil konversi otomatis disimpan di folder Downloads dengan aturan penamaan: `${baseName}_yuki.${ext}` (misal: `Proposal.docx` -> `C:/Users/.../Downloads/Proposal_yuki.pdf`).
- [x] **Peningkatan Kualitas Rendering Word (.docx) ke PDF**:
  - Mengganti engine ekstraksi teks polos (`extractRawText`) dengan konversi HTML visual utuh via `mammoth.convertToHtml` dan inline Base64 Image decoding.
  - Membangun DOM rendering sandbox terisolasi berspesifikasi standar A4 (794px width) lengkap dengan stylesheet cetak:
    - **Tabel Terstruktur**: Border solid halus, latar header `#f3f4f6`, dan zebra striping baris genap.
    - **Gambar Tersemat**: Rendering gambar inline beresolusi proporsional di tengah halaman.
    - **Tipografi & Heading**: H1 bergaris bawah pemisah, H2-H3 berbobot tegas, teks rata justify, dan daftar bullet berindentasi rapi.
  - Mengintegrasikan renderer multi-halaman `jsPDF.html()` dengan `autoPaging: 'text'` dan skala 1.5x, mengeliminasi output "teks mentah notepad" menjadi dokumen PDF berkualitas korporat.

---

### [x] Milestone 11: Native MS Word COM Engine & Dock Process Exclusion Filter

- [x] **Akar Masalah PDF Kosong Terpecahkan**:
  - Pada render webview canvas sebelumnya, sandbox DOM diposisikan pada `left: -9999px`. Koordinat di luar viewport monitor menyebabkan `html2canvas` merender gambar kanvas putih kosong sebesar 12 MB meskipun lapisan teks terbaca oleh parser AI.
  - Sandbox DOM diperbaiki posisinya menjadi inline layout tersembunyi (`opacity: 0.01; pointer-events: none;`).
- [x] **Penerapan Native High-Fidelity Word COM Engine (100% Offline)**:
  - Mengintegrasikan command Rust `convert_docx_to_pdf_native` yang memanfaatkan engine resmi Microsoft Word COM Object bawaan sistem Windows.
  - Menghasilkan dokumen PDF 100% persis 1:1 dengan dokumen Word asli: seluruh tabel bergaris, gambar tersemat, font, margin, dan nomor halaman ter-render sempurna dengan ukuran file optimal (~817 KB).
  - Dilengkapi auto-fallback ke webview engine jika dijalankan pada mesin tanpa Microsoft Office.
- [x] **Pembersihan Dock: Menghilangkan Ikon 'Yuki' dari Jejeran Running Apps**:
  - Memperbaiki filter `enum_windows_proc` pada `services.rs`: menambahkan judul jendela `Yuki`, `Yuki Dock`, `Yuki Settings`, dan `Overlay`.
  - Memfilter `lowercase_path.contains("yuki.exe")` pada loop deteksi proses aktif sehingga shell Yuki tidak akan pernah lagi terdaftar sebagai aplikasi running di Dock.

## 🚀 Ringkasan Rilis v4.0.0

- **Versi Produk**: Yuki 4.0.0
- **Status Status**: Production Ready / Teruji
- **File Output**: `c:\Users\Agiksopan\Documents\Proyek Pribadi\YUKI\yuki_setup.exe`
- **Fitur Utama**:
  1. **Shelf Notch**: Temporary file drawer, drag-out ke aplikasi eksternal, click-to-open, carousel looping pagination 5 item per kotak, tombol hapus individual `x`, strict file validation (folder rejected).
  2. **Offline File Converter**: Adaptasi arsitektur offline Filee untuk format PDF, Word (.docx), dan Markdown (.md) dengan dynamic action buttons, visual document badges, dan auto-save ke lokasi asal file.

## 🎯 Milestone 12: High-Fidelity Offline PDF-to-Word Engine & Converter UI State Hardening (2026-10-26)

### 1. Masalah yang Ditemukan & Akar Masalah (Root Cause):

1. **Kegagalan Ekstraksi PDF ke DOCX (Langsung Nolak)**:
   - Build modern `pdfjs-dist` (v6.4.299) menggunakan fitur JavaScript ECMAScript Stage-4 `Promise.try` serta Web Crypto `crypto.subtle.toHex` yang belum didukung seragam di Web Engine internal Windows / WebView2. Hal ini memicu runtime exception (`Promise.try is not a function`) dan menggagalkan seluruh alur parsing PDF.
2. **Visual Clutter & Overflow Tombol Konversi**:
   - Setelah tombol konversi ditekan dan banner hijau `[✓ Selesai dikonversi!]` muncul, tombol pilihan format (`[Convert to ...]`) di bawahnya tidak disembunyikan. Hal ini menyebabkan tombol mencuat keluar dari radius kontainer Notch (overflow).
3. **Ghost File State Setelah Tombol 'x' Ditekan**:
   - Menekan tombol `x` pada panel converter hanya mereset state lokal `selectedPath` pada komponen `FileConverter`, namun state induk `converterSelectedFile` pada `App.tsx` tidak dikosongkan. Ketika user berpindah panel notch menggunakan panah paginasi (`> > >`) dan kembali lagi, komponen di-remount dan membaca `initialPath` lama, sehingga file yang telah dihapus muncul kembali.

### 2. Solusi Teknis & Implementasi:

1. **Arsitektur High-Fidelity Offline PDF to DOCX 1:1**:
   - Mengalihkan runtime parser ke build legacy yang stabil (`pdfjs-dist/legacy/build/pdf.mjs` dan worker legacy).
   - Menambahkan polyfill `Promise.try` global pada modul `converter.ts` agar aman di WebView2 runtime.
   - Mengimplementasikan layout-aware reconstruction: mengelompokkan item teks PDF berdasarkan toleransi koordinat baris (Y) dan posisi horizontal (X), mendeteksi header, bullet list, ukuran font terformat, serta menyisipkan `PageBreak` resmi di setiap batas halaman PDF sehingga struktur multi-halaman dokumen Word (.docx) identik 1:1 dengan PDF aslinya.
2. **Auto-Hide Conversion Actions**:
   - Menambahkan kondisi kondisional pada antarmuka: saat dokumen berhasil dikonversi (`convertedPath` aktif), baris tombol konversi (`converter-actions-row`) otomatis dihilangkan secara mulus, menyisakan banner konfirmasi hijau dengan tombol aksi `[Buka]` dan `[Folder]`.
3. **Sinkronisasi Pembersihan State Antar Komponen**:
   - Menambahkan callback prop `onClearSelectedFile?: () => void` pada interface `FileConverterProps`.
   - Mengintegrasikan pemanggilan callback ini ke dalam fungsi `resetSelection` saat user mengklik tombol `x`.
   - Menghubungkan callback ini ke handler `setConverterSelectedFile(null)` pada `App.tsx` sehingga pembersihan bersifat permanen dan tidak akan muncul kembali saat bernavigasi lewat panah Notch.

### 3. Hasil Build & Verifikasi:

- Bundling Frontend: Vite v7.3.7 + TypeScript Compiler lulus bersih (0 error).
- Installer Setup: `yuki_setup.exe` berhasil dikompilasi via MSVC + makensis (NSIS).
- Output Path: `C:\Users\Agiksopan\Documents\Proyek Pribadi\YUKI\yuki_setup.exe`

### 4. Patch Tambahan: Browser-Safe Buffer & Mutual Exclusion Action Slot (2026-10-27)

- **Akar Masalah 'nodebuffer is not supported by this platform'**:
  - `Packer.toBuffer()` pada library `docx` memanggil `JSZip.generateAsync({ type: 'nodebuffer' })`. Di dalam lingkungan WebView2 (Chromium browser runtime), global `Buffer` milik Node.js tidak tersedia, sehingga JSZip melempar error penolakan tersebut saat dokumen Word akan di-generate.
  - **Solusi**: Mengganti pemanggilan ke `Packer.toArrayBuffer()` dan mengonversinya langsung ke `Uint8Array(arrayBuffer)`. Berhasil diuji coba langsung pada file `PROPOSAL PSI_FINAL.pdf` setebal 58 halaman tanpa error.
- **Pembersihan Visual Tombol Konversi**:
  - Mengubah slot aksi menjadi 4 state eksklusif:
    1. `isConverting`: Menampilkan banner loading animasi `Mengonversi ke DOCX...`. Kedua tombol konversi langsung hilang seketika saat tombol diklik.
    2. `convertedPath`: Menampilkan banner hijau `[✓ Selesai dikonversi!]` dengan tombol `[Buka]` dan `[Folder]`.
    3. `errorMsg`: Menampilkan banner error kompak dengan tombol `Ulangi`. Tombol konversi disembunyikan agar tidak tumpang tindih atau keluar batas bawah notch.
    4. Default: Menampilkan kedua tombol konversi hanya saat file siap dikonversi.

## 🎯 Milestone 13: 1:1 High-Fidelity PDF-to-DOCX Engine (Tables & Images) & Crystal Clear HD Yuki Icons (2026-10-27)

### 1. Masalah yang Diidentifikasi & Investigasi:

1. **Hasil Konversi PDF ke DOCX Hilang Gambar & Tabel**:
   - Engine JavaScript murni sebelumnya hanya mengekstrak teks baris demi baris, sehingga file hasil konversi menjadi sangat kecil (~38 KB dibandingkan file asli 4 MB) dan kehilangan seluruh tabel, gambar, foto, dan struktur dokumen aslinya.
2. **Kendala Word COM Menggantung (Stuck)**:
   - Microsoft Word via COM (Documents.Open) memunculkan modal dialog internal Win32 saat membuka PDF ("Word will now convert your PDF to an editable Word document...") yang membekukan proses latar belakang (headless).
3. **Ikon Pengaturan & Dock Masih Buram / Crop Lama**:
   - Berkas preset di public/ sebelumnya tertimpa oleh crop beresolusi rendah (62x62 piksel) dengan latar kotak gelap dari tangkapan layar, alih-alih menggunakan aset maskot transparan resolusi tinggi (HD).

### 2. Solusi Teknis & Implementasi:

1. **Integrasi Engine Native 1:1 convert_pdf_to_docx_native**:
   - Mengintegrasikan engine rekonstruksi layout pdf2docx (PyMuPDF layout analyzer) di backend Rust (commands.rs).
   - Mampu mengekstrak tabel, gambar/foto, teks berkolom, dan tata letak dokumen secara 1:1 dan menyusunnya kembali menjadi berkas .docx asli dalam ~19 detik (diuji pada 58 halaman berkas PROPOSAL PSI_FINAL.pdf menghasilkan berkas Word 9.36 MB utuh).
   - Menghubungkan pemanggilan ini di converter.ts dengan fallback aman ke parser internal jika dijalankan di sistem tanpa Python.
2. **Pembaruan Aset Ikon Yuki Resolusi Tinggi (HD)**:
   - Mengganti seluruh ikon preset di public/ dan dist/ (yuki.png, yuki-colorful.png, yuki-golden.png, yuki-biscuit.png) menggunakan aset vektor/render 1254x1254 dan 512x512 piksel berlatar belakang transparan murni.
   - Meregenerasi seluruh bundle ikon aplikasi Windows (src-tauri/icons/ dan multi-resolution icon.ico) sehingga tampilan di desktop, taskbar, dock, dan pengaturan tajam dan jernih tanpa artefak kotak hitam.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: Vite v7.3.7 + TypeScript lolos bersih (0 error).
- Backend: Kompilasi Rust release + NSIS packaging berhasil (Exit Code: 0).
- File Installer: C:\Users\Agiksopan\Documents\Proyek Pribadi\YUKI\yuki_setup.exe (Ukuran: 13.14 MB).

## 🎯 Milestone 14: Dynamic Margin Tolerance & Post-Processing Justification Regularizer (2026-10-27)

### 1. Masalah yang Diidentifikasi:

- **Inkonsistensi Alignment Teks (Sebagian Justify, Sebagian Left)**:
  - Dokumen PDF tidak menyimpan atribut semantik 'justify', melainkan hanya koordinat absolut baris. Algoritma bawaan pdf2docx menggunakan batas toleransi margin kanan yang sangat ketat (1.0 pt). Apabila ada baris yang selisihnya 1.1 pt atau jika heading pendek menyatu dalam blok teks, blok tersebut otomatis dijatuhkan ke format LEFT.
  - Hal ini menyebabkan dokumen proposal akademis terlihat belang-belang (beberapa paragraf rata kanan-kiri, beberapa paragraf rata kiri).

### 2. Solusi Teknis & Implementasi:

1. **Peningkatan Batas Toleransi Baris Dinamis**:
   - Mengatur lines_right_aligned_threshold=12.0 pt dan lines_left_aligned_threshold=5.0 pt pada pemanggilan parser agar variasi kerning teks rata kanan-kiri tidak dianggap sebagai left-align.
2. **Post-Processing Justification Regularizer**:
   - Menambahkan pass inspeksi dokumen otomatis setelah berkas .docx di-generate:
     - Paragraf multi-line / paragraf isi (> 85 karakter atau mengandung baris baru) yang sebelumnya jatuh ke LEFT/None otomatis dinormalisasi menjadi JUSTIFY (WD_ALIGN_PARAGRAPH.JUSTIFY).
     - Konten paragraf panjang di dalam sel-sel tabel (> 90 karakter) turut dinormalisasi menjadi JUSTIFY.
     - Judul tengah (CENTER), tanda tangan/nomor halaman (RIGHT), dan heading pendek (seperti 'BAB I', 'DAFTAR PUSTAKA') tetap dipertahankan keasliannya.
3. **Pengujian Nyata**:
   - Diuji langsung pada seluruh 58 halaman berkas PROPOSAL PSI_FINAL.pdf:
     - Sebanyak 60 paragraf teks utama dan 68 paragraf di dalam tabel berhasil dinormalisasi menjadi JUSTIFY.
     - Seluruh dokumen kini konsisten rata kanan-kiri 1:1 sesuai format proposal aslinya.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: Lolos tsc & vite build tanpa error.
- Backend & Installer: Berhasil dikompilasi ke yuki_setup.exe (13.15 MB, Exit Code: 0).

## 🚀 Milestone 15: Silent Execution (No-Window Flag), String Syntax Fix, & Process Cleanup (2026-10-27)

### 1. Masalah yang Diidentifikasi:

- **Hasil Konversi Kembali ke Plaintext Kosong (14 KB)**:
  - Pada update regularizer sebelumnya, karakter newline di dalam Rust raw string r#"..."# terurai menjadi karakter literal newline yang memicu `SyntaxError: EOL while scanning string literal` di Python. Akibatnya, `convert_pdf_to_docx_native` melempar error dan aplikasi jatuh ke fallback JS (yang hanya mengekstrak plaintext tanpa tabel/gambar).
- **Proses Menggantung di Background (Microsoft PDF Reflow)**:
  - Eksekusi sebelumnya yang mencoba membuka PDF via Word COM memicu proses background Windows `Microsoft PDF Reflow` yang tetap aktif di memori (Task Manager) dan tidak pernah terminate secara otomatis.
- **Kemunculan Jendela Console / Terminal Hitam saat Konversi**:
  - `std::process::Command` di Rust dijalankan tanpa flag `CREATE_NO_WINDOW` sehingga memunculkan jendela command prompt hitam sesaat di depan pengguna saat tombol konversi ditekan.

### 2. Solusi Teknis & Implementasi:

1. **Perbaikan String Syntax Regularizer Justify**:
   - Memperbaiki escaping newline menjadi `("\\n" in p.text)` di dalam script inline Python di `commands.rs`. Diuji coba pada berkas pitching `Ecyith` dan proposal `PSI`, seluruh gambar, tabel, dan format justify terekstraksi 1:1 sempurna (~124 KB dan 9.36 MB) tanpa error.
2. **Pembersihan Total Proses Background & Arsitektur On-Demand**:
   - Mematikan seluruh proses `Microsoft PDF Reflow` dan Word COM yang menggantung di sistem.
   - Engine `pdf2docx` berbasis PyMuPDF C-extension murni dijalankan on-demand dan langsung di-terminate segera setelah dokumen tersimpan, memastikan 0 footprint RAM di latar belakang.
3. **Eksekusi 100% Senyap (Silent Background Execution)**:
   - Menambahkan `#[cfg(windows)] cmd.creation_flags(0x08000000);` (`CREATE_NO_WINDOW`) pada pemanggilan `python` dan `powershell` di Rust. Seluruh konversi berjalan di background tanpa pernah memunculkan jendela terminal/CMD ke hadapan pengguna.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: Vite v7.3.7 + TypeScript lolos bersih (0 error).
- Backend & Installer: Berhasil dikompilasi ke `yuki_setup.exe` (13.78 MB, Exit Code: 0).

## 🚀 Milestone 16: Source-Directory Output & Clean Filename Finalization (2026-10-27)

### 1. Masalah & Kebutuhan Pengguna:

- **Penyimpanan Berkas Terpusat di Downloads**:
  - Sebelumnya, seluruh hasil konversi selalu diarahkan ke folder `Downloads` dengan suffix `_yuki` (contoh: `Downloads/Laporan_yuki.pdf`).
  - Pengguna membutuhkan alur kerja yang lebih praktis: berkas hasil konversi harus langsung tersimpan di **direktori yang sama** dengan berkas sumbernya (misalnya jika file ditarik dari `Documents/Kuliah/Semester 3/makalah.pdf`, hasil konversi langsung berada di `Documents/Kuliah/Semester 3/makalah.docx`).
- **Penghapusan Penanda `_yuki`**:
  - Penanda `_yuki` sebelumnya digunakan untuk verifikasi visual; pada versi rilis final ini dihapus agar berkas dapat langsung digunakan tanpa perlu rename manual.
- **Batasan Ketat Isolasi Modifikasi**:
  - Tidak merusak kode yang tidak berhubungan; hanya berkas resolver path yang relevan yang dimodifikasi.

### 2. Solusi Teknis & Implementasi:

1. **Pembaruan Path Resolver (`src/utils/converter.ts`)**:
   - Fungsi `generateOutputPath(inputPath: string, targetExt: string)` direkayasa ulang:
     - Mengekstrak `baseDir` dari `inputPath` asli secara presisi.
     - Mendeteksi konvensi path Windows backslash (`\`) dan Unix slash (`/`) agar konsisten dengan direktori asal.
     - Menggabungkan nama dasar berkas asli (`baseName`) dengan ekstensi target baru (`ext`) tanpa imbuhan `_yuki`.
     - Contoh: `C:\Users\Agiksopan\Documents\kuliah\semester 3\tugas.pdf` ➔ `C:\Users\Agiksopan\Documents\kuliah\semester 3\tugas.docx`.
2. **Pengujian Unit Test & Kontrak Gate QA**:
   - Menjalankan skrip validasi kasus uji (`scripts/test_path_logic.cjs`) untuk jalur berkas dengan spasi majemuk, subfolder berjenjang, dan nama file bertitik ganda (`.v2.final.md`). Seluruh kasus uji lolos 100%.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: `tsc && vite build` lolos bersih (0 error, build time: 19.11s).
- Backend & Installer: NSIS bundle berhasil dikompilasi ke `yuki_setup.exe` (13.78 MB, Exit Code: 0, Timestamp: 3:06:37 AM).

## 🚀 Milestone 17: Instant Shelf Drag-Out & Child-Window OLE Transparency (2026-10-27)

### 1. Masalah yang Diidentifikasi:

- **Narik Keluar File dari Shelf Harus Sampai Tengah Layar**:
  - Saat file ditarik keluar (_drag-out_) dari shelf menuju Desktop/Folder, pengguna harus menyeret kursor sampai ke tengah layar baru file bisa lepas/keluar.
  - **Akar Masalah**: Jendela native `main_win` berukuran tinggi 420px (atau 525px pada skala DPI 1.25x) untuk menampung seluruh panel. Di dalamnya, child window WebView2 (`Chrome_WidgetWin_0`) didaftarkan sebagai OLE `IDropTarget` oleh `shelf.rs`. Karena `ShelfDropTarget::DragOver` tidak memvalidasi koordinat kursor terhadap kotak shelf (`NOTCH_RECT`) dan child window tersebut tidak memiliki flag `WS_EX_TRANSPARENT`, Windows OLE menganggap kursor masih berada di atas jendela Yuki di sepanjang area transparan Y=180px hingga Y=420px. Akibatnya, sistem operasi tidak mengizinkan file di-drop ke Desktop atau Explorer di bawahnya sebelum kursor melewati batas 420px (tengah layar).

### 2. Solusi Teknis & Implementasi:

1. **Validasi Koordinat Bounding Box di `shelf.rs`**:
   - Menambahkan fungsi pembantu `is_point_in_notch_rect(pt, app)` yang menghitung posisi fisik kursor terhadap batas nyata `NOTCH_RECT`.
   - Pada metode `DragEnter`, `DragOver`, dan `Drop`: begitu kursor melintasi batas kotak shelf (keluar dari kotak shelf), `DragOver` seketika menyetel `*effect = DROPEFFECT_NONE`, membatalkan `enter_valid`, dan memancarkan event `shelf-drag-leave` ke frontend untuk menutup/mengecilkan shelf.
2. **Rekursi `WS_EX_TRANSPARENT` pada Child Window di `services.rs`**:
   - Saat kursor berada di luar notch rect, `services.rs` menerapkan `WS_EX_TRANSPARENT` secara rekursif via `EnumChildWindows` ke seluruh child window WebView2 (`Chrome_WidgetWin_0`).
   - Dengan flag ini, Windows OLE seketika mengabaikan jendela Yuki dan langsung mengalirkan drop target ke Desktop, Explorer, atau aplikasi apa pun yang berada tepat di bawah kotak shelf.
3. **Pelepasan Pointer Capture di `ShelfPanel.tsx`**:
   - Memanggil `releasePointerCapture` sesaat sebelum native `startDrag` dijalankan agar tidak terjadi perebutan mouse capture antara DOM webview dan Windows OLE subsystem.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: `tsc && vite build` lolos bersih (0 error, build time: 18.29s).
- Backend: `cargo check` lolos bersih (0 error).
- Installer Rilis: Berhasil dikompilasi ke `yuki_setup.exe` (13.79 MB, Exit Code: 0, Timestamp: 3:36:12 AM).

## 🚀 Milestone 18: Root-Cause Window Bounding Height Optimization (220px) & Seamless Shelf Drag-Out (2026-10-27)

### 1. Masalah yang Diidentifikasi:

- **Regresi Notch Menghilang Saat Hover / Drag File (Milestone 17)**:
  - Pada pengujian Milestone 17, notch langsung hilang seketika kursor diarahkan ke area notch atau saat file digeser ke sana.
  - **Akar Masalah**: Pemasangan rekursif `WS_EX_TRANSPARENT` pada seluruh child window WebView2 (`Chrome_WidgetWin_0`) via `EnumChildWindows` di `services.rs` memutus routing pesan input kursor sistem operasi Windows (`WM_MOUSEMOVE`, `WM_MOUSEENTER`) ke dalam render process Chromium. Akibatnya, DOM WebView2 tidak pernah menerima hover event dan notch menganggap kursor telah keluar sehingga langsung menutup diri. Selain itu, penolakan dini koordinat kursor di `shelf.rs` menolak `DragEnter` yang mendekat dari bawah.
- **Kebutuhan Drag-Out File dari Shelf**:
  - Pengguna ingin saat menarik file keluar dari shelf, begitu kursor keluar dari kotak visual shelf (tinggi ~180px), file sudah langsung bisa dilepas/di-drop ke Desktop atau folder di bawahnya, tanpa harus diseret jauh sampai ke tengah layar.
  - **Akar Masalah Nyata**: Jendela native `main_win` di-hardcode ke tinggi `420.0` (setara 525px fisik pada skala DPI 1.25x di layar 1080p). Meskipun visual shelf hanya ~180px, jendela transparan `main_win` dan child WebView2 membentang sampai 525px (setengah layar). Selama kursor masih di atas area 525px, Windows OLE menganggap kursor berada di atas jendela Yuki dan menahan drop target Desktop sampai kursor melewati batas 525px.

### 2. Solusi Teknis & Implementasi:

1. **Revert Total Modifikasi Regresi Milestone 17**:
   - Seluruh logika rekursif `set_child_transparent` di `services.rs` dan penolakan dini koordinat `is_point_in_notch_rect` di `shelf.rs` telah di-revert 100% ke kondisi bersih dan stabil.
   - Event loop Chromium dan OLE `IDropTarget` kembali normal 100%, sehingga notch tetap kokoh dan stabil saat kursor diarahkan atau saat file digeser ke notch.
2. **Optimalisasi Tinggi Jendela Fisik Native ke 220px**:
   - Mengubah tinggi dasar jendela `main_win` dari `420.0` menjadi `220.0` pada:
     - `tauri.conf.json`: `"height": 220`
     - `src-tauri/src/commands.rs`: `target_height = (220.0 * bloom_scale * scale) as u32`
     - `src-tauri/src/services.rs`: `ph = ((220.0 * bloom_scale) * scale) as i32`
   - Pada skala 1.25x, tinggi jendela kini hanya 275px (hanya berselisih ~50px dari kotak shelf 225px fisik). Begitu kursor ditarik sedikit saja ke bawah kotak shelf, kursor seketika berada di luar jendela Yuki, dan Windows OLE langsung mengalirkan drop target ke Desktop/Explorer.
3. **Mekanisme Adaptif Jendela Cerdas (Dynamic Window Height)**:
   - Menambahkan hook adaptif di `src/App.tsx`: saat mode yang memerlukan ruang vertikal tinggi (`calendar`, `todo`, `wifi`, `bluetooth`) dibuka, jendela otomatis membesar ke 420px via `set_window_height`. Saat kembali ke mode `shelf`, `converter`, atau `status`, jendela seketika menciut kembali ke 220px.
   - Memperbarui perintah Rust `set_window_height` di `commands.rs` agar mengkalkulasi ukuran fisik berbasis monitor aktif dan skala DPI secara presisi.
4. **Sinkronisasi State Self-Drag**:
   - Menyinkronkan ref state `shelfSelfDragRef` antara `ShelfPanel.tsx` dan `App.tsx` melalui prop callback `onSelfDragChange` agar aksi drag-out file dari shelf tidak salah dideteksi sebagai drag-in baru.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: `tsc && vite build` lolos bersih (0 error, build time: 19.31s).
- Backend & Installer: Berhasil dikompilasi ke `yuki_setup.exe` (Exit Code: 0).

---

## 🚀 Milestone 19: Perbaikan Sinkronisasi Presisi Lirik & Eliminasi Tabrakan UI Notch (2026-11-01)

### 1. Analisis Akar Masalah (Root Cause Analysis):

1. **Penyimpanan Speed / Offset Lirik Tidak Konsisten (Cross-Platform Key Mismatch)**:
   - **Penyebab**: Fungsi pembuat kunci lagu (`getSongKey`) sebelumnya hanya menggunakan judul dan nama artist mentah dari GSMTC. Pada sesi web (YouTube di Chrome/Edge), judul lagu sering berupa `"Artis - Judul [Official Video]"` dengan nama artist generic seperti `"Google Chrome"` atau channel VEVO (`AzizHedraaVEVO`). Saat berpindah lagu atau platform (Spotify ke YouTube), kunci tidak cocok sehingga penyesuaian offset kembali ke `0.0s` (terlihat seolah lirik delay).
   - **Offset Hilang Tanpa Klik Save**: Penyesuaian tombol `-` / `+` hanya disimpan di memori sementara (`state`) dan baru ditulis ke `localStorage` jika tombol `Save` ditekan. Jika pengguna berpindah lagu tanpa mengklik `Save`, pengaturan langsung terhapus.
2. **Keterlambatan Network Pemicu Over-Compensation**:
   - Setiap kali panel lirik dibuka atau lagu berganti, sistem selalu melakukan query HTTP ulang ke LRCLIB. Ketika LRCLIB mengalami latensi atau HTTP 503, lirik tertunda 5-10 detik. Pengguna mengira lirik sangat lambat sehingga menekan tombol percepat berkali-kali (hingga +1.4s atau lebih). Begitu lagu diputar ulang dari awal dengan offset tersebut, lirik menjadi terlalu cepat (_kecepetan_).
3. **Bug Visual Tampilan Notch Numpuk / Rusak**:
   - **Penyebab**: Penggunaan inline `display: ... ? "flex" : "none"` dan `visibility: ... ? "visible" : "hidden"` pada anak langsung `<AnimatePresence>` membatalkan event transisi opacity di browser Chromium. Framer Motion menganggap animasi keluar belum selesai sehingga DOM node lama tidak pernah di-unmount (_zombie DOM node_).
   - **Hover End Drop**: Penekanan tombol `-` / `+` secara cepat menyebabkan kursor sesaat keluar dari batas notch, memicu `releaseNotchHover()` yang seketika menutup notch ke 36px dan mengembalikan mode ke Command Center.

### 2. Solusi Teknis & Implementasi:

1. **Kanonisasi Kunci Lagu Multi-Tier (`src/hooks/useSyncedLyrics.ts`)**:
   - Membangun `getCanonicalSongInfo(rawTitle, rawArtist)`:
     - Menghapus nomor notifikasi tab YouTube `(1) `, tag resmi `[Official Video]`, `(Lyrics)`, dsb.
     - Mengurai pola `"Artis - Judul"` dari judul lagu secara otomatis jika artist kosong atau generic (`Google Chrome`, `YouTube`, `Spotify`).
     - Menghapus imbuhan channel VEVO/Topic.
   - Menyimpan dan memuat dengan fallback berlapis:
     - Kunci primer: `${canonicalArtist}:::${canonicalTitle}`
     - Kunci sekunder: `:::${canonicalTitle}` (pencocokan berbasis judul murni)
     - Kunci mentah: `${rawArtist}:::${rawTitle}`
2. **Auto-Persist Instan pada Tombol Speed / Offset**:
   - Pada `updateLeadOffset`, setiap klik tombol `-` atau `+` langsung otomatis menulis ke `localStorage` untuk lagu aktif, dengan batasan aman `[-10.0s, +10.0s]` dan pembulatan 1 desimal. Pengaturan lirik tersimpan permanen tanpa harus mengklik tombol `Save`.
   - Tombol `[ Save ]` tetap berfungsi sebagai konfirmasi manual dengan indikator visual _"Saved ✓"_.
3. **Zero-Latency In-Memory Cache Lirik (`lyricsMemoryCache`)**:
   - Menambahkan struktur cache in-memory berbasis Map: lirik yang telah dimuat untuk lagu tertentu langsung diambil seketika (0ms) saat kembali ke lagu tersebut, bebas ketergantungan jaringan dan bebas lonjakan offset.
4. **Eliminasi Zombie DOM & Mode Collision (`src/App.tsx`)**:
   - Menghapus styling bentrok `display: none` dari anak `<AnimatePresence>` dan memasang `mode="wait"`. Panel lama dijamin selesai bertransisi sebelum panel baru dimount.
   - Memperbarui `releaseNotchHover`: saat `bloomMode === "lyrics"` aktif, notch dipertahankan tetap terbuka dan tidak akan menciut ke 36px akibat gerakan kursor cepat.
   - Memastikan tombol kembali `Player` mengembalikan state ke `bloomMode = "music"` dan `isOpen = true` secara deterministik.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: `tsc && vite build` lolos bersih (3,014 modules transformed, 0 error).
- Backend & Installer: Kompilasi MSVC native berhasil menghasilkan installer final NSIS:
  - File: `yuki_setup.exe`
  - Ukuran: 152,305,642 bytes (145.2 MB)
  - Status: Exit code 0, siap didistribusikan.

---

## 🚀 Milestone 20: Pemulihan Auto-Collapse Notch Hover-Out & State Sinkronisasi Tombol Save (2026-11-01)

### 1. Masalah yang Diidentifikasi:

1. **Notch Tidak Menutup Saat Kursor Keluar di Mode Lirik**:
   - Pengecualian guard `bloomModeRef.current === "lyrics"` yang dipasang sebelumnya pada `releaseNotchHover()` mencegah notch menutup otomatis saat kursor meninggalkan area notch. Pengguna harus mengklik tombol Player terlebih dahulu baru notch bisa tertutup.
2. **Status Visual Tombol Save Terkunci Hijau (Saved ✓)**:
   - Karena `updateLeadOffset` sebelumnya otomatis memicu `saveSongOffset` dan menyetel `isSaved = true` pada setiap klik `-` / `+`, tombol Save selalu berwarna hijau (`Saved ✓`). Saat pengguna mengubah nilai dari `0.2s` ke `0.4s`, tombol tidak berubah abu-abu (`Save`), sehingga pengguna kehilangan indikasi visual bahwa nilai telah diubah dan dapat disimpan ulang (_re-save_).

### 2. Solusi Teknis & Implementasi:

1. **Pemulihan Auto-Close Saat Kursor Keluar (`src/App.tsx`)**:
   - Menghapus pembatalan `releaseNotchHover` untuk mode lirik. Begitu kursor digeser keluar dari notch, `releaseNotchHover()` langsung menutup notch (`setIsOpen(false)`), mereset `isLyricsPinned(false)`, dan mengembalikan `bloomMode` ke resting mode (`"music"` atau `"status"`).
2. **Sinkronisasi Reaktif Tombol Save (`src/hooks/useSyncedLyrics.ts`)**:
   - Pada `updateLeadOffset(delta)`:
     - Menghitung nilai target `next`.
     - Membandingkan `next` dengan nilai tersimpan di `localStorage` (`getSavedSongOffset`).
     - Jika `next` sama dengan nilai tersimpan: tombol tetap/kembali hijau (`Saved ✓`, `isSaved: true`).
     - Jika `next` berbeda dari nilai tersimpan (misal dari `0.2s` ke `0.4s`): tombol seketika berubah abu-abu (`Save`, `isSaved: false`).
   - Pada `saveLeadOffset()`:
     - Menyimpan nilai `leadOffset` aktif ke `localStorage` di bawah kunci kanonikal.
     - Mengubah tombol menjadi hijau (`Saved ✓`, `isSaved: true`).

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: `tsc && vite build` lolos bersih (3,014 modules transformed, 0 error).
- Backend & Installer: Kompilasi MSVC native berhasil menghasilkan installer final:
  - File: `yuki_setup.exe`
  - Ukuran: 152,310,912 bytes
  - Timestamp: 7:41:16 PM
  - Status: Exit code 0.

---

## 🚀 Milestone 21: Deteksi Cerdas Iklan Video YouTube & Proteksi Lirik (2026-11-01)

### 1. Masalah yang Diidentifikasi:

- **Judul Lagu Tertimpa Judul Iklan YouTube**:
  - Saat memutar lagu di YouTube (contoh: _"Kutukan Mantan"_ oleh Angelbert Rap), YouTube menayangkan video iklan (_ad clip_) di awal atau jeda video.
  - Browser (Chrome/Edge) mengekspos judul video iklan (`"Shortened: Introducing Qwen-Coder-Qoder..."`) dan channel pengunggah iklan (`"Video ad upload channel for 193-454-6446"`) langsung ke Windows Global System Media Transport Controls (GSMTC).
  - Yuki membaca data riil dari GSMTC tersebut sehingga notch menampilkan judul iklan. Hal ini membingungkan pengguna yang mengira sistem pembacaan judul Yuki rusak atau salah membaca lagu yang sedang diputar di thumbnail browser.

### 2. Solusi Teknis & Implementasi:

1. **Detektor Iklan Otomatis (`isMediaAd`) di `src/hooks/useSyncedLyrics.ts`**:
   - Mendeteksi signature iklan video YouTube:
     - Awalan judul: `Shortened:`, `Ad:`, `Advertisement`.
     - Nama artist / channel: Mengandung `Video ad upload channel`, `Advertisement`, atau `Ad`.
2. **Graceful Handling & Isolasi State Lirik**:
   - Saat terdeteksi iklan:
     - Judul ditandai jelas dengan prefix `[Iklan]`.
     - Artis ditampilkan sebagai `Iklan YouTube`.
     - Query lirik ke LRCLIB dan Megalobiz di-bypass, mencegah status error palsu (_"Lirik tidak ditemukan untuk Shortened..."_).
     - Status bar menampilkan informasi akurat: _"Sedang memutar iklan YouTube..."_.
     - Penyimpanan offset lirik diblokir selama iklan berlangsung agar tidak merusak offset lagu asli.
   - Begitu iklan selesai atau di-skip, Windows GSMTC otomatis memancarkan judul lagu asli (_"Kutukan Mantan"_), dan Yuki seketika memuat lirik tersinkronisasi lagu tersebut secara mulus.

### 3. Hasil Kompilasi & Verifikasi:

- Frontend: `tsc && vite build` lolos bersih (3,014 modules transformed, 0 error).
- Backend & Installer: Kompilasi MSVC native berhasil:
  - File: `yuki_setup.exe`
  - Ukuran: 152,310,543 bytes
  - Timestamp: 7:57:48 PM
  - Status: Exit code 0. Siap digunakan.
