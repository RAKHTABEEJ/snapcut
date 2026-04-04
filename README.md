# SnapCut — AI YouTube Shorts Creator

> Turn any YouTube video into viral 9:16 Shorts using Claude AI + FFmpeg.

---

## What It Does

1. Paste a YouTube URL
2. Pick style (Viral Hook / Educational / Funny…) and duration (15s–90s)
3. Claude AI analyses the video and suggests the best moments
4. Server downloads + clips + converts to 9:16 vertical MP4
5. You download and post to YouTube Shorts / Instagram Reels / TikTok

---

## File Structure

```
snapcut/
├── index.html              ← Main frontend page
├── css/
│   └── style.css           ← All styles
├── js/
│   └── script.js           ← Frontend logic
├── server/
│   ├── server.js           ← Express server entry point
│   └── routes/
│       ├── info.js         ← GET /api/info  (video metadata)
│       ├── analyze.js      ← POST /api/analyze (Claude AI)
│       └── clip.js         ← POST /api/clip (yt-dlp + FFmpeg)
├── clips/                  ← Generated MP4 clips (auto-created)
├── uploads/                ← Temp downloads (auto-created)
├── package.json
├── .env.example            ← Copy to .env and fill in
└── .gitignore
```

---

## Prerequisites

Install these before running SnapCut:

### 1. Node.js 18+
Download from https://nodejs.org  
Verify: `node --version`

### 2. yt-dlp
```bash
# Linux/Mac
pip install yt-dlp
# or: brew install yt-dlp

# Windows
winget install yt-dlp
# or download yt-dlp.exe from https://github.com/yt-dlp/yt-dlp/releases

# Verify
yt-dlp --version
```

### 3. FFmpeg
```bash
# Linux
sudo apt install ffmpeg

# Mac
brew install ffmpeg

# Windows
winget install ffmpeg
# or download from https://ffmpeg.org/download.html and add to PATH

# Verify
ffmpeg -version
```

### 4. Anthropic API Key
- Go to https://console.anthropic.com
- Create an account and generate an API key
- Add credits (starts at $5)

---

## Local Setup (Run on Your Computer)

```bash
# 1. Clone / download this project
cd snapcut

# 2. Install Node dependencies
npm install

# 3. Create your .env file
cp .env.example .env

# 4. Edit .env and add your Anthropic API key
nano .env      # or open in any text editor

# 5. Start the server
npm start

# 6. Open in browser
open http://localhost:3000
```

That's it! The site runs locally.

---

## Going Live — Deployment Options

### Option A: Railway (Easiest — Recommended for Beginners)

1. Sign up at https://railway.app (free tier available)
2. Click "New Project" → "Deploy from GitHub"
3. Push your code to GitHub first:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USER/snapcut.git
   git push -u origin main
   ```
4. In Railway: connect your GitHub repo
5. Go to "Variables" tab → add:
   - `ANTHROPIC_API_KEY` = your key
   - `PORT` = 3000
6. Railway auto-detects Node.js and deploys
7. **Important**: yt-dlp and FFmpeg must be added as Nixpacks:
   - Create a `nixpacks.toml` file (see below)

**nixpacks.toml** (create this file in root):
```toml
[phases.setup]
nixPkgs = ["yt-dlp", "ffmpeg"]
```

---

### Option B: Render.com

1. Sign up at https://render.com
2. "New Web Service" → connect GitHub repo
3. Build Command: `npm install`
4. Start Command: `node server/server.js`
5. Add environment variables in dashboard
6. Add a `render.yaml` for yt-dlp + ffmpeg:

**render.yaml**:
```yaml
services:
  - type: web
    name: snapcut
    env: node
    buildCommand: "apt-get install -y ffmpeg && pip install yt-dlp && npm install"
    startCommand: "node server/server.js"
    envVars:
      - key: ANTHROPIC_API_KEY
        sync: false
      - key: NODE_ENV
        value: production
```

---

### Option C: VPS (DigitalOcean / Linode / AWS EC2)

**Full control — best for production.**

```bash
# 1. Create Ubuntu 22.04 server (min 1GB RAM)
# 2. SSH into it:
ssh root@YOUR_SERVER_IP

# 3. Install Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 4. Install ffmpeg + yt-dlp
sudo apt install -y ffmpeg python3-pip
pip install yt-dlp

# 5. Clone your project
git clone https://github.com/YOUR_USER/snapcut.git
cd snapcut
npm install

# 6. Set up .env
cp .env.example .env
nano .env   # add ANTHROPIC_API_KEY

# 7. Install PM2 (process manager)
npm install -g pm2
pm2 start server/server.js --name snapcut
pm2 save
pm2 startup

# 8. Install Nginx + SSL
sudo apt install -y nginx
sudo snap install --classic certbot

# 9. Configure Nginx reverse proxy
sudo nano /etc/nginx/sites-available/snapcut
```

**Nginx config** (`/etc/nginx/sites-available/snapcut`):
```nginx
server {
    server_name yourdomain.com www.yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 500M;
        proxy_read_timeout 300s;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/snapcut /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Get SSL certificate (HTTPS)
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

---

## Custom Domain

1. Buy a domain at Namecheap / GoDaddy / Cloudflare (~₹800/year)
2. Point DNS to your server IP:
   - A record: `@` → `YOUR_IP`
   - A record: `www` → `YOUR_IP`
3. DNS propagates in 15 min – 48 hours
4. Run certbot for HTTPS (see above)

---

## Cost Estimate

| Item                  | Cost                        |
|-----------------------|-----------------------------|
| DigitalOcean Droplet  | ~$6/month (1GB RAM)         |
| Domain name           | ~₹800–1500/year             |
| Anthropic API         | ~$0.003 per analysis        |
| yt-dlp + FFmpeg       | Free                        |
| **Total**             | **~$8/month + pay per use** |

---

## Important Legal Notes

- **YouTube Terms of Service**: Downloading YouTube videos may violate YouTube's ToS for commercial redistribution. This tool is intended for personal/educational use.
- **Copyright**: Only clip and redistribute content you own or have permission to use.
- **Rate limits**: YouTube may block excessive download requests. Use responsibly.
- **API costs**: Anthropic charges per token. Monitor usage at console.anthropic.com.

---

## Troubleshooting

| Problem                    | Fix                                           |
|----------------------------|-----------------------------------------------|
| `yt-dlp not found`         | Run `pip install yt-dlp` and restart          |
| `ffmpeg not found`         | Install FFmpeg and add to PATH                |
| `ANTHROPIC_API_KEY not set`| Create `.env` with your key                   |
| `Cannot fetch video info`  | Some videos are age-restricted or private     |
| Clip generation hangs      | Large videos take time; check server RAM      |
| Port 3000 in use           | Change `PORT=3001` in `.env`                  |

---

## Future Enhancements

- [ ] Add captions/subtitles overlay via Whisper AI
- [ ] User accounts and history
- [ ] Batch processing (multiple videos)
- [ ] Social media direct publish (YouTube API, Instagram Graph API)
- [ ] Mobile app (React Native)
- [ ] Watermark customisation

---

Built with ❤ using Node.js, Express, Claude AI (Anthropic), yt-dlp, and FFmpeg.
