import { icon } from './views.js';
import { escapeHTML as e, dateLabel, isOverdue } from './core.js';
import { mountArt } from './art.js';

export const groups = ['Files & images', 'Data & text', 'Accessibility', 'Work'];
// Keep the original route keys stable for bookmarks and saved records.
export const tools = [
  ['compress', 'Image compressor', 0, 'mint', 'Shrink a photo to fit a form’s KB limit.', 'ukuran kompres mengecilkan memperkecil kecilkan foto gambar ubah ukuran berkas jpg jpeg png webp resize kb'],
  ['merge', 'Merge PDFs', 0, 'coral', 'Combine documents in the order you choose.', 'menggabungkan gabung menyatukan satukan beberapa dokumen berkas pdf jadi satu'],
  ['redact', 'Image redaction', 0, 'iris', 'Cover private details before sharing a screenshot.', 'menyensor sensor menutup tutup menyamarkan samarkan sembunyikan data pribadi foto gambar ktp blur privasi screenshot'],
  ['extract', 'Extract PDF pages', 0, 'aqua', 'Keep selected pages or change their order.', 'memotong potong memisahkan pisah split urut hapus mengambil ambil halaman dari pdf dokumen'],
  ['compare', 'Compare lists', 1, 'honey', 'Find missing entries and matches across two lists.', 'beda bandingkan cocokkan nama data yang hilang duplikat nomor daftar selisih excel'],
  ['batch', 'Batch letters', 1, 'sky', 'Turn a CSV and a template into personalized letters.', 'mail merge membuat buat banyak surat undangan cetak massal otomatis nama berbeda'],
  ['csv', 'CSV cleaner', 1, 'mint', 'Trim spaces and remove empty or duplicate rows.', 'cleansheet bersihkan data excel hapus duplikat spasi baris kosong tabel spreadsheet'],
  ['reader', 'Focus reader', 2, 'iris', 'Enlarge text, adjust spacing or listen with a local voice.', 'membaca bacakan suara teks besar dengar tulisan disleksia text to speech tts txt'],
  ['captions', 'Subtitle converter', 2, 'coral', 'Sync captions or export them as a transcript.', 'srt vtt webvtt teks video transkrip subtitle geser waktu konversi'],
  ['tasks', 'Task board', 3, 'sky', 'Set deadlines and move tasks from to-do to done.', 'taskflow tugas kerja rencana tenggat jadwal to do kanban pekerjaan'],
  ['handovers', 'Shift handover', 3, 'aqua', 'Record shift updates, issues and next steps.', 'shiftnote serah terima pergantian shift kerja laporan produksi'],
  ['invoices', 'Invoice builder', 3, 'honey', 'Prepare itemized invoices and print them to PDF.', 'billcraft faktur nota tagihan kuitansi harga cetak pajak rupiah invoice']
].map(([key,label,group,color,description,aliases]) => ({key,label,group,color,description,aliases}));
export const routes = [{key:'home',label:'Overview'}, ...tools];

export function filterTools(text, group, favorites = []) {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter(word => word && !/^(cara|bagaimana|untuk|saya|mau|ingin|how|to|my|a|an|the)$/.test(word))
    .map(word => /^\d+kb$/.test(word) ? 'kb' : word)
    .filter(word => !/^\d+$/.test(word));
  return tools.filter(tool => {
    if (group === 'favorites' && !favorites.includes(tool.key)) return false;
    if (typeof group === 'number' && group !== tool.group) return false;
    const terms = [tool.label,tool.aliases,tool.description,groups[tool.group]].join(' ').toLowerCase();
    return words.every(word => terms.includes(word));
  });
}

