import { useState, useCallback } from 'react';
import './YouTubeDownloader.css';

const API = process.env.REACT_APP_API_URL || '';

export default function YouTubeDownloader() {
  const [channelUrl, setChannelUrl] = useState('');
  const [maxVideos, setMaxVideos] = useState(10);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, videoId: null });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleStart = useCallback(async () => {
    const url = channelUrl.trim();
    if (!url) {
      setError('Please enter a YouTube channel URL.');
      return;
    }
    const max = Math.min(100, Math.max(1, Number(maxVideos) || 10));
    setError('');
    setResult(null);
    setProgress({ current: 0, total: max, videoId: null });
    setLoading(true);

    try {
      const res = await fetch(`${API}/api/youtube/channel-metadata`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelUrl: url,
          maxVideos: max,
          saveAsFilename: url.includes('veritasium') ? 'veritasium.json' : null,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        let errMsg = text || res.statusText;
        try {
          const j = JSON.parse(text);
          if (j.error) errMsg = j.error;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let data = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const msg = JSON.parse(trimmed);
            if (msg.type === 'progress') {
              setProgress({
                current: msg.current,
                total: msg.total,
                videoId: msg.videoId || null,
              });
            } else if (msg.type === 'done') {
              data = msg.data;
            } else if (msg.type === 'error') {
              throw new Error(msg.message);
            }
          } catch (e) {
            if (e instanceof SyntaxError) continue;
            throw e;
          }
        }
      }
      if (buffer.trim()) {
        try {
          const msg = JSON.parse(buffer.trim());
          if (msg.type === 'done') data = msg.data;
        } catch (_) {}
      }

      setResult(data || []);
      setProgress((p) => ({ ...p, current: p.total }));
    } catch (err) {
      setError(err.message || 'Download failed');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [channelUrl, maxVideos]);

  const handleDownloadJson = useCallback(() => {
    if (!result || !Array.isArray(result)) return;
    const blob = new Blob([JSON.stringify({ channelUrl: channelUrl.trim(), maxVideos, videos: result }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'channel-metadata.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }, [result, channelUrl, maxVideos]);

  const progressPercent = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="yt-downloader">
      <div className="yt-downloader-card">
        <h1 className="yt-downloader-title">YouTube Channel Download</h1>
        <p className="yt-downloader-subtitle">Fetch metadata and transcripts for channel videos</p>

        <div className="yt-downloader-form">
          <label className="yt-downloader-label">Channel URL</label>
          <input
            type="url"
            className="yt-downloader-input"
            placeholder="https://www.youtube.com/@veritasium"
            value={channelUrl}
            onChange={(e) => setChannelUrl(e.target.value)}
            disabled={loading}
          />

          <label className="yt-downloader-label">Max Videos (1–100)</label>
          <input
            type="number"
            className="yt-downloader-input yt-downloader-number"
            min={1}
            max={100}
            value={maxVideos}
            onChange={(e) => setMaxVideos(e.target.value)}
            disabled={loading}
          />

          {error && <p className="yt-downloader-error">{error}</p>}

          <button
            type="button"
            className="yt-downloader-btn"
            onClick={handleStart}
            disabled={loading}
          >
            {loading ? 'Downloading…' : 'Start Download'}
          </button>
        </div>

        {loading && (
          <div className="yt-downloader-progress-wrap">
            <div className="yt-downloader-progress-bar">
              <div
                className="yt-downloader-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="yt-downloader-progress-text">
              Video {progress.current} of {progress.total}
              {progress.videoId && ` · ${progress.videoId}`}
            </p>
          </div>
        )}

        {!loading && result && result.length > 0 && (
          <div className="yt-downloader-result">
            <p className="yt-downloader-result-summary">
              Downloaded metadata for {result.length} video{result.length !== 1 ? 's' : ''}.
            </p>
            <button type="button" className="yt-downloader-btn yt-downloader-download-btn" onClick={handleDownloadJson}>
              Download JSON
            </button>
          </div>
        )}

        {!loading && result && result.length === 0 && !error && (
          <p className="yt-downloader-result-summary">No videos found for this channel.</p>
        )}
      </div>
    </div>
  );
}
