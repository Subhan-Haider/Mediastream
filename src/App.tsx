import React, { useState, useEffect, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSpotlight } from './components/HeroSpotlight';
import { MediaRow } from './components/MediaRow';
import { MediaCard } from './components/MediaCard';
import { ContinueWatching } from './components/ContinueWatching';
import type { LegalTabType } from './components/LegalPage';
import { Footer } from './components/Footer';
import { ToastContainer, ToastMessage } from './components/Toast';
import {
  MediaItem,
  WatchlistItem,
  ContinueWatchingItem,
  ActivePlayback,
} from './types';
import { Flame, Film, Tv, Heart, Loader2, Search, SearchX, X, ChevronLeft, ChevronRight, ChevronDown, Sparkles, Compass } from 'lucide-react';
import { POPULAR_SUGGESTIONS } from './constants';
import { resilientFetchJson, fetchStreamingMovies } from './services/apiClient';
import { rankTitleMatches } from './services/titleMatching.js';
import { getPersonalizedRecommendations, PersonalizedRecommendations } from './services/recommendationEngine';
import { clearPlayback } from './utils/playbackStorage';

const BrowsePage = React.lazy(() => import('./components/BrowsePage').then((module) => ({ default: module.BrowsePage })));
const PlayerModal = React.lazy(() => import('./components/PlayerModal').then((module) => ({ default: module.PlayerModal })));
const WatchPage = React.lazy(() => import('./components/WatchPage').then((module) => ({ default: module.WatchPage })));
const MovieDetailsPage = React.lazy(() => import('./components/MovieDetailsPage').then((module) => ({ default: module.MovieDetailsPage })));
const CastProfilePage = React.lazy(() => import('./components/CastProfilePage').then((module) => ({ default: module.CastProfilePage })));
const LegalPage = React.lazy(() => import('./components/LegalPage').then((module) => ({ default: module.LegalPage })));
const TvRoomPage = React.lazy(() => import('./components/TvRoomPage').then((module) => ({ default: module.TvRoomPage })));

const THEME_KEY = 'Mediastream_theme';
const WATCHLIST_KEY = 'Mediastream_watchlist';
const CONTINUE_KEY = 'Mediastream_continue_watching';
const RECOMMENDATION_HISTORY_KEY = 'Mediastream_recommendation_history';

const STREAMING_CATALOG_REGION = 'US';
const STREAMING_MOVIE_COLLECTIONS = [
  { title: 'Netflix Movies', providerIds: [8, 1796] },
  { title: 'Prime Video Movies', providerIds: [9, 2100] },
  { title: 'Disney+ Movies', providerIds: [337] },
  { title: 'HBO Max Movies', providerIds: [1899] },
  { title: 'Apple TV Movies', providerIds: [350] },
  { title: 'Hulu Movies', providerIds: [15] },
  { title: 'Paramount+ Movies', providerIds: [2303, 2616] },
  { title: 'Peacock Movies', providerIds: [386, 387] },
];

const HOME_MOVIE_COLLECTIONS = [
  { title: 'New Releases', genre: 'All', sort: 'newest' },
  { title: 'Popular Movies', genre: 'All', sort: 'popular' },
  { title: 'Action Movies', genre: 'Action', sort: 'popular' },
  { title: 'Science Fiction', genre: 'Sci-Fi', sort: 'popular' },
  { title: 'Comedy Movies', genre: 'Comedy', sort: 'popular' },
  { title: 'Horror Movies', genre: 'Horror', sort: 'popular' },
  { title: 'Animation', genre: 'Animation', sort: 'popular' },
  { title: 'Thrillers', genre: 'Thriller', sort: 'popular' },
  { title: 'Romance', genre: 'Romance', sort: 'popular' },
];

