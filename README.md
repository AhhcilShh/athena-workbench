# Athena Workbench

**Make work flow better.** Four focused, privacy-first productivity applications in one lightweight workspace. Designed to help operations teams, freelancers, students, and small businesses spend less time on busywork.

[Open the live demo](https://ahhcilshh.github.io/athena-workbench/) · [Report an issue](https://github.com/AhhcilShh/athena-workbench/issues)

## The projects

| Project | What it does | Useful for |
|---|---|---|
| **TaskFlow** — Task board | Create, search, and prioritize tasks. Move them through To do, In progress, and Done. Track due dates and completion. | Personal planning, operations, project work |
| **ShiftNote** — Shift handover | Record completed work, pending actions, incidents, team, author, and shift. Acknowledge records and export them as Markdown. | Shift teams, warehouses, production, support |
| **CleanSheet** — CSV cleaner | Detect common delimiters, handle quoted fields, trim cells, remove blank and duplicate rows, align column counts, and download the result. | Spreadsheet cleanup, reporting, admin work |
| **Billcraft** — Invoice builder | Build and save invoices with multiple line items, fractional quantities, seven currencies, tax percentage, live preview, and A4 printing/PDF export. | Freelancers and small businesses |

## Run locally

Requires **Node.js 20+**. No runtime packages, databases, API keys, or installation step are required.

```bash
git clone https://github.com/AhhcilShh/athena-workbench.git
cd athena-workbench
npm start
```

Open `http://127.0.0.1:4173`. The app works in current versions of Chrome, Edge, Firefox, and Safari supporting ES modules, `localStorage`, `<dialog>`, and BigInt. Do not open `index.html` directly as a `file://` URL: ES modules generally need an HTTP(S) origin.

The local server defaults to loopback-only. To change the port, set `PORT`. For web deployment, the `index.html`, `favicon.svg`, and `src/` directory are sufficient; any static host can serve them without a build process. Hash navigation supports hosting under a repository subpath.

## Highlights

- Responsive dashboard and accessible, labeled forms with keyboard navigation.
- No telemetry, advertising, third-party scripts, or externally hosted UI dependencies.
- Task, handover, and invoice records persist locally in the current browser.
- Export or restore a versioned JSON backup from **Data & settings**. Restoring replaces saved records, with confirmation.
- CSV inputs are processed in memory; never automatically saved or uploaded. The preview shows at most 40 records; export includes the entire cleaned dataset. Limits: 5 MB, 25,000 records including the header, and 100 columns.
- CSV exports enable formula-injection mitigation by default, prefixing cells beginning with formula-triggering characters (including negative numeric strings) with an apostrophe. Disable it only for a trusted dataset when preservation is more important than spreadsheet protection.
- Invoice calculations use integer minor units and rounded line amounts, plus tax rounded to the nearest minor unit. Currency selection changes formatting and precision; it does not convert exchange rates. Validated invoices can be printed using the browser's Save as PDF option.
- User-entered content is HTML-escaped and imported records are validated before persistence.

## Testing

```bash
npm run check
```

This runs syntax checks and the dependency-free Node test suite. The tests cover record validation, storage round trips, backup validation, invoice rounding, CSV quoting and delimiter detection, ragged rows, formula protection, and the HTTP server.

For optional browser smoke tests (in a second terminal while `npm start` is running):

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.smoke.mjs
```

To use an existing Chromium installation, set `CHROMIUM_PATH` to its executable. Set `ARTIFACT_DIR` to save test screenshots and an invoice print PDF. `TEST_URL` can target a different deployment. Browser testing creates temporary records and runs in an isolated context; it is not intended to operate on a user's existing browser data.

## Project structure

```text
athena-workbench/
├── index.html             # Application shell
├── favicon.svg            # Original Athena mark
├── server.mjs             # Dependency-free local static server
├── src/
│   ├── app.js             # Routing, event handlers, downloads, persistence
│   ├── core.js            # Validation, data model, CSV, invoice calculations
│   ├── views.js           # Dashboard and four application views
│   └── styles.css         # Responsive layout and print styles
├── tests/
│   ├── core.test.mjs      # Unit tests
│   ├── server.test.mjs    # HTTP integration test
│   └── browser.smoke.mjs  # Optional end-to-end browser suite
├── .github/workflows/    # Continuous integration
├── README.md
└── LICENSE
```

## Privacy and limitations

This is a single-device workspace, not a multi-user, encrypted, or cloud-synced system. Data persists per origin and browser profile. Browser cleanup or private browsing can remove it. Backups and downloaded exports are ordinary files: protect them if they contain confidential data. Never enter passwords, payment card details, or other secrets. Use only where your organization permits local storage of work information.

The handover acknowledgement is a local status, not a verified signature or audit trail. Invoice templates are general-purpose documents; users are responsible for applicable tax, invoicing, numbering, and record-retention requirements. No payments are processed. Review CSV output before importing it into critical workflows. Browser and printer settings can affect printed output.

## Panduan singkat (Bahasa Indonesia)

1. Buka demo atau jalankan `npm start` pada folder proyek.
2. Pilih salah satu dari empat alat produktivitas melalui menu.
3. Data task, handover, dan invoice tersimpan di browser. File CSV hanya diproses secara lokal.
4. Gunakan **Data & settings → Export** untuk membuat cadangan JSON, lalu **Import** untuk memulihkan cadangan tersebut.
5. Untuk invoice, isi detail dan klik **Save invoice**, kemudian **Print / PDF** dan pilih *Save as PDF* di dialog cetak browser.

## Contributing

Bug reports and focused contributions are welcome. Include reproduction steps, expected behavior, and relevant browser/Node versions. Do not include confidential or real customer data in issues or test fixtures. Run `npm run check` before opening a pull request; for UI changes, also run the browser smoke suite.

## License

[MIT](LICENSE).
