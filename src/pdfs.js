import { escapeHTML } from './core.js';
import { icon } from './views.js';

const MAX_FILES = 20;
const MAX_BYTES = 40_000_000;
const MAX_PAGES = 1_000;
const pagesLabel = count => `${count} ${count === 1 ? 'page' : 'pages'}`;
const pageCount = list => list.reduce((n, item) => n + item.pages, 0);
const byteCount = list => list.reduce((n, item) => n + item.size, 0);
const formatSize = bytes => bytes >= 1_000_000
  ? `${(bytes / 1_000_000).toFixed(2)} MB`
  : `${Math.ceil(bytes / 1000)} KB`;

// The UI uses one-based page numbers. Convert only when copying pages.
export function parsePages(spec, count) {
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_PAGES) {
    throw new Error('Select a PDF with 1–1,000 pages.');
  }
  if (!spec.trim()) throw new Error('Enter the pages you want to keep.');
  const result = [];
  for (const part of spec.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) throw new Error('Separate page numbers or ranges with commas, e.g. 1, 3-5, 2.');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (Math.min(start, end) < 1 || Math.max(start, end) > count) {
      throw new Error(`Choose page numbers between 1 and ${count}.`);
    }
    const length = Math.abs(end - start) + 1;
    if (result.length + length > MAX_PAGES) throw new Error('Select up to 1,000 output pages.');
    for (let i = 0; i < length; i++) result.push(start + i * Math.sign(end - start));
  }
  return result;
}

export function pagePreset(action, count) {
  if (count === 1) return action === 'even' ? '' : '1';
  if (action === 'all') return `1-${count}`;
  if (action === 'reverse') return `${count}-1`;
  const first = action === 'odd' ? 1 : 2;
  const numbers = [];
  for (let n = first; n <= count; n += 2) numbers.push(n);
  return numbers.join(', ');
}

export function outputFilename(value) {
  const stem = value.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_')
    .trim().replace(/(?:\.pdf)+$/i, '').replace(/[. ]+$/, '');
  if (!stem) throw new Error('Enter a name for the new PDF.');
  const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem);
  return `${reserved ? '_' : ''}${stem}.pdf`;
}

async function readDocument(file, PDFDocument) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (!header.includes('%PDF-')) throw new Error(`“${file.name}” is not a PDF.`);
  try {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    const pages = pdf.getPageCount();
    if (!pages) throw new Error();
    return { pdf, pages, name: file.name, size: file.size };
  } catch (error) {
    if (/encrypt/i.test(error.message)) {
      throw new Error(`“${file.name}” is encrypted. Choose a PDF without password protection.`);
    }
    throw new Error(`Cannot read “${file.name}”. Check that it opens and contains at least one page.`);
  }
}

export async function assemblePDF(PDFDocument, files, selection) {
  const output = await PDFDocument.create();
  for (const { pdf } of files) {
    const indices = selection ? selection.map(n => n - 1) : pdf.getPageIndices();
    const copied = await output.copyPages(pdf, indices);
    for (const page of copied) output.addPage(page);
  }
  return output.save();
}

