import {icon} from './views.js';

const MB = 1_000_000;
const MAX_BYTES = 20 * MB;
const MAX_PIXELS = 16_000_000;
const MAX_EDGE = 8192;

export function fitSize(width, height, maxEdge) {
  const factor = Math.min(1, maxEdge / Math.max(width, height));
  return [width, height].map(value => Math.max(1, Math.round(value * factor)));
}

// Round the covered region outwards so boundary pixels never leak.
export function maskBounds(from, to, width, height) {
  const clamp = (value, limit) => Math.max(0, Math.min(value, limit));
  const left = clamp(Math.floor(Math.min(from.x, to.x)), width);
  const right = clamp(Math.ceil(Math.max(from.x, to.x)), width);
  const top = clamp(Math.floor(Math.min(from.y, to.y)), height);
  const bottom = clamp(Math.ceil(Math.max(from.y, to.y)), height);
  if (from.x === to.x || from.y === to.y || right <= left || bottom <= top) return null;
  return [left, top, right - left, bottom - top];
}

export function imageSignature(bytes) {
  const starts = (...signature) => signature.every((code, i) => bytes[i] === code);
  if (starts(255, 216, 255)) return 'JPEG';
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'PNG';
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'WebP';
  throw new Error('Choose a JPEG, PNG or WebP image.');
}

function sizeLabel(bytes) {
  return bytes < 1000 ? bytes + ' B' : Math.ceil(bytes / 1000).toLocaleString('en') + ' KB';
}

function details({size, width, height}) {
  return sizeLabel(size) + ' · ' + width + ' × ' + height + ' px';
}

function dimensionsOK(image) {
  if (!image.width || !image.height || image.width * image.height > MAX_PIXELS ||
      Math.max(image.width, image.height) > MAX_EDGE) {
    throw new Error('Choose an image up to 16 megapixels and 8,192 pixels per side.');
  }
}

// A candidate is accepted only after checking the encoded byte count.
// Search quality first, then shrink the dimensions if even low quality is too large.
export async function encodeToLimit(width, height, targetBytes, encode) {
  if (!Number.isSafeInteger(targetBytes) || targetBytes < 1) throw new Error('Invalid size limit.');
  for (let round = 0; round < 12; round++) {
    let low = 0.47, high = 0.96;
    const best = await encode(width, height, high);
    if (best.size <= targetBytes) return {blob: best, width, height};
    let accepted = await encode(width, height, low);
    if (accepted.size <= targetBytes) {
      for (let i = 0; i < 6; i++) {
        const mid = (low + high) / 2;
        const candidate = await encode(width, height, mid);
        if (candidate.size <= targetBytes) {
          low = mid;
          accepted = candidate;
        } else high = mid;
      }
      return {blob: accepted, width, height};
    }
    const edge = Math.max(width, height);
    if (edge <= 64) break;
    const scale = Math.min(0.88, Math.sqrt(targetBytes / accepted.size) * 0.94);
    [width, height] = fitSize(width, height, Math.max(64, edge * scale));
  }
  throw new Error('This image cannot fit the target. Increase the KB limit and try again.');
}

function draw(canvas, source, width, height, masks = [], opaque = false) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image preview is unavailable. Try a smaller file.');
  ctx.clearRect(0, 0, width, height);
  if (opaque) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  ctx.fillStyle = '#000';
  for (const rect of masks) ctx.fillRect(...rect);
}

function asBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob || !blob.size || blob.type !== mime) {
        reject(new Error('Cannot encode this image. Try a smaller file or another format.'));
      } else resolve(blob);
    }, mime, quality);
  });
}

const compressPanel = `
  <h2>Upload requirements</h2>
  <label class="field"><span>Maximum size (KB)</span>
    <input type="number" data-image="kb" min="1" max="20000" step="1" required value="200">
  </label>
  <div class="aw-presets" aria-label="Size presets">
    ${[100,200,500,1000].map(kb => `<button type="button" data-limit="${kb}" aria-pressed="${kb === 200}">${kb} KB</button>`).join('')}
  </div>
  <div class="aw-pair">
    <label class="field"><span>Format</span><select data-image="format">
      <option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option>
    </select></label>
    <label class="field"><span>Longest side</span><select data-image="edge">
      <option value="8192">Original</option><option>2560</option><option>1920</option>
      <option>1280</option><option>800</option><option>480</option>
    </select></label>
  </div>
  <p>Dimensions may shrink to fit. JPEG turns transparent areas white. Each KB is 1,000 bytes.</p>
  <button type="button" class="btn primary" data-image="run" disabled>Compress image</button>
  <div data-image="result" class="aw-result" hidden>
    <h3>Compressed copy</h3>
    <strong data-image="output"></strong>
    <p data-image="change"></p>
  </div>`;