export const App: React.FC = () => {
  // Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme;
    return /^#(?:\/tv(?:\?|$)|tv$)/.test(window.location.hash) || /^\/tv\/?$/.test(window.location.pathname) ? 'light' : 'dark';
  });

  // Navigation tab: 'home' | 'movies' | 'tv' | 'watchlist'
  const [activeNav, setActiveNav] = useState<'home' | 'movies' | 'tv' | 'watchlist'>('home');

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<MediaItem[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchPage, setSearchPage] = useState<number>(1);
  const [searchTotalPages, setSearchTotalPages] = useState<number>(1);
  const [searchTotalResults, setSearchTotalResults] = useState<number>(0);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [isLoadingMoreSearch, setIsLoadingMoreSearch] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<'all' | 'movie' | 'tv'>('all');

  // Curated Row State
  const [trendingItems, setTrendingItems] = useState<MediaItem[]>([]);
  const [movieItems, setMovieItems] = useState<MediaItem[]>([]);
  const [tvItems, setTvItems] = useState<MediaItem[]>([]);
  const [movieCollections, setMovieCollections] = useState<{ title: string; items: MediaItem[] }[]>([]);
  const [streamingCollections, setStreamingCollections] = useState<{ title: string; items: MediaItem[] }[]>([]);
  const [isLoadingHome, setIsLoadingHome] = useState<boolean>(true);

  // Dynamic Watch-History Recommendations State
  const [personalizedRecs, setPersonalizedRecs] = useState<PersonalizedRecommendations>({
    becauseYouWatched: null,
    recommendedForYou: [],
    sourceGenres: [],
  });
  const [isLoadingRecs, setIsLoadingRecs] = useState<boolean>(false);

  // Watchlist & Continue Watching state
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(WATCHLIST_KEY) || '[]');
    } catch {
      return [];
    }
  });

  const [continueWatching, setContinueWatching] = useState<ContinueWatchingItem[]>(() => {
    try {
      const saved = localStorage.getItem(CONTINUE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Filter out legacy hardcoded demo items (The End of Oak Street, Moana 2 demo seed, etc.)
          const isLegacyDemo = (item: ContinueWatchingItem) => {
            if (!item || !item.id) return true;
            if (String(item.id) === '1101383') return true; // Synthetic demo movie
            if (String(item.id) === '1241982' && item.currentTime === 3820 && item.duration === 6000) return true;
            if (String(item.id) === '939243' && item.currentTime === 1420 && item.duration === 6600) return true;
            if (String(item.id) === '1399' && item.currentTime === 1845 && item.duration === 3300) return true;
            return false;
          };
          return parsed.filter((item) => !isLegacyDemo(item));
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  // Keep a separate, persistent signal for recommendations so clearing the
  // visible Continue Watching list does not reset the user's discovery state.
  const [recommendationHistory, setRecommendationHistory] = useState<ContinueWatchingItem[]>(() => {
    try {
      const savedRecommendations = localStorage.getItem(RECOMMENDATION_HISTORY_KEY);
      if (savedRecommendations) {
        const parsed = JSON.parse(savedRecommendations);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fall back to any existing visible history for users upgrading.
    }
    return continueWatching;
  });

  // Playback Modal state
  const [playback, setPlayback] = useState<ActivePlayback | null>(null);

  // WatchPage & Movie Details selected item state
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [isWatchView, setIsWatchView] = useState<boolean>(false);
  const [isTvRoom, setIsTvRoom] = useState<boolean>(() => {
    const h = window.location.hash;
    return h === '#/tv' || h.startsWith('#/tv?') || h === '#tv';
  });
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTabType | null>(null);
  const [resumeConfig, setResumeConfig] = useState<{ season: number; episode: number; currentTime?: number } | null>(null);

  // ── Robust Hash URL Router ──────────────────────────────────
  const isInitialMount = useRef(true);
  const loadingHashRef = useRef(false);
  const hashRequestRef = useRef(0);

  // Helper to load media by ID and type from URL hash
  const loadMediaFromHash = (hash: string) => {
    const requestId = ++hashRequestRef.current;
    loadingHashRef.current = false;
    if (hash.startsWith('#/privacy')) {
      setLegalTab('privacy');
      setSelectedMedia(null);
      setSelectedPersonId(null);
      setIsWatchView(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (hash.startsWith('#/terms')) {
      setLegalTab('terms');
      setSelectedMedia(null);
      setSelectedPersonId(null);
      setIsWatchView(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (hash.startsWith('#/dmca')) {
      setLegalTab('dmca');
      setSelectedMedia(null);
      setSelectedPersonId(null);
      setIsWatchView(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (hash.startsWith('#/disclaimer') || hash.startsWith('#/legal')) {
      setLegalTab('disclaimer');
      setSelectedMedia(null);
      setSelectedPersonId(null);
      setIsWatchView(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (hash === '#/tv' || hash.startsWith('#/tv?') || hash === '#tv') {
      setIsTvRoom(true);
      setSelectedMedia(null);
      setIsWatchView(false);
      setSelectedPersonId(null);
      setLegalTab(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setIsTvRoom(false);

    if (!hash || (!hash.startsWith('#/watch/') && !hash.startsWith('#/movie/') && !hash.startsWith('#/tv/') && !hash.startsWith('#/person/'))) {
      if (hash === '' || hash === '#' || hash === '#/') {
        setSelectedMedia(null);
        setIsWatchView(false);
        setSelectedPersonId(null);
        setLegalTab(null);
      }
      return;
    }

    setLegalTab(null);

    const shouldWatch = hash.startsWith('#/watch/');
    const [path, queryString] = hash.slice(1).split('?');
    const parts = path.split('/'); // ['', 'watch' | 'movie' | 'tv' | 'person', 'movie' | 'tv' | id, id?]

    if (parts[1] === 'person') {
      setSelectedPersonId(parts[2]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    let mediaType: 'movie' | 'tv' = 'movie';
    let id = '';

    if (parts[1] === 'watch') {
      mediaType = (parts[2] as 'movie' | 'tv') || 'movie';
      id = parts[3];
    } else if (parts[1] === 'movie') {
      if (parts[2] === 'tv' || parts[2] === 'movie') {
        mediaType = parts[2];
        id = parts[3];
      } else {
        mediaType = 'movie';
        id = parts[2];
      }
    } else if (parts[1] === 'tv') {
      if (parts[2] === 'tv' || parts[2] === 'movie') {
        mediaType = parts[2];
        id = parts[3];
      } else {
        mediaType = 'tv';
        id = parts[2];
      }
    }

    if (!id) return;

    const sharedParams = new URLSearchParams(queryString);
    const expiration = sharedParams.get('exp');
    if (expiration !== null) {
      const expirationTime = Number(expiration);
      if (!Number.isFinite(expirationTime) || Date.now() > expirationTime * 1000) {
        showToast('⏰ This share link has expired (24h limit)', 'warning');
        history.replaceState(null, '', window.location.pathname);
        setSelectedMedia(null);
        setIsWatchView(false);
        return;
      }
    }

    loadingHashRef.current = true;
    // Fetch full TMDB details for the title
    resilientFetchJson(`/api/title-details?id=${encodeURIComponent(id)}&type=${encodeURIComponent(mediaType)}`)
      .then((data) => {
        if (requestId !== hashRequestRef.current || window.location.hash !== hash) return;
        if (data && (data.title || data.id)) {
          const item: MediaItem = {
            id: String(data.id || id),
            title: data.title || 'Untitled',
            mediaType,
            poster: data.poster || data.posterUrl || (data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null),
            backdrop: data.backdrop || data.backdropUrl || (data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : null),
            overview: data.overview || '',
            year: data.year || '',
            rating: data.rating || null,
          };
          setSelectedMedia(item);
          setIsWatchView(shouldWatch);
          setSelectedPersonId(null);
          if (shouldWatch && mediaType === 'tv' && (sharedParams.has('s') || sharedParams.has('e'))) {
            const positiveInteger = (value: string | null) => {
              const number = Number(value);
              return Number.isSafeInteger(number) && number > 0 ? number : 1;
            };
            setResumeConfig({ season: positiveInteger(sharedParams.get('s')), episode: positiveInteger(sharedParams.get('e')) });
          } else if (expiration !== null) {
            setResumeConfig(null);
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      })
      .catch((err) => {
        if (requestId !== hashRequestRef.current) return;
        console.error('Error loading media from hash:', err);
        showToast('Could not load title details', 'warning');
      })
      .finally(() => {
        if (requestId === hashRequestRef.current) loadingHashRef.current = false;
      });
  };

  // Listen to hash changes (initial load + browser back/forward buttons)
  useEffect(() => {
    loadMediaFromHash(window.location.hash);

    const handleHashChange = () => {
      loadMediaFromHash(window.location.hash);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update hash when user navigates inside the app
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (selectedPersonId) {
      const targetHash = `#/person/${selectedPersonId}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    } else if (selectedMedia) {
      const type = selectedMedia.mediaType || 'movie';
      const targetHash = isWatchView
        ? `#/watch/${type}/${selectedMedia.id}`
        : `#/movie/${type}/${selectedMedia.id}`;

      if (window.location.hash.split('?')[0] !== targetHash) {
        window.location.hash = targetHash;
      }
    } else {
      if (loadingHashRef.current) return;
      if (
        window.location.hash.startsWith('#/watch/') ||
        window.location.hash.startsWith('#/movie/') ||
        window.location.hash.startsWith('#/tv/') ||
        window.location.hash.startsWith('#/person/')
      ) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, [selectedMedia, isWatchView, selectedPersonId]);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const searchRequestRef = useRef(0);

  // Apply theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  // Persist Watchlist
  useEffect(() => {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
  }, [watchlist]);

  // Persist Continue Watching
  useEffect(() => {
    localStorage.setItem(CONTINUE_KEY, JSON.stringify(continueWatching));
  }, [continueWatching]);

  useEffect(() => {
    localStorage.setItem(RECOMMENDATION_HISTORY_KEY, JSON.stringify(recommendationHistory));
  }, [recommendationHistory]);

  const showToast = (text: string, type: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    showToast(`Switched to ${nextTheme === 'dark' ? 'Dark Cyber' : 'Light Slate'} Mode`, 'info');
  };

  // Load the featured catalog first, then populate additional movie collections.
  useEffect(() => {
    let isMounted = true;
    const loadHomeData = async () => {
      setIsLoadingHome(true);
      const displayedMovieIds = new Set<string>();
      try {
        const [trendingRes, moviesRes, tvRes] = await Promise.allSettled([
          resilientFetchJson('/api/trending-titles?page=1').then((response) => {
            if (isMounted) setTrendingItems(response.results || []);
            return response;
          }),
          resilientFetchJson('/api/browse-titles?type=movie&sort=top_rated&page=1'),
          resilientFetchJson('/api/browse-titles?type=tv&sort=top_rated&page=1'),
        ]);

        if (!isMounted) return;
        const trending: MediaItem[] = trendingRes.status === 'fulfilled' ? trendingRes.value.results || [] : [];
        const ratedMovies: MediaItem[] = moviesRes.status === 'fulfilled' ? moviesRes.value.results || [] : [];
        const ratedTv: MediaItem[] = tvRes.status === 'fulfilled' ? tvRes.value.results || [] : [];
        const trendingIds = new Set(trending.map((m) => String(m.id)));

        // Distinct movie and tv lists that don't repeat the trending row
        const moviesRaw = ratedMovies.filter((m) => !trendingIds.has(String(m.id)));
        const tvRaw = ratedTv.filter((m) => !trendingIds.has(String(m.id)));

        const movies = moviesRaw.length >= 6 ? moviesRaw : ratedMovies;
        setMovieItems(movies);
        setTvItems(tvRaw.length >= 6 ? tvRaw : ratedTv);
        for (const item of [...trending.filter((item) => item.mediaType === 'movie'), ...movies]) {
          displayedMovieIds.add(String(item.id));
        }
      } catch (err) {
        console.error('Failed to load initial catalog:', err);
      } finally {
        if (isMounted) setIsLoadingHome(false);
      }

      if (!isMounted) return;

      // Streaming collections retain films available on multiple services.
      Promise.allSettled(STREAMING_MOVIE_COLLECTIONS.map(({ providerIds }) =>
        fetchStreamingMovies(providerIds, STREAMING_CATALOG_REGION)
      )).then((results) => {
        if (!isMounted) return;
        const collections = STREAMING_MOVIE_COLLECTIONS.map(({ title }, index) => {
          const result = results[index];
          return { title, items: result.status === 'fulfilled' ? result.value : [] };
        }).filter(({ items }) => items.length > 0);
        setStreamingCollections(collections);
      });

      const collectionResults = await Promise.allSettled(HOME_MOVIE_COLLECTIONS.map(({ genre, sort }) => {
        const params = new URLSearchParams({ type: 'movie', genre, sort, page: '1' });
        return resilientFetchJson(`/api/browse-titles?${params}`);
      }));

      if (!isMounted) return;

      const collections = HOME_MOVIE_COLLECTIONS.map(({ title }, index) => {
        const result = collectionResults[index];
        const movies: MediaItem[] = result.status === 'fulfilled' ? (result.value.results || []) : [];
        const items: MediaItem[] = [];

        for (const movie of movies) {
          const id = String(movie.id);
          if (movie.mediaType !== 'movie' || displayedMovieIds.has(id)) continue;
          displayedMovieIds.add(id);
          items.push(movie);
          if (items.length === 20) break;
        }

        return { title, items };
      }).filter(({ items }) => items.length > 0);

      setMovieCollections(collections);
    };

    loadHomeData();
    return () => { isMounted = false; };
  }, []);

  // Compute Personalized Recommendations dynamically from watch history
  useEffect(() => {
    let isMounted = true;
    if (!recommendationHistory || recommendationHistory.length === 0) {
      setPersonalizedRecs({
        becauseYouWatched: null,
        recommendedForYou: [],
        sourceGenres: [],
      });
      return;
    }

    setIsLoadingRecs(true);
    getPersonalizedRecommendations(recommendationHistory, watchlist)
      .then((recs) => {
        if (isMounted) {
          setPersonalizedRecs(recs);
        }
      })
      .catch((err) => {
        console.warn('Failed to compute watch recommendations:', err);
      })
      .finally(() => {
        if (isMounted) setIsLoadingRecs(false);
      });

    return () => {
      isMounted = false;
    };
  }, [recommendationHistory, watchlist]);

  // Search logic with debounce
  useEffect(() => {
    const query = searchQuery.trim();
    const requestId = ++searchRequestRef.current;
    setCorrectedQuery(null);
    if (!query) {
      setSearchResults([]);
      setSearchTotalResults(0);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    const showLocalMatches = () => {
      const catalog = new Map<string, MediaItem>();
      for (const item of [...trendingItems, ...movieItems, ...tvItems, ...movieCollections.flatMap(({ items }) => items), ...streamingCollections.flatMap(({ items }) => items)]) {
        catalog.set(`${item.mediaType}-${item.id}`, item);
      }

      const results = rankTitleMatches(query, [...catalog.values()]).slice(0, 18);
      if (!results.length) return false;
      setSearchResults(results);
      setSearchPage(1);
      setSearchTotalPages(1);
      setSearchTotalResults(results.length);
      setCorrectedQuery(results[0].title);
      return true;
    };

    searchDebounceRef.current = setTimeout(async () => {
      try {
        const data = await resilientFetchJson(
          `/api/search-titles?q=${encodeURIComponent(query)}&type=all&page=1`
        );
        if (requestId !== searchRequestRef.current) return;
        const results: MediaItem[] = data.results || [];
        if (!results.length && showLocalMatches()) return;
        setSearchResults(results);
        setSearchPage(data.page || 1);
        setSearchTotalPages(data.totalPages || 1);
        setSearchTotalResults(data.totalResults || 0);
        setCorrectedQuery(data.isCorrected ? (data.correctedQuery || null) : null);
      } catch (err) {
        if (requestId !== searchRequestRef.current) return;
        console.error('Search error:', err);
        if (!showLocalMatches()) {
          setSearchResults([]);
          setSearchTotalResults(0);
          setSearchPage(1);
          setSearchTotalPages(1);
          showToast('Failed to perform search', 'warning');
        }
      } finally {
        if (requestId === searchRequestRef.current) setIsSearching(false);
      }
    }, 320);

    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [searchQuery]);

  const handleSearchPageChange = async (newPage: number) => {
    const targetQ = correctedQuery || searchQuery.trim();
    if (!targetQ) return;
    setIsSearching(true);
    try {
      const data = await resilientFetchJson(
        `/api/search-titles?q=${encodeURIComponent(targetQ)}&type=all&page=${newPage}`
      );
      setSearchResults(data.results || []);
      setSearchPage(newPage);
      setSearchTotalPages(data.totalPages || 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast('Failed to load page', 'warning');
    } finally {
      setIsSearching(false);
    }
  };

  const handleLoadMoreSearch = async () => {
    if (isLoadingMoreSearch || searchPage >= searchTotalPages) return;
    setIsLoadingMoreSearch(true);
    const nextPage = searchPage + 1;
    const targetQ = correctedQuery || searchQuery.trim();
    try {
      const data = await resilientFetchJson(
        `/api/search-titles?q=${encodeURIComponent(targetQ)}&type=all&page=${nextPage}`
      );
      const newItems: MediaItem[] = data.results || [];
      setSearchResults((prev) => {
        const existing = new Set(prev.map((p) => `${p.id}-${p.mediaType}`));
        const filtered = newItems.filter((m) => !existing.has(`${m.id}-${m.mediaType}`));
        return [...prev, ...filtered];
      });
      setSearchPage(nextPage);
    } catch (err) {
      showToast('Failed to load more titles', 'warning');
    } finally {
      setIsLoadingMoreSearch(false);
    }
  };

  // Watchlist helpers
  const isFavorite = (id: string | number) => {
    return watchlist.some((w) => String(w.id) === String(id));
  };

  const handleToggleFavorite = (item: MediaItem) => {
    const idStr = String(item.id);
    const exists = watchlist.some((w) => String(w.id) === idStr);

    if (exists) {
      setWatchlist((prev) => prev.filter((w) => String(w.id) !== idStr));
      showToast(`Removed "${item.title}" from Watchlist`, 'info');
    } else {
      const newItem: WatchlistItem = {
        id: idStr,
        title: item.title,
        mediaType: item.mediaType,
        poster: item.poster,
        rating: item.rating || undefined,
        year: item.year,
        overview: item.overview,
        addedAt: Date.now(),
      };
      setWatchlist((prev) => [newItem, ...prev]);
      showToast(`Added "${item.title}" to Watchlist ❤️`, 'success');
    }
  };

  // Navigate to Movie Details Page when clicking a media card
  const handleSelectMedia = (item: MediaItem) => {
    setSelectedMedia(item);
    setIsWatchView(false); // Opens Movie Details Page
    setSelectedPersonId(null);
    setResumeConfig(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSearchQuery('');
    setActiveNav('home');
  };

  // Switch to the dedicated Cinema Watch Page when clicking Watch Now
  const handleStartWatch = (item?: MediaItem, resumeTime?: number, season = 1, episode = 1) => {
    const targetItem = item || selectedMedia;
    if (item) {
      setSelectedMedia(item);
    }
    if (targetItem) {
      if (resumeTime === 0) clearPlayback(targetItem.id, season, episode);
      handleRecordHistory(targetItem, season, episode, resumeTime);
    }
    setResumeConfig({ season, episode, currentTime: resumeTime });
    setIsWatchView(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Return to Movie Details Page from the Watch Page
  const handleBackToDetails = () => {
    setIsWatchView(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Return to Home Catalog
  const handleBackToHome = () => {
    setSelectedMedia(null);
    setIsWatchView(false);
    setSelectedPersonId(null);
    setLegalTab(null);
    history.replaceState(null, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Playback & Continue Watching Handlers
  const recordRecommendationHistory = (item: MediaItem, season: number, episode: number) => {
    setRecommendationHistory((prev) => {
      const filtered = prev.filter((entry) => String(entry.id) !== String(item.id));
      const watchedItem: ContinueWatchingItem = {
        id: String(item.id),
        title: item.title,
        mediaType: item.mediaType,
        season,
        episode,
        poster: item.poster,
        timestamp: Date.now(),
      };
      return [watchedItem, ...filtered].slice(0, 30);
    });
  };

  const handlePlayMedia = (item: MediaItem, season = 1, episode = 1) => {
    const active: ActivePlayback = {
      id: String(item.id),
      title: item.title,
      type: item.mediaType,
      season,
      episode,
      poster: item.poster,
      serverKey: 'vidsrcto',
    };

    setPlayback(active);
    recordRecommendationHistory(item, season, episode);

    setContinueWatching((prev) => {
      const filtered = prev.filter((c) => String(c.id) !== String(item.id));
      const newEntry: ContinueWatchingItem = {
        id: String(item.id),
        title: item.title,
        mediaType: item.mediaType,
        season,
        episode,
        poster: item.poster,
        timestamp: Date.now(),
      };
      return [newEntry, ...filtered].slice(0, 14);
    });
  };

  // Record continue watching from WatchPage without opening the PlayerModal
  const handleRecordHistory = (
    item: MediaItem,
    season: number = 1,
    episode: number = 1,
    currentTime?: number,
    duration?: number
  ) => {
    recordRecommendationHistory(item, season, episode);
    setContinueWatching((prev) => {
      const filtered = prev.filter((c) => String(c.id) !== String(item.id));
      const newEntry: ContinueWatchingItem = {
        id: String(item.id),
        title: item.title,
        mediaType: item.mediaType,
        season,
        episode,
        poster: item.poster,
        currentTime,
        duration,
        timestamp: Date.now(),
      };
      return [newEntry, ...filtered].slice(0, 14);
    });
  };

  const handleResumeHistory = (item: ContinueWatchingItem) => {
    // Navigate to WatchPage directly for the selected item and pass season/episode and saved currentTime
    setSelectedMedia({
      id: item.id,
      title: item.title,
      mediaType: item.mediaType,
      year: '2025',
      poster: item.poster,
      overview: 'Resuming streaming...',
      rating: null,
    });
    setResumeConfig({
      season: item.season,
      episode: item.episode,
      currentTime: item.currentTime,
    });
    setIsWatchView(true);
    setSelectedPersonId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSearchQuery('');
    setActiveNav('home');
  };

  const handleRemoveHistory = (id: string) => {
    setContinueWatching((prev) => prev.filter((c) => String(c.id) !== String(id)));
    showToast('Removed from history', 'info');
  };

  const handleClearAllHistory = () => {
    setContinueWatching([]);
    try {
      localStorage.removeItem(CONTINUE_KEY);
    } catch { }
    showToast('Cleared continue watching history', 'info');
  };

  const handleUpdateEpisode = (season: number, episode: number) => {
    if (!playback) return;
    setPlayback((prev) => (prev ? { ...prev, season, episode } : null));

    setContinueWatching((prev) => {
      const filtered = prev.filter((c) => String(c.id) !== String(playback.id));
      const updated: ContinueWatchingItem = {
        id: playback.id,
        title: playback.title,
        mediaType: playback.type,
        season,
        episode,
        poster: playback.poster,
        timestamp: Date.now(),
      };
      return [updated, ...filtered].slice(0, 14);
    });
  };

  const watchlistAsMediaItems: MediaItem[] = watchlist.map((w) => ({
    id: w.id,
    title: w.title,
    mediaType: w.mediaType,
    year: w.year || '2025',
    poster: w.poster,
    overview: w.overview || 'Saved in your Watchlist.',
    rating: w.rating || '8.5',
  }));

  const handleSelectNav = (nav: 'home' | 'movies' | 'tv' | 'watchlist') => {
    setSelectedMedia(null);
    setSelectedPersonId(null);
    setLegalTab(null);
    setIsWatchView(false);
    setSearchQuery('');
    setActiveNav(nav);
    history.replaceState(null, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLegal = (tab: LegalTabType) => {
    setLegalTab(tab);
    setSelectedMedia(null);
    setSelectedPersonId(null);
    setIsWatchView(false);
    setSearchQuery('');
    window.location.hash = `#/${tab}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isSearchActive = searchQuery.trim().length > 0;
  const isWatchPageActive = selectedMedia !== null;

  return (
    <div className={`cinematic-app-wrapper ${isWatchView ? 'cinematic-app-wrapper--watching' : ''}`}>
      {/* Top Floating Cinema Navbar */}
      {!isTvRoom && (
        <Navbar
          theme={theme}
          onToggleTheme={toggleTheme}
          activeNav={selectedMedia ? (selectedMedia.mediaType === 'tv' ? 'tv' : 'movies') : activeNav}
          onSelectNav={handleSelectNav}
          onGoHome={() => handleSelectNav('home')}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (q.trim()) {
              setSelectedMedia(null);
              setSelectedPersonId(null);
              setLegalTab(null);
              setIsWatchView(false);
            }
          }}
          onSearchClear={() => setSearchQuery('')}
          watchlistCount={watchlist.length}
          onOpenLegal={handleOpenLegal}
        />
      )}

      {/* Main Content View */}
      <main className={`cinematic-main-content ${selectedMedia || selectedPersonId || legalTab || isTvRoom ? 'cinematic-main-content--fullbleed cinematic-main-content--watch' : ''}`}>
        <React.Suspense fallback={<div className="state-box route-loading" role="status"><Loader2 size={28} className="spinner-icon" /> Loading…</div>}>
        {isTvRoom ? (
          <TvRoomPage theme={theme} onToggleTheme={toggleTheme} />
        ) : legalTab ? (
          <LegalPage
            activeTab={legalTab}
            onSelectTab={(tab) => {
              setLegalTab(tab);
              window.location.hash = `#/${tab}`;
            }}
            onBack={handleBackToHome}
            onNavigateHome={handleBackToHome}
            showToast={showToast}
          />
        ) : selectedPersonId ? (
          <CastProfilePage
            personId={selectedPersonId}
            onBack={() => {
              if (selectedMedia) {
                setSelectedPersonId(null);
                window.location.hash = isWatchView
                  ? `#/watch/${selectedMedia.mediaType}/${selectedMedia.id}`
                  : `#/movie/${selectedMedia.mediaType}/${selectedMedia.id}`;
              } else {
                handleBackToHome();
              }
            }}
            onSelectMedia={handleSelectMedia}
            isFavorite={isFavorite}
            onToggleFavorite={handleToggleFavorite}
            showToast={showToast}
          />
        ) : selectedMedia ? (
          isWatchView ? (
            /* Dedicated Cinema Stream Room */
            <WatchPage
              item={selectedMedia}
              onBack={handleBackToHome}
              onBackToDetails={handleBackToDetails}
              onSelectMedia={handleSelectMedia}
              isFavorite={isFavorite}
              onToggleFavorite={handleToggleFavorite}
              showToast={showToast}
              onRecordHistory={(season, episode, currentTime, duration) =>
                handleRecordHistory(selectedMedia, season, episode, currentTime, duration)
              }
              initialSeason={resumeConfig?.season || 1}
              initialEpisode={resumeConfig?.episode || 1}
              initialTime={resumeConfig?.currentTime}
            />
          ) : (
            /* Dedicated Movie Details & Trailer Page */
            <MovieDetailsPage
              item={selectedMedia}
              onBack={handleBackToHome}
              onWatch={() => handleStartWatch(selectedMedia)}
              watchHistory={continueWatching.find(entry => String(entry.id) === String(selectedMedia.id) && entry.mediaType === selectedMedia.mediaType)}
              onResumeWatch={(time, season, episode) => handleStartWatch(selectedMedia, time, season, episode)}
              onSelectMedia={handleSelectMedia}
              isFavorite={isFavorite}
              onToggleFavorite={handleToggleFavorite}
              showToast={showToast}
              onSelectPerson={(id) => setSelectedPersonId(String(id))}
            />
          )
        ) : isSearchActive ? (
          /* Focused Search Results View */
          <div className="search-results-gallery">
            {/* Top Search Bar with Fast Input */}
            <div className="search-results-bar-wrap">
              <div className="search-results-bar">
                <Search size={18} className="search-bar-icon" />
                <input
                  type="text"
                  className="search-bar-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies, TV shows, actors..."
                  spellCheck={false}
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    className="search-bar-clear-btn"
                    onClick={() => setSearchQuery('')}
                    title="Clear search"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Quick Media Type Filter Chips */}
            <div className="search-type-filters">
              <button
                type="button"
                className={`search-filter-chip ${searchFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSearchFilter('all')}
              >
                All ({searchResults.length})
              </button>
              <button
                type="button"
                className={`search-filter-chip ${searchFilter === 'movie' ? 'active' : ''}`}
                onClick={() => setSearchFilter('movie')}
              >
                <Film size={13} />
                <span>Movies ({searchResults.filter((i) => i.mediaType === 'movie').length})</span>
              </button>
              <button
                type="button"
                className={`search-filter-chip ${searchFilter === 'tv' ? 'active' : ''}`}
                onClick={() => setSearchFilter('tv')}
              >
                <Tv size={13} />
                <span>Series ({searchResults.filter((i) => i.mediaType === 'tv').length})</span>
              </button>
            </div>

            <div className="search-results-header">
              <div>
                <h2 className="search-results-title">
                  Results for{' '}
                  <span className="gradient-text">"{correctedQuery || searchQuery.trim()}"</span>
                  {correctedQuery && (
                    <span className="search-typo-badge">Related Match</span>
                  )}
                </h2>
                {correctedQuery && (
                  <div className="search-typo-sub">
                    <Sparkles size={14} color="#f59e0b" />
                    <span>
                      Showing related matches for <strong className="search-typo-strong">"{correctedQuery}"</strong> (auto-corrected from <em>"{searchQuery.trim()}"</em>)
                    </span>
                  </div>
                )}
              </div>
              <span className="search-results-count">
                {searchResults.filter((i) => searchFilter === 'all' || i.mediaType === searchFilter).length} Titles
              </span>
            </div>

            {isSearching ? (
              <div className="state-box">
                <Loader2 size={38} className="spinner-icon" color="#2563eb" />
                <h4 className="state-title" style={{ marginTop: '14px' }}>
                  Searching Catalog...
                </h4>
              </div>
            ) : searchResults.filter((i) => searchFilter === 'all' || i.mediaType === searchFilter).length === 0 ? (
              <div className="state-box">
                <SearchX size={44} color="#94a3b8" style={{ marginBottom: '10px' }} />
                <h4 className="state-title">No {searchFilter !== 'all' ? (searchFilter === 'movie' ? 'Movies' : 'TV Series') : 'Direct Results'} Found</h4>
                <p className="state-desc">
                  We couldn't find any {searchFilter !== 'all' ? (searchFilter === 'movie' ? 'movies' : 'shows') : 'titles'} matching "{searchQuery}". Check your spelling or browse trending hits below!
                </p>
                {/* 1-Tap Quick Suggestions */}
                <div className="search-empty-suggestions">
                  <span className="search-empty-suggestions-label">Try searching for:</span>
                  <div className="search-empty-pills">
                    {POPULAR_SUGGESTIONS.slice(0, 8).map((title) => (
                      <button
                        key={title}
                        type="button"
                        className="search-empty-pill"
                        onClick={() => setSearchQuery(title)}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                </div>

                {trendingItems.length > 0 && (
                  <div className="search-fallback-section">
                    <h5 className="search-fallback-title">🔥 Trending Titles You Might Like</h5>
                    <div className="media-grid">
                      {trendingItems.slice(0, 10).map((item) => (
                        <MediaCard
                          key={`fallback-${item.id}`}
                          item={item}
                          isFavorite={isFavorite(item.id)}
                          onToggleFavorite={handleToggleFavorite}
                          onPlay={handleSelectMedia}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="media-grid">
                  {searchResults
                    .filter((i) => searchFilter === 'all' || i.mediaType === searchFilter)
                    .map((item) => (
                      <MediaCard
                        key={`${item.id}-${item.mediaType}`}
                        item={item}
                        isFavorite={isFavorite(item.id)}
                        onToggleFavorite={handleToggleFavorite}
                        onPlay={handleSelectMedia}
                      />
                    ))}
                </div>

                {/* Load More Titles Button */}
                {searchPage < searchTotalPages && (
                  <div className="browse-load-more-wrap" style={{ marginTop: '36px', marginBottom: '16px' }}>
                    <button
                      type="button"
                      className="browse-load-more-btn"
                      onClick={handleLoadMoreSearch}
                      disabled={isLoadingMoreSearch}
                    >
                      {isLoadingMoreSearch ? (
                        <>
                          <Loader2 size={18} className="spinner-icon" />
                          <span>Loading more titles...</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown size={18} />
                          <span>
                            Load More Titles ({Math.max(0, searchTotalResults - searchResults.length)} remaining)
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {searchTotalPages > 1 && (
                  <div className="pagination-container" style={{ marginTop: '16px' }}>
                    <div className="pagination-dock">
                      <button
                        type="button"
                        className="btn-page-nav"
                        onClick={() => handleSearchPageChange(searchPage - 1)}
                        disabled={searchPage <= 1}
                      >
                        <ChevronLeft size={16} />
                        <span>Prev</span>
                      </button>
                      <span className="page-indicator-text">
                        Page {searchPage} of {searchTotalPages}
                      </span>
                      <button
                        type="button"
                        className="btn-page-nav"
                        onClick={() => handleSearchPageChange(searchPage + 1)}
                        disabled={searchPage >= searchTotalPages}
                      >
                        <span>Next</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

        ) : activeNav === 'movies' ? (
          /* ── Movies Browse Page ── */
          <BrowsePage
            type="movie"
            isFavorite={isFavorite}
            onToggleFavorite={handleToggleFavorite}
            onPlay={handleSelectMedia}
          />

        ) : activeNav === 'tv' ? (
          /* ── TV Shows Browse Page ── */
          <BrowsePage
            type="tv"
            isFavorite={isFavorite}
            onToggleFavorite={handleToggleFavorite}
            onPlay={handleSelectMedia}
          />

        ) : activeNav === 'watchlist' ? (
          /* ── Watchlist Page ── */
          <div className="search-results-gallery">
            <div className="search-results-header">
              <h2 className="search-results-title">
                ❤️ <span className="gradient-text">My Watchlist</span>
              </h2>
              <span className="search-results-count">{watchlist.length} Saved</span>
            </div>
            {watchlist.length === 0 ? (
              <div className="state-box">
                <Heart size={44} color="#ec4899" style={{ marginBottom: '10px' }} />
                <h4 className="state-title">Your Watchlist is Empty</h4>
                <p className="state-desc">
                  Click the heart icon on any movie or TV series card to bookmark it for later!
                </p>
              </div>
            ) : (
              <div className="media-grid">
                {watchlistAsMediaItems.map((item) => (
                  <MediaCard
                    key={`${item.id}-${item.mediaType}`}
                    item={item}
                    isFavorite={isFavorite(item.id)}
                    onToggleFavorite={handleToggleFavorite}
                    onPlay={handleSelectMedia}
                  />
                ))}
              </div>
            )}
          </div>

        ) : (
          /* ── Home Page (Hero + Category Strip + Continue Watching + Rows + Trust Ribbon) ── */
          <>
            <HeroSpotlight
              items={trendingItems.slice(0, 6)}
              isLoading={isLoadingHome}
              onPlay={handleSelectMedia}
              isFavorite={isFavorite}
              onToggleFavorite={handleToggleFavorite}
            />

            {/* Mobile Fast Search Bar (Prominent on Mobile) */}
            <div className="mobile-home-search-wrap">
              <div className="mobile-home-search-bar">
                <Search size={17} className="mobile-home-search-icon" />
                <input
                  type="text"
                  className="mobile-home-search-input"
                  placeholder="Search 10,000+ movies & series..."
                  aria-label="Search movies and TV shows"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  spellCheck={false}
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    className="mobile-home-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={15} />
                  </button>
                ) : (
                  <span className="mobile-home-search-badge">14 Servers</span>
                )}
              </div>
            </div>

            <div className="cinema-rows-container">
              <ContinueWatching
                items={continueWatching}
                onResume={handleResumeHistory}
                onRemove={handleRemoveHistory}
                onClearAll={handleClearAllHistory}
              />

              {/* 🎯 "Because You Watched [Title]" Shelf */}
              {personalizedRecs.becauseYouWatched && personalizedRecs.becauseYouWatched.items.length > 0 && (
                <MediaRow
                  title={`Because You Watched "${personalizedRecs.becauseYouWatched.sourceItem.title}"`}
                  icon={<Compass size={19} color="#a855f7" />}
                  items={personalizedRecs.becauseYouWatched.items}
                  isFavorite={isFavorite}
                  onToggleFavorite={handleToggleFavorite}
                  onPlay={handleSelectMedia}
                />
              )}

              {/* ✨ "Recommended For You" Tailored Watch Graph Shelf */}
              {personalizedRecs.recommendedForYou.length > 0 && (
                <MediaRow
                  title="Recommended for You"
                  icon={<Sparkles size={19} color="#ec4899" />}
                  items={personalizedRecs.recommendedForYou}
                  isFavorite={isFavorite}
                  onToggleFavorite={handleToggleFavorite}
                  onPlay={handleSelectMedia}
                />
              )}

              <MediaRow
                title="Trending Now"
                icon={<Flame size={19} color="#f97316" />}
                items={trendingItems}
                isLoading={isLoadingHome}
                isFavorite={isFavorite}
                onToggleFavorite={handleToggleFavorite}
                onPlay={handleSelectMedia}
                isRanked={true}
              />
              <MediaRow
                title="Blockbuster Movies"
                icon={<Film size={19} color="#2563eb" />}
                items={movieItems}
                isLoading={isLoadingHome}
                isFavorite={isFavorite}
                onToggleFavorite={handleToggleFavorite}
                onPlay={handleSelectMedia}
              />
              {streamingCollections.length > 0 && (
                <section className="streaming-collections" aria-labelledby="streaming-collections-title">
                  <div className="streaming-collections-header">
                    <h2 id="streaming-collections-title">Movies by Streaming Service</h2>
                    <p>U.S. subscription catalog · Availability data by <a href="https://www.justwatch.com/us" target="_blank" rel="noreferrer">JustWatch</a></p>
                  </div>
                  {streamingCollections.map(({ title, items }) => (
                    <MediaRow
                      key={title}
                      title={title}
                      headingLevel={3}
                      items={items}
                      isFavorite={isFavorite}
                      onToggleFavorite={handleToggleFavorite}
                      onPlay={handleSelectMedia}
                    />
                  ))}
                </section>
              )}
              <MediaRow
                title="Binge-Worthy TV Series"
                icon={<Tv size={19} color="#0284c7" />}
                items={tvItems}
                isLoading={isLoadingHome}
                isFavorite={isFavorite}
                onToggleFavorite={handleToggleFavorite}
                onPlay={handleSelectMedia}
              />
              {movieCollections.map(({ title, items }) => (
                <MediaRow
                  key={title}
                  title={title}
                  icon={<Film size={19} />}
                  items={items}
                  isFavorite={isFavorite}
                  onToggleFavorite={handleToggleFavorite}
                  onPlay={handleSelectMedia}
                />
              ))}
              {watchlist.length > 0 && (
                <MediaRow
                  title="Your Watchlist"
                  icon={<Heart size={19} color="#ec4899" fill="#ec4899" />}
                  items={watchlistAsMediaItems}
                  isFavorite={isFavorite}
                  onToggleFavorite={handleToggleFavorite}
                  onPlay={handleSelectMedia}
                />
              )}
            </div>
          </>
        )}
        </React.Suspense>
      </main>

      {/* Modern Cinema Footer with Educational & User Responsibility Notices */}
      {!isWatchView && !isTvRoom && (
        <Footer
          onNavigate={handleSelectNav}
          onOpenLegal={handleOpenLegal}
          theme={theme}
          onToggleTheme={toggleTheme}
          watchlistCount={watchlist.length}
        />
      )}

      {/* Streaming Player Modal with 14 Server Engine */}
      {playback && (
        <React.Suspense fallback={<div className="state-box route-loading" role="status">Loading player…</div>}>
        <PlayerModal
          playback={playback}
          onClose={() => setPlayback(null)}
          isFavorite={isFavorite(playback.id)}
          onToggleFavorite={() => {
            const currentItem =
              trendingItems.find((m) => String(m.id) === String(playback.id)) ||
              searchResults.find((m) => String(m.id) === String(playback.id));

            if (currentItem) {
              handleToggleFavorite(currentItem);
            } else {
              handleToggleFavorite({
                id: playback.id,
                title: playback.title,
                mediaType: playback.type,
                year: '2025',
                poster: playback.poster,
                overview: '',
                rating: null,
              });
            }
          }}
          onUpdateEpisode={handleUpdateEpisode}
          showToast={showToast}
        />
        </React.Suspense>
      )}

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} />
    </div>
  );
};
export default App;
