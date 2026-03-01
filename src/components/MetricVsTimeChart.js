import { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import './MetricVsTimeChart.css';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="metric-time-tooltip">
      <p className="metric-time-tooltip-label">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey}>{p.name}: <strong>{Number(p.value).toLocaleString()}</strong></p>
      ))}
    </div>
  );
}

export default function MetricVsTimeChart({ data, metricKey = 'value', title }) {
  const [enlarged, setEnlarged] = useState(false);

  if (!data?.length) return null;

  const chartData = data.map((d) => ({
    ...d,
    timeLabel: d.label || d.time?.slice(0, 10) || '',
  }));

  const handleDownload = (e) => {
    e.stopPropagation();
    const canvas = document.querySelector('.metric-vs-time-chart canvas');
    if (canvas) {
      const link = document.createElement('a');
      link.download = `metric-vs-time-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } else {
      const svg = document.querySelector('.metric-vs-time-chart .recharts-wrapper svg');
      if (svg) {
        const clone = svg.cloneNode(true);
        const svgData = new XMLSerializer().serializeToString(clone);
        const blob = new Blob([svgData], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `metric-vs-time-${Date.now()}.svg`;
        a.click();
        URL.revokeObjectURL(url);
      }
    }
  };

  const chart = (
    <div className="metric-vs-time-chart" onClick={() => setEnlarged(true)}>
      {title && <p className="metric-vs-time-title">{title}</p>}
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
          <XAxis
            dataKey="timeLabel"
            tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }}
            axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={55}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Line
            type="monotone"
            dataKey="value"
            name={metricKey}
            stroke="#818cf8"
            strokeWidth={2}
            dot={{ fill: '#818cf8', r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="metric-vs-time-actions">
        <button type="button" className="metric-vs-time-btn" onClick={handleDownload}>
          Download
        </button>
        <button type="button" className="metric-vs-time-btn" onClick={(e) => { e.stopPropagation(); setEnlarged(true); }}>
          Enlarge
        </button>
      </div>
    </div>
  );

  return (
    <>
      {chart}
      {enlarged && (
        <div className="metric-vs-time-modal" onClick={() => setEnlarged(false)}>
          <div className="metric-vs-time-modal-content" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="metric-vs-time-modal-close" onClick={() => setEnlarged(false)} aria-label="Close">
              ×
            </button>
            <div className="metric-vs-time-modal-chart">
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={chartData} margin={{ top: 8, right: 24, left: 8, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
                  <XAxis dataKey="timeLabel" tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 12 }} />
                  <YAxis tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }} axisLine={false} tickLine={false} width={60} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="value" name={metricKey} stroke="#818cf8" strokeWidth={2} dot={{ fill: '#818cf8', r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <button type="button" className="metric-vs-time-btn metric-vs-time-modal-download" onClick={handleDownload}>
              Download
            </button>
          </div>
        </div>
      )}
    </>
  );
}
