import React from 'react';
import { Star, Heart, Play, Film, Tv } from 'lucide-react';
import { MediaItem } from '../types';

interface MediaCardProps {
  item: MediaItem;
  isFavorite: boolean;
  onToggleFavorite: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
  rankIndex?: number;
  imageSizes?: string;
  loadImage?: boolean;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  isFavorite,
  onToggleFavorite,
  onPlay,
  rankIndex,
  imageSizes = '(max-width: 768px) 45vw, 200px',
  loadImage = true,
}) => {
  const [imgFailed, setImgFailed] = React.useState(false);
  const isTv = item.mediaType === 'tv';
  const posterSrc = !imgFailed ? (item.poster || item.backdrop) : null;
  const posterSrcSet = posterSrc && /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\//.test(posterSrc)
    ? [185, 342, 500].map((width) => `${posterSrc.replace(/\/t\/p\/w\d+\//, `/t/p/w${width}/`)} ${width}w`).join(', ')
    : undefined;

  return (
    <div className="clean-media-card">
      <div className="card-poster-container">
        {!loadImage ? (
          <div className="card-poster-image movie-poster-placeholder" aria-hidden="true" />
        ) : posterSrc ? (
          <img
            src={posterSrc}
            srcSet={posterSrcSet}
            sizes={posterSrcSet ? imageSizes : undefined}
            alt={item.title}
            className="card-poster-image"
            loading="lazy"
            fetchPriority="low"
            decoding="async"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="card-poster-fallback">
            {isTv ? <Tv size={32} /> : <Film size={32} />}
            <span style={{ fontSize: '0.8rem', marginTop: '6px' }}>{item.title}</span>
          </div>
        )}

        {/* Top Badges */}
        <div className="card-floating-badges">
          <span className={`card-type-chip ${item.mediaType}`}>
            {isTv ? 'Series' : 'Movie'}
          </span>
          {item.rating && (
            <span className="card-rating-chip">
              <Star size={11} fill="#fbbf24" color="#fbbf24" />
              <span>{item.rating}</span>
            </span>
          )}
        </div>

        {/* Watchlist Heart Button */}
        <button
          type="button"
          className={`card-heart-btn ${isFavorite ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(item);
          }}
          title={isFavorite ? 'Remove from Watchlist' : 'Add to Watchlist'}
          aria-label={isFavorite ? `Remove ${item.title} from Watchlist` : `Add ${item.title} to Watchlist`}
        >
          <Heart size={15} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>

        {/* Rank Number Badge for Trending Row */}
        {rankIndex !== undefined && (
          <span className="card-rank-number" aria-label={`Rank ${rankIndex}`}>
            {rankIndex}
          </span>
        )}

        {/* Play Overlay on Hover */}
        <div className="card-play-overlay">
          <div className="card-play-circle">
            <Play size={20} fill="currentColor" style={{ marginLeft: '2px' }} />
          </div>
          <span className="card-play-text">Watch Now</span>
        </div>
      </div>

      {/* Clean Bottom Title & Meta */}
      <div className="card-details">
        <p className="card-title" title={item.title}>
          {item.title}
        </p>
        <div className="card-sub-meta">
          {item.year && <span>{item.year}</span>}
          <span className="card-servers-hint">{item.mediaType === 'tv' ? 'TV Series' : 'Movie'}</span>
        </div>
      </div>
      <button type="button" className="card-main-button" aria-label={`Watch ${item.title}`} onClick={() => onPlay(item)} />
    </div>
  );
};