const prefKey = 'athena:preferences:v2';
export function preferences(storage) {
  const defaults = { favorites:[], theme:'matrix', layout:'grid' };
  try {
    const stored = JSON.parse(storage.getItem(prefKey));
    if (!stored) return defaults;
    const favorites = tools.filter(t=>Array.isArray(stored.favorites) && stored.favorites.includes(t.key)).map(t=>t.key);
    return { favorites, theme:stored.theme === 'light' ? 'light' : 'matrix', layout:stored.layout === 'list' ? 'list' : 'grid' };
  } catch { return defaults; }
}

export function navView(route) {
  const link = ({key,label}) => `<a class="nav-link ${route===key?'active':''}" ${route===key?'aria-current="page"':''}
    href="#${key}">${icon(key)}<span>${label}</span></a>`;
  return link(routes[0]) + groups.map((name, group) => `
    <div class="nav-caption">${name}</div>
    ${tools.filter(tool=>tool.group===group).map(link).join('')}`).join('');
}

function summary(state) {
  const open = state.tasks.filter(t=>t.status!=='done');
  const pending = state.handovers.filter(h=>!h.acknowledged).length;
  const upcoming = open.filter(t=>t.due).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,4);
  if (!state.tasks.length && !state.handovers.length && !state.invoices.length) return '';
  return `<section aria-label="Workspace statistics" class="bench-stats">
    <a href="#tasks">${icon('tasks')} <strong>${open.length}</strong> Open tasks</a>
    <a href="#handovers">${icon('handovers')} <strong>${pending}</strong> Pending handovers</a>
    <a href="#invoices">${icon('invoices')} <strong>${state.invoices.length}</strong> Saved invoices</a>
  </section>` + (upcoming.length ? `<section class="card upcoming">
    <div class="card-heading"><h2>Upcoming deadlines</h2><a href="#tasks" class="text-link">View board ${icon('chevron')}</a></div>
    ${upcoming.map(t=>`<button class="upcoming-row" data-action="edit-task" data-id="${e(t.id)}">
       ${icon('clock')}<strong>${e(t.title)}</strong>
       <span class="${isOverdue(t)?'danger-text':'muted'}">${e(dateLabel(t.due))}</span></button>`).join('')}
    </section>` : '');
}

export function homeView(state) {
  return `<section class="bench-hero">
    <canvas aria-hidden="true" id="rain"></canvas>
    <div class="intro">
      <h1>Athena <span>Workbench</span><i aria-hidden="true"></i></h1>
      <p>12 free tools for everyday work. Your files stay on this device.</p>
      <label class="tool-search">${icon('search')}
        <input type="search" autocomplete="off" maxlength="120" id="tool-search"
          placeholder="Search tools or describe a task…" aria-label="Search tools">
        <kbd>Ctrl K</kbd>
      </label>
    </div>
    <button type="button" id="toggle-rain" class="icon-btn" aria-label="Pause code rain"></button>
  </section>
  <div class="bench-filter">
    <div class="group-picker" role="group" aria-label="Tool categories">
      <button type="button" data-group="all">All tools</button>
      <button type="button" data-group="favorites">${icon('star')} Favorites</button>
      ${groups.map((g,i)=>`<button type="button" data-group="${i}">${g}</button>`).join('')}
    </div>
    <div class="layout-switch" role="group" aria-label="Tool layout">
      <button class="icon-btn" data-layout="grid" aria-label="Grid view" title="Grid view">${icon('home')}</button>
      <button class="icon-btn" data-layout="list" aria-label="List view" title="List view">${icon('list')}</button>
    </div>
  </div>
  <div class="sr-only" id="result-count" aria-live="polite"></div>
  <section class="bench-tools" id="catalog" aria-label="Tools"></section>
  ${summary(state)}`;
}

