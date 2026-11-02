import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Tv,
  ChevronLeft,
  ChevronRight,
  Zap,
  Loader2,
  ShieldCheck,
  Maximize2,
  Minimize2,
  SkipForward,
  Heart,
  Share2,
  Sparkles,
  Play,
  Check,
  X,
  ExternalLink,
  Sliders,
  Calendar,
  Clock,
  Film,
  AlertTriangle,
  RotateCcw,
  Sun,
  Moon,
  LayoutGrid,
  List,
  Cast,
} from 'lucide-react';
import { MediaItem, TitleDetails, SeasonData } from '../types';
import { SERVER_PROVIDERS, buildServerUrl } from '../constants';
import { CastModal } from './CastModal';
import {
  formatPlaybackTime,
  getSavedPlayback,
  savePlayback,
  clearPlayback,
} from '../utils/playbackStorage';
import { resilientFetchJson } from '../services/apiClient';

function useDraggableScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const ele = ref.current;
    if (!ele) return;

    let pos = { top: 0, left: 0, x: 0, y: 0 };
    let isDown = false;

    const mouseDownHandler = (e: MouseEvent) => {
      isDown = true;
      ele.style.cursor = 'grabbing';
      ele.style.userSelect = 'none';
      pos = {
        left: ele.scrollLeft,
        top: ele.scrollTop,
        x: e.clientX,
        y: e.clientY,
      };
    };

    const mouseMoveHandler = (e: MouseEvent) => {
      if (!isDown) return;
      e.preventDefault();
      const dx = e.clientX - pos.x;
      const dy = e.clientY - pos.y;
      ele.scrollLeft = pos.left - dx;
      ele.scrollTop = pos.top - dy;
    };

    const mouseUpHandler = () => {
      isDown = false;
      ele.style.cursor = 'grab';
      ele.style.removeProperty('user-select');
    };

    ele.addEventListener('mousedown', mouseDownHandler);
    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mouseup', mouseUpHandler);

    return () => {
      ele.removeEventListener('mousedown', mouseDownHandler);
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mouseup', mouseUpHandler);
    };
  }, []);

  return ref;
}

function readPlayerPosition(message: unknown): { time: number; duration?: number } | null {
  let value = message;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return null; }
  }

  const visit = (node: any, depth = 0): { time: number; duration?: number } | null => {
    if (!node || typeof node !== 'object' || depth > 4) return null;
    const eventName = String(node.event ?? node.type ?? node.name ?? '').toLowerCase();
    const looksLikeProgress = /time|progress|seek|player.?state/.test(eventName);
    const rawTime = node.currentTime ?? node.current_time ?? node.player_progress ?? node.position ?? node.seconds ??
      (looksLikeProgress ? node.time : undefined);
    const rawDuration = node.duration ?? node.player_duration ?? node.totalDuration ?? node.total_duration;
    if (rawTime !== undefined && (looksLikeProgress || node.currentTime !== undefined || node.current_time !== undefined || node.player_progress !== undefined || node.position !== undefined)) {
      const parse = (raw: unknown): number | null => {
        if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
        if (typeof raw === 'string' && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(raw)) {
          return raw.split(':').map(Number).reduce((total, part) => total * 60 + part, 0);
        }
        const numeric = Number(raw);
        return Number.isFinite(numeric) ? numeric : null;
      };
      let time = parse(rawTime);
      let duration = parse(rawDuration);
      if (duration !== null && duration > 100000 && duration / 1000 <= 43200) duration /= 1000;
      if (time !== null && duration && time > duration * 2 && time / 1000 <= duration * 1.2) time /= 1000;
      if (time !== null && time >= 0) return { time, duration: duration ?? undefined };
    }
    for (const child of Object.values(node)) {
      if (child && typeof child === 'object') {
        const result = visit(child, depth + 1);
        if (result) return result;
      }
    }
    return null;
  };

  return visit(value);
}

interface WatchPageProps {
  item: MediaItem;
  onBack: () => void;
  onBackToDetails?: () => void;
  onSelectMedia: (item: MediaItem) => void;
  isFavorite: (id: string) => boolean;
  onToggleFavorite: (item: MediaItem) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning') => void;
  onRecordHistory?: (season: number, episode: number, currentTime?: number, duration?: number) => void;
  initialSeason?: number;
  initialEpisode?: number;
  initialTime?: number;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const WatchPage: React.FC<WatchPageProps> = ({
  item,
  onBack,
  onBackToDetails,
  onSelectMedia,
  isFavorite,
  onToggleFavorite,
  showToast,
  onRecordHistory,
  initialSeason = 1,
  initialEpisode = 1,
  initialTime = 0,
  theme,
  onToggleTheme,
}) => {
  const savedRecord = getSavedPlayback(item.id, initialSeason, initialEpisode);
  const [playbackTime, setPlaybackTime] = useState<number>(() => {
    if (initialTime && initialTime > 5) return initialTime;
    return savedRecord ? savedRecord.currentTime : 0;
  });
  const [showResumePrompt, setShowResumePrompt] = useState<boolean>(() => {
    return Boolean(savedRecord && savedRecord.currentTime > 15 && (!initialTime || initialTime === 0));
  });
  const [isResumed, setIsResumed] = useState<boolean>(Boolean(initialTime && initialTime > 15));
  const [isAutoSaved, setIsAutoSaved] = useState<boolean>(false);
  const [isPlayerPositionSynced, setIsPlayerPositionSynced] = useState<boolean>(false);
  const [isEditingPosition, setIsEditingPosition] = useState<boolean>(false);
  const [manualPositionDraft, setManualPositionDraft] = useState('');
  const [details, setDetails] = useState<TitleDetails | null>(null);
  const [adShieldEnabled, setAdShieldEnabled] = useState<boolean>(true);
  const [showShieldModal, setShowShieldModal] = useState<boolean>(false);
  const [showCastModal, setShowCastModal] = useState<boolean>(false);
  const [strictSandbox, setStrictSandbox] = useState<boolean>(false);
  const [mediaUnavailable, setMediaUnavailable] = useState<boolean>(false);
  const [seasonDetails, setSeasonDetails] = useState<any>(null);
  const [episodeViewMode, setEpisodeViewMode] = useState<'grid' | 'carousel'>('grid');
  const episodesTrackRef = useRef<HTMLDivElement>(null);

  const scrollEpisodes = (direction: 'left' | 'right') => {
    if (episodesTrackRef.current) {
      const scrollAmount = direction === 'left' ? -650 : 650;
      episodesTrackRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Unreleased title states
  const [isUnreleasedTitle, setIsUnreleasedTitle] = useState<boolean>(false);
  const [unreleasedStatus, setUnreleasedStatus] = useState<string>('');
  const [unreleasedReleaseDate, setUnreleasedReleaseDate] = useState<string | null>(null);
  const [unreleasedTrailerUrl, setUnreleasedTrailerUrl] = useState<string | null>(null);
  const [isPlayingTrailer, setIsPlayingTrailer] = useState<boolean>(false);

  // Player state
  const [activeServerKey, setActiveServerKey] = useState<string>('vidsrcto');
  const [iframeReloadKey, setIframeReloadKey] = useState(0);
  const [currentSeason, setCurrentSeason] = useState<number>(initialSeason);
  const [currentEpisode, setCurrentEpisode] = useState<number>(initialEpisode);
  const [embedStartTime, setEmbedStartTime] = useState<number>(initialTime > 5 ? initialTime : 0);
  const [serverPings, setServerPings] = useState<Record<string, { latency: number; status: 'fast' | 'medium' | 'slow' | 'offline'; working?: boolean }>>({});
  const [isAutoSearching, setIsAutoSearching] = useState<boolean>(false);
  const [autoSelectedInfo, setAutoSelectedInfo] = useState<{ name: string; latency: number; key: string } | null>(null);
  const [verifiedWorkingServers, setVerifiedWorkingServers] = useState<string[]>([]);
  const [isEmbedLoading, setIsEmbedLoading] = useState<boolean>(true);
  const [isPlayerStarted, setIsPlayerStarted] = useState<boolean>(false);
  const [failedServers, setFailedServers] = useState<Set<string>>(new Set());
  const activeServerKeyRef = useRef(activeServerKey);
  activeServerKeyRef.current = activeServerKey;
  const isPlayerStartedRef = useRef(isPlayerStarted);
  isPlayerStartedRef.current = isPlayerStarted;
  const isEmbedLoadingRef = useRef(isEmbedLoading);
  isEmbedLoadingRef.current = isEmbedLoading;
  const lastPositionSaveAtRef = useRef(0);

  const selectServer = (serverKey: string, force = false, reloadIfActive = false) => {
    if (activeServerKeyRef.current === serverKey) {
      if (!reloadIfActive) return false;
      setIsPlayerPositionSynced(false);
      isEmbedLoadingRef.current = true;
      setIsEmbedLoading(true);
      setIframeReloadKey((key) => key + 1);
      return true;
    }
    // Background checks can recommend another provider, but must never interrupt
    // a stream that has already loaded. Explicit user switches and confirmed
    // failovers pass force=true.
    if (!force && isPlayerStartedRef.current && !isEmbedLoadingRef.current) return false;
    activeServerKeyRef.current = serverKey;
    setIsPlayerPositionSynced(false);
    isEmbedLoadingRef.current = true;
    setActiveServerKey(serverKey);
    setIsEmbedLoading(true);
    return true;
  };

  const playbackSnapshotRef = useRef({
    itemId: item.id,
    season: currentSeason,
    episode: currentEpisode,
    playbackTime,
    duration: details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700),
    isPlayerStarted,
    isPlayerPositionSynced,
    isUnreleasedTitle,
    onRecordHistory,
  });
  playbackSnapshotRef.current = {
    itemId: item.id,
    season: currentSeason,
    episode: currentEpisode,
    playbackTime,
    duration: details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700),
    isPlayerStarted,
    isPlayerPositionSynced,
    isUnreleasedTitle,
    onRecordHistory,
  };

  const persistPlaybackSnapshot = () => {
    const current = playbackSnapshotRef.current;
    if (!current.isPlayerStarted || !current.isPlayerPositionSynced || current.isUnreleasedTitle || current.playbackTime <= 5) return;
    savePlayback(current.itemId, current.season, current.episode, current.playbackTime, current.duration);
    current.onRecordHistory?.(current.season, current.episode, current.playbackTime, current.duration);
  };

  useEffect(() => {
    const handlePageHide = () => persistPlaybackSnapshot();
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      persistPlaybackSnapshot();
    };
  }, []);

