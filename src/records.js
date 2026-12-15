import { detectDelimiter, parseCSV, serializeCSV } from './core.js';

const LIST_LIMIT = 25000;
const MAX_INPUT = 1024 * 1024;
const MAX_LETTERS = 500;
const MAX_TEMPLATE = 20000;

// Pair occurrences in order. Keeping the left spelling makes the result easy
// to paste back into the original sheet without changing ID capitalization.
export function compareLists(a, b, { ignoreCase = false, trim = true, unique = true } = {}) {
  function tokenize(text) {
    if (text.length > MAX_INPUT) throw new Error('Limit each list to 1,048,576 characters.');
    const entries = [];
    const seen = new Set();
    let count = 0;
    for (const line of text.split(/\r\n|\r|\n/)) {
      if (!line.trim()) continue;
      if (++count > LIST_LIMIT) throw new Error('Use up to 25,000 entries per list.');
      const value = trim ? line.trim() : line;
      const key = ignoreCase ? value.toLowerCase() : value;
      if (!unique || !seen.has(key)) entries.push({ key, value });
      seen.add(key);
    }
    return { entries, count, duplicates: count - seen.size };
  }
  const left = tokenize(a);
  const right = tokenize(b);
  const available = new Map();
  for (const { key } of right.entries) available.set(key, (available.get(key) || 0) + 1);
  const common = [], onlyA = [], onlyB = [];
  const matched = new Map();
  for (const { key, value } of left.entries) {
    const remaining = available.get(key) || 0;
    if (remaining) {
      common.push(value);
      available.set(key, remaining - 1);
      matched.set(key, (matched.get(key) || 0) + 1);
    } else onlyA.push(value);
  }
  for (const { key, value } of right.entries) {
    const skip = matched.get(key) || 0;
    if (skip) matched.set(key, skip - 1);
    else onlyB.push(value);
  }
  return {
    common, onlyA, onlyB,
    counts: [left.count, right.count],
    duplicates: [left.duplicates, right.duplicates]
  };
}

export function parseRecipients(source, separator = 'auto') {
  if (new TextEncoder().encode(source).length > MAX_INPUT) throw new Error('Use a CSV up to 1 MiB.');
  const delimiter = separator === 'auto' ? detectDelimiter(source) : separator;
  const rows = parseCSV(source, delimiter);
  const headers = (rows.shift() || []).map(cell => cell.trim());
  if (!headers.length || headers.some(h => !h || /[{}\r\n]/.test(h) || h.length > 120)) {
    throw new Error('Use short, nonempty column names without braces or line breaks.');
  }
  if (new Set(headers).size !== headers.length) throw new Error('Give each column a unique name.');
  const recipients = [];
  rows.forEach((row, index) => {
    if (row.every(value => !value.trim())) return;
    if (row.length !== headers.length) {
      throw new Error(`Record ${index + 2} has ${row.length} fields. Expected ${headers.length}. Check the separator.`);
    }
    if (recipients.length >= MAX_LETTERS) throw new Error('Use up to 500 recipients at once.');
    recipients.push(row);
  });
  return { headers, recipients };
}

// Parse once. Never treat replacement data as another template or as HTML.
export function generateLetters(template, { headers, recipients }) {
  if (!recipients.length) throw new Error('Add at least one row after the column names.');
  if (!template.trim()) throw new Error('Write a letter template first.');
  if (template.length > MAX_TEMPLATE) throw new Error('Shorten the template to 20,000 characters.');
  const indices = new Map(headers.map((name, index) => [name, index]));
  const pieces = [];
  let cursor = 0;
  const literal = value => {
    if (value.includes('{{') || value.includes('}}')) {
      throw new Error('Check the double braces around your fields, for example {{Name}}.');
    }
    pieces.push(value);
  };
  for (const match of template.matchAll(/\{\{([^{}]*)\}\}/g)) {
    literal(template.slice(cursor, match.index));
    const name = match[1].trim();
    if (!indices.has(name)) throw new Error(`Unknown field “${name.slice(0, 120)}”. Use the column buttons to insert a field.`);
    pieces.push(indices.get(name));
    cursor = match.index + match[0].length;
  }
  literal(template.slice(cursor));
  if (pieces.length === 1) throw new Error('Insert a column field to personalize each letter.');
  let totalLength = 0;
  return recipients.map((row, index) => {
    let output = '';
    for (const token of pieces) {
      const content = typeof token === 'string' ? token : row[token];
      if (typeof token === 'number' && !content.trim()) {
        throw new Error(`Recipient ${index + 1} is missing “${headers[token]}”. Complete that cell or remove the field.`);
      }
      totalLength += content.length;
      if (totalLength > 8000000 || output.length + content.length > 100000) {
        throw new Error('Output too long. Shorten the template or use fewer recipients.');
      }
      output += content;
    }
    return output;
  });
}

