/**
 * SnapCut — Backend Server
 * Node.js + Express + yt-dlp + FFmpeg + Claude AI
 */

'use strict';

const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const fs         = require('fs');
const { v4: uuid } = require('uuid');
require('dotenv').config();

const { getVideoInfo }  = require('./routes/info');
const { analyzeVideo }  = require('./routes/analyze');
const { clipVideo, getClipStatus } = require('./routes/clip');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── MIDDLEWARE ───────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..'))); // serve frontend

// Ensure output dirs exist
['uploads','clips'].forEach(dir => {
  const full = path.join(__dirname, '..', dir);
  if (!fs.existsSync(full)) fs.mkdirSync(full, { recursive: true });
});

// ─── API ROUTES ───────────────────────────────────────────────
app.get('/api/info',            getVideoInfo);
app.post('/api/analyze',        analyzeVideo);
app.post('/api/clip',           clipVideo);
app.get('/api/clip/status/:id', getClipStatus);

// Serve clips for download
app.use('/clips', express.static(path.join(__dirname, '..', 'clips')));

// ─── HEALTH CHECK ─────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ─── CATCH-ALL → index.html ───────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

// ─── START ────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅ SnapCut server running at http://localhost:${PORT}\n`);
  console.log(`   API key set: ${!!process.env.ANTHROPIC_API_KEY}`);
  console.log(`   yt-dlp path: ${process.env.YTDLP_PATH || 'yt-dlp (system)'}`);
  console.log(`   ffmpeg path: ${process.env.FFMPEG_PATH || 'ffmpeg (system)'}\n`);
});

module.exports = app;