export function mountPDFs(root, route, { toast, download }) {
  const merge = route === 'merge';
  const PDFDocument = globalThis.PDFLib?.PDFDocument;
  if (!PDFDocument) {
    root.innerHTML = '<p role="alert" class="notice error">The PDF tools could not load. Refresh the page to try again.</p>';
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const files = [];
  let busy = false;
  let customName = false;
  const defaultName = merge ? 'merged' : 'selected-pages';
  const pickerLabel = merge ? 'Choose PDF files' : 'Choose a PDF';
  root.innerHTML = `
    <form class="pdf-workspace">
      <fieldset class="card pdf-source">
        <div class="pdf-head">
          <h2>${merge ? 'Document order' : 'Source document'}</h2>
          <button class="btn secondary" type="button" data-pdf-clear hidden>Clear files</button>
        </div>
        <label class="pdf-drop">
          <input class="sr-only" type="file" accept=".pdf,application/pdf" aria-label="${pickerLabel}" ${merge ? 'multiple' : ''}>
          ${icon('upload')}
          <strong>${pickerLabel}</strong>
          <span>${merge ? 'Drop up to 20 files here' : 'Drop one file here'} · 40 MB total · 1,000 pages</span>
        </label>
        <ol class="pdf-sources" aria-label="Selected PDFs"></ol>
        <p class="pdf-error" role="alert"></p>
        ${merge ? '' : `
          <div class="pdf-select" hidden>
            <label class="field">
              <span>Pages to keep</span>
              <input name="pages" type="text" spellcheck="false" maxlength="6000"
                     autocomplete="off" aria-describedby="pdf-pages-help pdf-pages-error">
            </label>
            <p id="pdf-pages-help">Use commas and ranges, e.g. 1, 4-2. Pages appear in the order entered, including repeats.</p>
            <div class="pdf-presets">
              ${[['all', 'All pages'], ['odd', 'Odd pages'], ['even', 'Even pages'], ['reverse', 'Last to first']]
                .map(([key, caption]) => `<button type="button" class="btn secondary" data-preset="${key}">${caption}</button>`).join('')}
            </div>
            <p class="pdf-error" id="pdf-pages-error" aria-live="polite"></p>
            <div class="pdf-sequence" aria-label="Output page order"></div>
          </div>`}
      </fieldset>
      <fieldset class="card pdf-output">
        <h2>New PDF</h2>
        <div class="pdf-summary" aria-live="polite"></div>
        <label class="field">
          <span>File name</span>
          <input type="text" name="filename" value="${defaultName}.pdf" maxlength="96" required autocomplete="off">
        </label>
        <button type="submit" class="btn primary" disabled>${icon('download')} ${merge ? 'Merge and download' : 'Extract and download'}</button>
        <p class="pdf-message" role="status"></p>
        <p class="pdf-note">Use regular, unencrypted PDFs. Forms, bookmarks and digital signatures may be lost. Review the new file before sharing.</p>
      </fieldset>
    </form>`;

  const form = root.querySelector('form');
  const picker = form.querySelector('[type=file]');
  const drop = form.querySelector('.pdf-drop');
  const list = form.querySelector('.pdf-sources');
  const failure = form.querySelector('.pdf-error');
  const summary = form.querySelector('.pdf-summary');
  const output = form.querySelector('[type=submit]');
  const message = form.querySelector('.pdf-message');
  const filename = form.elements.filename;
  const range = form.elements.pages;
  const clear = form.querySelector('[data-pdf-clear]');

  function displaySummary() {
    const count = pageCount(files);
    message.textContent = '';
    output.disabled = true;
    if (merge) {
      summary.textContent = files.length < 2
        ? (files.length ? 'Add one more PDF to merge.' : 'Choose at least two PDFs.')
        : `${files.length} files · ${pagesLabel(count)} in order`;
      output.disabled = files.length < 2;
    } else {
      const selection = form.querySelector('.pdf-select');
      selection.hidden = !count;
      if (!count) {
        summary.textContent = 'Choose a PDF to select pages.';
        return;
      }
      const error = form.querySelector('#pdf-pages-error');
      const preview = form.querySelector('.pdf-sequence');
      form.querySelector('[data-preset="even"]').disabled = count < 2;
      try {
        const pages = parsePages(range.value, count);
        range.removeAttribute('aria-invalid');
        error.textContent = '';
        const head = pages.slice(0, 14).map(n => `<span>${n}</span>`).join('');
        preview.innerHTML = head + (pages.length > 14 ? `<small>+${pages.length - 14} more</small>` : '');
        summary.textContent = `${pagesLabel(pages.length)} selected · ${count} in source`;
        output.disabled = false;
      } catch (err) {
        range.setAttribute('aria-invalid', 'true');
        error.textContent = err.message;
        preview.textContent = '';
        summary.textContent = 'Check your page selection.';
      }
    }
  }

  function displaySources() {
    clear.hidden = files.length < 2;
    list.innerHTML = files.map((file, i) => {
      const label = escapeHTML(file.name);
      return `<li>
          <span class="pdf-position">${i + 1}</span>
          <div><strong dir="auto">${label}</strong><small>${pagesLabel(file.pages)} · ${formatSize(file.size)}</small></div>
          <div class="pdf-row-buttons">
            ${merge ? `
              <button type="button" data-step="-1" class="icon-btn" aria-label="Move ${label} up" ${i === 0 ? 'disabled' : ''}>${icon('arrow')}</button>
              <button type="button" data-step="1" class="icon-btn" aria-label="Move ${label} down" ${i === files.length - 1 ? 'disabled' : ''}>${icon('arrow')}</button>` : ''}
            <button type="button" data-step="0" class="icon-btn" aria-label="Remove ${label}">${icon('close')}</button>
          </div>
        </li>`;
    }).join('');
    drop.querySelector('strong').textContent = files.length
      ? (merge ? 'Add more PDFs' : 'Replace PDF') : pickerLabel;
    if (!merge) {
      range.value = files.length ? pagePreset('all', files[0].pages) : '';
      if (!customName) {
        const base = files[0]?.name.replace(/\.pdf$/i, '').slice(0, 72);
        filename.value = base ? `${base}-pages.pdf` : `${defaultName}.pdf`;
      }
    }
    displaySummary();
  }

  function setBusy(active, text = '') {
    busy = active;
    for (const group of form.querySelectorAll('fieldset')) group.disabled = active;
    form.setAttribute('aria-busy', String(active));
    message.textContent = text;
  }

  async function addFiles(incoming) {
    if (busy || !incoming.length) return;
    failure.textContent = '';
    setBusy(true, 'Reading PDF files…');
    try {
      const initial = merge ? files : [];
      if (initial.length + incoming.length > (merge ? MAX_FILES : 1)) {
        throw new Error(merge ? 'Select up to 20 PDFs in total.' : 'Select one PDF at a time.');
      }
      if (byteCount(initial) + byteCount(incoming) > MAX_BYTES) {
        throw new Error('Select PDFs totalling no more than 40 MB.');
      }
      const next = [...initial];
      for (const file of incoming) {
        if (signal.aborted) return;
        next.push(await readDocument(file, PDFDocument));
        if (pageCount(next) > MAX_PAGES) throw new Error('Choose up to 1,000 pages in total.');
      }
      if (signal.aborted) return;
      files.splice(0, files.length, ...next);
      displaySources();
    } catch (error) {
      failure.textContent = error.message;
    } finally {
      setBusy(false);
    }
  }

  picker.addEventListener('change', () => {
    const incoming = [...picker.files];
    picker.value = '';
    addFiles(incoming);
  });
  for (const eventName of ['dragover', 'drop']) {
    document.addEventListener(eventName, event => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      if (eventName === 'drop') {
        drop.classList.remove('is-over');
        if (form.contains(event.target)) addFiles([...event.dataTransfer.files]);
      }
    }, { signal });
  }
  drop.addEventListener('dragover', () => drop.classList.add('is-over'));
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  filename.addEventListener('input', () => { customName = true; message.textContent = ''; });
  range?.addEventListener('input', displaySummary);
  form.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || busy || button.disabled) return;
    if (button === clear) {
      files.length = 0;
      failure.textContent = '';
      displaySources();
      picker.focus();
    } else if (button.dataset.preset) {
      range.value = pagePreset(button.dataset.preset, files[0].pages);
      displaySummary();
      range.focus();
    } else if (button.hasAttribute('data-step')) {
      const row = button.closest('li');
      const index = [...list.children].indexOf(row);
      const step = Number(button.dataset.step);
      const item = files.splice(index, 1)[0];
      if (step) files.splice(index + step, 0, item);
      failure.textContent = '';
      displaySources();
      const target = list.children[Math.min(index + step, files.length - 1)];
      const same = target?.querySelector(`[data-step="${step}"]:enabled`);
      (same || target?.querySelector('button:enabled') || picker).focus();
      if (step) message.textContent = `Moved ${item.name} to position ${index + step + 1}.`;
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || output.disabled) return;
    failure.textContent = '';
    let name;
    try { name = outputFilename(filename.value); }
    catch (error) {
      failure.textContent = error.message;
      filename.focus();
      return;
    }
    setBusy(true, 'Creating your PDF…');
    try {
      const pages = merge ? null : parsePages(range.value, files[0].pages);
      const bytes = await assemblePDF(PDFDocument, [...files], pages);
      if (signal.aborted) return;
      download(bytes, name, 'application/pdf');
      setBusy(false, `${name} · ${formatSize(bytes.length)} prepared.`);
      toast('PDF ready.');
    } catch {
      setBusy(false);
      failure.textContent = 'Could not create this PDF. Check the input files or try fewer pages.';
    }
  });
  displaySources();
  return () => { controller.abort(); files.length = 0; };
}
