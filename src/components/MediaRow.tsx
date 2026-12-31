import React, { useEffect, useRef, useState } from 'react';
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
  isLoading?: boolean;
  headingLevel?: 2 | 3;
}

export const MediaRow: React.FC<MediaRowProps> = ({
  title,
  icon,
  items,
  isFavorite,
  onToggleFavorite,
  onPlay,
  isRanked = false,
  isLoading = false,
  headingLevel = 2,
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [loadImages, setLoadImages] = useState(false);
  const Heading = headingLevel === 3 ? 'h3' : 'h2';

  useEffect(() => {
    if (loadImages || !rowRef.current) return;
    if (!('IntersectionObserver' in window)) {
      setLoadImages(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setLoadImages(true);
        observer.disconnect();
      }
    }, { rootMargin: '350px 0px' });
    observer.observe(rowRef.current);
    return () => observer.disconnect();
  }, [items.length, loadImages, isLoading]);

  if (items.length === 0 && !isLoading) return null;
  const loading = isLoading && items.length === 0;

  const handleScroll = (direction: 'left' | 'right') => {
    if (rowRef.current) {
      const scrollAmount = direction === 'left' ? -650 : 650;
      rowRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <section className="media-row-section" aria-busy={loading}>
      <div className="media-row-header">
        <div className="media-row-title-wrap">
          {icon && <span className="media-row-icon">{icon}</span>}
          <Heading className="media-row-title">{title}</Heading>
        </div>

        <div className="media-row-header-right">
          <span className="media-row-count-badge">{loading ? 'Loading…' : `${items.length} Titles`}</span>
          <div className="media-row-scroll-controls">
            <button
              type="button"
              className="row-nav-btn"
              onClick={() => handleScroll('left')}
              title="Scroll left"
              disabled={loading}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="row-nav-btn"
              onClick={() => handleScroll('right')}
              title="Scroll right"
              disabled={loading}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="media-row-track" ref={rowRef}>
        {loading && Array.from({ length: 7 }, (_, index) => (
          <div className="media-row-item" key={index} aria-hidden="true">
            <div className="card-poster-container movie-poster-placeholder" />
            <div className="movie-title-placeholder" />
          </div>
        ))}
        {items.map((item, idx) => (
          <div key={`${item.id}-${item.mediaType}`} className="media-row-item">
            <MediaCard
              item={item}
              isFavorite={isFavorite(item.id)}
              onToggleFavorite={onToggleFavorite}
              onPlay={onPlay}
              rankIndex={isRanked ? idx + 1 : undefined}
              imageSizes="(max-width: 768px) 138px, (max-width: 1024px) 160px, (max-width: 1600px) 14vw, 200px"
              loadImage={loadImages}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
