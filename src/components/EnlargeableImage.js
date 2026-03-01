import { useState } from 'react';
import './EnlargeableImage.css';

export default function EnlargeableImage({ src, alt = 'Image', mimeType = 'image/png' }) {
  const [enlarged, setEnlarged] = useState(false);

  const handleDownload = (e) => {
    e.stopPropagation();
    const a = document.createElement('a');
    a.href = src;
    a.download = `image-${Date.now()}.${mimeType.split('/')[1] || 'png'}`;
    a.click();
  };

  return (
    <>
      <div className="enlargeable-image-wrap" onClick={() => setEnlarged(true)}>
        <img src={src} alt={alt} className="enlargeable-image-thumb" />
        <div className="enlargeable-image-actions">
          <button type="button" className="enlargeable-image-btn" onClick={(e) => { e.stopPropagation(); setEnlarged(true); }}>
            Enlarge
          </button>
          <button type="button" className="enlargeable-image-btn" onClick={handleDownload}>
            Download
          </button>
        </div>
      </div>
      {enlarged && (
        <div className="enlargeable-image-modal" onClick={() => setEnlarged(false)}>
          <button type="button" className="enlargeable-image-modal-close" onClick={() => setEnlarged(false)} aria-label="Close">×</button>
          <img src={src} alt={alt} className="enlargeable-image-modal-img" onClick={(e) => e.stopPropagation()} />
          <button type="button" className="enlargeable-image-btn enlargeable-image-modal-download" onClick={handleDownload}>
            Download
          </button>
        </div>
      )}
    </>
  );
}