const exampleA = 'INV-0041\nINV-0042\nINV-0043\nINV-0043\nINV-0044';
const exampleB = 'INV-0042\nINV-0043\nINV-0045';
const sourceExample = 'Name,Workshop,Date,Room\nAyu,Digital design,15 May,Studio A\nDimas,Data basics,17 May,Lab 3\nSari,Photography,19 May,Studio B';
const templateExample = 'Dear {{Name}},\n\nYour place in {{Workshop}} is confirmed. We look forward to seeing you on {{Date}} in {{Room}}.\n\nPlease bring a notebook and your confirmation letter.\n\nBest wishes,\nThe workshop team';

function button(id, text, primary = false) {
  return `<button id="rec-${id}" class="btn ${primary ? 'primary' : 'secondary'}" type="button">${text}</button>`;
}
function saveText(download, name, text) {
  download(text, name + '.txt', 'text/plain;charset=utf-8');
}
async function copyText(textarea, toast) {
  try {
    await navigator.clipboard.writeText(textarea.value);
    toast('Copied to clipboard.');
  } catch {
    textarea.focus();
    textarea.select();
    toast('Use your device’s Copy command on the selected text.', 'error');
  }
}

const categories = { onlyA: 'Only in A', common: 'In both', onlyB: 'Only in B' };
function mountComparison(root, { toast, download }) {
  root.innerHTML = `
    <section class="card rec-panel">
      <div class="rec-bar">
        <h2>Paste one entry per line</h2>
        <div class="rec-actions">${button('example', 'Try example')}${button('clear', 'Clear')}</div>
      </div>
      <div class="rec-pair">
        ${['A','B'].map((label, index) => `
          <div>
            <div class="rec-bar">
              <label for="rec-${label}" class="rec-label">List ${label}</label>
              <small id="rec-count-${index}"></small>
            </div>
            <textarea id="rec-${label}" rows="7" spellcheck="false"
              placeholder="${label === 'A' ? 'INV-0041&#10;INV-0042&#10;INV-0043' : 'INV-0042&#10;INV-0043&#10;INV-0045'}"></textarea>
          </div>`).join('')}
      </div>
      <div class="rec-options">
        <label><input type="checkbox" id="rec-trim" checked>Trim spaces at both ends</label>
        <label><input type="checkbox" id="rec-case">Ignore case</label>
        <label><input type="checkbox" id="rec-unique" checked>Remove duplicates</label>
      </div>
      <p class="rec-help" id="rec-method"></p>
      <p class="rec-error" role="alert" hidden></p>
    </section>
    <section class="card rec-panel">
      <div class="rec-bar">
        <h2>Results</h2>
        ${button('report','Download report CSV')}
      </div>
      <div class="rec-switch" role="group" aria-label="Result group">
        ${Object.entries(categories).map(([key,label]) =>
          `<button type="button" id="rec-${key}" aria-pressed="false"><span>${label}</span><strong>0</strong></button>`
        ).join('')}
      </div>
      <p class="sr-only" role="status" id="rec-summary"></p>
      <textarea id="rec-output" readonly rows="6" spellcheck="false"></textarea>
      <div class="rec-actions">${button('copy','Copy list',true)}${button('text','Download TXT')}</div>
    </section>`;

  const get = id => root.querySelector('#rec-' + id);
  const error = root.querySelector('.rec-error');
  let result, selected = 'onlyA';

  function display() {
    for (const key of Object.keys(categories)) {
      const toggle = get(key);
      toggle.setAttribute('aria-pressed', String(key === selected));
      toggle.querySelector('strong').textContent = result[key].length.toLocaleString('en');
    }
    get('summary').textContent = Object.entries(categories)
      .map(([key,label]) => `${label} ${result[key].length}`).join(', ');
    const output = get('output');
    output.setAttribute('aria-label', categories[selected]);
    output.value = result[selected].join('\n');
    const hasEntries = result.counts.some(Boolean);
    output.placeholder = hasEntries ? `No entries in “${categories[selected]}”.` : 'Add a list above to see the results.';
    get('copy').disabled = get('text').disabled = !output.value;
    get('report').disabled = !hasEntries;
    result.counts.forEach((count, index) => {
      get('count-' + index).textContent = `${count.toLocaleString('en')} total · ${result.duplicates[index].toLocaleString('en')} repeated`;
    });
  }
  function update() {
    const unique = get('unique').checked;
    get('method').textContent = 'Blank lines are skipped. Matches use the spelling from A. ' +
      (unique ? 'Each value counts once.' : 'Each entry matches one occurrence in the other list.');
    try {
      result = compareLists(get('A').value, get('B').value, {
        ignoreCase: get('case').checked, trim: get('trim').checked, unique
      });
      error.hidden = true;
    } catch (err) {
      result = compareLists('', '');
      error.textContent = err.message;
      error.hidden = false;
    }
    display();
  }
  for (const key of Object.keys(categories)) {
    get(key).onclick = () => { selected = key; display(); };
  }
  for (const id of ['A','B','case','unique','trim']) get(id).oninput = update;
  get('example').onclick = () => {
    get('A').value = exampleA;
    get('B').value = exampleB;
    update();
  };
  get('clear').onclick = () => {
    get('A').value = get('B').value = '';
    update();
    get('A').focus();
  };
  get('copy').onclick = () => copyText(get('output'), toast);
  get('text').onclick = () => saveText(download, categories[selected].toLowerCase().replaceAll(' ', '-'), get('output').value);
  get('report').onclick = () => {
    const rows = [['Group', 'Entry']];
    for (const [key,label] of Object.entries(categories)) {
      for (const entry of result[key]) rows.push([label, entry]);
    }
    download(serializeCSV(rows), 'list-comparison.csv', 'text/csv;charset=utf-8');
  };
  update();
}

