import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Heart,
  Star,
  Tv,
  Film,
  ChevronLeft,
  ChevronRight,
  Dices,
  Pause,
  PlayCircle,
} from 'lucide-react';
import { MediaItem } from '../types';

interface HeroSpotlightProps {
  items: MediaItem[];
  isLoading?: boolean;
  onPlay: (item: MediaItem) => void;
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (item: MediaItem) => void;
}

const ROTATE_INTERVAL_MS = 6000;

export const HeroSpotlight: React.FC<HeroSpotlightProps> = ({
  items,
  isLoading = false,
  onPlay,
  isFavorite,
  onToggleFavorite,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [fadeKey, setFadeKey] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const totalItems = Math.min(items.length, 7);
  const currentItem = items[selectedIndex] || items[0];

  // Auto-rotate effect
  useEffect(() => {
    if (!isAutoPlaying || isHovered || totalItems <= 1) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setSelectedIndex((prev) => (prev + 1) % totalItems);
      setFadeKey((prev) => prev + 1);
    }, ROTATE_INTERVAL_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isAutoPlaying, isHovered, totalItems]);

  if (!currentItem) {
    return (
      <section className="hero-spotlight-container hero-spotlight-placeholder" aria-busy={isLoading}>
        <div className="hero-spotlight-content">
          <div className="spotlight-eyebrow">Featured today</div>
          <h1 className="spotlight-title">Discover your next favorite.</h1>
          <p className="spotlight-overview" role="status">
            {isLoading ? 'Loading featured movies and shows…' : 'Featured titles are temporarily unavailable. Search or explore the catalog.'}
          </p>
          {isLoading && <div className="spotlight-placeholder-bar" aria-hidden="true" />}
        </div>
      </section>
    );
  }

  const isTv = currentItem.mediaType === 'tv';
  const favorited = isFavorite(currentItem.id);
  const backdropUrl = currentItem.backdrop || currentItem.poster;


  const handleNext = () => {
    setSelectedIndex((prev) => (prev + 1) % totalItems);
    setFadeKey((prev) => prev + 1);
  };

  const handlePrev = () => {
    setSelectedIndex((prev) => (prev - 1 + totalItems) % totalItems);
    setFadeKey((prev) => prev + 1);
  };

  const handleRandom = () => {
    let nextIdx = selectedIndex;
    if (totalItems > 1) {
      while (nextIdx === selectedIndex) {
        nextIdx = Math.floor(Math.random() * totalItems);
      }
    }
    setSelectedIndex(nextIdx);
    setFadeKey((prev) => prev + 1);
  };

  const handleSelectPill = (idx: number) => {
    setSelectedIndex(idx);
    setFadeKey((prev) => prev + 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;
    if (Math.abs(diff) > 45) {
      if (diff > 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
    setTouchStartX(null);
  };

  return (
    <div
      className="hero-spotlight-container group"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Background Backdrop with Cinema Gradients */}
      {backdropUrl && (
        <img
          key={`bg-${currentItem.id}-${fadeKey}`}
          className="hero-spotlight-backdrop fade-enter"
          src={backdropUrl}
          alt=""
          fetchPriority="high"
          loading="eager"
          decoding="async"
        />
      )}

      {/* Ambient Vignette & Multi-Layer Gradient Overlays */}
      <div className="hero-spotlight-vignette" />
      <div className="hero-spotlight-bottom-fade" />
      <div className="hero-spotlight-radial-glow" />

      {/* Top Controls Overlay (Slide counter & Auto-play / Random) */}
      <div className="hero-top-toolbar">
        <div className="hero-top-actions">
          <button
            type="button"
            className="hero-action-icon-btn"
            onClick={() => setIsAutoPlaying(!isAutoPlaying)}
            title={isAutoPlaying ? 'Pause rotation' : 'Resume rotation'}
            aria-label="Toggle auto rotation"
          >
            {isAutoPlaying ? <Pause size={13} /> : <PlayCircle size={13} />}
          </button>

          <button
            type="button"
            className="hero-action-icon-btn"
            onClick={handleRandom}
            title="Surprise me (Random title)"
            aria-label="Pick random title"
          >
            <Dices size={14} />
          </button>

          <div className="hero-slide-counter">
            <span className="current-num">0{selectedIndex + 1}</span>
            <span className="divider">/</span>
            <span className="total-num">0{totalItems}</span>
          </div>
        </div>
      </div>

      {/* Side Arrow Navigation Buttons (Float discreetly on hover) */}
      <button
        type="button"
        className="spotlight-arrow-btn left"
        onClick={handlePrev}
        title="Previous title"
        aria-label="Previous slide"
      >
        <ChevronLeft size={22} />
      </button>

      <button
        type="button"
        className="spotlight-arrow-btn right"
        onClick={handleNext}
        title="Next title"
        aria-label="Next slide"
      >
        <ChevronRight size={22} />
      </button>

      {/* Content Area */}
      <div key={`content-${currentItem.id}-${fadeKey}`} className="hero-spotlight-content fade-enter">
        <div className="spotlight-eyebrow">Featured today</div>
        {/* Badges Row */}
        <div className="spotlight-meta-tags">
          <span className={`spotlight-type-tag ${currentItem.mediaType}`}>
            {isTv ? <Tv size={13} /> : <Film size={13} />}
            <span>{isTv ? 'TV Series' : 'Movie'}</span>
          </span>



          {currentItem.year && <span className="spotlight-year-tag">{currentItem.year}</span>}

          {currentItem.rating && (
            <span className="spotlight-rating-tag">
              <Star size={13} fill="#fbbf24" color="#fbbf24" />
              <span>{currentItem.rating}</span>
            </span>
          )}

        </div>

        {/* Title */}
        <h1 className="spotlight-title">{currentItem.title}</h1>

        {/* Synopsis */}
        <p className="spotlight-overview">{currentItem.overview}</p>

        {/* Action Buttons Deck */}
        <div className="spotlight-actions">
          <button
            type="button"
            className="btn-spotlight-play"
            onClick={() => onPlay(currentItem)}
          >
            <span className="play-icon-glow">
              <Play size={18} fill="currentColor" />
            </span>
            <span>Stream Now</span>
          </button>

          <button
            type="button"
            className={`btn-spotlight-watchlist ${favorited ? 'active' : ''}`}
            onClick={() => onToggleFavorite(currentItem)}
          >
            <Heart size={17} fill={favorited ? 'currentColor' : 'none'} />
            <span>{favorited ? 'In Watchlist' : 'Add to Watchlist'}</span>
          </button>
        </div>

        {/* Interactive Spotlight Mini-Cards Carousel Dock */}
        {totalItems > 1 && (
          <div className="spotlight-mini-carousel-dock">
            <div className="mini-carousel-track">
              {items.slice(0, totalItems).map((item, idx) => {
                const isActive = idx === selectedIndex;
                const thumbImg = item.backdrop || item.poster;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`mini-spotlight-card ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelectPill(idx)}
                    aria-label={`Switch to ${item.title}`}
                    aria-pressed={isActive}
                    title={`Switch to ${item.title}`}
                  >
                    {thumbImg && (
                      <img
                        className="mini-card-thumb"
                        src={thumbImg === backdropUrl ? thumbImg : thumbImg.replace(/\/t\/p\/w\d+\//, '/t/p/w300/')}
                        alt=""
                        loading="lazy"
                        fetchPriority="low"
                        decoding="async"
                      />
                    )}
                    <div className="mini-card-info">
                      <span className="mini-card-title">{item.title}</span>
                      <span className="mini-card-meta">
                        {item.mediaType === 'tv' ? 'Series' : 'Movie'} &bull; {item.rating || 'Unrated'}
                      </span>
                    </div>

                    {isActive && isAutoPlaying && !isHovered && (
                      <div className="mini-card-progress-bar" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Slide Indicator Dots */}
        {totalItems > 1 && (
          <div className="hero-mobile-dots" aria-label="Slide indicators">
            {items.slice(0, totalItems).map((_, idx) => (
              <button
                key={idx}
                type="button"
                className={`hero-mobile-dot ${idx === selectedIndex ? 'active' : ''}`}
                onClick={() => handleSelectPill(idx)}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