function card(tool, starred) {
  return `<article class="bench-card">
    <a href="#${tool.key}" aria-labelledby="name-${tool.key}" aria-describedby="desc-${tool.key}">
      <span class="tile-symbol ${tool.color}">${icon(tool.key)}</span>
      <h2 id="name-${tool.key}">${tool.label}</h2>
      <p id="desc-${tool.key}">${tool.description}</p>
      ${icon('launch','launch')}
    </a>
    <button type="button" data-fav="${tool.key}" aria-pressed="${starred}" class="icon-btn fav"
      aria-label="Favorite ${tool.label}" title="${starred?'Remove from favorites':'Add to favorites'}">${icon('star')}</button>
  </article>`;
}

const $ = selector => document.querySelector(selector);
const matching = (input, group, prefs) => filterTools(input.value, group, prefs.favorites);
export function initWorkbench({showModal, toast}) {
  let prefs;
  try { prefs = preferences(localStorage); } catch { prefs = preferences(null); }
  let group = 'all';
  const sidebar = $('#sidebar');
  const open = $('#toggle-nav');
  const phone = matchMedia('(max-width: 880px)');
  function save() {
    try { localStorage.setItem(prefKey,JSON.stringify(prefs)); }
    catch { toast('Your browser could not save these preferences.', 'error'); }
  }
  function navVisibility(visible) {
    const expanded = visible && phone.matches;
    document.body.classList.toggle('nav-open',expanded);
    $('#backdrop').hidden = !expanded;
    $('.workspace').inert = expanded;
    sidebar.inert = !expanded && phone.matches;
    open.setAttribute('aria-expanded',String(expanded));
    if (expanded) $('#close-nav').focus();
    else if (phone.matches && sidebar.contains(document.activeElement)) open.focus();
  }
  function theme() {
    const dark = prefs.theme === 'matrix';
    document.documentElement.dataset.theme = prefs.theme;
    $('meta[name="theme-color"]').content = dark ? '#0b1111' : '#f5f8f7';
    const toggle = $('#theme-toggle');
    toggle.title = dark ? 'Switch to light theme' : 'Switch to Matrix theme';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.innerHTML = icon(dark ? 'sun' : 'moon');
  }
  function filter() {
    const list = $('#catalog');
    if (!list) return;
    const matches = matching($('#tool-search'),group,prefs);
    list.dataset.layout = prefs.layout;
    $('#result-count').textContent = matches.length + (matches.length===1?' tool':' tools');
    list.innerHTML = matches.map(t=>card(t,prefs.favorites.includes(t.key))).join('') ||
      `<div class="bench-empty card">${group==='favorites' && !prefs.favorites.length
        ? 'Star a tool to add it to Favorites.' : 'No matches in this selection.'}
        <button type="button" class="btn secondary" id="reset-search">Show all tools</button></div>`;
    for (const btn of document.querySelectorAll('[data-group]')) btn.setAttribute('aria-pressed',String(btn.dataset.group===String(group)));
    for (const btn of document.querySelectorAll('button[data-layout]')) btn.setAttribute('aria-pressed',String(btn.dataset.layout===prefs.layout));
  }
  function home() {
    const input = $('#tool-search');
    input.addEventListener('input',filter);
    input.addEventListener('keydown',event=>{
      if (event.key==='Enter') $('#catalog a')?.click();
    });
    filter();
    return mountArt($('#rain'),$('#toggle-rain'),icon);
  }
  function find() {
    if ($('#modal').open) return;
    if ($('#tool-search')) {
      group = 'all';
      filter();
      $('#tool-search').select();
      $('#tool-search').focus();
      return;
    }
    showModal('Find a tool',`<div class="finder">
      <input type="search" id="quick-search" autocomplete="off" placeholder="Search tools…" aria-label="Search tools">
      <div class="quick-results"></div></div>`);
    const box = $('#quick-search'), results = $('.quick-results');
    const update = () => {
      results.innerHTML = matching(box,'all',prefs).map(t=>`
        <a class="nav-link" href="#${t.key}">${icon(t.key)} ${t.label}<small>${groups[t.group]}</small></a>
      `).join('') || '<p>No matching tools.</p>';
    };
    box.oninput = update;
    box.onkeydown = event => { if (event.key==='Enter') results.querySelector('a')?.click(); };
    update();
    box.focus();
  }

  theme();
  open.innerHTML = icon('menu');
  $('#close-nav').innerHTML = icon('close');
  $('#guide-btn').innerHTML = icon('guide');
  $('#find-tool').innerHTML = icon('search');
  $('#crumb-separator').innerHTML = icon('chevron');
  $('#theme-toggle').onclick = () => { prefs.theme = prefs.theme==='light'?'matrix':'light'; theme(); save(); };
  $('#guide-btn').onclick = () => showModal('Panduan Bahasa Indonesia',guide());
  $('#find-tool').onclick = find;
  open.onclick = () => navVisibility(true);
  $('#backdrop').onclick = $('#close-nav').onclick = () => { navVisibility(false); open.focus(); };
  phone.addEventListener('change',()=>navVisibility(false));
  navVisibility(false);
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape' && document.body.classList.contains('nav-open')) {
      navVisibility(false);
      open.focus();
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==='k') {
      event.preventDefault();
      navVisibility(false);
      find();
    }
  });
  document.addEventListener('click',event=>{
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.dataset.action==='settings') navVisibility(false);
    if (btn.dataset.group) {
      group = ['favorites','all'].includes(btn.dataset.group) ? btn.dataset.group : Number(btn.dataset.group);
      filter();
    } else if (btn.dataset.layout) {
      prefs.layout = btn.dataset.layout;
      save();
      filter();
    } else if (btn.dataset.fav) {
      const key = btn.dataset.fav;
      prefs.favorites = prefs.favorites.includes(key)
        ? prefs.favorites.filter(id=>id!==key) : [...prefs.favorites,key];
      save();
      filter();
      ($('[data-fav="'+key+'"]') || $('[data-group="favorites"]')).focus({preventScroll:true});
    } else if (btn.id==='reset-search') {
      group = 'all';
      $('#tool-search').value = '';
      filter();
      $('#tool-search').focus();
    }
  });
  return {home, closeNav:()=>navVisibility(false)};
}

