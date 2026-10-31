import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, SlidersHorizontal, ChevronDown, Film, Tv, X, RefreshCw, Sparkles } from 'lucide-react';
import { MediaCard } from './MediaCard';
import { MediaItem } from '../types';

interface BrowsePageProps {
  type: 'movie' | 'tv';
  isFavorite: (id: string | number) => boolean;
  onToggleFavorite: (item: MediaItem) => void;
  onPlay: (item: MediaItem) => void;
}

const GENRES_MOVIE = [
  'All', 'Action', 'Adventure', 'Animation', 'Comedy', 'Crime',
  'Drama', 'Fantasy', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller',
];
const GENRES_TV = [
  'All', 'Action', 'Adventure', 'Animation', 'Comedy', 'Crime',
  'Drama', 'Fantasy', 'Mystery', 'Reality', 'Sci-Fi', 'Thriller',
];

const SORT_OPTIONS = [
  { label: 'Trending', value: 'trending' },
  { label: 'Top Rated', value: 'top_rated' },
  { label: 'Newest', value: 'newest' },
  { label: 'Most Popular', value: 'popular' },
];

const TMDB_FALLBACK_KEY = '8265bd1679663a7ea12ac168da84d2e8';

const TMDB_GENRES_MAP: Record<string, Record<string, number>> = {
  movie: {
    action: 28, adventure: 12, animation: 16, comedy: 35, crime: 80,
    documentary: 99, drama: 18, family: 10751, fantasy: 14, history: 36,
    horror: 27, music: 10402, mystery: 9648, romance: 10749, 'sci-fi': 878,
    scifi: 878, 'science fiction': 878, thriller: 53, war: 10752, western: 37,
  },
  tv: {
    action: 10759, adventure: 10759, 'action & adventure': 10759,
    animation: 16, comedy: 35, crime: 80, documentary: 99,
    drama: 18, family: 10751, fantasy: 10765, kids: 10762,
    mystery: 9648, news: 10763, reality: 10764, 'sci-fi': 10765,
    'sci-fi & fantasy': 10765, scifi: 10765, 'science fiction': 10765,
    soap: 10766, talk: 10767, thriller: 9648, horror: 9648, romance: 18,
    war: 10768, 'war & politics': 10768, western: 37,
  },
};