  // Guard against defunct or removed servers (e.g. vidking)
  useEffect(() => {
    if (!SERVER_PROVIDERS.some((p) => p.key === activeServerKey)) {
      setActiveServerKey('vidsrcto');
    }
  }, [activeServerKey]);

  const playerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const frameWrapRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState<boolean>(false);
  const failoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const serverSearchGenerationRef = useRef(0);

  const serverRibbonRef = useDraggableScroll<HTMLDivElement>();
  const seasonPillsRef = useDraggableScroll<HTMLDivElement>();

  // The imdbId derived from loaded details
  const imdbId = details?.imdbId || null;

  // Anti-clickjacking window blur guard
  useEffect(() => {
    if (!adShieldEnabled) return;
    const handleWindowBlur = () => {
      if (document.activeElement instanceof HTMLIFrameElement) {
        setTimeout(() => {
          window.focus();
        }, 80);
      }
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, [adShieldEnabled]);

  //  Fast Background Working Server Race (<350ms): connects & plays immediately on first working server
  const fastAutoConnectWorkingServer = async (targetImdbId?: string | null, quiet = false, targetSeason = currentSeason, targetEpisode = currentEpisode, forceRefresh = false, forceSelect = false) => {
    const requestId = ++serverSearchGenerationRef.current;
    const serverAtSearchStart = activeServerKeyRef.current;
    setIsAutoSearching(true);
    setMediaUnavailable(false);
    if (!quiet) showToast(' Scanning streams for fastest working server…', 'info');

    const type = item.mediaType || 'movie';
    const effectiveImdbId = targetImdbId !== undefined ? targetImdbId : imdbId;
    const imdbParam = effectiveImdbId ? `&imdbId=${encodeURIComponent(effectiveImdbId)}` : '';
    const refreshParam = forceRefresh ? '&refresh=1' : '';

    try {
      // 1. Race top candidate servers concurrently (<350ms)
      const fastRes = await fetch(
        `/api/fast-server?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}&season=${targetSeason}&episode=${targetEpisode}${imdbParam}${refreshParam}`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (fastRes.ok) {
        const fastData = await fastRes.json();
        if (requestId !== serverSearchGenerationRef.current) return;
        if (fastData.unreleased) {
          setIsUnreleasedTitle(true);
          setUnreleasedStatus(fastData.status || 'Upcoming');
          setUnreleasedReleaseDate(fastData.releaseDate || null);
          if (fastData.trailerEmbedUrl) {
            setUnreleasedTrailerUrl(fastData.trailerEmbedUrl);
          }
          setMediaUnavailable(false);
          setAutoSelectedInfo(null);
          setIsEmbedLoading(false);
          setIsAutoSearching(false);
          return;
        }

        if (fastData.key && !fastData.fallback) {
          setIsUnreleasedTitle(false);
          // Do not let a late scan undo a manual choice made while it was running.
          if (forceSelect || activeServerKeyRef.current === serverAtSearchStart) {
            selectServer(fastData.key, forceSelect);
          }
          setAutoSelectedInfo({
            name: fastData.name,
            latency: fastData.latency,
            key: fastData.key,
          });
          if (!quiet) {
            showToast(` Auto-Connected to ${fastData.name} (${fastData.latency}ms)`, 'success');
          }
        }
      }
    } catch (err) {
      console.warn('Fast server race warning:', err);
    } finally {
      if (requestId === serverSearchGenerationRef.current) setIsAutoSearching(false);
    }

    // Verify the initial quick match against the full provider check.
    if (requestId === serverSearchGenerationRef.current) {
      autoDiscoverWorkingServer(true, effectiveImdbId, targetSeason, targetEpisode, requestId, forceRefresh);
    }
  };

  // Automatic Server Discovery & Health Check (full benchmark)
  const autoDiscoverWorkingServer = async (quiet = false, currentImdbId?: string | null, targetSeason = currentSeason, targetEpisode = currentEpisode, existingRequestId?: number, forceRefresh = false) => {
    const requestId = existingRequestId ?? ++serverSearchGenerationRef.current;
    setIsAutoSearching(true);
    if (!isPlayerStarted || isEmbedLoading) setMediaUnavailable(false);

    const type = item.mediaType || 'movie';
    const effectiveImdbId = currentImdbId !== undefined ? currentImdbId : imdbId;
    const refreshParam = forceRefresh ? '&refresh=1' : '';
    try {
      const imdbParam = effectiveImdbId ? `&imdbId=${encodeURIComponent(effectiveImdbId)}` : '';
      const res = await fetch(
        `/api/check-servers?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}&season=${targetSeason}&episode=${targetEpisode}${imdbParam}${refreshParam}`
      );
      const data = await res.json();
      if (requestId !== serverSearchGenerationRef.current) return;
      if (data && data.unreleased) {
        setIsUnreleasedTitle(true);
        setUnreleasedStatus(data.status || 'Upcoming');
        setUnreleasedReleaseDate(data.releaseDate || null);
        if (data.trailerEmbedUrl) {
          setUnreleasedTrailerUrl(data.trailerEmbedUrl);
        } else if (data.trailerKey) {
          setUnreleasedTrailerUrl(`https://www.youtube-nocookie.com/embed/${data.trailerKey}?autoplay=1&rel=0`);
        } else {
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
                setUnreleasedTrailerUrl(`https://www.youtube-nocookie.com/embed/${tVid.key}?autoplay=1&rel=0`);
              }
            })
            .catch(() => { });
        }
        setMediaUnavailable(false);
        setServerPings({});
        setVerifiedWorkingServers([]);
        return;
      }

      if (data && data.servers) {
        setIsUnreleasedTitle(false);
        const pingMap: Record<string, { latency: number; status: 'fast' | 'medium' | 'slow' | 'offline'; working: boolean }> = {};
        const workingKeys: string[] = [];

        data.servers.forEach((s: any) => {
          pingMap[s.key] = {
            latency: s.latency,
            status: s.status,
            working: s.working,
          };
          if (s.working) workingKeys.push(s.key);
        });

        setServerPings(pingMap);
        setVerifiedWorkingServers(workingKeys);

        const verifiedRecommendation = data.servers.find((server: any) => server.key === data.recommendedServerKey && server.working);
        if (verifiedRecommendation) {
          // Health checks may run during playback (for example, from Speed Test).
          // Keep the current source once its iframe has loaded.
          // A scan may update health indicators during playback, but playback
          // itself changes providers only after an explicit failure.
          if (!isPlayerStartedRef.current) selectServer(data.recommendedServerKey);
          setAutoSelectedInfo({
            name: data.recommendedServerName,
            latency: data.bestLatency,
            key: data.recommendedServerKey,
          });
          if (!quiet) showToast(` Auto-Playing on ${data.recommendedServerName} (${data.bestLatency}ms)`, 'success');
        } else {
          setAutoSelectedInfo(null);
          const activeProbe = data.servers.find((server: any) => server.key === activeServerKeyRef.current);
          // statusCode 0 means the backend could not reach the provider to test
          // it; it is unknown, not proof that the user's stream has failed.
          const activeExplicitlyFailed = activeProbe && activeProbe.statusCode > 0 && !activeProbe.working;
          if (isPlayerStartedRef.current && isEmbedLoadingRef.current && activeExplicitlyFailed) {
            setMediaUnavailable(true);
            setFailedServers((prev) => new Set(prev).add(activeServerKeyRef.current));
          }
        }
      }
    } catch (err) {
      console.error('Server auto-discovery error:', err);
    } finally {
      if (requestId === serverSearchGenerationRef.current) setIsAutoSearching(false);
    }
  };

