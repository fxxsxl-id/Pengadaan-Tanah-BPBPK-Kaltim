/* =========================================================================
 * Konfigurasi Sinkronisasi Google Sheets -> WebGIS
 * =========================================================================
 * CARA PAKAI:
 * 1. Buat 1 file Google Sheets baru di Google Drive.
 * 2. Impor file CSV dari folder `sheets_template/` sebagai tab terpisah
 *    dengan nama tab persis seperti di bawah (`KIPP 1A`, `SubWP 1B`, dst.).
 *    (Anda boleh impor semua tab atau hanya tab tertentu yang ingin diedit).
 * 3. Klik tombol "Bagikan" (Share) di kanan atas Google Sheets ->
 *    Ubah akses menjadi "Siapa saja yang memiliki link" (Viewer / Pelihat).
 * 4. Salin link Google Sheets tersebut dan tempel ke `spreadsheetUrl` di bawah.
 *
 * PENTING: Jangan mengubah atau menghapus kolom `UID` di Google Sheets,
 * karena kolom `UID` menjadi penghubung antara baris spreadsheet & bidang peta.
 * ========================================================================= */

window.SHEETS_CONFIG = {
  // Tempel URL Google Sheets di sini (contoh: 'https://docs.google.com/spreadsheets/d/1AbCdEf.../edit#gid=0')
  // Kosongkan '' jika belum ingin sinkronisasi dari Google Sheets.
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1PYl3mFv0BipbFsAFBXrnj-pEapWUhz4g_MM8mcZK9A8/edit?usp=sharing',

  // Nama tab (sheet) untuk masing-masing layer di dalam Google Sheets di atas.
  // Boleh dikosongkan '' jika layer tersebut tidak ingin disinkronkan.
  tabs: {
    kipp: 'KIPP 1A',
    subwp: 'SubWP 1B',
    ipa: 'IPA',
    transmisi: 'Transmisi 1',
    ipal_tpst: 'IPAL 1 dan TPST',
    ipal_2: 'IPAL 2',
    patok_kipp: 'Patok KIPP 1A',
    patok_subwp: 'Patok SubWP 1B',
    plang_bmn: 'Plang BMN'
  },

  // Opsional: jika ingin memakai link "Publikasikan ke web (CSV)" per layer secara terpisah,
  // isi URL CSV di sini (akan diprioritaskan dibanding `spreadsheetUrl` + `tabs`).
  csvUrls: {
    // kipp: 'https://docs.google.com/spreadsheets/d/e/.../pub?gid=0&single=true&output=csv'
  }
};
