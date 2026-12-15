// Matrix-inspired header. Pre-render the point field once per layout change.
// Only the low-frequency glyph layer moves. Stop it when the hero is off screen.
export function mountArt(canvas, button, icon) {
  const ctx = canvas.getContext('2d');
  if (!ctx) { button.hidden = true; return; }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'athena:rain';
  let paused = reduced.matches;
  try { paused ||= localStorage.getItem(storageKey) === 'paused'; } catch {}
  let timer = 0, visible = true, w = 0, h = 0, tick = 0;
  const wave = document.createElement('canvas');
  const glyphs = '010101110010010100アイウエオキサナコネテワカトンイロハリフモヤアキスツミ';
  const noise = n => { const x = Math.sin(n * 431.21 + 78.33) * 4389; return x - Math.floor(x); };

  function size() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    wave.width = canvas.width = Math.round(w * scale);
    wave.height = canvas.height = Math.round(h * scale);
    const art = wave.getContext('2d');
    if (!art) return;
    art.scale(scale, scale);
    const halo = art.createRadialGradient(w * .68, h * .55, 0, w * .68, h * .55, w * .43);
    halo.addColorStop(0,'#0a87573b');
    halo.addColorStop(1,'#00492e00');
    art.fillStyle = halo;
    art.fillRect(0,0,w,h);
    // A perspective lattice of dots forms a folded, luminous ridge.
    const cols = Math.ceil(w / 4);
    for (let row = 0; row < 60; row++) {
      const t = row / 60;
      const peak = Math.exp(-(((t - .52) / .15) ** 2));
      art.fillStyle = peak > .45 ? '#a7ffce' : '#41efa1';
      art.beginPath();
      for (let col = 0; col < cols + 3; col++) {
        const u = col / cols;
        const x = u * w + t * 23 - 15;
        const ridge = Math.sin(8.5 * u - 4.7 * t - 1.1) * .21 +
                      Math.sin(15 * u + 3.6 * t - 2.8) * .103;
        const y = h * (.23 + t * .89 + ridge);
        const radius = .38 + noise(col + row * 317) * .39 + .21 * peak;
        art.globalAlpha = (.13 + .68 * peak + .11 * noise(col)) * Math.min(1,u * 2.5);
        art.fillRect(x,y,radius * 1.65,radius * 1.65);
        if (!col) art.moveTo(x,y);
        else art.lineTo(x,y);
      }
      art.lineWidth = .48;
      art.globalAlpha = .045 + .32 * peak;
      art.stroke();
    }
    draw();
  }

  function draw() {
    if (!w || !h) return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    ctx.scale(canvas.width / w, canvas.height / h);
    ctx.font = '11px ui-monospace, monospace';
    for (let i = 0; i < w / 15; i++) {
      const x = i * 15 + 5;
      const speed = .6 + noise(i + 90) * .85;
      const y = (noise(i + 100) * (h + 115) + tick * speed) % (h + 115);
      for (let j = 0; j < 15; j++) {
        const yy = y - j * 14;
        if (yy < 0 || yy > h) continue;
        ctx.globalAlpha = (1 - j / 15) * (.13 + noise(i * 12) * .48) * (1 - yy / h * .7);
        ctx.fillStyle = j ? '#51e998' : '#b9ffdf';
        ctx.fillText(glyphs[Math.floor(noise(i * 31 + j + Math.floor(tick / 60)) * glyphs.length)], x, yy);
      }
    }
    ctx.restore();
    ctx.drawImage(wave,0,0);
  }

  function sync() {
    clearInterval(timer);
    if (!paused && visible && !document.hidden) {
      timer = setInterval(() => { tick += 1.3; draw(); }, 100);
    }
    button.innerHTML = icon(paused ? 'play' : 'pause');
    button.title = paused ? 'Play code rain' : 'Pause code rain';
    button.setAttribute('aria-label', button.title);
  }
  button.onclick = () => {
    paused = !paused;
    try { localStorage.setItem(storageKey, paused ? 'paused' : 'playing'); } catch {}
    sync();
  };
  function onMotionChange() { if (reduced.matches) { paused = true; sync(); } }
  const resize = new ResizeObserver(size);
  const view = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  resize.observe(canvas);
  view.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', onMotionChange);
  size();
  sync();
  return () => {
    clearInterval(timer);
    resize.disconnect();
    view.disconnect();
    document.removeEventListener('visibilitychange',sync);
    reduced.removeEventListener('change',onMotionChange);
  };
}