const redactPanel = `
  <h2>Cover private details</h2>
  <p>Drag over the preview to add a solid black rectangle. Cover the entire detail, including its edges.</p>
  <div class="aw-mask-actions">
    <span data-image="count" aria-live="polite">0 areas</span>
    <button type="button" class="btn secondary" data-image="undo" disabled>Undo last</button>
  </div>
  <details data-image="manual">
    <summary>Enter coordinates in pixels</summary>
    <form class="aw-manual">
      ${['Left','Top','Width','Height'].map((label,index) => `<label class="field"><span>${label}</span>
      <input type="number" name="${label}" min="${index < 2 ? 0 : 1}" required step="1" ${index < 2 ? 'value="0"' : ''}></label>`).join('')}
      <button type="submit" class="btn secondary" data-image="add" disabled>${icon('plus')} Add rectangle</button>
    </form>
  </details>
  <p>Check the preview before sharing. The PNG permanently replaces covered pixels and does not copy the original file metadata.</p>`;

function imageView(redact) {
  return `<div class="aw-images">
    <section class="card aw-editor">
      <div class="aw-image-heading">
        <h2 data-image="heading">${redact ? 'Image to redact' : 'Original image'}</h2>
        <button type="button" class="btn secondary" data-image="clear" hidden>Remove image</button>
      </div>
      <label class="aw-image-drop" data-image="drop">
        <input class="sr-only" type="file" aria-label="Choose image" data-image="file" accept="image/jpeg,image/png,image/webp">
        <span class="aw-upload">${icon('upload')}</span>
        <strong>Choose an image or drop it here</strong>
        <span>JPEG, PNG or WebP · 20 MB · 16 MP</span>
      </label>
      <div class="aw-image-stage" data-image="stage" hidden>
        <canvas data-image="preview" class="${redact ? 'aw-cover' : ''}" aria-label="${redact ? 'Redaction preview. Drag to cover details or enter pixel coordinates.' : 'Image preview'}"></canvas>
      </div>
      <div class="aw-image-info" data-image="info" hidden>
        <strong data-image="name"></strong><span data-image="source"></span>
      </div>
      <p>Only the first frame of animated files is used. Your original stays unchanged.</p>
    </section>
    <section class="card aw-image-settings">
      ${redact ? redactPanel : compressPanel}
      <div role="status" aria-live="polite" data-image="status" class="aw-image-status"></div>
      <button type="button" data-image="download" class="btn ${redact ? 'primary' : 'secondary'}" disabled>
        ${icon('download')} Download ${redact ? 'redacted PNG' : 'compressed image'}
      </button>
    </section>
  </div>`;
}