function mountBatch(root, { toast, download }) {
  root.innerHTML = `
    <div class="rec-bar rec-intro">
      <p>Use a spreadsheet header for each field, such as <code>{{Name}}</code>.</p>
      <div class="rec-actions">${button('example','Try example')}${button('clear','Clear')}</div>
    </div>
    <div class="rec-pair">
      <section class="card rec-panel">
        <div class="rec-bar">
          <h2><label for="rec-data">Recipient data</label></h2>
          ${button('upload','Import CSV')}
          <input type="file" id="rec-file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" hidden>
        </div>
        <textarea id="rec-data" rows="8" spellcheck="false" placeholder="Name,Room&#10;Ayu,Studio A&#10;Dimas,Lab 3"></textarea>
        <div class="rec-bar">
          <label for="rec-separator" class="rec-label">Separator</label>
          <select id="rec-separator">
            <option value="auto">Auto detect</option>
            <option value=",">Comma</option>
            <option value=";">Semicolon</option>
            <option value="tab">Tab</option>
            <option value="|">Pipe</option>
          </select>
        </div>
        <p class="rec-help" id="rec-info">UTF-8 CSV or pasted table · 1 MiB · 500 recipients</p>
      </section>
      <section class="card rec-panel">
        <h2><label for="rec-template">Letter template</label></h2>
        <textarea id="rec-template" rows="8" placeholder="Dear {{Name}},&#10;&#10;Your workshop is in {{Room}}."></textarea>
        <p class="rec-help">Select a column to insert it at the cursor.</p>
        <div class="rec-chips" id="rec-fields"></div>
      </section>
    </div>
    <section class="card rec-panel">
      <div class="rec-bar">
        <h2>Letter preview</h2>
        <div class="rec-actions">
          ${button('previous','Previous')}
          <span id="rec-progress" role="status"></span>
          ${button('next','Next')}
        </div>
      </div>
      <p class="rec-error" role="alert" hidden></p>
      <textarea id="rec-preview" aria-label="Current letter" readonly rows="9" placeholder="Add recipient data and a template, or try the example."></textarea>
      <div class="rec-actions">
        ${button('print','Print all / PDF',true)}
        ${button('text','Download all TXT')}
        ${button('copy','Copy this letter')}
      </div>
    </section>`;
  const get = id => root.querySelector('#rec-' + id);
  const source = get('data');
  const template = get('template');
  const error = root.querySelector('.rec-error');
  const info = get('info');
  const idle = info.textContent;
  let letters = [], page = 0, parsed, readVersion = 0, timer;
  let printView;
  const cleanupPrint = () => {
    printView?.remove();
    printView = undefined;
  };

  function display() {
    page = Math.max(0, Math.min(page, letters.length - 1));
    get('progress').textContent = letters.length ? `${page + 1} of ${letters.length}` : '0 of 0';
    get('previous').disabled = page === 0;
    get('next').disabled = page + 1 >= letters.length;
    get('preview').value = letters[page] ?? '';
    get('preview').scrollTop = 0;
    for (const id of ['print', 'copy', 'text']) get(id).disabled = !letters.length;
  }
  function rebuild() {
    letters = [];
    if (!parsed) return display();
    error.hidden = true;
    try {
      if (template.value.trim() && parsed.recipients.length) {
        letters = generateLetters(template.value, parsed);
      }
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    }
    display();
  }
  function refresh() {
    clearTimeout(timer);
    page = 0;
    parsed = null;
    get('fields').replaceChildren();
    info.textContent = idle;
    error.hidden = true;
    try {
      if (source.value.trim()) {
        const separator = get('separator').value;
        parsed = parseRecipients(source.value, separator === 'tab' ? '\t' : separator);
        info.textContent = parsed.recipients.length
          ? `${parsed.recipients.length} recipient(s) · ${parsed.headers.length} column(s)`
          : 'Add at least one row below the column names.';
        for (const name of parsed.headers) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.textContent = '{{' + name + '}}';
          chip.onclick = () => {
            template.setRangeText(chip.textContent, template.selectionStart, template.selectionEnd, 'end');
            template.focus();
            rebuild();
          };
          get('fields').append(chip);
        }
      }
    } catch (err) {
      error.hidden = false;
      error.textContent = err.message;
    }
    rebuild();
  }
  source.oninput = () => {
    readVersion++;
    parsed = null;
    letters = [];
    display();
    clearTimeout(timer);
    timer = setTimeout(refresh, 140);
  };
  get('separator').onchange = refresh;
  template.oninput = rebuild;
  get('previous').onclick = () => { page--; display(); };
  get('next').onclick = () => { page++; display(); };
  get('example').onclick = () => {
    readVersion++;
    source.value = sourceExample;
    template.value = templateExample;
    get('separator').value = 'auto';
    refresh();
  };
  get('clear').onclick = () => {
    readVersion++;
    source.value = template.value = '';
    get('separator').value = 'auto';
    refresh();
    source.focus();
  };
  get('upload').onclick = () => get('file').click();
  get('file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const version = ++readVersion;
    try {
      if (file.size > MAX_INPUT) throw new Error('Use a CSV up to 1 MiB.');
      const bytes = await file.arrayBuffer();
      if (version !== readVersion) return;
      const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (content.includes('\0')) throw new Error('Save the table as UTF-8 CSV first.');
      source.value = content;
      get('separator').value = 'auto';
      refresh();
    } catch (err) {
      if (version === readVersion) toast(err instanceof TypeError ? 'Save the table as UTF-8 CSV first.' : err.message, 'error');
    }
  };
  get('text').onclick = () => saveText(download, 'letters', letters.join('\n\n────────────────────\n\n'));
  get('copy').onclick = () => copyText(get('preview'), toast);
  get('print').onclick = () => {
    cleanupPrint();
    printView = document.createElement('div');
    printView.className = 'rec-print';
    for (const letter of letters) {
      const page = document.createElement('div');
      page.textContent = letter;
      printView.append(page);
    }
    document.body.append(printView);
    window.print();
  };
  window.addEventListener('afterprint', cleanupPrint);
  refresh();
  return () => {
    readVersion++;
    clearTimeout(timer);
    window.removeEventListener('afterprint', cleanupPrint);
    cleanupPrint();
  };
}

export function mountRecords(root, route, helpers) {
  root.classList.add('rec-tools');
  const cleanup = route === 'batch' ? mountBatch(root, helpers) : mountComparison(root, helpers);
  return () => {
    cleanup?.();
    root.classList.remove('rec-tools');
  };
}
