import React, { useRef } from 'react';
import { History, Play, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { ContinueWatchingItem } from '../types';
import { formatPlaybackTime, getSavedPlayback } from '../utils/playbackStorage';

interface ContinueWatchingProps {
  items: ContinueWatchingItem[];
  onResume: (item: ContinueWatchingItem) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

export const ContinueWatching: React.FC<ContinueWatchingProps> = ({
  items,
  onResume,
  onRemove,
  onClearAll,
}) => {
  const rowRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: 'left' | 'right') => {
    if (rowRef.current) {
      rowRef.current.scrollBy({ left: dir === 'left' ? -480 : 480, behavior: 'smooth' });
    }
  };

  return (
    <section className="continue-section">
      <div className="continue-header">
        <div className="continue-title-group">
          <History size={18} color="#06b6d4" />
          <h2 className="continue-title-text">Continue Watching</h2>
        </div>

        {items.length > 0 && (
          <div className="continue-header-right">
            <span className="media-row-count-badge">{items.length} In Progress</span>

            {/* Scroll arrows */}
            <div className="continue-scroll-controls">
              <button
                type="button"
                className="row-nav-btn"
                onClick={() => scroll('left')}
                title="Scroll left"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="row-nav-btn"
                onClick={() => scroll('right')}
                title="Scroll right"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <button
              type="button"
              className="btn-clear-history"
              onClick={onClearAll}
              title="Clear all watching history"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="continue-empty-state">
          <div className="continue-empty-icon">
            <Play size={20} color="#06b6d4" />
          </div>
          <div className="continue-empty-info">
            <span className="continue-empty-title">Ready to Stream</span>
            <span className="continue-empty-sub">
              Click any title to start streaming - your watch history and progress will appear here!
            </span>
          </div>
        </div>
      ) : (
        <div className="continue-scroll-row" ref={rowRef}>
          {items.map((item) => {
            const isTv = item.mediaType === 'tv';
            const epTag = isTv ? `S${item.season}:E${item.episode}` : 'Movie';
            const saved = getSavedPlayback(item.id, item.season, item.episode);
            const effectiveTime =
              item.currentTime && item.currentTime > 15
                ? item.currentTime
                : saved?.currentTime && saved.currentTime > 15
                  ? saved.currentTime
                  : undefined;
            const effectiveDuration = item.duration || saved?.duration;
            const effectiveProgress =
              typeof item.progress === 'number' && item.progress > 0
                ? item.progress
                : saved?.progress ||
                (effectiveTime && effectiveDuration
                  ? Math.round((effectiveTime / effectiveDuration) * 100)
                  : undefined);
            const timeLabel = effectiveTime ? formatPlaybackTime(effectiveTime) : null;

            return (
              <div
                key={item.id}
                className="continue-card"
                onClick={() =>
                  onResume({
                    ...item,
                    currentTime: effectiveTime,
                    duration: effectiveDuration,
                    progress: effectiveProgress,
                  })
                }
              >
                <div className="continue-poster">
                  {item.poster ? (
                    <img src={item.poster} alt={item.title} loading="lazy" decoding="async" />
                  ) : (
                    <div className="poster-fallback">🎬</div>
                  )}
                  {timeLabel && (
                    <div className="continue-time-badge" title={`Left off at ${timeLabel}`}>
                      <Clock size={10} />
                      <span>{timeLabel}</span>
                    </div>
                  )}
                  {typeof effectiveProgress === 'number' && effectiveProgress > 0 && (
                    <div className="continue-progress-track">
                      <div
                        className="continue-progress-fill"
                        style={{ width: `${Math.min(100, Math.max(3, effectiveProgress))}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="continue-info">
                  <div className="continue-meta-row">
                    <span className="continue-ep-tag">{epTag}</span>
                    {typeof effectiveProgress === 'number' && effectiveProgress > 0 && (
                      <span className="continue-progress-percent">{effectiveProgress}%</span>
                    )}
                  </div>
                  <h5 className="continue-card-title" title={item.title}>
                    {item.title}
                  </h5>
                  <span className="continue-resume-hint">
                    <Play size={12} fill="currentColor" /> {timeLabel ? `Resume at ${timeLabel}` : 'Resume Stream'}
                  </span>
                </div>

                <button
                  type="button"
                  className="continue-card-del"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(item.id);
                  }}
                  title="Remove from history"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