export function mountImages(root, route, {download, toast}) {
  const redact = route === 'redact';
  root.innerHTML = imageView(redact);
  const element = key => root.querySelector(`[data-image="${key}"]`);
  const canvas = element('preview'), save = element('download'), run = element('run');
  const status = element('status'), masks = [];
  let image = null, file, output, revision = 0, drag = null;
  const preview = () => {
    if (!image) return;
    const pending = drag && maskBounds(drag.start, drag.end, image.width, image.height);
    const [w, h] = redact ? [image.width, image.height] : fitSize(image.width, image.height, 1600);
    draw(canvas, image, w, h, pending ? [...masks, pending] : masks);
  };
  function report(message, error = false) {
    status.textContent = message;
    status.classList.toggle('aw-error', error);
  }
  function sync() {
    if (redact) {
      element('count').textContent = masks.length + (masks.length === 1 ? ' area' : ' areas');
      element('undo').disabled = !masks.length || !!drag;
      element('add').disabled = !image || !!drag;
      save.disabled = !masks.length || !!drag;
    } else {
      run.disabled = !image;
      save.disabled = !output;
      element('result').hidden = !output;
      for (const button of root.querySelectorAll('[data-limit]')) {
        button.setAttribute('aria-pressed', button.dataset.limit === element('kb').value);
      }
    }
  }
  function release() {
    revision++;
    image?.close();
    image = file = output = drag = null;
    masks.length = 0;
    canvas.width = canvas.height = 0;
  }
  function reset() {
    release();
    element('file').value = '';
    element('drop').hidden = false;
    element('stage').hidden = element('info').hidden = element('clear').hidden = true;
    element('name').textContent = element('source').textContent = '';
    element('heading').textContent = redact ? 'Image to redact' : 'Original image';
    element('manual')?.querySelector('form').reset();
    report('');
    sync();
  }
  async function load(input) {
    if (!input) return;
    reset();
    const id = revision;
    try {
      if (input.size > MAX_BYTES) throw new Error('Choose an image up to 20 MB.');
      report('Reading image…');
      imageSignature(new Uint8Array(await input.slice(0,12).arrayBuffer()));
      const decoded = await createImageBitmap(input);
      if (revision !== id) { decoded.close(); return; }
      image = decoded;
      dimensionsOK(image);
      file = input;
      preview();
      element('drop').hidden = true;
      element('stage').hidden = element('info').hidden = element('clear').hidden = false;
      element('name').textContent = file.name;
      element('source').textContent = 'Original · ' + details({size:file.size, width:image.width, height:image.height});
      report('');
      sync();
    } catch (err) {
      if (revision !== id) return;
      reset();
      report(err instanceof DOMException ? 'Could not read this image. Try a different JPEG, PNG or WebP file.' : err.message, true);
    }
  }
  const drop = element('drop');
  drop.ondragover = event => {event.preventDefault(); drop.classList.add('aw-over');};
  drop.ondragleave = () => drop.classList.remove('aw-over');
  drop.ondrop = event => {
    event.preventDefault();
    drop.classList.remove('aw-over');
    load(event.dataTransfer.files[0]);
  };
  element('file').onchange = event => load(event.target.files[0]);
  element('clear').onclick = reset;

  if (redact) {
    const point = event => {
      const bounds = canvas.getBoundingClientRect();
      return {x:(event.clientX - bounds.left) * canvas.width / bounds.width,
              y:(event.clientY - bounds.top) * canvas.height / bounds.height};
    };
    const edited = () => {revision++; report(''); preview(); sync();};
    const cancel = () => {
      if (!drag) return;
      drag = null;
      preview();
      sync();
    };
    canvas.onpointerdown = event => {
      if (!image || drag || event.button !== 0) return;
      const start = point(event);
      drag = {start, end:start, id:event.pointerId};
      canvas.setPointerCapture(event.pointerId);
      sync();
    };
    let frame;
    canvas.onpointermove = event => {
      if (event.pointerId !== drag?.id) return;
      drag.end = point(event);
      if (!frame) frame = requestAnimationFrame(() => {
        frame = null;
        if (drag) preview();
      });
    };
    canvas.onpointerup = event => {
      if (event.pointerId !== drag?.id) return;
      const rect = maskBounds(drag.start, point(event), canvas.width, canvas.height);
      drag = null;
      if (rect) masks.push(rect);
      edited();
    };
    canvas.onpointercancel = canvas.onlostpointercapture = event => {
      if (event.pointerId === drag?.id) cancel();
    };
    element('undo').onclick = () => {masks.pop(); edited();};
    element('manual').querySelector('form').onsubmit = event => {
      event.preventDefault();
      if (!image || drag) return;
      const [x,y,w,h] = Array.from(new FormData(event.target).values(), Number);
      if (x + w > image.width || y + h > image.height) {
        report('The rectangle must fit inside the original image.', true);
        return;
      }
      masks.push([x, y, w, h]);
      edited();
    };
    save.onclick = async () => {
      if (!masks.length || drag) return;
      const id = revision;
      save.disabled = true;
      report('Creating PNG…');
      try {
        const blob = await asBlob(canvas, 'image/png');
        if (id !== revision || drag) return;
        download(blob, 'redacted.png', 'image/png');
        report('PNG ready · ' + sizeLabel(blob.size));
      } catch (err) {
        if (id === revision) report(err.message, true);
      } finally {
        if (id === revision) sync();
      }
    };
  } else {
    const kb = element('kb');
    const invalidate = () => {
      if (!image) { sync(); return; }
      revision++;
      if (output) preview();
      output = null;
      element('heading').textContent = 'Original image';
      report('');
      sync();
    };
    for (const control of [kb, element('edge'), element('format')]) control.oninput = invalidate;
    for (const button of root.querySelectorAll('[data-limit]')) {
      button.onclick = () => {kb.value = button.dataset.limit; invalidate();};
    }
    run.onclick = async () => {
      if (!image || !kb.reportValidity()) return;
      const id = ++revision;
      const target = kb.valueAsNumber * 1000, mime = element('format').value;
      const [w,h] = fitSize(image.width, image.height, Number(element('edge').value));
      const buffer = document.createElement('canvas');
      buffer.width = 0;
      report('Compressing…');
      output = null;
      sync();
      run.disabled = true;
      try {
        const result = await encodeToLimit(w, h, target, async (width, height, quality) => {
          if (id !== revision) throw new Error('Cancelled.');
          if (buffer.width !== width || buffer.height !== height) {
            draw(buffer, image, width, height, [], mime === 'image/jpeg');
          }
          return asBlob(buffer, mime, quality);
        });
        if (id !== revision) return;
        const copy = await createImageBitmap(result.blob);
        try {
          if (id !== revision) return;
          draw(canvas, copy, ...fitSize(copy.width, copy.height, 1600));
        } finally {copy.close();}
        output = result.blob;
        element('heading').textContent = 'Compressed preview';
        element('output').textContent = details({...result, size:output.size});
        const saving = 100 - output.size / file.size * 100;
        element('change').textContent = saving > 0
          ? Math.floor(saving) + '% smaller than the original.'
          : 'Your original already fits and is as small or smaller.';
        report('Within the ' + kb.value + ' KB limit.');
      } catch (err) {
        if (id === revision) {preview(); element('heading').textContent = 'Original image'; report(err.message, true);}
      } finally {
        buffer.width = buffer.height = 0;
        if (id === revision) sync();
      }
    };
    save.onclick = () => {
      if (!output) return;
      const extension = output.type === 'image/jpeg' ? 'jpg' : 'webp';
      download(output, 'compressed.' + extension, output.type);
      toast('Compressed image prepared.');
    };
  }
  return release;
}