function guide() {
  const examples = [
    'Perkecil foto sesuai batas ukuran formulir, misalnya 200 KB.',
    'Gabungkan beberapa PDF menjadi satu berkas.',
    'Tutup data pribadi pada gambar dengan blok hitam lalu unduh salinannya.',
    'Ambil halaman tertentu dari PDF, misalnya 1, 3-5, 2.',
    'Temukan data yang sama atau berbeda pada dua daftar.',
    'Buat surat untuk banyak penerima dari satu templat dan tabel CSV.',
    'Hapus spasi berlebih, baris kosong dan data ganda dari CSV.',
    'Perbesar teks dan dengarkan bacaan dengan suara lokal jika tersedia.',
    'Geser waktu subtitle atau simpan teksnya sebagai transkrip.',
    'Atur prioritas, status, dan tenggat pekerjaan.',
    'Catat serah terima pekerjaan antarshift.',
    'Buat tagihan dan gunakan Print / PDF untuk menyimpannya.'
  ];
  return `<div lang="id" class="guide-content">
    <p>Cari alat dengan kata kunci seperti <b>kompres foto</b> atau <b>gabung PDF</b>. Klik bintang untuk menyimpan alat favorit.</p>
    ${tools.map((tool,i)=>`<a href="#${tool.key}"><strong>${tool.label}</strong> ${examples[i]}</a>`).join('')}
    <p>Unduh hasil sebelum berpindah alat. Hanya tugas, catatan serah terima, dan tagihan yang disimpan di browser. Cadangkan lewat <b>Data &amp; settings → Export</b>.</p>
    <p>Pilih <b>Save for offline</b> saat terhubung ke internet. Setelah muncul <b>Available offline</b>, buka alamat yang sama di browser ini saat tidak ada koneksi.</p>
  </div>`;
}
