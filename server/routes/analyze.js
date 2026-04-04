/**
 * POST /api/analyze
 * Uses Claude AI to find best short segments from video metadata
 */

'use strict';

const https = require('https');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const MODEL             = 'claude-sonnet-4-20250514';

async function analyzeVideo(req, res) {
  const { title, channel, duration, style, dur, count, description, tags } = req.body;

  if (!title) return res.status(400).json({ error: 'Missing video info' });
  if (!ANTHROPIC_API_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in .env' });

  const totalMin = duration ? `${Math.round(duration / 60)} minutes` : 'unknown length';
  const tagStr   = (tags || []).slice(0, 8).join(', ') || 'none';

  const prompt = `You are an expert YouTube Shorts strategist and video editor. Analyse this video and suggest the best clips.

VIDEO METADATA:
- Title: "${title}"
- Channel: ${channel}
- Duration: ${totalMin} (${duration || 0} seconds total)
- Style requested: ${style}
- Short duration target: ~${dur} seconds per clip
- Number of shorts wanted: ${count}
- Tags: ${tagStr}
- Description excerpt: ${(description || '').slice(0, 500) || 'Not available'}

TASK: Generate exactly ${count} short clip suggestions spread across the video.

RULES:
1. Timestamps must be realistic for a ${totalMin} video
2. Each clip must be approximately ${dur} seconds (within ±15s)
3. Spread clips throughout the video — don't cluster at the start
4. Start time + duration must not exceed the video length
5. Style = "${style}" — tailor every suggestion to this style
6. Viral score 1–10 based on hook strength, punchiness, shareability

Respond ONLY with a raw JSON array — no markdown, no explanation:
[
  {
    "title": "Punchy short title (max 8 words)",
    "start": "M:SS",
    "end": "M:SS",
    "why": "One sentence: why this segment works as a Short",
    "caption": "First-line hook caption text for on-screen display (≤12 words)",
    "tip": "One specific editing tip for this clip",
    "viral": 8
  }
]`;

  try {
    const data = await callClaude(prompt);
    const text = (data.content || []).map(b => b.text || '').join('');
    const clean = text.replace(/```json|```/g, '').trim();
    let segments;
    try {
      segments = JSON.parse(clean);
    } catch {
      // attempt to extract JSON array from response
      const match = clean.match(/\[[\s\S]*\]/);
      if (!match) throw new Error('Claude returned invalid JSON');
      segments = JSON.parse(match[0]);
    }

    // Sanitise
    segments = segments.slice(0, count).map((s, i) => ({
      title:   s.title   || `Short #${i + 1}`,
      start:   s.start   || '0:00',
      end:     s.end     || `0:${dur}`,
      why:     s.why     || '',
      caption: s.caption || '',
      tip:     s.tip     || '',
      viral:   Math.min(10, Math.max(1, parseInt(s.viral) || 7)),
    }));

    res.json({ segments });
  } catch (e) {
    console.error('[analyze] error:', e.message);
    res.status(500).json({ error: e.message });
  }
}

function callClaude(prompt) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model:      MODEL,
      max_tokens: 2000,
      messages:   [{ role: 'user', content: prompt }],
    });

    const options = {
      hostname: 'api.anthropic.com',
      path:     '/v1/messages',
      method:   'POST',
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'Content-Length':    Buffer.byteLength(body),
      },
    };

    const req = https.request(options, r => {
      let data = '';
      r.on('data', chunk => data += chunk);
      r.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) reject(new Error(parsed.error.message || 'Claude API error'));
          else resolve(parsed);
        } catch { reject(new Error('Invalid Claude response')); }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => reject(new Error('Claude API timeout')));
    req.setTimeout(60000);
    req.write(body);
    req.end();
  });
}

module.exports = { analyzeVideo };
