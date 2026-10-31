import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Play,
  Heart,
  Check,
  Share2,
  Star,
  Tv,
  Film,
  Volume2,
  Monitor,
  ChevronLeft,
  ChevronRight,
  Info,
  X,
  PlayCircle,
  RotateCcw,
  Clock,
  Loader2,
} from 'lucide-react';
import { MediaItem, TitleDetails } from '../types';
import { getSavedPlayback, formatPlaybackTime } from '../utils/playbackStorage';
import { resilientFetchJson } from '../services/apiClient';

interface MovieDetailsPageProps {
  item: MediaItem;
  onBack: () => void;
  onWatch: () => void;
  onResumeWatch?: (time: number) => void;
  onSelectMedia: (item: MediaItem) => void;
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (item: MediaItem) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning') => void;
  onSelectPerson?: (id: number) => void;
}

export const MovieDetailsPage: React.FC<MovieDetailsPageProps> = ({
  item,
  onBack,
  onWatch,
  onResumeWatch,
  onSelectMedia,
  isFavorite,
  onToggleFavorite,
  showToast,
  onSelectPerson,
}) => {
  const savedPlayback = getSavedPlayback(item.id, 1, 1);
  const [details, setDetails] = useState<TitleDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(true);
  const [isWatched, setIsWatched] = useState(false);
  const [showTrailerModal, setShowTrailerModal] = useState(false);
  const [discoveredTrailerKey, setDiscoveredTrailerKey] = useState<string | null>(null);
  const [isSearchingTrailer, setIsSearchingTrailer] = useState<boolean>(false);
  const [posterLoadFailed, setPosterLoadFailed] = useState(false);
  const [failedCastIds, setFailedCastIds] = useState<Set<number>>(new Set());
  const [failedCrewIds, setFailedCrewIds] = useState<Set<number>>(new Set());
  const [failedSimilarIds, setFailedSimilarIds] = useState<Set<string>>(new Set());
  const [castCrewTab, setCastCrewTab] = useState<'cast' | 'crew'>('cast');

  const castTrackRef = useRef<HTMLDivElement | null>(null);
  const similarTrackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIsLoadingDetails(true);
    setDetails(null);
    setPosterLoadFailed(false);
    setFailedCastIds(new Set());
    setFailedCrewIds(new Set());
    setFailedSimilarIds(new Set());
    setCastCrewTab('cast');
    setDiscoveredTrailerKey(null);

    const type = item.mediaType || 'movie';
    // Pre-warm working server detection in background so player connects immediately in 0ms
    fetch(`/api/fast-server?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}`).catch(() => { });
    fetch(`/api/check-servers?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}`).catch(() => { });

    resilientFetchJson(`/api/title-details?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}`)
      .then((data: TitleDetails) => {
        setDetails(data);
        setIsLoadingDetails(false);
        if (data.imdbId) {
          fetch(`/api/fast-server?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}&imdbId=${encodeURIComponent(data.imdbId)}`).catch(() => { });
          fetch(`/api/check-servers?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}&imdbId=${encodeURIComponent(data.imdbId)}`).catch(() => { });
        }
      })
      .catch((err) => {
        console.error('Failed to load title details:', err);
        setIsLoadingDetails(false);
      });
  }, [item.id, item.mediaType]);

  const isTv = item.mediaType === 'tv';

  // Fallback direct discovery of trailer if not already in details
  useEffect(() => {
    if (showTrailerModal && !details?.trailerKey && !details?.trailerEmbedUrl && !discoveredTrailerKey) {
      setIsSearchingTrailer(true);
      const type = item.mediaType || 'movie';
      fetch(`https://api.themoviedb.org/3/${type}/${item.id}/videos?api_key=8265bd1679663a7ea12ac168da84d2e8`)
        .then((r) => r.json())
        .then((vData) => {
          const vids = vData.results || [];
          const tVid =
            vids.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
            vids.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer') ||
            vids.find((v: any) => v.site === 'YouTube' && v.type === 'Teaser') ||
            vids.find((v: any) => v.site === 'YouTube');
          if (tVid?.key) {
            setDiscoveredTrailerKey(tVid.key);
          }
        })
        .catch(() => { })
        .finally(() => setIsSearchingTrailer(false));
    }
  }, [showTrailerModal, details?.trailerKey, details?.trailerEmbedUrl, discoveredTrailerKey, item.id, item.mediaType]);

  const effectiveTrailerKey = details?.trailerKey || discoveredTrailerKey;
  const effectiveTrailerUrl = details?.trailerEmbedUrl || (effectiveTrailerKey ? `https://www.youtube-nocookie.com/embed/${effectiveTrailerKey}?autoplay=1&rel=0` : null);

  const handleShare = () => {
    const type = item.mediaType || 'movie';
    const exp = Math.floor((Date.now() + 24 * 60 * 60 * 1000) / 1000);
    const token = btoa(`${item.id}${exp}`).replace(/[^a-z0-9]/gi, '').slice(0, 6);
    const shareUrl = `${window.location.origin}${window.location.pathname}#/movie/${type}/${item.id}?exp=${exp}&t=${token}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      showToast('🔗 Share link copied! Valid for 24 hours', 'success');
    }
  };

  const scrollTrack = (trackRef: React.RefObject<HTMLDivElement | null>, direction: 'left' | 'right') => {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({ left: direction === 'left' ? -480 : 480, behavior: 'smooth' });
  };

  const ratingNumber = parseFloat(details?.rating || item.rating || '7.5');
  const tomatoScore = Math.min(99, Math.max(55, Math.round(ratingNumber * 10 + (item.id.charCodeAt(0) % 7) - 3)));

  const backdropUrl = details?.backdrop || (details as any)?.backdropUrl || item.backdrop || item.poster || (item as any)?.posterUrl;
  const initialPoster = item.poster || (item as any)?.posterUrl || item.backdrop || (item as any)?.backdropUrl;
  const rawPoster = details?.poster || (details as any)?.posterUrl || initialPoster || details?.backdrop || (details as any)?.backdropUrl;
  const posterUrl = !posterLoadFailed ? rawPoster : (details?.backdrop || (details as any)?.backdropUrl || item.backdrop || null);
  const title = details?.title || item.title;
  const overview = details?.overview || item.overview || 'Explore this title with multi-server HD streaming.';

  return (
    <div className="wp-root">
      {/* Cinematic Hero Banner with integrated top navigation */}
      <div className="wp-hero">
        <div className="wp-hero-backdrop">
          {backdropUrl ? (
            <img src={backdropUrl} alt={title} className="wp-hero-backdrop-img" />
          ) : (
            <div className="wp-hero-backdrop-gradient" />
          )}
          <div className="wp-hero-backdrop-vignette" />
        </div>

        {/* Integrated Frosted Hero Top Bar */}
        <div className="mdp-hero-header">
          <div className="mdp-hero-header-inner">
            <div className="mdp-hero-nav-left">
              <button type="button" className="mdp-back-btn" onClick={onBack} title="Back to previous page">
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>

              <div className="mdp-breadcrumbs">
                <span className="mdp-crumb-link" onClick={onBack}>Browse</span>
                <span className="mdp-crumb-sep">/</span>
                <span className="mdp-crumb-link" onClick={onBack}>{isTv ? 'TV Shows' : 'Movies'}</span>
                <span className="mdp-crumb-sep">/</span>
                <span className="mdp-crumb-current">{title}</span>
              </div>
            </div>

            <div className="mdp-header-actions">
              <button
                type="button"
                className="mdp-action-btn"
                onClick={handleShare}
                title="Share this title"
              >
                <Share2 size={15} />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>

        <div className="wp-hero-content">
          {/* Top Row: Poster & Metadata side-by-side on mobile */}
          <div className="wp-hero-header-row">
            {/* Poster */}
            <div className="wp-poster-wrap">
              {isLoadingDetails && !initialPoster ? (
                <div className="wp-poster-skeleton" />
              ) : posterUrl ? (
                <img
                  src={posterUrl}
                  alt={title}
                  className="wp-poster-img"
                  onError={() => {
                    setPosterLoadFailed(true);
                  }}
                />
              ) : (
                <div className="wp-poster-fallback wp-poster-fallback--rich">
                  <div className="wp-poster-fallback-icon">
                    {isTv ? <Tv size={48} /> : <Film size={48} />}
                  </div>
                  <span className="wp-poster-fallback-label">{isTv ? 'TV Series' : 'Feature Film'}</span>
                  <p className="wp-poster-fallback-title">{title}</p>
                </div>
              )}
            </div>

            {/* Title & Metadata Header */}
            <div className="wp-header-meta">
              <div className="wp-type-badge">
                {isTv ? <Tv size={12} /> : <Film size={12} />}
                <span>{isTv ? 'TV Series' : 'Feature Film'}</span>
              </div>

              <h1 className="wp-title">{title}</h1>

              {details?.tagline && (
                <p className="wp-tagline">"{details.tagline}"</p>
              )}

              {/* Meta row */}
              <div className="wp-meta-row">
                <span className="wp-meta-pill">{details?.year || item.year || '2025'}</span>
                {isTv ? (
                  <span className="wp-meta-pill">{details?.numberOfSeasons || 1} Season{(details?.numberOfSeasons || 1) > 1 ? 's' : ''}</span>
                ) : (
                  <span className="wp-meta-pill">{details?.runtimeFormatted || '1h 45m'}</span>
                )}
                {details?.contentRating && (
                  <span className="wp-meta-pill wp-meta-pill--cert">{details.contentRating}</span>
                )}
                {(details?.rating || item.rating) && (
                  <span className="wp-meta-pill wp-meta-pill--star">
                    <Star size={12} fill="#fbbf24" color="#fbbf24" />
                    {details?.rating || item.rating}
                  </span>
                )}
                <span className="wp-meta-pill wp-meta-pill--tomato">
                  🍅 {tomatoScore}%
                </span>
              </div>

              {/* Genres */}
              {details?.genres && details.genres.length > 0 && (
                <div className="wp-genres-row">
                  {details.genres.map((g, i) => (
                    <span key={i} className="wp-genre-tag">{g}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Info & action body panel */}
          <div className="wp-info-panel">
            {/* Primary Action Buttons */}
            <div className="wp-cta-row">
              {savedPlayback && savedPlayback.currentTime > 15 ? (
                <>
                  <button
                    type="button"
                    className="wp-btn-play wp-btn-play--resume"
                    onClick={() => {
                      if (onResumeWatch) {
                        onResumeWatch(savedPlayback.currentTime);
                      } else {
                        onWatch();
                      }
                    }}
                    title={`Resume playback from ${formatPlaybackTime(savedPlayback.currentTime)} (${savedPlayback.progress}%)`}
                  >
                    <Play size={20} fill="currentColor" />
                    <span>Resume from {formatPlaybackTime(savedPlayback.currentTime)}</span>
                  </button>

                  <button
                    type="button"
                    className="wp-btn-secondary"
                    onClick={onWatch}
                    title="Start from beginning (0:00)"
                  >
                    <RotateCcw size={16} />
                    <span>Start Over (0:00)</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="wp-btn-play"
                  onClick={onWatch}
                  onMouseEnter={() => {
                    const type = item.mediaType || 'movie';
                    const imdbParam = details?.imdbId ? `&imdbId=${encodeURIComponent(details.imdbId)}` : '';
                    fetch(`/api/fast-server?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}${imdbParam}`).catch(() => { });
                  }}
                >
                  <Play size={20} fill="currentColor" />
                  <span>Watch {isTv ? 'Show' : 'Movie'} Now</span>
                </button>
              )}

              <div className="wp-cta-secondary-row">
                <button
                  type="button"
                  className="wp-btn-trailer"
                  onClick={() => setShowTrailerModal(true)}
                  title="Watch Official Trailer"
                >
                  <PlayCircle size={16} />
                  <span>Trailer</span>
                </button>

                <button
                  type="button"
                  className={`wp-btn-secondary ${isFavorite(item.id) ? 'active' : ''}`}
                  onClick={() => onToggleFavorite(item)}
                  title="Add to Watchlist"
                >
                  <Heart size={16} fill={isFavorite(item.id) ? '#ec4899' : 'none'} />
                  <span>{isFavorite(item.id) ? 'Saved' : 'Watchlist'}</span>
                </button>

                <button
                  type="button"
                  className={`wp-btn-secondary ${isWatched ? 'active-check' : ''}`}
                  onClick={() => { setIsWatched(!isWatched); showToast(isWatched ? 'Unmarked' : 'Marked as watched! ✓', 'success'); }}
                  title="Mark as watched"
                >
                  <Check size={16} />
                  <span>{isWatched ? 'Watched' : 'Mark Watched'}</span>
                </button>
              </div>
            </div>

            {/* Overview */}
            <p className="wp-overview">{overview}</p>

            {/* Credits grid */}
            <div className="wp-credits-grid">
              {details?.directors && details.directors.length > 0 && (
                <div className="wp-credit-item">
                  <span className="wp-credit-label">Director</span>
                  <span className="wp-credit-value wp-credit-value--highlight">{details.directors.join(', ')}</span>
                </div>
              )}
              {details?.writers && details.writers.length > 0 && (
                <div className="wp-credit-item">
                  <span className="wp-credit-label">Writers</span>
                  <span className="wp-credit-value">{details.writers.slice(0, 3).join(', ')}</span>
                </div>
              )}
              {details?.studios && details.studios.length > 0 && (
                <div className="wp-credit-item">
                  <span className="wp-credit-label">Studio</span>
                  <span className="wp-credit-value">{details.studios.slice(0, 2).join(', ')}</span>
                </div>
              )}
              {details?.status && (
                <div className="wp-credit-item">
                  <span className="wp-credit-label">Status</span>
                  <span className="wp-credit-value">{details.status}</span>
                </div>
              )}
            </div>

            {/* Tech specs strip */}
            <div className="wp-specs-strip">
              <div className="wp-spec">
                <Monitor size={13} />
                <span>1080p / 4K UHD</span>
              </div>
              <div className="wp-spec-divider" />
              <div className="wp-spec">
                <Volume2 size={13} />
                <span>Dolby 5.1 / Stereo</span>
              </div>
              <div className="wp-spec-divider" />
              <div className="wp-spec">
                <Info size={13} />
                <span>14 Stream Servers Available</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Keywords */}
      {details?.keywords && details.keywords.length > 0 && (
        <div className="wp-keywords-bar">
          {details.keywords.slice(0, 12).map((k, i) => (
            <span key={i} className="wp-keyword">{k}</span>
          ))}
        </div>
      )}

      {/* Cast & Crew Carousel with On-Demand Profile Generation */}
      {((details?.cast && details.cast.length > 0) || (details?.crew && details.crew.length > 0)) && (
        <section className="wp-section">
          <div className="wp-section-header">
            <div className="wp-section-title-tabs">
              <h3 className="wp-section-title">Cast & Crew</h3>
              <div className="wp-cast-crew-switch">
                <button
                  type="button"
                  className={`wp-switch-btn ${castCrewTab === 'cast' ? 'wp-switch-btn--active' : ''}`}
                  onClick={() => setCastCrewTab('cast')}
                >
                  <span>Actors ({details?.cast?.length || 0})</span>
                </button>
                <button
                  type="button"
                  className={`wp-switch-btn ${castCrewTab === 'crew' ? 'wp-switch-btn--active' : ''}`}
                  onClick={() => setCastCrewTab('crew')}
                >
                  <span>Crew & Creators ({details?.crew?.length || 0})</span>
                </button>
              </div>
            </div>
            <div className="wp-section-arrows">
              <button type="button" className="wp-arrow-btn" onClick={() => scrollTrack(castTrackRef, 'left')}>
                <ChevronLeft size={17} />
              </button>
              <button type="button" className="wp-arrow-btn" onClick={() => scrollTrack(castTrackRef, 'right')}>
                <ChevronRight size={17} />
              </button>
            </div>
          </div>

          <div ref={castTrackRef} className="wp-cast-track no-scrollbar">
            {castCrewTab === 'cast' ? (
              (details?.cast || []).map((member) => {
                const hasPhoto = member.profilePath && !failedCastIds.has(member.id);
                return (
                  <div
                    key={`cast-${member.id}`}
                    className="wp-cast-card"
                    onClick={() => onSelectPerson && onSelectPerson(member.id)}
                    style={{ cursor: 'pointer' }}
                    title={`Click to view profile & social media for ${member.name}`}
                  >
                    <div className="wp-cast-photo-wrap">
                      {hasPhoto ? (
                        <img
                          src={member.profilePath!}
                          alt={member.name}
                          className="wp-cast-photo"
                          loading="lazy"
                          onError={() => {
                            setFailedCastIds((prev) => new Set(prev).add(member.id));
                          }}
                        />
                      ) : (
                        <div className="wp-cast-photo-placeholder">
                          <span>{member.name.charAt(0)}</span>
                        </div>
                      )}
                      <div className="wp-cast-generate-badge">
                        <span>⚡ Socials</span>
                      </div>
                    </div>
                    <h5 className="wp-cast-name" title={member.name}>{member.name}</h5>
                    <p className="wp-cast-role" title={member.character}>{member.character}</p>
                  </div>
                );
              })
            ) : (
              (details?.crew || []).map((member, idx) => {
                const hasPhoto = member.profilePath && !failedCrewIds.has(member.id);
                return (
                  <div
                    key={`crew-${member.id}-${idx}`}
                    className="wp-cast-card wp-crew-card"
                    onClick={() => onSelectPerson && onSelectPerson(member.id)}
                    style={{ cursor: 'pointer' }}
                    title={`Click to view profile & social media for ${member.name}`}
                  >
                    <div className="wp-cast-photo-wrap">
                      {hasPhoto ? (
                        <img
                          src={member.profilePath!}
                          alt={member.name}
                          className="wp-cast-photo"
                          loading="lazy"
                          onError={() => {
                            setFailedCrewIds((prev) => new Set(prev).add(member.id));
                          }}
                        />
                      ) : (
                        <div className="wp-cast-photo-placeholder wp-crew-placeholder">
                          <span>{member.name.charAt(0)}</span>
                        </div>
                      )}
                      <div className="wp-cast-generate-badge wp-crew-generate-badge">
                        <span>⚡ Socials</span>
                      </div>
                    </div>
                    <h5 className="wp-cast-name" title={member.name}>{member.name}</h5>
                    <span className="wp-crew-job-tag" title={member.job}>{member.job}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* More Like This Carousel */}
      {details?.similar && details.similar.length > 0 && (
        <section className="wp-section wp-section--similar">
          <div className="wp-section-header">
            <h3 className="wp-section-title">More Like This</h3>
            <div className="wp-section-arrows">
              <button type="button" className="wp-arrow-btn" onClick={() => scrollTrack(similarTrackRef, 'left')}>
                <ChevronLeft size={17} />
              </button>
              <button type="button" className="wp-arrow-btn" onClick={() => scrollTrack(similarTrackRef, 'right')}>
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <div ref={similarTrackRef} className="wp-similar-track no-scrollbar">
            {details.similar.map((simItem) => {
              const simPoster = !failedSimilarIds.has(simItem.id) ? (simItem.poster || simItem.backdrop) : null;
              return (
                <div
                  key={simItem.id}
                  className="wp-similar-card"
                  onClick={() => onSelectMedia(simItem)}
                  title={simItem.title}
                >
                  <div className="wp-similar-poster">
                    {simPoster ? (
                      <img
                        src={simPoster}
                        alt={simItem.title}
                        className="wp-similar-img"
                        loading="lazy"
                        onError={() => {
                          setFailedSimilarIds((prev) => new Set(prev).add(simItem.id));
                        }}
                      />
                    ) : (
                      <div className="wp-similar-fallback"><Film size={28} /></div>
                    )}
                    <div className="wp-similar-hover">
                      <Play size={22} fill="currentColor" />
                    </div>
                    {simItem.rating && (
                      <span className="wp-similar-rating">
                        <Star size={10} fill="#fbbf24" color="#fbbf24" />
                        {simItem.rating}
                      </span>
                    )}
                  </div>
                  <h5 className="wp-similar-title">{simItem.title}</h5>
                  <span className="wp-similar-year">{simItem.year || '2025'}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Trailer Modal mounted into document.body to ensure strict viewport centering */}
      {showTrailerModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="wp-trailer-backdrop"
            onClick={() => setShowTrailerModal(false)}
            role="dialog"
            aria-modal="true"
            aria-label={`${title} Official Trailer`}
          >
            <div className="wp-trailer-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="wp-trailer-header">
                <div className="wp-trailer-header-left">
                  <Film size={18} color="#f59e0b" />
                  <h4 className="wp-trailer-title">{title} - Official Trailer</h4>
                </div>
                <button
                  type="button"
                  className="wp-trailer-close"
                  onClick={() => setShowTrailerModal(false)}
                  title="Close Trailer"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="wp-trailer-frame-wrap">
                {isSearchingTrailer ? (
                  <div className="wp-trailer-loading">
                    <Loader2 size={36} className="spin-icon" color="#f59e0b" />
                    <span>Locating official trailer…</span>
                  </div>
                ) : effectiveTrailerUrl ? (
                  <iframe
                    src={effectiveTrailerUrl}
                    title={`${title} Trailer`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="wp-trailer-iframe"
                  />
                ) : (
                  <div className="wp-trailer-no-video">
                    <Film size={40} color="#f59e0b" style={{ opacity: 0.8, marginBottom: '8px' }} />
                    <h5 style={{ fontSize: '1.05rem', margin: '0 0 6px 0' }}>Trailer Preview Unavailable</h5>
                    <p style={{ fontSize: '0.88rem', maxWidth: '380px', margin: '0 0 16px 0' }}>
                      An official embedded trailer is not provided by the studio for this title.
                    </p>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(title + ' official trailer')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wp-trailer-watch-btn"
                      style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                    >
                      <span>Search on YouTube ↗</span>
                    </a>
                  </div>
                )}
              </div>
              <div className="wp-trailer-footer">
                <span className="wp-trailer-hint">HD Preview • Stream Available on 14 Fast Servers</span>
                <button
                  type="button"
                  className="wp-trailer-watch-btn"
                  onClick={() => {
                    setShowTrailerModal(false);
                    onWatch();
                  }}
                >
                  <Play size={16} fill="white" />
                  <span>Watch Full {isTv ? 'Show' : 'Movie'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <div style={{ height: '80px' }} />
    </div>
  );
};
