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
import { SERVER_PROVIDERS } from '../constants';
import { getSavedPlayback, formatPlaybackTime } from '../utils/playbackStorage';
import { resilientFetchJson } from '../services/apiClient';
import '../detail-pages.css';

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
  const trailerDialogRef = useRef<HTMLDivElement | null>(null);
  const trailerCloseRef = useRef<HTMLButtonElement | null>(null);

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
    setShowTrailerModal(false);

    const type = item.mediaType || 'movie';
    resilientFetchJson(`/api/title-details?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}`)
      .then((data: TitleDetails) => {
        setDetails(data);
        setIsLoadingDetails(false);
      })
      .catch((err) => {
        console.error('Failed to load title details:', err);
        setIsLoadingDetails(false);
      });
  }, [item.id, item.mediaType]);

  const isTv = item.mediaType === 'tv';

  useEffect(() => {
    if (!showTrailerModal) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = requestAnimationFrame(() => trailerCloseRef.current?.focus({ preventScroll: true }));

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowTrailerModal(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = trailerDialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], iframe');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [showTrailerModal]);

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

  const backdropUrl = details?.backdrop || (details as any)?.backdropUrl || item.backdrop || item.poster || (item as any)?.posterUrl;
  const initialPoster = item.poster || (item as any)?.posterUrl || item.backdrop || (item as any)?.backdropUrl;
  const rawPoster = details?.poster || (details as any)?.posterUrl || initialPoster || details?.backdrop || (details as any)?.backdropUrl;
  const posterUrl = !posterLoadFailed ? rawPoster : (details?.backdrop || (details as any)?.backdropUrl || item.backdrop || null);
  const title = details?.title || item.title;
  const overview = details?.overview || item.overview || 'Explore this title with multi-server HD streaming.';

  return (
    <div className="wp-root title-detail-page">
      {/* Cinematic Hero Banner with integrated top navigation */}
      <div className="wp-hero">
        <div className="wp-hero-backdrop">
          {backdropUrl ? (
            <img src={backdropUrl} alt="" className="wp-hero-backdrop-img" fetchPriority="high" decoding="async" />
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
                  decoding="async"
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
                {(details?.year || item.year) && <span className="wp-meta-pill">{details?.year || item.year}</span>}
                {isTv ? (
                  details?.numberOfSeasons ? <span className="wp-meta-pill">{details.numberOfSeasons} Season{details.numberOfSeasons > 1 ? 's' : ''}</span> : null
                ) : (
                  details?.runtimeFormatted && <span className="wp-meta-pill">{details.runtimeFormatted}</span>
                )}
                {details?.contentRating && (
                  <span className="wp-meta-pill wp-meta-pill--cert">{details.contentRating}</span>
                )}
                {(details?.rating || item.rating) && (
                  <span className="wp-meta-pill wp-meta-pill--star">
                    <Star size={12} fill="#fbbf24" color="#fbbf24" />
                    {details?.rating || item.rating} <span className="wp-rating-source">TMDB</span>
                  </span>
                )}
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

            {/* Configured viewing options */}
            <div className="wp-specs-strip">
              <div className="wp-spec">
                <Info size={13} />
                <span>{SERVER_PROVIDERS.length} server options</span>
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
              <h2 className="wp-section-title">Cast & Crew</h2>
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
              <button type="button" className="wp-arrow-btn" aria-label="Previous cast members" onClick={() => scrollTrack(castTrackRef, 'left')}>
                <ChevronLeft size={17} />
              </button>
              <button type="button" className="wp-arrow-btn" aria-label="Next cast members" onClick={() => scrollTrack(castTrackRef, 'right')}>
                <ChevronRight size={17} />
              </button>
            </div>
          </div>

          <div ref={castTrackRef} className="wp-cast-track no-scrollbar">
            {castCrewTab === 'cast' ? (
              (details?.cast || []).map((member) => {
                const hasPhoto = member.profilePath && !failedCastIds.has(member.id);
                return (
                  <button
                    type="button"
                    key={`cast-${member.id}`}
                    className="wp-cast-card"
                    onClick={() => onSelectPerson && onSelectPerson(member.id)}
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
                        <span> Socials</span>
                      </div>
                    </div>
                    <span className="wp-cast-name" title={member.name}>{member.name}</span>
                    <span className="wp-cast-role" title={member.character}>{member.character}</span>
                  </button>
                );
              })
            ) : (
              (details?.crew || []).map((member, idx) => {
                const hasPhoto = member.profilePath && !failedCrewIds.has(member.id);
                return (
                  <button
                    type="button"
                    key={`crew-${member.id}-${idx}`}
                    className="wp-cast-card wp-crew-card"
                    onClick={() => onSelectPerson && onSelectPerson(member.id)}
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
                        <span> Socials</span>
                      </div>
                    </div>
                    <span className="wp-cast-name" title={member.name}>{member.name}</span>
                    <span className="wp-crew-job-tag" title={member.job}>{member.job}</span>
                  </button>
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
            <h2 className="wp-section-title">More Like This</h2>
            <div className="wp-section-arrows">
              <button type="button" className="wp-arrow-btn" aria-label="Previous similar titles" onClick={() => scrollTrack(similarTrackRef, 'left')}>
                <ChevronLeft size={17} />
              </button>
              <button type="button" className="wp-arrow-btn" aria-label="Next similar titles" onClick={() => scrollTrack(similarTrackRef, 'right')}>
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <div ref={similarTrackRef} className="wp-similar-track no-scrollbar">
            {details.similar.map((simItem) => {
              const simPoster = !failedSimilarIds.has(simItem.id) ? (simItem.poster || simItem.backdrop) : null;
              return (
                <button
                  type="button"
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
                  <span className="wp-similar-title">{simItem.title}</span>
                  <span className="wp-similar-year">{simItem.year}</span>
                </button>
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
            className="wp-trailer-backdrop premium-trailer"
            onClick={() => setShowTrailerModal(false)}
          >
            <div className="wp-trailer-dialog" ref={trailerDialogRef} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="trailer-dialog-title">
              <div className="wp-trailer-header">
                <div className="wp-trailer-header-left">
                  <div className="wp-trailer-icon" aria-hidden="true"><Film size={21} /></div>
                  <div className="wp-trailer-heading">
                    <span className="wp-trailer-eyebrow">Official trailer</span>
                    <h2 id="trailer-dialog-title" className="wp-trailer-title">{title}</h2>
                  </div>
                </div>
                <button
                  type="button"
                  ref={trailerCloseRef}
                  className="wp-trailer-close"
                  onClick={() => setShowTrailerModal(false)}
                  title="Close Trailer"
                  aria-label="Close trailer"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="wp-trailer-screen">
                <div className="wp-trailer-frame-wrap">
                {isSearchingTrailer ? (
                  <div className="wp-trailer-loading" role="status">
                    <Loader2 size={36} className="spin-icon" />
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
                    <Film size={32} aria-hidden="true" />
                    <h3>Trailer unavailable</h3>
                    <p>
                      An embedded trailer is currently unavailable for this title.
                    </p>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(title + ' official trailer')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wp-trailer-watch-btn"
                    >
                      <span>Search on YouTube ↗</span>
                    </a>
                  </div>
                )}
                </div>
              </div>
              <div className="wp-trailer-footer">
                <span className="wp-trailer-hint"><Info size={15} /> {SERVER_PROVIDERS.length} server options</span>
                <button
                  type="button"
                  className="wp-trailer-watch-btn"
                  onClick={() => {
                    setShowTrailerModal(false);
                    onWatch();
                  }}
                >
                  <Play size={16} fill="currentColor" />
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