async function fetchClientDirectFallback(type: 'movie' | 'tv', genre: string, sort: string, pg: number): Promise<{ results: MediaItem[], totalPages: number }> {
  const mapItem = (item: any): MediaItem => {
    const releaseDate = item.release_date || item.first_air_date || '';
    return {
      id: String(item.id),
      title: item.title || item.name || 'Untitled',
      mediaType: type,
      year: releaseDate ? releaseDate.substring(0, 4) : '2025',
      releaseDate,
      poster: (item.poster_path || item.backdrop_path)
        ? `https://image.tmdb.org/t/p/w300${item.poster_path || item.backdrop_path}`
        : null,
      backdrop: (item.backdrop_path || item.poster_path)
        ? `https://image.tmdb.org/t/p/w780${item.backdrop_path || item.poster_path}`
        : null,
      overview: item.overview || 'Explore this title across 14 high-speed streaming servers.',
      rating: item.vote_average ? item.vote_average.toFixed(1) : '8.0',
    };
  };

  try {
    const genreKey = genre.toLowerCase().replace(/[^a-z0-9]/g, '');
    const genreId = genre !== 'All'
      ? (TMDB_GENRES_MAP[type]?.[genre.toLowerCase()] || TMDB_GENRES_MAP[type]?.[genreKey])
      : null;

    let endpoint = '';
    const params = new URLSearchParams({
      api_key: TMDB_FALLBACK_KEY,
      language: 'en-US',
      page: String(pg),
    });

    if (genreId) {
      endpoint = `https://api.themoviedb.org/3/discover/${type}`;
      params.set('with_genres', String(genreId));
      if (sort === 'top_rated') {
        params.set('sort_by', 'vote_average.desc');
        params.set('vote_count.gte', type === 'tv' ? '3' : '8');
      } else if (sort === 'newest') {
        params.set('sort_by', type === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc');
      } else {
        params.set('sort_by', 'popularity.desc');
      }
    } else {
      if (sort === 'top_rated') {
        endpoint = `https://api.themoviedb.org/3/${type}/top_rated`;
      } else if (sort === 'newest') {
        endpoint = type === 'movie'
          ? 'https://api.themoviedb.org/3/movie/now_playing'
          : 'https://api.themoviedb.org/3/tv/on_the_air';
      } else if (sort === 'popular') {
        endpoint = `https://api.themoviedb.org/3/${type}/popular`;
      } else {
        endpoint = `https://api.themoviedb.org/3/trending/${type}/day`;
      }
    }

    let res = await fetch(`${endpoint}?${params.toString()}`).catch(() => null);
    let data = res && res.ok ? await res.json() : null;
    let rawResults = data?.results || [];

    // Fallback tier 1: if empty with genre + sort, try popularity without restrictions
    if (rawResults.length === 0 && genreId) {
      const fallbackParams = new URLSearchParams({
        api_key: TMDB_FALLBACK_KEY,
        language: 'en-US',
        page: '1',
        with_genres: String(genreId),
        sort_by: 'popularity.desc',
      });
      res = await fetch(`https://api.themoviedb.org/3/discover/${type}?${fallbackParams.toString()}`).catch(() => null);
      if (res && res.ok) {
        data = await res.json();
        rawResults = data?.results || [];
      }
    }

    // Fallback tier 2: if still empty, fetch standard popular for media type
    if (rawResults.length === 0) {
      res = await fetch(`https://api.themoviedb.org/3/${type}/popular?api_key=${TMDB_FALLBACK_KEY}&language=en-US&page=1`).catch(() => null);
      if (res && res.ok) {
        data = await res.json();
        rawResults = data?.results || [];
      }
    }

    const results: MediaItem[] = rawResults.map(mapItem);
    return { results, totalPages: Math.min(data?.total_pages || 1, 50) };
  } catch (err) {
    console.error('Direct TMDB fallback error:', err);
    return { results: [], totalPages: 1 };
  }
}

export const BrowsePage: React.FC<BrowsePageProps> = ({
  type,
  isFavorite,
  onToggleFavorite,
  onPlay,
}) => {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeGenre, setActiveGenre] = useState('All');
  const [activeSort, setActiveSort] = useState('trending');
  const [showFilters, setShowFilters] = useState(false);

  const genres = type === 'movie' ? GENRES_MOVIE : GENRES_TV;

  const fetchItems = useCallback(async (pg: number, genre: string, append = false) => {
    if (pg === 1) setLoading(true);
    else setLoadingMore(true);

    try {
      const url = `/api/browse-titles?type=${type}&genre=${encodeURIComponent(genre)}&sort=${activeSort}&page=${pg}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      let results: MediaItem[] = data.results || [];

      // If backend returned 0 results, trigger direct client fallback
      if (results.length === 0) {
        const fallback = await fetchClientDirectFallback(type, genre, activeSort, pg);
        if (fallback.results.length > 0) {
          results = fallback.results;
          data.totalPages = fallback.totalPages;
        }
      }

      setItems(prev => append ? [...prev, ...results] : results);
      setPage(data.page || pg);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      console.warn('Browse fetch error, switching to direct fallback:', err);
      const fallback = await fetchClientDirectFallback(type, genre, activeSort, pg);
      setItems(prev => append ? [...prev, ...fallback.results] : fallback.results);
      setPage(pg);
      setTotalPages(fallback.totalPages);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [type, activeSort]);

  // Reset & reload when genre/sort changes
  useEffect(() => {
    setItems([]);
    fetchItems(1, activeGenre, false);
  }, [activeGenre, activeSort, type, fetchItems]);

  const handleLoadMore = () => {
    if (page < totalPages && !loadingMore) {
      fetchItems(page + 1, activeGenre, true);
    }
  };

  const handleResetFilters = () => {
    setActiveGenre('All');
    setActiveSort('trending');
  };

  const icon = type === 'movie'
    ? <Film size={22} color="#2563eb" />
    : <Tv size={22} color="#0284c7" />;

  const title = type === 'movie' ? 'Movies' : 'TV Shows';
  const accentColor = type === 'movie' ? '#2563eb' : '#0284c7';

  return (
    <div className="browse-page">
      {/* Page Header */}
      <div className="browse-header">
        <div className="browse-header-left">
          <div className="browse-header-icon" style={{ color: accentColor }}>
            {icon}
          </div>
          <div>
            <h1 className="browse-title">{title}</h1>
            <p className="browse-subtitle">
              {items.length > 0 ? `${items.length}+ titles available` : 'Curating your catalog...'}
            </p>
          </div>
        </div>

        <button
          className={`browse-filter-toggle ${showFilters ? 'active' : ''}`}
          onClick={() => setShowFilters(v => !v)}
          style={{ '--accent': accentColor } as React.CSSProperties}
        >
          <SlidersHorizontal size={16} />
          <span>Filters</span>
          {showFilters && <X size={14} />}
        </button>
      </div>

      {/* Genre Chips */}
      <div className="browse-genre-bar">
        {genres.map(genre => (
          <button
            key={genre}
            className={`genre-chip ${activeGenre === genre ? 'active' : ''}`}
            style={activeGenre === genre ? { '--chip-color': accentColor } as React.CSSProperties : {}}
            onClick={() => setActiveGenre(genre)}
          >
            {genre}
          </button>
        ))}
      </div>

      {/* Sort Bar (collapsible) */}
      {showFilters && (
        <div className="browse-sort-bar">
          <span className="sort-label">Sort by:</span>
          <div className="sort-options">
            {SORT_OPTIONS.map(opt => (
              <button
                key={opt.value}
                className={`sort-chip ${activeSort === opt.value ? 'active' : ''}`}
                style={activeSort === opt.value ? { '--chip-color': accentColor } as React.CSSProperties : {}}
                onClick={() => setActiveSort(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Content Grid */}
      {loading ? (
        <div className="browse-loading-state">
          <Loader2 size={42} className="spinner-icon" style={{ color: accentColor }} />
          <p>Loading {title}...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="state-box" style={{ padding: '48px 24px', textAlign: 'center', maxWidth: '520px', margin: '40px auto' }}>
          <Sparkles size={38} style={{ color: accentColor, marginBottom: '14px', opacity: 0.85 }} />
          <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '8px' }}>No Titles Found for &ldquo;{activeGenre}&rdquo;</h3>
          <p className="state-desc" style={{ marginBottom: '22px', color: 'var(--text-muted, #94a3b8)', fontSize: '0.92rem', lineHeight: '1.5' }}>
            No titles match this specific filter combination right now. Pick another genre or view all trending titles.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', marginBottom: '20px' }}>
            {['Action', 'Comedy', 'Drama', 'Sci-Fi', 'Animation'].map(g => (
              <button
                key={g}
                onClick={() => setActiveGenre(g)}
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: 'var(--text-primary, #f1f5f9)',
                  padding: '6px 14px',
                  borderRadius: '999px',
                  fontSize: '0.85rem',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {g}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
            <button
              onClick={handleResetFilters}
              style={{
                background: accentColor,
                color: '#fff',
                border: 'none',
                padding: '10px 20px',
                borderRadius: '8px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: `0 4px 14px ${accentColor}40`,
              }}
            >
              <RefreshCw size={15} />
              <span>Show All Titles</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="media-grid browse-grid">
            {items.map((item, idx) => (
              <MediaCard
                key={`${item.id}-${idx}`}
                item={item}
                isFavorite={isFavorite(item.id)}
                onToggleFavorite={onToggleFavorite}
                onPlay={onPlay}
              />
            ))}
          </div>

          {/* Load More */}
          {page < totalPages && (
            <div className="browse-load-more-wrap">
              <button
                className="browse-load-more-btn"
                style={{ '--accent': accentColor } as React.CSSProperties}
                onClick={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <>
                    <Loader2 size={18} className="spinner-icon" />
                    <span>Loading...</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={18} />
                    <span>Load More</span>
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
