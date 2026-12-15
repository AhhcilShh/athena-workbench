# Athena Workbench

[Open Athena Workbench](https://ahhcilshh.github.io/athena-workbench/) · [Panduan Bahasa Indonesia](#panduan-bahasa-indonesia) · [Report an issue](https://github.com/AhhcilShh/athena-workbench/issues)

Twelve free tools for everyday work, all in your browser. No account or API key required. The app processes your files on your device. You can save a copy of the app for use without a connection.

## Panduan Bahasa Indonesia

1. Buka [halaman utama](https://ahhcilshh.github.io/athena-workbench/). Tekan **Ctrl + K** atau **⌘ + K**, lalu coba cari `kompres foto`, `gabung pdf`, `sensor ktp`, atau `serah terima`. Menu utama berbahasa Inggris. Ikon **?** membuka panduan tiap alat dalam bahasa Indonesia.
2. Klik bintang pada kartu untuk memasukkan alat ke **Favorites**. Gunakan tombol jeda di sudut banner untuk menghentikan hujan kode. Ikon matahari mengaktifkan tampilan terang.
3. Unduh hasil sebelum berpindah alat. Tugas, catatan serah terima, dan tagihan tersimpan di profil browser ini. Gunakan **Data & settings → Export** untuk membuat cadangan JSON. **Import** mengganti ketiga jenis data tersebut setelah dikonfirmasi.
4. Untuk bekerja tanpa internet, pilih **Save for offline** saat masih terhubung. Tunggu sampai muncul **Available offline**. Buka alamat yang sama di browser dan perangkat yang sama. Di ponsel, buka menu navigasi untuk melihat tombolnya.

## Choose a tool

| Files and images | Example |
| --- | --- |
| [Image compressor](https://ahhcilshh.github.io/athena-workbench/#compress) | Prepare a photo for a form with a 200 KB limit. Choose JPEG or WebP and check the resulting size. |
| [Image redaction](https://ahhcilshh.github.io/athena-workbench/#redact) | Drag solid black boxes over personal information or enter their coordinates. Check the exported PNG before sharing. |
| [Merge PDFs](https://ahhcilshh.github.io/athena-workbench/#merge) | Assemble an application and supporting documents into one PDF in the order you choose. |
| [Extract PDF pages](https://ahhcilshh.github.io/athena-workbench/#extract) | Keep pages `1, 3-5, 2`, reverse a range, or select just the odd or even pages. |

| Data and text | Example |
| --- | --- |
| [Compare lists](https://ahhcilshh.github.io/athena-workbench/#compare) | Compare a registration list with attendance records. Export the entries unique to either list or the matches. |
| [Batch letters](https://ahhcilshh.github.io/athena-workbench/#batch) | Paste a CSV with a `Name` column and write `Hello {{Name}}`. Preview, download or print up to 500 personalized letters. |
| [CSV cleaner](https://ahhcilshh.github.io/athena-workbench/#csv) | Detect separators, trim spaces, align columns and remove duplicate or blank rows before importing a report. |

| Accessibility | Example |
| --- | --- |
| [Focus reader](https://ahhcilshh.github.io/athena-workbench/#reader) | Enlarge text and adjust spacing. Listen when the browser offers a voice marked as local. |
| [Subtitle converter](https://ahhcilshh.github.io/athena-workbench/#captions) | Fix an early or late subtitle track, switch between SRT and WebVTT, or extract a text transcript. |

| Work | Example |
| --- | --- |
| [Task board](https://ahhcilshh.github.io/athena-workbench/#tasks) | Prioritize tasks, set due dates and track progress across three columns. |
| [Shift handover](https://ahhcilshh.github.io/athena-workbench/#handovers) | Record incidents, completed work and pending actions. Export a Markdown handover for the next shift. |
| [Invoice builder](https://ahhcilshh.github.io/athena-workbench/#invoices) | Save an itemized invoice in one of seven currencies, including IDR. Use **Print / PDF** and the browser’s **Save as PDF** option. |

## Privacy and limits

- **Storage.** The app saves work records and display preferences in this browser. Backups include tasks, handovers and invoices, including records from the original release. Imported files, tool inputs and display preferences are excluded. Browser cleanup or private browsing can remove data. Keep backups and exports somewhere safe. Local records and exported files have no app-level encryption or cloud sync.
- **Offline use.** Saving the app caches its static assets, including the PDF engine. This requires service worker support and HTTPS or localhost. The browser can evict cached assets. Click **Available offline** to remove the offline copy and keep work records.
- **Photos.** Use JPEG, PNG or WebP up to 20 MB and 16 megapixels. Compression may reduce dimensions. JPEG replaces transparency with white. Only the first frame is used. Redaction is manual. Cover every sensitive area and share only the checked PNG.
- **PDFs.** Use unencrypted documents, up to 20 files, 40 MB combined and 1,000 pages. The tools copy pages into a new document. Forms, signatures and bookmarks may be lost. Keep the originals.
- **Data.** Compare up to 25,000 entries per list. Batch letters accepts up to 1 MiB of UTF-8 data and does not send messages. CSV cleaner accepts 5 MiB, 25,000 rows including the header, and 100 columns. It previews 40 rows and exports all results. Formula protection prefixes potentially executable fields with an apostrophe, including some negative values. Review the result before importing it elsewhere.
- **Reading and captions.** Use UTF-8 text up to 1 MB. Speech depends on installed voices. Subtitle conversion preserves plain text and timing, with up to 15,000 cues. Review styling and timing after conversion.
- **Work records.** A handover acknowledgement is a local flag. Invoice totals use rounded minor currency units. Currency selection changes formatting and precision without converting exchange rates. Check the final print preview and local invoicing requirements.

## Run locally

Use **Node.js 20+** and a modern browser. No build or package installation is needed to run the app.

```bash
git clone https://github.com/AhhcilShh/athena-workbench.git
cd athena-workbench
npm start
```

Visit <http://127.0.0.1:4173/>. The server listens on loopback. Set `PORT` to change the port. ES modules and service workers require an HTTP(S) origin.

For static hosting, deploy `index.html`, `favicon.svg`, `sw.js` and all of `src/` together. Relative paths and hash routes work in a repository subdirectory. Update the asset list and increment the revision in `sw.js` for every release that changes cached files.

## Development and testing

Run `npm run check` to check JavaScript syntax and run the Node tests. To exercise browser behavior in a clean Chromium context, leave `npm start` running and use a second terminal.

```bash
npm install --no-save --package-lock=false playwright@1.58.0
npx playwright install chromium
npm run test:browser
```

The browser suite checks the twelve tools, keyboard shortcuts, theme and motion controls, backup restoration, downloaded files, offline use and five viewport widths. Set `CHROMIUM_PATH` to use a local executable, `TEST_URL` to target another deployment or `ARTIFACT_DIR` for screenshots and an invoice PDF. Use sample data only when reporting issues.

The PDF tools load a vendored copy of pdf-lib on demand. To rebuild the bundle and license notices from the pinned dependencies in a clean checkout, run the following commands.

```bash
npm install --no-save --package-lock=false pdf-lib@1.17.1 @pdf-lib/standard-fonts@1.0.0 @pdf-lib/upng@1.0.1 pako@1.0.11 tslib@1.14.1
node scripts/vendor-pdf.cjs
npm run check
```

## License

Athena Workbench is available under the [MIT License](LICENSE). The PDF bundle includes software covered by the [third-party license notices](THIRD_PARTY.md).
