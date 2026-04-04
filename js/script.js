/* SnapCut — Frontend Script */
'use strict';

// ─── STATE ────────────────────────────────────────────────────
const STATE = {
  url:      '',
  videoId:  '',
  vidInfo:  null,
  segments: [],
  dur:      60,
  style:    'Viral Hook',
  count:    4,
  quality:  1080,
};

// ─── CHIP SELECTORS ───────────────────────────────────────────
function selectDur(el) {
  document.querySelectorAll('#dur-chips .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  STATE.dur = parseInt(el.dataset.val);
}

function selectStyle(el) {
  document.querySelectorAll('#style-chips .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  STATE.style = el.dataset.val;
}

function selectCount(el) {
  document.querySelectorAll('#count-chips .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  STATE.count = parseInt(el.dataset.val);
}

function selectQual(el) {
  document.querySelectorAll('#qual-chips .chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  STATE.quality = parseInt(el.dataset.val);
}

function customDur() {
  const v = parseInt(prompt('Enter custom duration in seconds (10–180):', '45') || '45');
  const dur = Math.min(180, Math.max(10, v || 45));
  STATE.dur = dur;
  document.querySelectorAll('#dur-chips .chip').forEach(c => c.classList.remove('active'));
  const cc = document.querySelector('.custom-chip');
  cc.classList.add('active');
  cc.textContent = dur + 's';
  cc.dataset.val = dur;
}

// ─── URL UTILS ────────────────────────────────────────────────
function extractVideoId(url) {
  const pats = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([A-Za-z0-9_-]{11})/,
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of pats) { const m = url.match(p); if (m) return m[1]; }
  return null;
}

// ─── LOADER ───────────────────────────────────────────────────
const STEPS = [
  ['Fetching video info…',          'Connecting to server'],
  ['Parsing video metadata…',       'Reading title and duration'],
  ['Running AI analysis…',          'Claude is finding the best moments'],
  ['Scoring viral potential…',      'Evaluating hooks and pacing'],
  ['Building your Shorts plan…',    'Almost done!'],
];
let _loaderIdx = 0, _loaderTimer = null, _progressTimer = null;

function startLoader() {
  show('loader'); hide('step-options'); hide('step-segments');
  _loaderIdx = 0;
  let pct = 0;
  clearInterval(_loaderTimer); clearInterval(_progressTimer);

  function stepMsg() {
    if (_loaderIdx >= STEPS.length) return;
    setText('loader-main', STEPS[_loaderIdx][0]);
    setText('loader-sub',  STEPS[_loaderIdx][1]);
    _loaderIdx++;
    _loaderTimer = setTimeout(stepMsg, 2000);
  }
  _progressTimer = setInterval(() => {
    pct = Math.min(90, pct + Math.random() * 4);
    setStyle('progress-bar', 'width', pct + '%');
  }, 200);
  stepMsg();
}

function stopLoader() {
  clearTimeout(_loaderTimer); clearInterval(_progressTimer);
  setStyle('progress-bar', 'width', '100%');
  setTimeout(() => hide('loader'), 300);
}

// ─── DOM HELPERS ──────────────────────────────────────────────
function $  (id)      { return document.getElementById(id); }
function show(id)     { $  (id)?.classList.remove('hidden'); }
function hide(id)     { $  (id)?.classList.add('hidden'); }
function setText(id, t){ const el = $(id); if (el) el.textContent = t; }
function setStyle(id, prop, val) { const el = $(id); if (el) el.style[prop] = val; }

function showError(id, msg) {
  const el = $(id);
  if (!el) return;
  el.textContent = msg;
  el.style.display = msg ? 'block' : 'none';
}

// ─── STEP 1: FETCH VIDEO INFO ─────────────────────────────────
async function fetchInfo() {
  const url = $('url-input').value.trim();
  showError('url-error', '');
  const vid = extractVideoId(url);
  if (!vid) { showError('url-error', '⚠ Invalid YouTube URL. Try: https://youtube.com/watch?v=...'); return; }

  STATE.url     = url;
  STATE.videoId = vid;

  const btn = $('fetch-btn');
  btn.disabled = true;
  btn.textContent = 'Fetching…';

  try {
    const res  = await fetch(`/api/info?url=${encodeURIComponent(url)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');

    STATE.vidInfo = data;
    renderVideoInfo(data, vid);
    show('step-options');
    $('step-options').classList.add('fade-up');
    $('step-options').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    showError('url-error', '⚠ ' + e.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span class="btn-ico">⬇</span> Fetch Video';
  }
}

function renderVideoInfo(info, vid) {
  setText('vid-title',   info.title || 'Unknown Title');
  setText('vid-channel', info.channel || info.uploader || 'Unknown Channel');
  setText('vid-dur',     formatDuration(info.duration));
  setText('vid-views',   info.view_count ? Number(info.view_count).toLocaleString('en-IN') + ' views' : '');

  const thumb = $('thumb-img');
  thumb.src = `https://img.youtube.com/vi/${vid}/maxresdefault.jpg`;
  thumb.onerror = () => { thumb.src = `https://img.youtube.com/vi/${vid}/hqdefault.jpg`; };

  const link = $('thumb-link');
  link.href = `https://www.youtube.com/watch?v=${vid}`;
}

function formatDuration(sec) {
  if (!sec) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  if (h) return `${h}h ${m}m ${s}s`;
  if (m) return `${m}m ${s}s`;
  return `${s}s`;
}

// ─── STEP 2: ANALYSE ──────────────────────────────────────────
async function analyzeVideo() {
  const btn = $('analyze-btn');
  btn.disabled = true;
  startLoader();

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url:     STATE.url,
        videoId: STATE.videoId,
        title:   STATE.vidInfo?.title || '',
        channel: STATE.vidInfo?.channel || '',
        duration: STATE.vidInfo?.duration || 0,
        style:   STATE.style,
        dur:     STATE.dur,
        count:   STATE.count,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Analysis failed');

    STATE.segments = data.segments;
    stopLoader();
    renderSegments(data.segments);
    show('step-segments');
    $('step-segments').classList.add('fade-up');
    $('step-segments').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    stopLoader();
    showError('url-error', '⚠ Analysis error: ' + e.message);
    show('step-options');
  } finally {
    btn.disabled = false;
  }
}

// ─── RENDER SEGMENTS ──────────────────────────────────────────
const COLORS = ['#FF3B3B','#FF7B3B','#FFAA00','#00E5CC','#A78BFA','#FF3B8B','#3BFF8B','#3B8BFF'];

function tsToSec(ts) {
  if (typeof ts === 'number') return ts;
  const parts = String(ts).split(':').map(Number);
  if (parts.length === 3) return parts[0]*3600 + parts[1]*60 + parts[2];
  return (parts[0]||0)*60 + (parts[1]||0);
}
function secToTs(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${s.toString().padStart(2,'0')}`;
}

function renderTimeline(segs) {
  const totalSec = STATE.vidInfo?.duration || Math.max(...segs.map(s => tsToSec(s.end))) + 120;
  const track = $('tl-track');
  const axis  = $('tl-axis');
  track.innerHTML = '';

  segs.forEach((seg, i) => {
    const startPct = (tsToSec(seg.start) / totalSec) * 100;
    const widthPct = Math.max(2, ((tsToSec(seg.end) - tsToSec(seg.start)) / totalSec) * 100);
    const el = document.createElement('div');
    el.className = 'tl-seg';
    el.style.cssText = `left:${startPct}%;width:${widthPct}%;background:${COLORS[i % COLORS.length]};`;
    el.textContent = 'S' + (i + 1);
    el.title = seg.title;
    el.onclick = () => {
      const card = document.querySelectorAll('.seg-card')[i];
      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (!card?.classList.contains('open')) card?.querySelector('.seg-head')?.click();
    };
    track.appendChild(el);
  });

  axis.innerHTML = `
    <span>0:00</span>
    <span>${secToTs(Math.round(totalSec / 2))}</span>
    <span>${secToTs(totalSec)}</span>
  `;
}

function renderSegments(segs) {
  renderTimeline(segs);
  const list = $('seg-list');
  list.innerHTML = '';

  segs.forEach((seg, i) => {
    const dur = tsToSec(seg.end) - tsToSec(seg.start);
    const col = COLORS[i % COLORS.length];
    const card = document.createElement('div');
    card.className = 'seg-card fade-up';
    card.style.animationDelay = (i * 0.07) + 's';

    card.innerHTML = `
      <div class="seg-head" onclick="toggleSeg(this)">
        <div class="seg-num" style="background:${col}20;border:1px solid ${col}40;color:${col};">${i+1}</div>
        <div class="seg-info">
          <div class="seg-title">${escHtml(seg.title)}</div>
          <div class="seg-ts">${seg.start} → ${seg.end} · ${dur}s clip</div>
        </div>
        <div class="seg-badges">
          <span class="sbadge sbadge-viral">⚡ ${seg.viral}/10</span>
          <span class="sbadge sbadge-dur">⏱ ${dur}s</span>
          ${seg.viral >= 8 ? '<span class="sbadge sbadge-hot">🔥 Hot</span>' : ''}
        </div>
        <div class="seg-chevron">▾</div>
      </div>
      <div class="seg-body">
        <div class="seg-why">💡 ${escHtml(seg.why)}</div>

        <div class="seg-caption-label">Caption / Hook Text</div>
        <div class="seg-caption-text">"${escHtml(seg.caption)}"</div>

        <div class="seg-caption-label">Pro Tip</div>
        <div class="seg-tip">${escHtml(seg.tip)}</div>

        <div class="seg-controls">
          <div class="ctrl-item">
            <span class="ctrl-label">Start Time</span>
            <span class="ctrl-val" id="sv-start-${i}">${seg.start}</span>
            <input type="range" min="0" max="${Math.round(tsToSec(seg.start) + 120)}"
              value="${tsToSec(seg.start)}" step="1"
              oninput="adjustSeg(${i},'start',this.value)" />
          </div>
          <div class="ctrl-item">
            <span class="ctrl-label">End Time</span>
            <span class="ctrl-val" id="sv-end-${i}">${seg.end}</span>
            <input type="range" min="${Math.max(0, tsToSec(seg.end) - 60)}" max="${Math.round(tsToSec(seg.end) + 60)}"
              value="${tsToSec(seg.end)}" step="1"
              oninput="adjustSeg(${i},'end',this.value)" />
          </div>
          <div class="ctrl-item">
            <span class="ctrl-label">Clip Duration</span>
            <span class="ctrl-val" id="sv-dur-${i}">${dur}s</span>
          </div>
        </div>

        <div class="seg-actions">
          <button class="btn-cyan" onclick="copyCaption(${i})">📋 Copy Caption</button>
          <button class="btn-outline" onclick="exportPlan(${i})">📄 Export Plan</button>
          <button class="btn-green" id="clip-btn-${i}" onclick="generateClip(${i})">🎬 Generate &amp; Download Clip</button>
        </div>
      </div>
    `;
    list.appendChild(card);
  });
}

function toggleSeg(head) {
  head.closest('.seg-card')?.classList.toggle('open');
}

function adjustSeg(i, field, val) {
  const sec = parseInt(val);
  const display = field === 'start' ? `sv-start-${i}` : `sv-end-${i}`;
  setText(display, secToTs(sec));
  const startSec = tsToSec($(`sv-start-${i}`)?.textContent || '0:00');
  const endSec   = tsToSec($(`sv-end-${i}`)?.textContent   || '0:00');
  setText(`sv-dur-${i}`, Math.max(0, endSec - startSec) + 's');
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─── COPY CAPTION ─────────────────────────────────────────────
function copyCaption(i) {
  const cap = STATE.segments[i]?.caption || '';
  navigator.clipboard.writeText(cap).then(() => alert('✅ Caption copied to clipboard!')).catch(() => {
    prompt('Copy this caption:', cap);
  });
}

// ─── EXPORT PLAN ──────────────────────────────────────────────
function exportPlan(i) {
  const seg   = STATE.segments[i];
  const start = $(`sv-start-${i}`)?.textContent || seg.start;
  const end   = $(`sv-end-${i}`)?.textContent   || seg.end;
  const dur   = tsToSec(end) - tsToSec(start);
  const text  = [
    'SnapCut — Short Plan',
    '='.repeat(40),
    `Video    : ${STATE.vidInfo?.title || STATE.url}`,
    `Clip #   : ${i + 1}`,
    `Title    : ${seg.title}`,
    `Times    : ${start} → ${end}  (${dur}s)`,
    `Viral    : ${seg.viral}/10`,
    `Style    : ${STATE.style}`,
    `Quality  : ${STATE.quality}p`,
    '',
    'Hook / Caption:',
    `"${seg.caption}"`,
    '',
    'Why it works:',
    seg.why,
    '',
    'Pro Tip:',
    seg.tip,
    '',
    'Command to cut manually (ffmpeg):',
    `ffmpeg -i input.mp4 -ss ${start} -to ${end} -vf "crop=ih*9/16:ih,scale=${STATE.quality/16*9}:${STATE.quality}" -c:v libx264 -crf 22 -c:a aac output_short_${i+1}.mp4`,
    '',
    '---',
    'Generated by SnapCut · Powered by Claude AI (Anthropic)',
  ].join('\n');

  const blob = new Blob([text], { type: 'text/plain' });
  const a    = document.createElement('a');
  a.href     = URL.createObjectURL(blob);
  a.download = `short-plan-${i+1}.txt`;
  a.click();
}

function exportAllPlans() {
  let text = `SnapCut — All Shorts Plan\nVideo: ${STATE.vidInfo?.title || STATE.url}\nGenerated: ${new Date().toLocaleString('en-IN')}\n${'='.repeat(50)}\n\n`;
  STATE.segments.forEach((seg, i) => {
    const start = $(`sv-start-${i}`)?.textContent || seg.start;
    const end   = $(`sv-end-${i}`)?.textContent   || seg.end;
    const dur   = tsToSec(end) - tsToSec(start);
    text += `SHORT #${i+1}: ${seg.title}\n${start} → ${end}  ·  ${dur}s  ·  Viral: ${seg.viral}/10\n"${seg.caption}"\n${seg.why}\n\n`;
  });
  const blob = new Blob([text], { type: 'text/plain' });
  const a    = document.createElement('a');
  a.href     = URL.createObjectURL(blob);
  a.download = 'all-shorts-plan.txt';
  a.click();
}

// ─── GENERATE CLIP (calls backend) ────────────────────────────
async function generateClip(i) {
  const seg   = STATE.segments[i];
  const start = $(`sv-start-${i}`)?.textContent || seg.start;
  const end   = $(`sv-end-${i}`)?.textContent   || seg.end;

  openModal(`Generating Short #${i+1}`, 'Sending to server…');
  setProgress(5, 'Queuing clip job…');

  try {
    const res  = await fetch('/api/clip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url:     STATE.url,
        start,
        end,
        quality: STATE.quality,
        title:   seg.title,
        index:   i,
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Clip failed');
    }

    // poll progress
    const { jobId } = await res.json();
    await pollProgress(jobId);

  } catch (e) {
    $('modal-status').textContent = '❌ ' + e.message;
    $('modal-bar').style.background = '#FF3B3B';
  }
}

async function pollProgress(jobId) {
  while (true) {
    await delay(800);
    try {
      const r    = await fetch(`/api/clip/status/${jobId}`);
      const data = await r.json();

      setProgress(data.progress || 0, data.status || '');

      if (data.state === 'done') {
        setProgress(100, '✅ Clip ready!');
        showDownload(data.downloadUrl, data.filename);
        return;
      }
      if (data.state === 'error') {
        throw new Error(data.error || 'Processing failed');
      }
    } catch (e) {
      $('modal-status').textContent = '❌ ' + e.message;
      return;
    }
  }
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

function setProgress(pct, status) {
  $('modal-bar').style.width = pct + '%';
  $('modal-status').textContent = status;
}

function showDownload(url, filename) {
  const dl  = $('modal-dl');
  const lnk = $('dl-link');
  lnk.href     = url;
  lnk.download = filename || 'short.mp4';
  dl.classList.remove('hidden');
}

// ─── MODAL ────────────────────────────────────────────────────
function openModal(title, sub) {
  setText('modal-title', title);
  setText('modal-sub',   sub);
  $('modal-bar').style.width    = '0%';
  $('modal-bar').style.background = 'linear-gradient(90deg,#FF3B3B,#FFAA00)';
  $('modal-status').textContent = '';
  $('modal-dl').classList.add('hidden');
  show('clip-modal');
}

function closeModal() { hide('clip-modal'); }

// ─── ENTER KEY ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  $('url-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') fetchInfo();
  });
});
