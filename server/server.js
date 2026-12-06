require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/authRoutes');
const customerRoutes = require('./routes/customerRoutes');
const parseRoutes = require('./routes/parseRoutes');
const apiKeyRoutes = require('./routes/apiKeyRoutes');
const extensionRoutes = require('./routes/extensionRoutes');
const Auth = require('./middleware/auth');
const db = require('./config/db');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Ensure upload directories exist
const uploadsDir = path.join(__dirname, 'uploads');
['photos', 'signatures', 'temp'].forEach(sub => {
  const p = path.join(uploadsDir, sub);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

// Serve uploaded media
app.use('/uploads', express.static(uploadsDir));

// Serve SPA Frontend
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/parse', parseRoutes);
app.use('/api/keys', apiKeyRoutes);
app.use('/api/v1/extension', extensionRoutes);

// Dashboard live statistics & tracked applications
app.get('/api/dashboard/stats', Auth.verifyToken, (req, res) => {
  res.json({
    success: true,
    stats: db.getDashboardStats()
  });
});

// Photomaker Ephemeral Mobile QR Relay (in-memory only, auto-purged after desktop fetch or 15 min TTL)
const photoMakerRelayStore = new Map();
setInterval(() => {
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [k, v] of photoMakerRelayStore.entries()) {
    if (v.createdAt < cutoff) photoMakerRelayStore.delete(k);
  }
}, 60 * 1000).unref();

app.post('/api/photomaker/session/:token/upload', (req, res) => {
  const token = String(req.params.token || '');
  if (!/^pm_[a-zA-Z0-9_-]{12,64}$/.test(token)) {
    return res.status(400).json({ success: false, message: 'Invalid Photomaker session token.' });
  }
  const dataUrl = String(req.body?.dataUrl || '');
  if (!/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(dataUrl) || dataUrl.length > 14 * 1024 * 1024) {
    return res.status(400).json({ success: false, message: 'Invalid or oversized image data.' });
  }
  photoMakerRelayStore.set(token, {
    dataUrl,
    uploadedAt: new Date().toISOString(),
    createdAt: Date.now()
  });
  res.json({ success: true, message: 'Photo sent to desktop Photomaker!' });
});

app.get('/api/photomaker/session/:token', Auth.verifyToken, (req, res) => {
  const token = String(req.params.token || '');
  const entry = photoMakerRelayStore.get(token);
  if (!entry) return res.json({ success: true, ready: false });
  photoMakerRelayStore.delete(token);
  res.json({ success: true, ready: true, dataUrl: entry.dataUrl, uploadedAt: entry.uploadedAt });
});

app.delete('/api/photomaker/session/:token', Auth.verifyToken, (req, res) => {
  photoMakerRelayStore.delete(String(req.params.token || ''));
  res.json({ success: true });
});

// Photomaker AI Studio Generator (2 Prompt Modes: Formal Shirt without Tie / Clear Studio Photo)
app.post('/api/photomaker/ai-studio', Auth.verifyToken, async (req, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const mode = String(req.body?.mode || 'formal-shirt');
    const customPrompt = String(req.body?.customPrompt || '').trim();
    const apiKey = String(req.body?.geminiApiKey || req.headers['x-gemini-key'] || process.env.GEMINI_API_KEY || '').trim();

    const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!m) {
      return res.status(400).json({ success: false, message: 'Invalid image data.' });
    }
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        code: 'NO_GEMINI_KEY',
        message: 'Gemini API Key not configured. Enter your Google AI Studio API Key in Photomaker AI Settings.'
      });
    }

    const PROMPT_FORMAL_SHIRT =
      'In this photo, you will wear a shirt without a tie, the background will be pure white, your head will be slightly straight, and the photo will be a passport size photo. Preserve the exact facial identity, eyes, eyebrows, nose, mouth, ears, and hair of the person with crisp studio portrait lighting.';
    const PROMPT_CLEAR_PHOTO =
      'In this photo, clear this photo, the background will be pure white, your head will be slightly straight, and the photo will be a passport size photo. Preserve the exact facial identity and original clothing of the person with sharp studio clarity and clean even lighting.';

    const promptText = customPrompt || (mode === 'clear-photo' ? PROMPT_CLEAR_PHOTO : PROMPT_FORMAL_SHIRT);
    const models = ['gemini-2.5-flash-image', 'gemini-2.5-flash-image-preview', 'gemini-2.0-flash-exp-image-generation'];
    let lastErr = 'Gemini image model did not return an image.';

    for (const model of models) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const gRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: promptText },
                  { inlineData: { mimeType: m[1], data: m[2] } }
                ]
              }
            ],
            generationConfig: {
              responseModalities: ['IMAGE', 'TEXT']
            }
          })
        });
        const gData = await gRes.json().catch(() => ({}));
        if (!gRes.ok) {
          lastErr = gData?.error?.message || `Gemini HTTP ${gRes.status}`;
          continue;
        }
        const parts = gData?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
        const inline = imgPart?.inlineData || imgPart?.inline_data;
        if (inline?.data) {
          const outMime = inline.mimeType || inline.mime_type || 'image/png';
          return res.json({
            success: true,
            modelUsed: model,
            dataUrl: `data:${outMime};base64,${inline.data}`
          });
        }
        const txtPart = parts.find((p) => p.text)?.text;
        if (txtPart) lastErr = txtPart.slice(0, 200);
      } catch (err) {
        lastErr = err.message;
      }
    }

    return res.status(502).json({ success: false, message: `AI Studio generation failed: ${lastErr}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'GovJob Autofill Cloud & Parser API',
    time: new Date().toISOString()
  });
});

// Fallback to SPA index.html for frontend client routing
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  next();
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`  GovJob AutoFill Server running on http://localhost:${PORT}`);
  console.log(`  Default Admin: admin / Admin@123456`);
  console.log(`  Default Employee: employee / Employee@123456`);
  console.log(`====================================================`);
});
