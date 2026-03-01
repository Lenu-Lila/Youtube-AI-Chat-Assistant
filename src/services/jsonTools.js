// ── JSON tool declarations (for YouTube / array-of-objects data) ─────────────
// Use exact column/key names as they appear in the data (e.g. viewCount, duration, publishedAt).

const KEY_NOTE = 'Use the exact key name from the JSON data (e.g. viewCount, likeCount, duration, publishedAt, title).';

export const JSON_TOOL_DECLARATIONS = [
  {
    name: 'compute_stats_json',
    description:
      'Calculate descriptive statistics for a numeric column in the JSON data. ' +
      'Returns mean, standard deviation (population), median, min, max, count. ' +
      'Use for columns like viewCount, likeCount, commentCount, or duration (interpret duration as seconds if in ISO 8601 format). ' +
      KEY_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        column: {
          type: 'STRING',
          description: 'Exact key name for the numeric column (e.g. viewCount, likeCount, duration).',
        },
      },
      required: ['column'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot a numeric metric (e.g. views, likes) vs time for the videos. ' +
      'Use when the user asks for a chart of views over time, likes over time, etc. ' +
      KEY_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        metric_key: {
          type: 'STRING',
          description: 'Exact key for the metric to plot on Y axis (e.g. viewCount, likeCount).',
        },
        time_key: {
          type: 'STRING',
          description: 'Exact key for the date/time (e.g. publishedAt).',
        },
      },
      required: ['metric_key', 'time_key'],
    },
  },
  {
    name: 'play_video',
    description:
      'Show a clickable video card for one video. Use when the user asks to "play the most viewed video", "play the first video", "play the top video", etc. ' +
      'Pass the single video object (or the first from a sorted list) with videoId, title, and thumbnailUrl. ' +
      'Returns a card the user can click to open the video on YouTube.',
    parameters: {
      type: 'OBJECT',
      properties: {
        videoId: { type: 'STRING', description: 'YouTube video ID.' },
        title: { type: 'STRING', description: 'Video title.' },
        thumbnailUrl: {
          type: 'STRING',
          description: 'URL of the thumbnail image (e.g. https://i.ytimg.com/vi/VIDEO_ID/default.jpg).',
        },
      },
      required: ['videoId', 'title'],
    },
  },
  {
    name: 'generateImage',
    description:
      'Generate an image based on a text prompt and an optional anchor/reference image the user provided. ' +
      'Call this when the user asks to create, generate, or modify an image (e.g. "make this look like a painting", "generate an image of..."). ' +
      'The anchor image is the image the user attached to their message.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: 'Detailed text description of the image to generate, including style and content.',
        },
      },
      required: ['prompt'],
    },
  },
];

// ── Parse ISO 8601 duration (e.g. PT15M33S) to seconds ─────────────────────
function parseDurationISO8601(str) {
  if (str == null || typeof str !== 'string') return NaN;
  const match = str.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
  if (!match) return NaN;
  const h = parseInt(match[1] || 0, 10);
  const m = parseInt(match[2] || 0, 10);
  const s = parseInt(match[3] || 0, 10);
  return h * 3600 + m * 60 + s;
}

// ── Resolve column name (case-insensitive, common aliases) ───────────────────
function resolveKey(rows, name) {
  if (!rows.length || !name) return name;
  const keys = Object.keys(rows[0]);
  if (keys.includes(name)) return name;
  const norm = (s) => s.toLowerCase().replace(/[\s_-]+/g, '');
  const target = norm(name);
  const found = keys.find((k) => norm(k) === target);
  return found || name;
}

// ── Extract numeric values; support duration in ISO 8601 ────────────────────
function numericValues(rows, col) {
  const raw = rows.map((r) => r[col]);
  const isDuration = /duration/i.test(col);
  if (isDuration) {
    return raw.map((v) => {
      if (typeof v === 'number' && !isNaN(v)) return v;
      const sec = parseDurationISO8601(String(v ?? ''));
      return sec;
    }).filter((v) => !isNaN(v) && v >= 0);
  }
  return raw.map((v) => parseFloat(v)).filter((v) => !isNaN(v));
}

function median(sorted) {
  if (!sorted.length) return null;
  const s = [...sorted].sort((a, b) => a - b);
  return s.length % 2 === 0
    ? (s[s.length / 2 - 1] + s[s.length / 2]) / 2
    : s[Math.floor(s.length / 2)];
}

const fmt = (n) => (n != null ? +Number(n).toFixed(4) : null);

/**
 * Execute a JSON tool. For generateImage, pass anchorImage (base64) and callApi (async function).
 * @param {string} toolName
 * @param {object} args
 * @param {object[]} jsonRows - array of objects (e.g. videos)
 * @param {{ data: string, mimeType: string }[]} [anchorImages] - optional images from user message
 * @param {(prompt: string, anchorBase64?: string) => Promise<{ data: string, mimeType: string }>} [generateImageApi]
 */
export function executeJsonTool(toolName, args, jsonRows, anchorImages = [], generateImageApi = null) {
  const rows = jsonRows || [];
  const headers = rows.length ? Object.keys(rows[0]) : [];

  switch (toolName) {
    case 'compute_stats_json': {
      const col = resolveKey(rows, args.column);
      const vals = numericValues(rows, col);
      if (!vals.length)
        return { error: `No numeric values in "${col}". Keys: ${headers.join(', ')}` };
      const n = vals.length;
      const mean = vals.reduce((a, b) => a + b, 0) / n;
      const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
      const std = Math.sqrt(variance);
      const sorted = [...vals].sort((a, b) => a - b);
      return {
        column: col,
        count: n,
        mean: fmt(mean),
        std: fmt(std),
        median: fmt(median(sorted)),
        min: Math.min(...vals),
        max: Math.max(...vals),
      };
    }

    case 'plot_metric_vs_time': {
      const metricKey = resolveKey(rows, args.metric_key);
      const timeKey = resolveKey(rows, args.time_key);
      const data = rows
        .map((r) => {
          const t = r[timeKey];
          const v = typeof r[metricKey] === 'number' ? r[metricKey] : parseFloat(r[metricKey]);
          if (t == null || isNaN(v)) return null;
          const dateStr = typeof t === 'string' ? t : String(t);
          return { time: dateStr, value: v, label: dateStr.slice(0, 10) };
        })
        .filter(Boolean)
        .sort((a, b) => new Date(a.time) - new Date(b.time));
      if (!data.length)
        return { error: `No valid data for metric "${metricKey}" and time "${timeKey}".` };
      return {
        _chartType: 'metric_vs_time',
        metricKey,
        timeKey,
        data,
      };
    }

    case 'play_video': {
      const videoId = args.videoId;
      let thumbnailUrl = args.thumbnailUrl;
      if (!thumbnailUrl && videoId)
        thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
      return {
        _chartType: 'play_video',
        videoId,
        title: args.title || 'Video',
        thumbnailUrl: thumbnailUrl || '',
      };
    }

    case 'generateImage': {
      if (typeof generateImageApi !== 'function')
        return { error: 'Image generation is not available.' };
      const anchorBase64 = anchorImages?.length ? anchorImages[0].data : undefined;
      return {
        _chartType: 'generateImage',
        _generateImagePayload: { prompt: args.prompt, anchorBase64 },
      };
    }

    default:
      return { error: `Unknown JSON tool: ${toolName}` };
  }
}
