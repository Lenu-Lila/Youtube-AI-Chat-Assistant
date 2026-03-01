require('dotenv').config();
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const express = require('express');
const path = require('path');
const fs = require('fs');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { google } = require('googleapis');
const { YoutubeTranscript } = require('youtube-transcript');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI;
const DB = 'chatapp';

let db;

async function connect() {
  const client = await MongoClient.connect(URI);
  db = client.db(DB);
  console.log('MongoDB connected');
}

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3000" style="color:#ffd700">localhost:3000</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', async (req, res) => {
  try {
    const usersCount = await db.collection('users').countDocuments();
    const sessionsCount = await db.collection('sessions').countDocuments();
    res.json({ usersCount, sessionsCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users ────────────────────────────────────────────────────────────────────

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, email, firstName, lastName } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    await db.collection('users').insertOne({
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: firstName ? String(firstName).trim() : '',
      lastName: lastName ? String(lastName).trim() : '',
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await db
      .collection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: s._id.toString(),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await db.collection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: result.insertedId.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await db.collection('sessions').deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', async (req, res) => {
  try {
    const { title } = req.body;
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await db
      .collection('sessions')
      .findOne({ _id: new ObjectId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube Channel Metadata ─────────────────────────────────────────────────

function parseChannelInput(urlOrHandle) {
  const s = String(urlOrHandle).trim();
  const handleMatch = s.match(/youtube\.com\/@([^/?\s]+)/i) || s.match(/^@?([^/?\s]+)$/);
  if (handleMatch) {
    const handle = handleMatch[1].startsWith('@') ? handleMatch[1] : `@${handleMatch[1]}`;
    return { type: 'handle', value: handle };
  }
  const channelMatch = s.match(/youtube\.com\/channel\/(UC[\w-]+)/i);
  if (channelMatch) return { type: 'channelId', value: channelMatch[1] };
  return null;
}

app.post('/api/youtube/channel-metadata', async (req, res) => {
  const apiKey = process.env.REACT_APP_YOUTUBE_API_KEY || process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'YouTube API key not configured (YOUTUBE_API_KEY or REACT_APP_YOUTUBE_API_KEY)' });
  }

  const { channelUrl, maxVideos = 10, saveAsFilename } = req.body;
  const max = Math.min(100, Math.max(1, Number(maxVideos) || 10));
  const parsed = parseChannelInput(channelUrl || '');
  if (!parsed) {
    return res.status(400).json({ error: 'Invalid channel URL. Use e.g. https://www.youtube.com/@handle or https://www.youtube.com/channel/UC...' });
  }

  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders && res.flushHeaders();

  const send = (obj) => {
    res.write(JSON.stringify(obj) + '\n');
  };

  try {
    const youtube = google.youtube({ version: 'v3', auth: apiKey });
    let channelId = null;

    if (parsed.type === 'channelId') {
      channelId = parsed.value;
    } else {
      const channelsRes = await youtube.channels.list({
        part: 'snippet,contentDetails',
        forHandle: parsed.value,
      });
      const ch = channelsRes.data.items?.[0];
      if (!ch) {
        send({ type: 'error', message: 'Channel not found for: ' + parsed.value });
        return res.end();
      }
      channelId = ch.id;
    }

    const channelRes = await youtube.channels.list({
      part: 'snippet,contentDetails',
      id: channelId,
    });
    const channel = channelRes.data.items?.[0];
    const uploadsId = channel?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) {
      send({ type: 'error', message: 'Could not get uploads playlist for channel' });
      return res.end();
    }

    const videoIds = [];
    let nextPageToken = null;
    do {
      const listRes = await youtube.playlistItems.list({
        part: 'snippet',
        playlistId: uploadsId,
        maxResults: Math.min(50, max - videoIds.length),
        pageToken: nextPageToken || undefined,
      });
      const items = listRes.data.items || [];
      for (const item of items) {
        const id = item.snippet?.resourceId?.videoId;
        if (id) videoIds.push(id);
        if (videoIds.length >= max) break;
      }
      nextPageToken = listRes.data.nextPageToken || null;
      if (videoIds.length >= max || !nextPageToken) break;
    } while (true);

    const limitedIds = videoIds.slice(0, max);
    const results = [];

    for (let i = 0; i < limitedIds.length; i++) {
      const videoId = limitedIds[i];
      send({ type: 'progress', current: i + 1, total: limitedIds.length, videoId });

      const videoRes = await youtube.videos.list({
        part: 'snippet,contentDetails,statistics',
        id: videoId,
      });
      const v = videoRes.data.items?.[0];
      const snippet = v?.snippet || {};
      const stats = v?.statistics || {};
      const contentDetails = v?.contentDetails || {};

      let transcript = null;
      try {
        const segments = await YoutubeTranscript.fetchTranscript(videoId);
        transcript = Array.isArray(segments)
          ? segments.map((seg) => ({
              text: seg.text,
              offset: seg.offset,
              duration: seg.duration,
            }))
          : null;
        if (transcript && transcript.length > 0) {
          const fullText = transcript.map((t) => t.text).join(' ');
          transcript = { segments: transcript, fullText };
        }
      } catch (_) {
        transcript = null;
      }

      results.push({
        videoId,
        title: snippet.title || '',
        description: snippet.description || '',
        publishedAt: snippet.publishedAt || null,
        duration: contentDetails.duration || null,
        viewCount: stats.viewCount ? String(stats.viewCount) : null,
        likeCount: stats.likeCount ? String(stats.likeCount) : null,
        commentCount: stats.commentCount ? String(stats.commentCount) : null,
        transcript,
      });
    }

    send({ type: 'done', data: results });

    if (saveAsFilename && typeof saveAsFilename === 'string') {
      const safeName = path.basename(saveAsFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
      const publicDir = path.join(__dirname, '..', 'public');
      const filePath = path.join(publicDir, safeName);
      try {
        if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
        fs.writeFileSync(
          filePath,
          JSON.stringify({ channelUrl, maxVideos: max, videos: results }, null, 2),
          'utf8'
        );
      } catch (e) {
        console.error('Failed to write public file:', e.message);
      }
    }

    res.end();
  } catch (err) {
    send({ type: 'error', message: err.message || String(err) });
    res.end();
  }
});

// ── Generate Image (anchor + prompt) ─────────────────────────────────────────
app.post('/api/generate-image', async (req, res) => {
  try {
    const apiKey = process.env.REACT_APP_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Gemini API key not configured' });
    }
    const { prompt, anchorBase64 } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt is required' });
    }
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const parts = [{ text: `Generate an image: ${prompt}. Respond with only the generated image, no text.` }];
    if (anchorBase64) {
      parts.unshift({
        inlineData: {
          mimeType: 'image/png',
          data: anchorBase64,
        },
      });
    }
    const result = await model.generateContent(parts);
    const response = result.response;
    const candidate = response.candidates?.[0];
    const imagePart = candidate?.content?.parts?.find((p) => p.inlineData && p.inlineData.data);
    if (imagePart?.inlineData) {
      return res.json({
        data: imagePart.inlineData.data,
        mimeType: imagePart.inlineData.mimeType || 'image/png',
      });
    }
    res.status(502).json({
      error: 'Model did not return an image. Try using an Imagen-capable API or another service for image generation.',
    });
  } catch (err) {
    console.error('[generate-image]', err.message);
    res.status(500).json({ error: err.message || 'Image generation failed' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

connect()
  .then(() => {
    app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
