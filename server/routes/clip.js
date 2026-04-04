/**
 * POST /api/clip
 * Downloads a segment with yt-dlp and processes it with FFmpeg
 * into a 9:16 vertical Short
 *
 * GET /api/clip/status/:jobId
 * Returns job progress
 */

'use strict';

const { execFile, spawn } = require('child_process');
const path  = require('path');
const fs    = require('fs');
const { v4: uuid } = require('uuid');

const YTDLP  = process.env.YTDLP_PATH  || 'yt-dlp';
const FFMPEG = process.env.FFMPEG_PATH  || 'ffmpeg';

// In-memory job store (use Redis/DB for production)
const JOBS = {};

// ─── POST /api/clip ───────────────────────────────────────────
function clipVideo(req, res) {
  const { url, start, end, quality = 1080, title, index = 0 } = req.body;
  if (!url || !start || !end) return res.status(400).json({ error: 'Missing url, start, or end' });

  const jobId   = uuid();
  const clipsDir = path.join(__dirname, '..', '..', 'clips');
  const filename  = `short_${index + 1}_${jobId.slice(0,8)}.mp4`;
  const outPath   = path.join(clipsDir, filename);
  const tmpPath   = path.join(clipsDir, `tmp_${jobId}.mp4`);

  JOBS[jobId] = { state: 'queued', progress: 0, status: 'Queued…' };
  res.json({ jobId });

  // Run async
  processClip({ url, start, end, quality, outPath, tmpPath, filename, jobId }).catch(e => {
    JOBS[jobId] = { state: 'error', progress: 0, error: e.message };
    cleanup(tmpPath);
  });
}

// ─── GET /api/clip/status/:id ─────────────────────────────────
function getClipStatus(req, res) {
  const job = JOBS[req.params.id];
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
}

// ─── MAIN PIPELINE ────────────────────────────────────────────
async function processClip({ url, start, end, quality, outPath, tmpPath, filename, jobId }) {
  const update = (state, progress, status, extra = {}) => {
    JOBS[jobId] = { state, progress, status, ...extra };
  };

  // STEP 1: Download best video (without audio mux, just best single file)
  update('downloading', 10, 'Downloading video segment…');

  await new Promise((resolve, reject) => {
    // yt-dlp: download only the needed section
    const args = [
      '--no-playlist',
      '--no-warnings',
      '-f', `bestvideo[height<=${quality}][ext=mp4]+bestaudio[ext=m4a]/best[height<=${quality}][ext=mp4]/best`,
      '--merge-output-format', 'mp4',
      '--download-sections', `*${tsToSec(start)}-${tsToSec(end) + 5}`,
      '--force-keyframes-at-cuts',
      '-o', tmpPath,
      url,
    ];

    const proc = spawn(YTDLP, args);
    let stderr = '';
    proc.stderr.on('data', d => {
      stderr += d.toString();
      // parse download %
      const m = d.toString().match(/(\d+\.\d+)%/);
      if (m) update('downloading', 10 + Math.round(parseFloat(m[1]) * 0.4), `Downloading… ${m[1]}%`);
    });
    proc.on('close', code => {
      if (code !== 0) {
        // If yt-dlp fails, try without --download-sections (some versions don't support it)
        fallbackDownload({ url, quality, tmpPath, jobId }).then(resolve).catch(reject);
      } else {
        resolve();
      }
    });
    proc.on('error', e => reject(new Error('yt-dlp not found. Install yt-dlp: pip install yt-dlp')));
  });

  update('processing', 55, 'Trimming and converting to 9:16…');

  // STEP 2: FFmpeg — trim, crop to 9:16, scale, add text watermark
  await new Promise((resolve, reject) => {
    const startSec  = tsToSec(start);
    const endSec    = tsToSec(end);
    const shortH    = quality;
    const shortW    = Math.round(quality / 16 * 9);

    // Crop center of frame to 9:16 then scale
    const vfFilter = [
      `trim=start=${startSec}:end=${endSec}`,
      'setpts=PTS-STARTPTS',
      `scale=${shortH * 2}:${shortH * 2}:force_original_aspect_ratio=increase`,
      `crop=${shortW}:${shortH}`,
      `scale=${shortW}:${shortH}:flags=lanczos`,
    ].join(',');

    const args = [
      '-y',
      '-i',    tmpPath,
      '-vf',   vfFilter,
      '-af',   `atrim=start=${startSec}:end=${endSec},asetpts=PTS-STARTPTS`,
      '-c:v',  'libx264',
      '-preset', 'fast',
      '-crf',  '22',
      '-c:a',  'aac',
      '-b:a',  '128k',
      '-movflags', '+faststart',
      outPath,
    ];

    const proc = spawn(FFMPEG, args);
    let stderr = '';
    const totalSec = endSec - startSec;
    proc.stderr.on('data', d => {
      stderr += d.toString();
      // parse time= from ffmpeg output
      const m = d.toString().match(/time=(\d+):(\d+):(\d+\.\d+)/);
      if (m) {
        const done = parseInt(m[1]) * 3600 + parseInt(m[2]) * 60 + parseFloat(m[3]);
        const pct  = Math.min(95, 55 + Math.round((done / totalSec) * 40));
        update('processing', pct, `Processing… ${Math.round((done/totalSec)*100)}%`);
      }
    });
    proc.on('close', code => {
      if (code !== 0) reject(new Error('FFmpeg failed: ' + stderr.slice(-500)));
      else resolve();
    });
    proc.on('error', () => reject(new Error('FFmpeg not found. Install FFmpeg: https://ffmpeg.org/download.html')));
  });

  cleanup(tmpPath);
  update('done', 100, '✅ Clip ready!', {
    downloadUrl: `/clips/${filename}`,
    filename,
  });

  // Auto-delete clip after 30 minutes
  setTimeout(() => { try { fs.unlinkSync(outPath); } catch {} delete JOBS[jobId]; }, 30 * 60 * 1000);
}

// Fallback: download full video then let ffmpeg trim
function fallbackDownload({ url, quality, tmpPath, jobId }) {
  return new Promise((resolve, reject) => {
    const args = [
      '--no-playlist', '--no-warnings',
      '-f', `bestvideo[height<=${quality}][ext=mp4]+bestaudio[ext=m4a]/best[height<=${quality}]`,
      '--merge-output-format', 'mp4',
      '-o', tmpPath, url,
    ];
    JOBS[jobId].status = 'Downloading full video (fallback)…';
    const proc = spawn(YTDLP, args);
    proc.stderr.on('data', d => {
      const m = d.toString().match(/(\d+\.\d+)%/);
      if (m) JOBS[jobId].progress = 10 + Math.round(parseFloat(m[1]) * 0.4);
    });
    proc.on('close', code => code === 0 ? resolve() : reject(new Error('yt-dlp download failed')));
    proc.on('error', () => reject(new Error('yt-dlp not found')));
  });
}

// ─── HELPERS ──────────────────────────────────────────────────
function tsToSec(ts) {
  if (typeof ts === 'number') return ts;
  const parts = String(ts).split(':').map(Number);
  if (parts.length === 3) return parts[0]*3600 + parts[1]*60 + parts[2];
  return (parts[0]||0)*60 + (parts[1]||0);
}

function cleanup(file) {
  try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch {}
}

module.exports = { clipVideo, getClipStatus };
