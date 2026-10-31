import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MediaItem } from '../types';
import { MediaCard } from './MediaCard';

interface MediaRowProps {
  title: string;
  icon?: React.ReactNode;
  items: MediaItem[];
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  isRanked?: boolean;
}

export const MediaRow: React.FC<MediaRowProps> = ({
  title,
  icon,
  items,
  isFavorite,
  onToggleFavorite,
  onPlay,
  isRanked = false,
}) => {
  const rowRef = useRef<HTMLDivElement>(null);

  if (!items || items.length === 0) return null;

  const handleScroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const scrollAmount = direction === 'left' ? -650 : 650;
      rowRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <section className="media-row-section">
      <div className="media-row-header">
        <div className="media-row-title-wrap">
          {icon && <span className="media-row-icon">{icon}</span>}
          <h3 className="media-row-title">{title}</h3>
        </div>

        <div className="media-row-header-right">
          <span className="media-row-count-badge">{items.length} Titles</span>
          <div className="media-row-scroll-controls">
            <button
              type="button"
              className="row-nav-btn"
              onClick={() => handleScroll('left')}
              title="Scroll left"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="row-nav-btn"
              onClick={() => handleScroll('right')}
              title="Scroll right"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="media-row-track" ref={rowRef}>
        {items.map((item, idx) => (
          <div key={`${item.id}-${item.mediaType}`} className="media-row-item">
            <MediaCard
              item={item}
              isFavorite={isFavorite(item.id)}
              onToggleFavorite={onToggleFavorite}
              onPlay={onPlay}
              rankIndex={isRanked ? idx + 1 : undefined}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
