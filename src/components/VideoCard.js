import './VideoCard.css';

export default function VideoCard({ videoId, title, thumbnailUrl }) {
  const url = videoId
    ? `https://www.youtube.com/watch?v=${videoId}`
    : null;
  const thumb = thumbnailUrl || (videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : null);

  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="video-card"
    >
      {thumb && (
        <div className="video-card-thumb">
          <img src={thumb} alt="" />
          <span className="video-card-play">▶</span>
        </div>
      )}
      <div className="video-card-title">{title || 'Watch video'}</div>
    </a>
  );
}