  // Scroll to top + fast background check + fetch details when media changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setCurrentSeason(initialSeason);
    setCurrentEpisode(initialEpisode);
    const savedPosition = getSavedPlayback(item.id, initialSeason, initialEpisode);
    const resumedPosition = initialTime > 5 ? initialTime : (savedPosition?.currentTime || 0);
    setPlaybackTime(resumedPosition);
    setEmbedStartTime(resumedPosition);
    setIsResumed(initialTime > 15);
    setShowResumePrompt(Boolean(savedPosition && savedPosition.currentTime > 15 && initialTime <= 5));
    setIsEmbedLoading(true);
    setIsPlayerStarted(false);
    setIsPlayerPositionSynced(false);
    setMediaUnavailable(false);
    setFailedServers(new Set());
    setDetails(null);
    setIsUnreleasedTitle(false);
    setUnreleasedStatus('');
    setUnreleasedReleaseDate(null);
    setUnreleasedTrailerUrl(null);
    setIsPlayingTrailer(false);

    const type = item.mediaType || 'movie';
    resilientFetchJson(`/api/title-details?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}`)
      .then((data: TitleDetails) => {
        setDetails(data);
        if (data.trailerEmbedUrl) {
          setUnreleasedTrailerUrl(data.trailerEmbedUrl);
        } else if (data.trailerKey) {
          setUnreleasedTrailerUrl(`https://www.youtube-nocookie.com/embed/${data.trailerKey}?autoplay=1&rel=0`);
        } else {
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
                setUnreleasedTrailerUrl(`https://www.youtube-nocookie.com/embed/${tVid.key}?autoplay=1&rel=0`);
              }
            })
            .catch(() => { });
        }

        const unreleasedStatuses = ['Post Production', 'In Production', 'Planned', 'Rumored', 'Upcoming'];
        const isFuture = Boolean(data.releaseDate && new Date(data.releaseDate).getTime() > Date.now());
        if (unreleasedStatuses.includes(data.status || '') || isFuture) {
          setIsUnreleasedTitle(true);
          setUnreleasedStatus(data.status || (isFuture ? 'Upcoming Release' : 'In Production'));
          setUnreleasedReleaseDate(data.releaseDate || null);
          setMediaUnavailable(false);
          setIsEmbedLoading(false);
          setAutoSelectedInfo(null);
          return;
        }

      })
      .catch((err) => {
        console.error('Failed to load title details:', err);
      });
  }, [item.id, item.mediaType, initialSeason, initialEpisode, initialTime]);

  // Fetch Season Details for Binge Mode / Up Next
  useEffect(() => {
    if (item.mediaType === 'tv') {
      resilientFetchJson(`/api/tv/${item.id}/season/${currentSeason}`)
        .then((data) => {
          if (!data.error) setSeasonDetails(data);
        })
        .catch((err) => console.error('Failed to fetch season details:', err));
    }
  }, [item.id, item.mediaType, currentSeason]);

  // Listen for playback progress and errors from providers that expose a
  // postMessage player API. Cross-origin player content itself is not readable.
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const msg = typeof event.data === 'string' ? event.data.toLowerCase() : JSON.stringify(event.data).toLowerCase();
      const isUnavailable =
        msg.includes('unavailable') ||
        msg.includes('media is unavailable') ||
        msg.includes("couldn't find this content") ||
        msg.includes('could not find this content') ||
        msg.includes('could not find content') ||
        msg.includes('check back another time') ||
        msg.includes('video not found') ||
        msg.includes('not available') ||
        msg.includes('content unavailable') ||
        msg.includes('no sources') ||
        msg.includes('error 404') ||
        msg.includes('unable to play') ||
        msg.includes('playback error') ||
        msg.includes('source failed') ||
        (typeof event.data === 'object' && (event.data.type === 'error' || event.data.event === 'error'));
      if (isUnavailable) {
        setMediaUnavailable(true);
        setFailedServers(prev => {
          const newSet = new Set(prev);
          newSet.add(activeServerKey);
          return newSet;
        });
      }

      const progress = readPlayerPosition(event.data);
      if (progress) {
        const duration = progress.duration && progress.duration > 0
          ? progress.duration
          : details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700);
        const position = Math.min(progress.time, duration);
        setPlaybackTime(position);
        setIsPlayerPositionSynced(true);
        if (position > 5 && Date.now() - lastPositionSaveAtRef.current >= 4000) {
          lastPositionSaveAtRef.current = Date.now();
          savePlayback(item.id, currentSeason, currentEpisode, position, duration);
          onRecordHistory?.(currentSeason, currentEpisode, position, duration);
          setIsAutoSaved(true);
          setTimeout(() => setIsAutoSaved(false), 1500);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeServerKey, currentSeason, currentEpisode, details?.runtime, item.id, item.mediaType, onRecordHistory]);

  // Auto-failover logic when a server is marked as failed
  useEffect(() => {
    if (mediaUnavailable && failedServers.has(activeServerKey)) {
      const availableProviders = SERVER_PROVIDERS.filter(p => !failedServers.has(p.key));
      if (availableProviders.length > 0) {
        const nextVerified = verifiedWorkingServers.find(k => !failedServers.has(k));
        const nextKey = nextVerified || availableProviders[0].key;
        const nextProvider = SERVER_PROVIDERS.find(p => p.key === nextKey);

        showToast(`⚠️ Stream failed. Auto-switching to: ${nextProvider?.name || nextKey}`, 'warning');
        selectServer(nextKey, true);
        setMediaUnavailable(false);
      } else {
        showToast('❌ All servers failed for this title.', 'warning');
      }
    }
  }, [failedServers, mediaUnavailable, activeServerKey, verifiedWorkingServers, showToast]);

  // Auto-failover if embed iframe takes too long to load (>11 seconds)
  useEffect(() => {
    if (isEmbedLoading && isPlayerStarted) {
      if (failoverTimeoutRef.current) clearTimeout(failoverTimeoutRef.current);
      failoverTimeoutRef.current = setTimeout(() => {
        if (SERVER_PROVIDERS.length - failedServers.size > 1) {
          setFailedServers(prev => {
            const newSet = new Set(prev);
            newSet.add(activeServerKey);
            return newSet;
          });
          setMediaUnavailable(true);
        }
      }, 11000);
    } else {
      if (failoverTimeoutRef.current) clearTimeout(failoverTimeoutRef.current);
    }
    return () => {
      if (failoverTimeoutRef.current) clearTimeout(failoverTimeoutRef.current);
    };
  }, [isEmbedLoading, isPlayerStarted, activeServerKey, verifiedWorkingServers]);

  const isTv = item.mediaType === 'tv';

  const handleShare = () => {
    const type = item.mediaType || 'movie';
    const exp = Math.floor((Date.now() + 24 * 60 * 60 * 1000) / 1000); // 24h
    const token = btoa(`${item.id}${exp}`).replace(/[^a-z0-9]/gi, '').slice(0, 6);
    const tvParams = isTv ? `&s=${currentSeason}&e=${currentEpisode}` : '';
    const shareUrl = `${window.location.origin}${window.location.pathname}#/watch/${type}/${item.id}?exp=${exp}&t=${token}${tvParams}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      showToast('🔗 Timed link copied! Valid for 24 hours', 'success');
    }
  };

  const handlePingServers = async () => {
    await autoDiscoverWorkingServer(false, undefined, currentSeason, currentEpisode, undefined, true);
  };

  const handleNextServer = () => {
    const availableProviders = SERVER_PROVIDERS.filter(p => !failedServers.has(p.key));
    if (availableProviders.length <= 1) {
      showToast('No other servers available.', 'info');
      return;
    }

    if (verifiedWorkingServers.length > 1) {
      const currentIdx = verifiedWorkingServers.indexOf(activeServerKey);
      let nextKey = null;
      for (let i = 1; i < verifiedWorkingServers.length; i++) {
        const candidate = verifiedWorkingServers[(currentIdx + i) % verifiedWorkingServers.length];
        if (!failedServers.has(candidate)) {
          nextKey = candidate;
          break;
        }
      }
      if (nextKey) {
        const nextProvider = SERVER_PROVIDERS.find((p) => p.key === nextKey);
        selectServer(nextKey, true);
        showToast(`Switched to working server: ${nextProvider?.name || nextKey}`, 'info');
        return;
      }
    }

    const currentIndex = SERVER_PROVIDERS.findIndex((p) => p.key === activeServerKey);
    let nextIndex = (currentIndex + 1) % SERVER_PROVIDERS.length;
    while (failedServers.has(SERVER_PROVIDERS[nextIndex].key) && nextIndex !== currentIndex) {
      nextIndex = (nextIndex + 1) % SERVER_PROVIDERS.length;
    }

    const nextProvider = SERVER_PROVIDERS[nextIndex];
    selectServer(nextProvider.key, true);
    showToast(`Switched to server: ${nextProvider.name}`, 'info');
  };

  // Jump time handler
  const handleJumpTime = (deltaSeconds: number) => {
    const totalDuration = details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700);
    const newTime = Math.max(0, Math.min(totalDuration, playbackTime + deltaSeconds));
    setPlaybackTime(newTime);
    setEmbedStartTime(newTime);
    setIsResumed(true);
    setIsPlayerPositionSynced(true);
    savePlayback(item.id, currentSeason, currentEpisode, newTime, totalDuration);
    if (onRecordHistory) {
      onRecordHistory(currentSeason, currentEpisode, newTime, totalDuration);
    }
    showToast(`⏱️ Jumped to ${formatPlaybackTime(newTime)}`, 'info');
  };

  // Manual save spot
  const handleManualSaveSpot = () => {
    if (!isPlayerPositionSynced) {
      setManualPositionDraft(formatPlaybackTime(playbackTime));
      setIsEditingPosition(true);
      return;
    }
    const totalDuration = details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700);
    savePlayback(item.id, currentSeason, currentEpisode, playbackTime, totalDuration);
    if (onRecordHistory) {
      onRecordHistory(currentSeason, currentEpisode, playbackTime, totalDuration);
    }
    showToast(`✓ Spot saved at ${formatPlaybackTime(playbackTime)}!`, 'success');
  };

  const handleSaveEnteredPosition = () => {
    const parts = manualPositionDraft.trim().split(':').map((part) => Number(part));
    if (!/^\d{1,3}(?::\d{1,2}){1,2}$/.test(manualPositionDraft.trim()) || parts.some((part) => !Number.isInteger(part) || part < 0) || parts.length > 3 || (parts.length > 1 && parts[parts.length - 1] > 59) || (parts.length === 3 && parts[1] > 59)) {
      showToast('Enter the player time as mm:ss or hh:mm:ss.', 'warning');
      return;
    }
    const position = parts.reduce((total, part) => total * 60 + part, 0);
    const duration = details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700);
    if (position > duration) {
      showToast('That position is longer than the title.', 'warning');
      return;
    }
    setPlaybackTime(position);
    setEmbedStartTime(position);
    setIsResumed(position > 5);
    setIsPlayerPositionSynced(true);
    savePlayback(item.id, currentSeason, currentEpisode, position, duration);
    onRecordHistory?.(currentSeason, currentEpisode, position, duration);
    setIsEditingPosition(false);
    showToast(`Saved resume point at ${formatPlaybackTime(position)}.`, 'success');
  };

  // Reset to 0:00
  const handleResetToStart = () => {
    setPlaybackTime(0);
    setEmbedStartTime(0);
    setIsResumed(false);
    clearPlayback(item.id, currentSeason, currentEpisode);
    const totalDuration = details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700);
    if (onRecordHistory) {
      onRecordHistory(currentSeason, currentEpisode, 0, totalDuration);
    }
    showToast('Reset progress to 0:00', 'info');
  };

  // ── UNIVERSAL CROSS-BROWSER FULLSCREEN SYNC & CONTROLLER ──
  useEffect(() => {
    const handleFullscreenChange = () => {
      const doc = document as any;
      const hasFs = Boolean(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement
      );
      setIsFullscreen(hasFs);
      if (!hasFs) {
        setIsCssFullscreen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCssFullscreen) {
        setIsCssFullscreen(false);
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCssFullscreen]);

  const toggleFullscreen = async () => {
    // If player hasn't started yet, auto-launch playback so the user isn't stuck on a poster screen
    if (!isPlayerStarted) {
      if (savedRecord && savedRecord.currentTime > 15) {
        setPlaybackTime(savedRecord.currentTime);
        setEmbedStartTime(savedRecord.currentTime);
        setIsResumed(true);
        setShowResumePrompt(false);
      }
      setIsPlayerStarted(true);
      setIsEmbedLoading(true);
      fastAutoConnectWorkingServer(imdbId, true, currentSeason, currentEpisode, true);
    }

    const doc = document as any;
    const isCurrentlyFs = Boolean(
      doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement ||
      isCssFullscreen
    );

    if (isCurrentlyFs) {
      // Exit fullscreen
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        } else if (doc.mozCancelFullScreen) {
          doc.mozCancelFullScreen();
        } else if (doc.msExitFullscreen) {
          doc.msExitFullscreen();
        }
      } catch (_) { }
      setIsCssFullscreen(false);
      setIsFullscreen(false);
    } else {
      // Enter fullscreen: target frameWrap container first (works on first-party DOM across all devices)
      const target = (frameWrapRef.current || playerRef.current || iframeRef.current) as any;
      if (!target) return;

      let entered = false;
      try {
        if (target.requestFullscreen) {
          await target.requestFullscreen();
          entered = true;
        } else if (target.webkitRequestFullscreen) {
          target.webkitRequestFullscreen();
          entered = true;
        } else if (target.mozRequestFullScreen) {
          target.mozRequestFullScreen();
          entered = true;
        } else if (target.msRequestFullscreen) {
          target.msRequestFullscreen();
          entered = true;
        }
      } catch (err) {
        console.warn('[WatchPage] Fullscreen API request rejected or unsupported:', err);
      }

      // If browser API didn't enter (e.g. mobile Safari / iOS, or iframe sandbox restrictions)
      if (!entered) {
        setIsCssFullscreen(true);
        setIsFullscreen(true);
      }
    }
  };

  const currentEmbedUrl = buildServerUrl(activeServerKey, {
    id: item.id,
    type: item.mediaType,
    season: currentSeason,
    episode: currentEpisode,
    imdbId,
    // Keep the provider URL stable while local watch history advances.
    time: isResumed && embedStartTime > 0 ? embedStartTime : undefined,
  });

  const seasonsList: SeasonData[] = details?.seasons && details.seasons.length > 0
    ? details.seasons
    : [{ seasonNumber: 1, episodeCount: 12, name: 'Season 1' }];

  const currentSeasonData = seasonsList.find((s) => s.seasonNumber === currentSeason) || seasonsList[0];
  const maxEpisodes = seasonDetails?.episodes?.length || currentSeasonData?.episodeCount || 12;

  const backdropUrl = details?.backdrop || item.backdrop || item.poster;
  const title = details?.title || item.title;
  const effectiveTrailerUrl =
    unreleasedTrailerUrl ||
    details?.trailerEmbedUrl ||
    (details?.trailerKey ? `https://www.youtube-nocookie.com/embed/${details.trailerKey}?autoplay=1&rel=0` : null);

  return (
    <div className="wp-root wp-cinema-room">
      {/* ── CINEMATIC AMBIENT GLOW BACKDROP ─────────────────────── */}
      {backdropUrl && (
        <div className="wp-cinema-ambient-glow">
          <img src={backdropUrl} alt="" className="wp-cinema-ambient-img" />
          <div className="wp-cinema-ambient-vignette" />
        </div>
      )}

      <div ref={playerRef} className="wp-player-section wp-player-section--visible">
        <div className="wp-player-inner">
          {/* Cinema Player Controls Ribbon */}
          <div className="wp-player-header">
            <div className="wp-player-header-left">
              <button
                type="button"
                className="mdp-back-btn"
                onClick={onBackToDetails || onBack}
                title={onBackToDetails ? (isTv ? 'Back to TV Details' : 'Back to Movie Details') : 'Back to previous page'}
                aria-label="Back"
              >
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>

              <div className="wp-mobile-header-title">
                <span className="wp-live-dot" />
                <span className="wp-mobile-title-text">{title}</span>
                {isTv && (
                  <span className="wp-ep-badge">S{currentSeason}:E{currentEpisode}</span>
                )}
              </div>

              <div className="mdp-breadcrumbs desktop-only-breadcrumbs">
                <span className="mdp-crumb-link" onClick={onBack} title="Go to Home">Browse</span>
                <span className="mdp-crumb-sep">/</span>
                <span className="mdp-crumb-link" onClick={onBack} title={`Browse ${isTv ? 'TV Shows' : 'Movies'}`}>
                  {isTv ? 'TV Shows' : 'Movies'}
                </span>
                <span className="mdp-crumb-sep">/</span>
                <span className="mdp-crumb-current" title={title}>
                  <span className="wp-live-dot" />
                  <span className="wp-cinema-now-playing-label">Now Playing: </span>
                  <span className="wp-cinema-title-text">{title}</span>
                </span>
                {isTv && (
                  <span className="wp-ep-badge">S{currentSeason} · E{currentEpisode}</span>
                )}
              </div>
            </div>

            <div className="wp-player-header-right">
              {/* Next server button */}
              <button
                type="button"
                className="wp-btn-hop"
                onClick={handleNextServer}
                title="Switch to next working stream server"
              >
                <SkipForward size={14} />
                <span>Next Server</span>
              </button>

              {/* Speed Test button (hidden for now) */}
              {false && (
                <button
                  type="button"
                  className="wp-btn-ping"
                  onClick={handlePingServers}
                  disabled={isAutoSearching}
                  title={`Benchmark all ${SERVER_PROVIDERS.length} servers in real-time`}
                >
                  {isAutoSearching ? <Loader2 size={13} className="spin-icon" /> : <Zap size={13} />}
                  <span>Speed Test</span>
                </button>
              )}

              {/* Cast to TV */}
              <button
                type="button"
                className="wp-btn-cast"
                onClick={() => setShowCastModal(true)}
                title="Cast movie to Smart TV / Chromecast / AirPlay"
                aria-label="Cast to TV"
              >
                <Cast size={15} />
                <span>Cast to TV</span>
              </button>

              {/* uBlock Shield */}
              <button
                type="button"
                className={`wp-btn-shield ${adShieldEnabled ? 'active' : ''}`}
                onClick={() => setShowShieldModal(true)}
                title="Ad Shield & uBlock Origin Lite Control"
              >
                <ShieldCheck size={16} color={adShieldEnabled ? '#10b981' : 'currentColor'} />
              </button>

              {/* Watchlist */}
              <button
                type="button"
                className={`wp-btn-shield ${isFavorite(item.id) ? 'active-pink' : ''}`}
                onClick={() => onToggleFavorite(item)}
                title={isFavorite(item.id) ? 'Remove from Watchlist' : 'Save to Watchlist'}
              >
                <Heart size={15} fill={isFavorite(item.id) ? '#ec4899' : 'none'} color={isFavorite(item.id) ? '#ec4899' : 'currentColor'} />
              </button>

              {/* Share */}
              <button type="button" className="wp-btn-shield" onClick={handleShare} title="Share 24h Watch Link">
                <Share2 size={15} />
              </button>

              {/* Fullscreen */}
              <button
                type="button"
                className={`wp-btn-shield ${(isFullscreen || isCssFullscreen) ? 'active' : ''}`}
                onClick={toggleFullscreen}
                title={(isFullscreen || isCssFullscreen) ? 'Exit Fullscreen' : 'Fullscreen'}
                aria-label={(isFullscreen || isCssFullscreen) ? 'Exit Fullscreen' : 'Fullscreen'}
              >
                {(isFullscreen || isCssFullscreen) ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>
          </div>

          {/* Cinema Resume Playback Prompt Banner */}
          {showResumePrompt && savedRecord && savedRecord.currentTime > 15 && (
            <div className="wp-resume-card">
              <div className="wp-resume-card-left">
                <div className="wp-resume-pulse-dot">
                  <Clock size={16} color="#06b6d4" />
                </div>
                <div className="wp-resume-card-info">
                  <h4 className="wp-resume-card-title">
                    Resume where you left off?
                  </h4>
                  <p className="wp-resume-card-desc">
                    You stopped watching at <strong className="wp-resume-time-tag">{formatPlaybackTime(savedRecord.currentTime)}</strong> ({savedRecord.progress}% completed).
                  </p>
                </div>
              </div>
              <div className="wp-resume-card-actions">
                <button
                  type="button"
                  className="wp-resume-btn wp-resume-btn--primary"
                  onClick={() => {
                    setPlaybackTime(savedRecord.currentTime);
                    setEmbedStartTime(savedRecord.currentTime);
                    setIsResumed(true);
                    setIsPlayerStarted(true);
                    setIsEmbedLoading(true);
                    setShowResumePrompt(false);
                    fastAutoConnectWorkingServer(imdbId, true, currentSeason, currentEpisode, true);
                    showToast(`▶ Resumed playback at ${formatPlaybackTime(savedRecord.currentTime)}`, 'success');
                  }}
                >
                  <Play size={14} fill="currentColor" />
                  <span>Resume at {formatPlaybackTime(savedRecord.currentTime)}</span>
                </button>
                <button
                  type="button"
                  className="wp-resume-btn wp-resume-btn--secondary"
                  onClick={() => {
                    setPlaybackTime(0);
                    setEmbedStartTime(0);
                    setIsResumed(false);
                    clearPlayback(item.id, currentSeason, currentEpisode);
                    setShowResumePrompt(false);
                    showToast('Restarting from the beginning (0:00)', 'info');
                  }}
                >
                  <RotateCcw size={13} />
                  <span>Start Over (0:00)</span>
                </button>
                <button
                  type="button"
                  className="wp-resume-card-close"
                  onClick={() => setShowResumePrompt(false)}
                  title="Dismiss banner"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Video Frame */}
          <div
            ref={frameWrapRef}
            className={`wp-frame-wrap ${isCssFullscreen ? 'wp-frame-wrap--fullscreen' : ''}`}
            style={{ '--wp-watch-backdrop': backdropUrl ? `url("${backdropUrl}")` : 'none' } as React.CSSProperties}
          >
            {/* Floating Exit Fullscreen Button */}
            {(isFullscreen || isCssFullscreen) && (
              <button
                type="button"
                className="wp-fullscreen-exit-float-btn"
                onClick={toggleFullscreen}
                title="Exit Fullscreen (Esc)"
              >
                <Minimize2 size={16} />
                <span>Exit Fullscreen</span>
              </button>
            )}
            {/* Unreleased Cinema Hero */}
            {isUnreleasedTitle && !isPlayingTrailer && (
              <div className="wp-unreleased-hero">
                <div className="wp-unreleased-ambient-overlay" />
                <div className="wp-unreleased-content">
                  <div className="wp-unreleased-badge">
                    <Clock size={13} />
                    <span>{unreleasedStatus ? unreleasedStatus.toUpperCase() : 'UNRELEASED TITLE'}</span>
                  </div>
                  <h2 className="wp-unreleased-title">{title}</h2>
                  <div className="wp-unreleased-meta-row">
                    {unreleasedReleaseDate && (
                      <span className="wp-unreleased-meta-pill">
                        <Calendar size={13} />
                        Expected Release: {new Date(unreleasedReleaseDate).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                      </span>
                    )}
                    <span className="wp-unreleased-meta-pill wp-unreleased-meta-pill--cinema">
                      <Film size={13} /> Theatrical / Digital Debut
                    </span>
                  </div>
                  <p className="wp-unreleased-desc">
                    This title is currently in {unreleasedStatus || 'production'} and has not yet premiered.
                    Third-party video stream providers do not have playback files yet. Watch the official trailer or save to your watchlist below.
                  </p>
                  <div className="wp-unreleased-actions">
                    <button
                      type="button"
                      className="wp-unreleased-btn wp-unreleased-btn--primary"
                      onClick={() => {
                        setIsUnreleasedTitle(false);
                        setIsPlayingTrailer(false);
                        setIsPlayerStarted(true);
                        setIsEmbedLoading(true);
                        showToast('Launching video player across streaming servers…', 'info');
                      }}
                      title="Open player and try live stream servers anyway"
                    >
                      <Play size={16} fill="currentColor" />
                      <span>▶ Play Stream Anyway (Try Servers)</span>
                    </button>
                    {effectiveTrailerUrl && (
                      <button
                        type="button"
                        className="wp-unreleased-btn"
                        onClick={() => setIsPlayingTrailer(true)}
                        title="Watch official 4K trailer"
                      >
                        <Film size={15} />
                        <span>Watch Official Trailer</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={`wp-unreleased-btn ${isFavorite(item.id) ? 'wp-unreleased-btn--favorited' : ''}`}
                      onClick={() => onToggleFavorite(item)}
                    >
                      <Heart size={15} fill={isFavorite(item.id) ? '#ec4899' : 'none'} color={isFavorite(item.id) ? '#ec4899' : 'currentColor'} />
                      <span>{isFavorite(item.id) ? 'In Watchlist' : 'Add to Watchlist'}</span>
                    </button>
                    <button
                      type="button"
                      className="wp-unreleased-btn wp-unreleased-btn--ghost"
                      onClick={onBackToDetails || onBack}
                    >
                      <ArrowLeft size={15} />
                      <span>Browse Available Movies</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Trailer Embed Player Mode */}
            {isPlayingTrailer && (
              <div className="wp-trailer-container">
                <div className="wp-trailer-bar">
                  <div className="wp-trailer-bar-title">
                    <Film size={14} color="#f59e0b" />
                    <span>Official Trailer • {title}</span>
                  </div>
                  <button
                    type="button"
                    className="wp-trailer-close-btn"
                    onClick={() => setIsPlayingTrailer(false)}
                    title={isUnreleasedTitle ? 'Return to overview' : 'Return to stream'}
                  >
                    <X size={15} />
                    <span>Close Trailer</span>
                  </button>
                </div>
                {effectiveTrailerUrl ? (
                  <iframe
                    src={effectiveTrailerUrl}
                    title={`${title} Official Trailer`}
                    className="wp-iframe wp-trailer-iframe"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                ) : (
                  <div className="wp-trailer-no-video">
                    <Film size={36} color="#f59e0b" style={{ opacity: 0.8, marginBottom: '8px' }} />
                    <h5 style={{ fontSize: '1rem', margin: '0 0 6px 0' }}>Trailer Unavailable</h5>
                    <p style={{ fontSize: '0.85rem', margin: '0 0 14px 0' }}>
                      An embedded preview is not available for this title.
                    </p>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(title + ' official trailer')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wp-trailer-watch-btn"
                      style={{ textDecoration: 'none' }}
                    >
                      Search on YouTube ↗
                    </a>
                  </div>
                )}
              </div>
            )}

            {!isUnreleasedTitle && !isPlayingTrailer && !isPlayerStarted && (
              <div className="wp-launch-screen">
                <div className="wp-launch-content">
                  <span className="wp-launch-kicker">Now streaming</span>
                  <h1>{title}</h1>
                  <p>{isTv ? `Season ${currentSeason} · Episode ${currentEpisode}` : details?.releaseDate?.slice(0, 4) || 'Movie'}</p>
                  <button
                    type="button"
                    className="wp-launch-play"
                    onClick={() => {
                      if (savedRecord && savedRecord.currentTime > 15) {
                        setPlaybackTime(savedRecord.currentTime);
                        setEmbedStartTime(savedRecord.currentTime);
                        setIsResumed(true);
                        setShowResumePrompt(false);
                      }
                      setIsPlayerStarted(true);
                      setIsEmbedLoading(true);
                      fastAutoConnectWorkingServer(imdbId, true, currentSeason, currentEpisode, true);
                    }}
                    aria-label={`Play ${title}`}
                  >
                    <Play size={32} fill="currentColor" />
                  </button>
                  <span className="wp-launch-hint">Press play to start watching</span>
                </div>
              </div>
            )}
            {!isUnreleasedTitle && !isPlayingTrailer && isPlayerStarted && isEmbedLoading && (
              <div className="wp-frame-loading">
                <Loader2 size={40} className="spin-icon" color="#2563eb" />
                <span>
                  {isAutoSearching
                    ? ' Auto-Selecting Best Working Server…'
                    : `Connecting to ${SERVER_PROVIDERS.find((p) => p.key === activeServerKey)?.name || 'Stream Server'}…`}
                </span>
                {autoSelectedInfo?.key === activeServerKey && (
                  <span style={{ fontSize: '0.75rem', color: '#10b981', marginTop: '4px' }}>
                    Verified Live Server • {autoSelectedInfo.latency}ms Latency
                  </span>
                )}
              </div>
            )}
            {!isUnreleasedTitle && !isPlayingTrailer && isPlayerStarted && <iframe
              ref={iframeRef}
              key={`${activeServerKey}-${item.id}-${currentSeason}-${currentEpisode}-${adShieldEnabled}-${strictSandbox}-${iframeReloadKey}`}
              src={isPlayerStarted ? currentEmbedUrl : 'about:blank'}
              title={title}
              className="wp-iframe"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen; presentation; remote-playback"
              allowFullScreen
              sandbox={strictSandbox ? "allow-scripts allow-same-origin allow-forms allow-presentation allow-encrypted-media" : undefined}
              // Many stream providers reject embeds with no referrer. Keep the
              // normal origin-only cross-site policy; popup protection remains separate.
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setIsEmbedLoading(false)}
            />}
          </div>

          {/* Media Unavailable Recovery Banner (Only for released titles where a server failed) */}
          {mediaUnavailable && !isUnreleasedTitle && (
            <div className="wp-unavailable-bar">
              <span className="wp-unavailable-icon">⚠️</span>
              <span className="wp-unavailable-text">
                <strong>Media Unavailable</strong> on {SERVER_PROVIDERS.find(p => p.key === activeServerKey)?.name || activeServerKey}.
                Try another source:
              </span>
              <div className="wp-unavailable-actions">
                <button
                  type="button"
                  className="wp-unavail-btn wp-unavail-btn--primary"
                  onClick={() => { selectServer('multiembed', true); setMediaUnavailable(false); }}
                >
                  <Sparkles size={12} /> MultiEmbed (15+ Sources)
                </button>
                <button
                  type="button"
                  className="wp-unavail-btn"
                  onClick={() => { selectServer('vidsrcto', true); setMediaUnavailable(false); }}
                >
                  vidsrc.mov
                </button>
                <button
                  type="button"
                  className="wp-unavail-btn"
                  onClick={() => { selectServer('videasy', true); setMediaUnavailable(false); }}
                >
                  Videasy
                </button>
                <button
                  type="button"
                  className="wp-unavail-btn"
                  onClick={() => { fastAutoConnectWorkingServer(imdbId, false, currentSeason, currentEpisode, true, true); setMediaUnavailable(false); }}
                >
                  <Zap size={12} /> Auto-Find
                </button>
                <button
                  type="button"
                  className="wp-unavail-close"
                  onClick={() => setMediaUnavailable(false)}
                  title="Dismiss"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Unreleased title ribbon notification */}
          {isUnreleasedTitle && (
            <div className="wp-unreleased-ribbon-note">
              <Clock size={14} color="#f59e0b" />
              <span>
                <strong>Unreleased Cinema Title:</strong> All 9 streaming servers are standing by. Live streams will unlock automatically upon theatrical and digital release ({unreleasedReleaseDate ? new Date(unreleasedReleaseDate).toLocaleDateString() : 'TBA'}).
              </span>
            </div>
          )}

          {/* Cinema Live Playback Timestamp & Resume Tracker Bar */}
          {!isUnreleasedTitle && (
            <div className="wp-playback-tracker-bar">
              <div className="wp-playback-tracker-left">
                <Clock size={15} color="#06b6d4" />
                <span className="wp-playback-time-label">Position:</span>
                <span className="wp-playback-time-value">{formatPlaybackTime(playbackTime)}</span>
                {isPlayerStarted && !isPlayerPositionSynced && (
                  <span className="wp-playback-time-total">Waiting for player position…</span>
                )}
                {details?.runtime && details.runtime > 0 && (
                  <span className="wp-playback-time-total">
                    / {formatPlaybackTime(details.runtime * 60)}
                  </span>
                )}
                {isAutoSaved && (
                  <span className="wp-playback-autosave-badge">
                    <Check size={12} color="#10b981" />
                    <span>Auto-saved</span>
                  </span>
                )}
              </div>

              <div className="wp-playback-tracker-right">
                {isEditingPosition && (
                  <div className="wp-position-entry">
                    <input
                      className="wp-position-entry-input"
                      type="text"
                      inputMode="numeric"
                      aria-label="Playback position shown in the player"
                      placeholder="mm:ss or hh:mm:ss"
                      value={manualPositionDraft}
                      onChange={(event) => setManualPositionDraft(event.target.value)}
                      onKeyDown={(event) => { if (event.key === 'Enter') handleSaveEnteredPosition(); }}
                    />
                    <button type="button" className="wp-playback-save-btn" onClick={handleSaveEnteredPosition}>
                      <Check size={13} /><span>Save Position</span>
                    </button>
                    <button type="button" className="wp-playback-reset-btn" onClick={() => setIsEditingPosition(false)}>
                      Cancel
                    </button>
                  </div>
                )}
                {/* Quick Jump Buttons */}
                <div className="wp-playback-jump-group">
                  <button
                    type="button"
                    className="wp-playback-jump-btn"
                    onClick={() => handleJumpTime(-300)}
                    title="Rewind 5 minutes"
                  >
                    -5m
                  </button>
                  <button
                    type="button"
                    className="wp-playback-jump-btn"
                    onClick={() => handleJumpTime(300)}
                    title="Forward 5 minutes"
                  >
                    +5m
                  </button>
                  <button
                    type="button"
                    className="wp-playback-jump-btn"
                    onClick={() => handleJumpTime(900)}
                    title="Forward 15 minutes"
                  >
                    +15m
                  </button>
                </div>

                {!isEditingPosition && (
                  <button
                    type="button"
                    className="wp-playback-save-btn"
                    onClick={handleManualSaveSpot}
                    title={isPlayerPositionSynced ? 'Save current playback position' : 'Enter the time shown in the player'}
                  >
                    <Check size={13} />
                    <span>{isPlayerPositionSynced ? 'Save Place' : 'Set Position'}</span>
                  </button>
                )}

                {playbackTime > 15 && (
                  <button
                    type="button"
                    className="wp-playback-reset-btn"
                    onClick={handleResetToStart}
                    title="Reset progress to 0:00"
                  >
                    <RotateCcw size={13} />
                    <span>Reset (0:00)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Quick Server Switcher Bar with Health Indicators */}
          <div className="wp-server-ribbon" ref={serverRibbonRef}>
            {SERVER_PROVIDERS.map((provider) => {
              const ping = serverPings[provider.key];
              const isActive = activeServerKey === provider.key;
              const isBest = autoSelectedInfo?.key === provider.key;

              return (
                <button
                  key={provider.key}
                  type="button"
                  className={`wp-server-pill ${isActive ? 'active' : ''} ${isBest ? 'wp-server-pill--best' : ''} ${ping?.working === false ? 'wp-server-pill--offline' : ''}`}
                  onClick={() => {
                    selectServer(provider.key, true, true);
                    setFailedServers((previous) => {
                      const next = new Set(previous);
                      next.delete(provider.key);
                      return next;
                    });
                    setMediaUnavailable(false);
                    setIsPlayerStarted(true);
                  }}
                  title={ping?.working === false ? `${provider.name} is currently offline` : `Switch to ${provider.name}`}
                >
                  {isBest && <Sparkles size={11} color="#f59e0b" style={{ marginRight: '4px' }} />}
                  <span>{provider.name}</span>
                  {ping && (
                    <span
                      className={`wp-server-ping ${ping.working === false
                          ? 'wp-server-ping--offline'
                          : `wp-server-ping--${ping.status}`
                        }`}
                    >
                      {ping.working === false ? 'Offline' : `${ping.latency}ms`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TV Controls (if TV series) */}
          {isTv && (
            <div className="wp-tv-controls" style={{ marginTop: '12px' }}>
              <div className="wp-season-dock">
                <span className="wp-control-label">Season</span>
                <div className="wp-season-pills" ref={seasonPillsRef}>
                  {seasonsList.map((s) => (
                    <button
                      key={s.seasonNumber}
                      type="button"
                      className={`wp-season-pill ${currentSeason === s.seasonNumber ? 'active' : ''}`}
                      onClick={() => {
                        setCurrentSeason(s.seasonNumber);
                        setCurrentEpisode(1);
                        setIsEmbedLoading(true);
                        setFailedServers(new Set());
                        if (onRecordHistory) onRecordHistory(s.seasonNumber, 1);
                        // Trigger fast auto connect for the new season/episode
                        fastAutoConnectWorkingServer(imdbId, false, s.seasonNumber, 1);
                      }}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="wp-ep-dock">
                <span className="wp-control-label">Episode</span>
                <div className="wp-ep-stepper">
                  <button
                    type="button"
                    className="wp-ep-arrow"
                    disabled={currentEpisode <= 1}
                    onClick={() => {
                      const p = Math.max(1, currentEpisode - 1);
                      setCurrentEpisode(p);
                      setIsEmbedLoading(true);
                      setFailedServers(new Set());
                      if (onRecordHistory) onRecordHistory(currentSeason, p);
                      fastAutoConnectWorkingServer(imdbId, false, currentSeason, p);
                    }}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="wp-ep-counter">Ep {currentEpisode} / {maxEpisodes}</span>
                  <button
                    type="button"
                    className="wp-ep-arrow"
                    disabled={currentEpisode >= maxEpisodes}
                    onClick={() => {
                      const n = Math.min(maxEpisodes, currentEpisode + 1);
                      setCurrentEpisode(n);
                      setIsEmbedLoading(true);
                      setFailedServers(new Set());
                      if (onRecordHistory) onRecordHistory(currentSeason, n);
                      fastAutoConnectWorkingServer(imdbId, false, currentSeason, n);
                    }}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>

              {/* Binge Mode / Episode List */}
              {seasonDetails && seasonDetails.episodes && (
                <div className="wp-episodes-list">
                  <div className="wp-episodes-header">
                    <div className="wp-episodes-header-left">
                      <Tv size={18} color="#0284c7" />
                      <h3 className="wp-episodes-heading">Season {currentSeason} Episodes</h3>
                      <span className="wp-episodes-count-badge">
                        {seasonDetails.episodes.length} Episodes
                      </span>
                    </div>

                    <div className="wp-episodes-header-right">
                      <div className="wp-episodes-view-toggle">
                        <button
                          type="button"
                          className={`wp-view-toggle-btn ${episodeViewMode === 'grid' ? 'active' : ''}`}
                          onClick={() => setEpisodeViewMode('grid')}
                          title="Wrap all episodes in responsive grid"
                        >
                          <LayoutGrid size={14} />
                          <span>Wrap Grid</span>
                        </button>
                        <button
                          type="button"
                          className={`wp-view-toggle-btn ${episodeViewMode === 'carousel' ? 'active' : ''}`}
                          onClick={() => setEpisodeViewMode('carousel')}
                          title="Horizontal carousel with scroll arrows"
                        >
                          <List size={14} />
                          <span>Scroll Row</span>
                        </button>
                      </div>

                      {episodeViewMode === 'carousel' && (
                        <div className="wp-episodes-nav-arrows">
                          <button
                            type="button"
                            className="wp-ep-arrow-btn"
                            onClick={() => scrollEpisodes('left')}
                            title="Scroll left"
                          >
                            <ChevronLeft size={16} />
                          </button>
                          <button
                            type="button"
                            className="wp-ep-arrow-btn"
                            onClick={() => scrollEpisodes('right')}
                            title="Scroll right"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    ref={episodesTrackRef}
                    className={
                      episodeViewMode === 'grid'
                        ? 'wp-episodes-grid-container'
                        : 'wp-episodes-carousel-container custom-scrollbar'
                    }
                  >
                    {seasonDetails.episodes.map((ep: any, index: number) => {
                      const epNum = ep.episode_number ?? ep.episodeNumber ?? (index + 1);
                      const epTitle = ep.name || ep.title || (epNum ? `Episode ${epNum}` : `Episode ${index + 1}`);
                      const isCurrent = epNum === currentEpisode;
                      const still = ep.still_path || ep.stillPath;
                      const thumb = still
                        ? (typeof still === 'string' && still.startsWith('http') ? still : `https://image.tmdb.org/t/p/w300${still}`)
                        : backdropUrl;

                      return (
                        <div
                          key={ep.id || `ep-${currentSeason}-${epNum}`}
                          className={`wp-episode-card ${isCurrent ? 'active' : ''}`}
                          onClick={() => {
                            setCurrentEpisode(epNum);
                            setIsEmbedLoading(true);
                            setFailedServers(new Set());
                            if (onRecordHistory) onRecordHistory(currentSeason, epNum);
                            fastAutoConnectWorkingServer(imdbId, false, currentSeason, epNum);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          <div className="wp-episode-card-thumb-wrap">
                            <img
                              src={thumb || undefined}
                              alt={epTitle}
                              className="wp-episode-card-img"
                              loading="lazy"
                            />
                            <div className="wp-episode-card-gradient">
                              <span className="wp-episode-card-num">E{epNum}</span>
                            </div>
                            {isCurrent && (
                              <div className="wp-episode-card-playing-badge">
                                Playing
                              </div>
                            )}
                          </div>
                          <div className="wp-episode-card-info">
                            <h4 className="wp-episode-card-title">
                              {epTitle}
                            </h4>
                            <p className="wp-episode-card-desc">
                              {ep.overview || 'No overview available for this episode.'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <section className="wp-compact-details" aria-label="Movie details">
        <div className="wp-compact-title-row">
          <div>
            <span className="wp-compact-type">{isTv ? 'TV SERIES' : 'FEATURE FILM'}</span>
            <h2>{title}</h2>
          </div>
          {details?.rating && <span className="wp-compact-rating">★ {details.rating}</span>}
        </div>
        <p className="wp-compact-overview">
          {details?.overview || item.overview || 'Select play to begin streaming this title.'}
        </p>

        {details?.similar && details.similar.length > 0 && (
          <div className="wp-compact-similar">
            <div className="wp-compact-section-heading">
              <span>Recommended for you</span>
              <small>{details.similar.length} titles</small>
            </div>
            <div className="wp-compact-poster-grid">
              {details.similar.slice(0, 12).map((similar) => (
                <button
                  key={`${similar.mediaType}-${similar.id}`}
                  type="button"
                  className="wp-compact-poster-card"
                  onClick={() => onSelectMedia(similar)}
                  title={`Open ${similar.title}`}
                >
                  {similar.poster ? (
                    <img src={similar.poster} alt={similar.title} loading="lazy" />
                  ) : (
                    <span className="wp-compact-poster-fallback">{similar.title.slice(0, 1)}</span>
                  )}
                  <span className="wp-compact-poster-title">{similar.title}</span>
                  <span className="wp-compact-poster-meta">{similar.year || (similar.mediaType === 'tv' ? 'Series' : 'Movie')}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Ad Shield & uBlock Origin Control Modal */}
      {showShieldModal && (
        <div className="adshield-modal-backdrop" onClick={() => setShowShieldModal(false)}>
          <div className="adshield-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="adshield-modal-header">
              <div className="adshield-modal-title-wrap">
                <div className="adshield-icon-badge">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h3 className="adshield-modal-title">Ad Shield & uBlock Origin</h3>
                  <p className="adshield-modal-subtitle">Control popup suppression and local browser extension</p>
                </div>
              </div>
              <button
                type="button"
                className="adshield-modal-close"
                onClick={() => setShowShieldModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="adshield-modal-body">
              {/* In-App Protection */}
              <div className="adshield-card">
                <div className="adshield-toggle-row">
                  <div className="adshield-toggle-info">
                    <h4>
                      🛡️ In-App Popup Guard
                    </h4>
                    <p>Suppresses cross-origin referral headers and intercepts unauthorized clickjacking popups.</p>
                  </div>
                  <label className="adshield-switch">
                    <input
                      type="checkbox"
                      checked={adShieldEnabled}
                      onChange={(e) => {
                        setAdShieldEnabled(e.target.checked);
                        showToast(
                          e.target.checked ? '🛡️ In-app popup guard enabled' : '⚠️ Popup guard paused',
                          e.target.checked ? 'success' : 'warning'
                        );
                      }}
                    />
                    <span className="adshield-slider"></span>
                  </label>
                </div>
              </div>

              {/* Strict Sandbox */}
              <div className="adshield-card">
                <div className="adshield-toggle-row">
                  <div className="adshield-toggle-info">
                    <h4>
                      🔒 Strict iframe sandbox
                    </h4>
                    <p>Blocks popups from embedded players. Some providers require this off to play.</p>
                  </div>
                  <label className="adshield-switch">
                    <input
                      type="checkbox"
                      checked={strictSandbox}
                      onChange={(e) => {
                        setStrictSandbox(e.target.checked);
                        showToast(
                          e.target.checked ? '🔒 Strict iframe sandbox enabled' : 'Strict sandbox disabled',
                          e.target.checked ? 'success' : 'info'
                        );
                      }}
                    />
                    <span className="adshield-slider"></span>
                  </label>
                </div>
                {strictSandbox && (
                  <div className="adshield-sandbox-warning" role="status">
                    <p>Some providers refuse any sandboxed embed, so extra permissions cannot fix this message. Try another server to keep sandbox on, or disable it for this title.</p>
                    <button type="button" onClick={() => setStrictSandbox(false)}>
                      Disable for playback
                    </button>
                  </div>
                )}
              </div>
              {/* Official browser extension */}
              <div className="adshield-extension-box">
                <div className="adshield-ext-header">
                  <div className="adshield-ext-title">
                    <Zap size={17} />
                    <span>uBlock Origin Lite</span>
                  </div>
                  <span className="adshield-tag">Chrome Web Store</span>
                </div>
                <p className="adshield-extension-copy">
                  Optional browser extension that blocks ads and trackers. Install it from the Chrome Web Store; you’ll confirm the installation in your browser.
                </p>
                <a
                  className="adshield-store-link"
                  href="https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>Get uBlock Origin Lite</span>
                  <ExternalLink size={15} aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="adshield-modal-footer">
              <button
                type="button"
                className="adshield-done-btn"
                onClick={() => setShowShieldModal(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cast to TV & Big Screen Modal */}
      <CastModal
        isOpen={showCastModal}
        onClose={() => setShowCastModal(false)}
        title={title}
        mediaType={item.mediaType}
        mediaId={item.id}
        season={currentSeason}
        episode={currentEpisode}
        currentEmbedUrl={currentEmbedUrl}
        showToast={showToast}
      />
    </div>
  );
};
