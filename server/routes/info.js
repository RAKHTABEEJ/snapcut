/**
 * GET /api/info?url=<youtube-url>
 * Returns video metadata using yt-dlp --dump-json
 */

'use strict';

const { execFile } = require('child_process');
const path         = require('path');

const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';

function getVideoInfo(req, res) {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url parameter' });

  const args = [
    '--dump-json',
    '--no-playlist',
    '--no-warnings',
    '--quiet',
    url,
  ];

  execFile(YTDLP, args, { timeout: 30000 }, (err, stdout, stderr) => {
    if (err) {
      console.error('[info] yt-dlp error:', err.message);
      // Fallback: return minimal info from oEmbed
      return fetchOEmbed(url, res);
    }
    try {
      const info = JSON.parse(stdout.trim());
      res.json({
        title:       info.title       || 'Unknown',
        channel:     info.channel     || info.uploader || 'Unknown',
        duration:    info.duration    || 0,
        view_count:  info.view_count  || 0,
        description: (info.description || '').slice(0, 2000),
        upload_date: info.upload_date || '',
        tags:        (info.tags || []).slice(0, 10),
        videoId:     info.id          || '',
        webpage_url: info.webpage_url || url,
      });
    } catch (parseErr) {
      fetchOEmbed(url, res);
    }
  });
}

// oEmbed fallback when yt-dlp not available
function fetchOEmbed(url, res) {
  const https = require('https');
  const oUrl  = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
  https.get(oUrl, r => {
    let body = '';
    r.on('data', d => body += d);
    r.on('end', () => {
      try {
        const d = JSON.parse(body);
        res.json({
          title:       d.title        || 'Unknown',
          channel:     d.author_name  || 'Unknown',
          duration:    0,
          view_count:  0,
          description: '',
          upload_date: '',
          tags:        [],
          videoId:     '',
          webpage_url: url,
        });
      } catch {
        res.status(422).json({ error: 'Could not fetch video info. Is yt-dlp installed?' });
      }
    });
  }).on('error', () => {
    res.status(422).json({ error: 'Could not reach YouTube. Check your network.' });
  });
}

module.exports = { getVideoInfo };
