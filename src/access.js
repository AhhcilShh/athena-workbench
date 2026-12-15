// Reader and subtitle inputs live only for the lifetime of the mounted view.
const LIMIT = 1024 * 1024;
const SUBTITLE_SAMPLE = [
  '1', '00:00:01,250 --> 00:00:03,000', 'Welcome to the workshop.', '',
  '2', '00:00:03,500 --> 00:00:05,200', 'Let’s get started.'
].join('\n');

function normalize(text) {
  if (typeof text !== 'string' || text.length > LIMIT || new TextEncoder().encode(text).length > LIMIT) {
    throw new Error('Please use 1 MB of text or less.');
  }
  if (text.includes('\0')) throw new Error('Use a UTF-8 plain text file.');
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
}

function timeValue(stamp) {
  const part = /^(?:(\d{2,6}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(stamp);
  if (!part) throw new Error('Invalid timestamp “' + stamp.slice(0, 32) + '”. Use HH:MM:SS,mmm or MM:SS.mmm.');
  return (Number(part[1] || 0) * 3600 + Number(part[2]) * 60 + Number(part[3])) * 1000 + Number(part[4]);
}

function timeLabel(ms, format) {
  const pad = n => String(n).padStart(2, '0');
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return [h, m, s].map(pad).join(':') + (format === 'srt' ? ',' : '.') + String(ms % 1000).padStart(3, '0');
}

// Keep literal comparisons such as "2 < 3" intact. Only remove known cue markup.
function cueText(text) {
  const entities = {lt:'<', gt:'>', amp:'&', nbsp:' ', quot:'"', '#39':"'", lrm:'\u200E', rlm:'\u200F'};
  return text.replace(/<\/?(?:b|i|u|s|v|c|lang|ruby|rt|font)(?:[. \t][^<>\n]*)?>/gi, '')
    .replace(/<(?:\d+:)?\d{2}:\d{2}\.\d{3}>/g, '')
    .replace(/&(lt|gt|amp|nbsp|quot|#39|lrm|rlm);/g, (_, entity) => entities[entity])
    .split('\n').map(line => line.trim()).filter(Boolean).join('\n');
}

export function parseCaptions(input) {
  const source = normalize(input);
  const blocks = source.split(/\n(?:[ \t]*\n)+/);
  const vtt = /^WEBVTT(?:[ \t\n]|$)/.test(source);
  if (vtt) {
    const header = blocks.shift();
    if (header.includes('-->')) throw new Error('Insert a blank line after the WEBVTT header.');
  }
  const cues = [];
  for (const block of blocks) {
    if (!block.trim() || (vtt && /^(?:NOTE|STYLE|REGION)(?:[ \t\n]|$)/.test(block))) continue;
    const lines = block.split('\n');
    if (!lines[0].includes('-->')) {
      if (!vtt && !/^\d+$/.test(lines[0].trim())) throw new Error('Expected a cue number or timestamp at cue ' + (cues.length + 1) + '.');
      lines.shift();
    }
    const match = /^(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/.exec(lines.shift()?.trim() || '');
    const position = cues.length + 1;
    if (!match) throw new Error('Check the start and end times at cue ' + position + '.');
    const start = timeValue(match[1]);
    const end = timeValue(match[2]);
    if (end <= start) throw new Error('Cue ' + position + ' needs an end time after its start.');
    if (lines.some(line => line.includes('-->'))) throw new Error('Separate each cue with a blank line. Check cue ' + position + '.');
    const text = cueText(lines.join('\n'));
    if (!text) throw new Error('Cue ' + position + ' needs caption text.');
    cues.push({start, end, text});
    if (cues.length > 15000) throw new Error('Use up to 15,000 cues at a time.');
  }
  if (!cues.length) throw new Error('Paste SRT or WebVTT captions to begin.');
  return cues;
}

export function convertCaptions(cues, format, seconds = 0) {
  if (format === 'txt') return cues.map(cue => cue.text.replaceAll('\n', ' ')).join('\n') + '\n';
  if (!['srt', 'vtt'].includes(format)) throw new Error('Choose a subtitle format.');
  if (!Number.isFinite(seconds) || Math.abs(seconds) > 86400 || Math.abs(seconds * 1000 - Math.round(seconds * 1000)) > 1e-7) {
    throw new Error('Use a shift within 24 hours, with up to three decimal places.');
  }
  const shift = Math.round(seconds * 1000);
  const body = cues.map(({start, end, text}, i) => {
    if (start + shift < 0) throw new Error('Cue ' + (i + 1) + ' would start before zero. Reduce the negative shift.');
    const timing = timeLabel(start + shift, format) + ' --> ' + timeLabel(end + shift, format);
    const content = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return (format === 'srt' ? (i + 1) + '\n' : '') + timing + '\n' + content;
  });
  return (format === 'vtt' ? 'WEBVTT\n\n' : '') + body.join('\n\n') + '\n';
}

// Keep utterances short without splitting a surrogate pair.
export function speechChunks(text) {
  const chunks = [];
  const words = normalize(text).split(/\s+/);
  let part = '';
  for (const word of words) {
    if (part && part.length + word.length > 179) {
      chunks.push(part);
      part = '';
    }
    if (word.length > 180) {
      const chars = Array.from(word);
      for (let i = 0; i < chars.length; i += 90) chunks.push(chars.slice(i, i + 90).join(''));
    } else {
      part = part ? part + ' ' + word : word;
    }
  }
  if (part) chunks.push(part);
  return chunks;
}

export function localVoices(voices) {
  const rank = lang => /^id\b/i.test(lang) ? 0 : /^en\b/i.test(lang) ? 1 : 2;
  return voices.filter(v => v.localService === true)
    .sort((a, b) => rank(a.lang) - rank(b.lang) || a.name.localeCompare(b.name));
}

function sourcePanel(reader) {
  return `<section class="card acc-source">
    <div class="acc-toolbar">
      <button class="btn secondary acc-open" type="button">Choose file</button>
      <input class="acc-file" type="file" accept="${reader ? '.txt' : '.srt,.vtt,.txt'}" hidden>
      <button type="button" class="acc-link acc-sample">Try example</button>
    </div>
    <label class="field">
      <span>${reader ? 'Text to read' : 'Subtitle source'}</span>
      <textarea class="acc-input" rows="${reader ? 9 : 13}" spellcheck="false" placeholder="${reader ? 'Paste an article, notes or a long message…' : '1&#10;00:00:01,000 --> 00:00:02,500&#10;First caption'}"></textarea>
    </label>
    <div class="acc-toolbar">
      <small>${reader ? 'TXT' : 'SRT or WebVTT'} · UTF-8 · Up to 1 MB</small>
      <button type="button" class="acc-link acc-clear">Clear</button>
    </div>
    <p class="acc-error" role="alert" hidden></p>
    ${reader ? '<button type="button" class="btn primary acc-start">Open reader</button>' : ''}
  </section>`;
}

function mountSource(panel, reader, update) {
  const input = panel.querySelector('.acc-input');
  const picker = panel.querySelector('.acc-file');
  const error = panel.querySelector('.acc-error');
  let revision = 0;
  function warn(message = '') {
    error.hidden = !message;
    error.textContent = message;
  }
  function refresh() {
    revision++;
    warn();
    update();
  }
  input.oninput = refresh;
  panel.querySelector('.acc-open').onclick = () => picker.click();
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    const current = ++revision;
    picker.value = '';
    try {
      if (file.size > LIMIT) throw new Error('Please choose a file of 1 MB or less.');
      const bytes = await file.arrayBuffer();
      if (current !== revision || !panel.isConnected) return;
      input.value = normalize(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
      refresh();
    } catch (err) {
      if (current === revision) warn(err instanceof TypeError ? 'Use a UTF-8 plain text file.' : err.message);
    }
  };
  panel.querySelector('.acc-clear').onclick = () => {
    input.value = '';
    refresh();
    input.focus();
  };
  panel.querySelector('.acc-sample').onclick = () => {
    input.value = reader
      ? 'Membaca dengan tenang\n\nMulailah dengan satu paragraf. Pilih ukuran huruf dan jarak baris yang terasa nyaman.\n\nJika tersedia, pilih suara bahasa Indonesia untuk mendengarkan teks ini.'
      : SUBTITLE_SAMPLE;
    refresh();
  };
  return {input, warn};
}

function mountCaptions(root, {download}) {
  root.innerHTML = `<div class="acc-shell acc-captions">
    ${sourcePanel(false)}
    <section class="card acc-output">
      <div class="acc-options">
        <label class="field"><span>Export format</span>
          <select class="acc-format">
            <option value="srt">SubRip (.srt)</option>
            <option value="vtt">WebVTT (.vtt)</option>
            <option value="txt">Transcript (.txt)</option>
          </select>
        </label>
        <label class="field"><span>Shift in seconds</span>
          <input class="acc-offset" type="number" value="0" min="-86400" max="86400" step="0.001">
        </label>
      </div>
      <p class="acc-help">Use −1.5 to start earlier or 1.5 to start later. Export keeps cue text and timing, omitting styles, positions and speaker tags.</p>
      <div class="acc-toolbar"><h2>Preview</h2><small class="acc-count" role="status"></small></div>
      <pre class="acc-preview" tabindex="0" aria-label="Output preview"></pre>
      <button type="button" class="btn primary acc-download" disabled>Download SRT</button>
    </section>
  </div>`;
  const find = name => root.querySelector('.acc-' + name);
  const format = find('format'), offset = find('offset'), button = find('download');
  const preview = find('preview'), count = find('count');
  let output = '';
  const {input, warn} = mountSource(find('source'), false, refresh);

  function refresh() {
    output = '';
    warn();
    count.textContent = '';
    offset.disabled = format.value === 'txt';
    button.disabled = true;
    button.textContent = 'Download ' + format.value.toUpperCase();
    preview.textContent = 'Add subtitles to see the converted text.';
    if (!input.value.trim()) return;
    try {
      const cues = parseCaptions(input.value);
      output = convertCaptions(cues, format.value, offset.valueAsNumber);
      count.textContent = cues.length + (cues.length === 1 ? ' cue' : ' cues');
      preview.textContent = output;
      button.disabled = false;
    } catch (err) {
      preview.textContent = 'Check the source and shift settings.';
      warn(err.message);
    }
  }
  button.onclick = () => {
    const type = {srt:'application/x-subrip', vtt:'text/vtt', txt:'text/plain'}[format.value];
    if (output) download(output, 'captions.' + format.value, type + ';charset=utf-8');
  };
  format.onchange = offset.oninput = refresh;
  refresh();
}

function mountReader(root) {
  root.innerHTML = `<div class="acc-shell acc-reader">
    ${sourcePanel(true)}
    <section class="card acc-reading" hidden>
      <div class="acc-toolbar">
        <button type="button" class="btn secondary acc-edit">Edit text</button>
        <small class="acc-length"></small>
      </div>
      <div class="acc-options">
        <label class="field"><span>Text size</span>
          <select class="acc-size">
            <option value="small">18 px</option><option value="standard" selected>22 px</option>
            <option value="large">28 px</option><option value="xl">36 px</option>
          </select>
        </label>
        <label class="field"><span>Line spacing</span>
          <select class="acc-spacing">
            <option value="compact">Compact</option><option value="relaxed" selected>Relaxed</option>
            <option value="wide">Wide</option>
          </select>
        </label>
      </div>
      <div class="acc-speech">
        <label class="field"><span>On-device voice</span><select class="acc-voice"></select></label>
        <button type="button" class="btn primary acc-play">Read aloud</button>
        <button type="button" class="btn secondary acc-stop" disabled>Stop</button>
      </div>
      <p class="acc-speech-note" role="status"></p>
      <article class="acc-page" tabindex="-1" aria-label="Reading text"></article>
    </section>
  </div>`;

  const find = name => root.querySelector('.acc-' + name);
  const source = find('source'), reading = find('reading'), page = find('page');
  const {input, warn} = mountSource(source, true, () => {});
  const size = find('size'), spacing = find('spacing'), voice = find('voice');
  const play = find('play'), stop = find('stop'), note = find('speech-note');
  const synth = window.speechSynthesis;
  let voices = [], session = 0, active = false, paused = false;
  function layout() {
    page.dataset.size = size.value;
    page.dataset.spacing = spacing.value;
  }
  size.onchange = spacing.onchange = layout;

  function loadVoices() {
    if (active) return;
    const previous = voices[voice.selectedIndex]?.voiceURI;
    try {
      voices = synth && window.SpeechSynthesisUtterance ? localVoices(synth.getVoices()) : [];
    } catch {
      voices = [];
    }
    voice.replaceChildren(...voices.map(v => new Option(v.name + ' · ' + v.lang, v.voiceURI)));
    if (previous && voices.some(v => v.voiceURI === previous)) voice.value = previous;
    if (!voices.length) voice.add(new Option('No local voices'));
    voice.disabled = play.disabled = voices.length === 0;
    note.textContent = voices.length ? 'Only voices marked local by your browser appear here.' :
      'No on-device speech voice is available. You can still adjust text size and spacing.';
  }
  function finish(message) {
    session++;
    if (active) {
      if (paused) synth.resume();
      synth.cancel();
    }
    active = paused = false;
    play.textContent = 'Read aloud';
    stop.disabled = true;
    loadVoices();
    if (message) note.textContent = message;
  }
  play.onclick = () => {
    if (active) {
      paused = !paused;
      if (paused) synth.pause();
      else synth.resume();
      play.textContent = paused ? 'Resume' : 'Pause';
      note.textContent = paused ? 'Paused.' : 'Reading aloud.';
      return;
    }
    const selected = voices[voice.selectedIndex];
    if (selected?.localService !== true) return;
    const chunks = speechChunks(page.textContent);
    const run = ++session;
    let index = 0;
    active = true;
    play.textContent = 'Pause';
    note.textContent = 'Reading aloud.';
    stop.disabled = false;
    voice.disabled = true;
    function next() {
      if (run !== session) return;
      if (index === chunks.length) return finish('Reading complete.');
      try {
        const utterance = new SpeechSynthesisUtterance(chunks[index++]);
        utterance.voice = selected;
        utterance.lang = selected.lang;
        utterance.onend = next;
        utterance.onerror = () => {
          if (run === session) finish('Speech stopped. Please try another installed voice.');
        };
        synth.speak(utterance);
      } catch {
        finish('Speech is unavailable on this device.');
      }
    }
    next();
  };
  stop.onclick = () => finish('Reading stopped.');
  find('start').onclick = () => {
    try {
      const text = normalize(input.value);
      if (!text) throw new Error('Enter some text before opening the reader.');
      page.textContent = text;
      const words = text.split(/\s+/).length;
      find('length').textContent = words.toLocaleString('en') + (words === 1 ? ' word' : ' words');
      source.hidden = true;
      reading.hidden = false;
      layout();
      loadVoices();
      find('edit').focus();
    } catch (err) {
      warn(err.message);
    }
  };
  find('edit').onclick = () => {
    finish();
    page.textContent = '';
    reading.hidden = true;
    source.hidden = false;
    input.focus();
  };
  synth?.addEventListener?.('voiceschanged', loadVoices);
  return () => {
    synth?.removeEventListener?.('voiceschanged', loadVoices);
    if (active) finish();
  };
}

export function mountAccess(root, route, helpers) {
  return route === 'reader' ? mountReader(root) : mountCaptions(root, helpers);
}
