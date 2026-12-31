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
import { canAutoSelectProvider } from '../services/providerSelection.js';
import { createShareLink } from '../utils/shareLink';
import { ShareLinkDialog } from './ShareLinkDialog';
import './watch-room.css';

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
}

type ServerHealth = { latency: number; status: 'fast' | 'medium' | 'slow' | 'offline' | 'unknown'; working?: boolean };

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
}) => {
  const savedRecord = getSavedPlayback(item.id, initialSeason, initialEpisode);
  const [playbackTime, setPlaybackTime] = useState<number>(() => {
    if (initialTime && initialTime > 5) return initialTime;
    return savedRecord ? savedRecord.currentTime : 0;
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
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [showPlaybackControls, setShowPlaybackControls] = useState(false);
  const moreToolsRef = useRef<HTMLDetailsElement>(null);
  const [strictSandbox, setStrictSandbox] = useState<boolean>(false);
  const [mediaUnavailable, setMediaUnavailable] = useState<boolean>(false);
  const [seasonDetails, setSeasonDetails] = useState<any>(null);
  const [episodeViewMode, setEpisodeViewMode] = useState<'grid' | 'carousel'>('grid');
  const episodesTrackRef = useRef<HTMLDivElement>(null);

  const scrollEpisodes = (direction: 'left' | 'right') => {
    const track = episodesTrackRef.current;
    if (!track) return;
    const scrollAmount = track.clientWidth * (direction === 'left' ? -1 : 1);
    track.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  };

  // Unreleased title states
  const [isUnreleasedTitle, setIsUnreleasedTitle] = useState<boolean>(false);
  const [unreleasedStatus, setUnreleasedStatus] = useState<string>('');
  const [unreleasedReleaseDate, setUnreleasedReleaseDate] = useState<string | null>(null);
  const [unreleasedTrailerUrl, setUnreleasedTrailerUrl] = useState<string | null>(null);
  const [isPlayingTrailer, setIsPlayingTrailer] = useState<boolean>(false);

  // Player state
  const [activeServerKey, setActiveServerKey] = useState<string>('vidsrcto');
  const [embedImdbId, setEmbedImdbId] = useState<string | null>(item.imdbId || null);
  const [iframeReloadKey, setIframeReloadKey] = useState(0);
  const [currentSeason, setCurrentSeason] = useState<number>(initialSeason);
  const [currentEpisode, setCurrentEpisode] = useState<number>(initialEpisode);
  const [embedStartTime, setEmbedStartTime] = useState<number>(initialTime > 5 ? initialTime : 0);
  const [serverPings, setServerPings] = useState<Record<string, ServerHealth>>({});
  const [isAutoSearching, setIsAutoSearching] = useState<boolean>(false);
  const [isChoosingServer, setIsChoosingServer] = useState(false);
  const [autoSelectedInfo, setAutoSelectedInfo] = useState<{ name: string; latency: number; key: string } | null>(null);
  const [verifiedWorkingServers, setVerifiedWorkingServers] = useState<string[]>([]);
  const [isEmbedLoading, setIsEmbedLoading] = useState<boolean>(true);
  const [isPlayerStarted, setIsPlayerStarted] = useState<boolean>(false);
  const [failedServers, setFailedServers] = useState<Set<string>>(new Set());
  const failedServersRef = useRef(new Set<string>());
  const activeServerKeyRef = useRef(activeServerKey);
  activeServerKeyRef.current = activeServerKey;
  const isPlayerStartedRef = useRef(isPlayerStarted);
  isPlayerStartedRef.current = isPlayerStarted;
  const isEmbedLoadingRef = useRef(isEmbedLoading);
  isEmbedLoadingRef.current = isEmbedLoading;
  const lastPositionSaveAtRef = useRef(0);

  const updateFailedServers = (next: Set<string>) => {
    failedServersRef.current = next;
    setFailedServers(next);
  };

  const markServerFailed = (key: string) => {
    updateFailedServers(new Set(failedServersRef.current).add(key));
    setMediaUnavailable(true);
  };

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
  const serverSearchAbortRef = useRef<AbortController | null>(null);

  const cancelServerSearch = () => {
    serverSearchGenerationRef.current += 1;
    serverSearchAbortRef.current?.abort();
    serverSearchAbortRef.current = null;
    setIsChoosingServer(false);
    setIsAutoSearching(false);
  };

  const keepPositionForServerSwitch = () => {
    setEmbedStartTime(playbackTime);
    setIsResumed(playbackTime > 5);
  };

  const chooseManualServer = (key: string) => {
    cancelServerSearch();
    keepPositionForServerSwitch();
    setAutoSelectedInfo(null);
    setEmbedImdbId(details?.imdbId || item.imdbId || null);
    const next = new Set(failedServersRef.current);
    next.delete(key);
    updateFailedServers(next);
    selectServer(key, true, true);
    setMediaUnavailable(false);
    setIsPlayerStarted(true);
  };

  const seasonPillsRef = useDraggableScroll<HTMLDivElement>();

  // The imdbId derived from loaded details
  const imdbId = details?.imdbId || item.imdbId || null;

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

  // Pick a candidate before mounting the iframe, then finish the remaining checks in the background.
  const fastAutoConnectWorkingServer = async ({
    quiet = false,
    targetSeason = currentSeason,
    targetEpisode = currentEpisode,
    findDifferentServer = false,
    resumeTime = 0,
  } = {}) => {
    serverSearchAbortRef.current?.abort();
    const controller = new AbortController();
    serverSearchAbortRef.current = controller;
    const requestId = ++serverSearchGenerationRef.current;
    const isCurrent = () => requestId === serverSearchGenerationRef.current && !controller.signal.aborted;
    const excluded = new Set(failedServersRef.current);
    for (const provider of SERVER_PROVIDERS) {
      if (!canAutoSelectProvider(provider.key, resumeTime)) excluded.add(provider.key);
    }
    if (findDifferentServer && isPlayerStartedRef.current) excluded.add(activeServerKeyRef.current);
    setIsChoosingServer(true);
    setIsAutoSearching(true);
    setAutoSelectedInfo(null);
    setServerPings({});
    setVerifiedWorkingServers([]);
    setMediaUnavailable(false);
    setIsEmbedLoading(true);
    if (!quiet) showToast('Finding a reachable server…', 'info');

    const params = new URLSearchParams({
      id: item.id,
      type: item.mediaType || 'movie',
      season: String(targetSeason),
      episode: String(targetEpisode),
    });
    setEmbedImdbId(imdbId);
    if (imdbId) params.set('imdbId', imdbId);
    if (findDifferentServer) params.set('refresh', '1');
    if (excluded.size > 0) params.set('exclude', [...excluded].join(','));

    const readReport = async (endpoint: string, timeout: number) => {
      const request = new AbortController();
      const cancel = () => request.abort();
      controller.signal.addEventListener('abort', cancel, { once: true });
      if (controller.signal.aborted) cancel();
      const timer = setTimeout(cancel, timeout);
      try {
        const response = await fetch(`${endpoint}?${params}`, { signal: request.signal });
        if (!response.ok) throw new Error(`Server scan returned HTTP ${response.status}`);
        return await response.json();
      } finally {
        clearTimeout(timer);
        controller.signal.removeEventListener('abort', cancel);
      }
    };

    const eligible = (key: string) => canAutoSelectProvider(key) && SERVER_PROVIDERS.some((provider) => provider.key === key) &&
      !excluded.has(key) && !failedServersRef.current.has(key);
    let selected = false;
    let reportedHealth: Record<string, ServerHealth> = {};

    const chooseCandidate = (key: string, name: string, latency: number) => {
      if (!isCurrent() || !eligible(key)) return false;
      selectServer(key, true, true);
      setAutoSelectedInfo({ key, name, latency });
      setIsChoosingServer(false);
      setMediaUnavailable(false);
      if (!quiet) showToast(`Trying ${name} (${latency}ms response)`, 'info');
      selected = true;
      return true;
    };

    const applyUnreleased = (report: any) => {
      if (!report?.unreleased || !isCurrent()) return false;
      setIsUnreleasedTitle(true);
      setUnreleasedStatus(report.status || 'Upcoming');
      setUnreleasedReleaseDate(report.releaseDate || null);
      if (report.trailerEmbedUrl) setUnreleasedTrailerUrl(report.trailerEmbedUrl);
      setIsEmbedLoading(false);
      setMediaUnavailable(false);
      setAutoSelectedInfo(null);
      setServerPings({});
      setVerifiedWorkingServers([]);
      return true;
    };

    try {
      try {
        const quick = await readReport('/api/fast-server', 6500);
        if (!isCurrent()) return;
        if (applyUnreleased(quick)) return;
        if (quick?.key && !quick.fallback) chooseCandidate(quick.key, quick.name, quick.latency);
      } catch (error) {
        if (!isCurrent()) return;
        console.warn('Quick server scan unavailable; continuing with full scan.', error);
      }

      try {
        const report = await readReport('/api/check-servers', 10000);
        if (!isCurrent()) return;
        if (applyUnreleased(report)) return;
        if (Array.isArray(report?.servers)) {
          const reachable: { key: string; name: string; latency: number }[] = [];
          for (const server of report.servers) {
            if (!SERVER_PROVIDERS.some((provider) => provider.key === server.key)) continue;
            reportedHealth[server.key] = {
              latency: server.latency,
              status: server.working ? server.status : server.statusCode === 0 || server.status === 'unknown' ? 'unknown' : 'offline',
              working: server.working,
            };
            if (server.working && canAutoSelectProvider(server.key)) reachable.push(server);
          }
          reachable.sort((a, b) => {
            if (a.key === report.recommendedServerKey) return -1;
            if (b.key === report.recommendedServerKey) return 1;
            return a.latency - b.latency;
          });
          setServerPings(reportedHealth);
          setVerifiedWorkingServers(reachable.map((server) => server.key));
          if (!selected) {
            const candidate = reachable.find((server) => eligible(server.key));
            if (candidate) chooseCandidate(candidate.key, candidate.name, candidate.latency);
          }
        }
      } catch (error) {
        if (!isCurrent()) return;
        console.warn('Full server scan unavailable.', error);
      }

      if (!selected && isCurrent()) {
        // Unknown hosts may still be reachable from the browser. Try one before requiring a manual choice.
        const candidate = SERVER_PROVIDERS.find((provider) => eligible(provider.key) && reportedHealth[provider.key]?.status !== 'offline');
        if (candidate) {
          selectServer(candidate.key, true, true);
          if (!quiet) showToast(`No confirmed match yet. Trying ${candidate.name}.`, 'info');
        } else {
          setIsEmbedLoading(false);
          setMediaUnavailable(true);
          if (!quiet) showToast('No reachable server found. Choose a source or try again.', 'warning');
        }
      }
    } finally {
      if (isCurrent()) {
        setIsChoosingServer(false);
        setIsAutoSearching(false);
        serverSearchAbortRef.current = null;
      }
    }
  };

  // Scroll to top + fast background check + fetch details when media changes
  useEffect(() => {
    cancelServerSearch();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setCurrentSeason(initialSeason);
    setCurrentEpisode(initialEpisode);
    const savedPosition = getSavedPlayback(item.id, initialSeason, initialEpisode);
    const resumedPosition = initialTime > 5 ? initialTime : (savedPosition?.currentTime || 0);
    setPlaybackTime(resumedPosition);
    setEmbedStartTime(resumedPosition);
    setIsResumed(initialTime > 15);
    setShowPlaybackControls(false);
    setIsEmbedLoading(true);
    setIsPlayerStarted(false);
    setIsPlayerPositionSynced(false);
    setMediaUnavailable(false);
    updateFailedServers(new Set());
    setServerPings({});
    setVerifiedWorkingServers([]);
    setAutoSelectedInfo(null);
    activeServerKeyRef.current = 'vidsrcto';
    setActiveServerKey('vidsrcto');
    setEmbedImdbId(item.imdbId || null);
    setDetails(null);
    setIsUnreleasedTitle(false);
    setUnreleasedStatus('');
    setUnreleasedReleaseDate(null);
    setUnreleasedTrailerUrl(null);
    setIsPlayingTrailer(false);
    setShareUrl(null);

    let isCurrentTitle = true;
    const type = item.mediaType || 'movie';
    resilientFetchJson(`/api/title-details?id=${encodeURIComponent(item.id)}&type=${encodeURIComponent(type)}`)
      .then((data: TitleDetails) => {
        if (!isCurrentTitle) return;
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
              if (isCurrentTitle && tVid?.key) {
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
    return () => {
      isCurrentTitle = false;
      serverSearchGenerationRef.current += 1;
      serverSearchAbortRef.current?.abort();
    };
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
        msg.includes('media is unavailable') ||
        msg.includes("couldn't find this content") ||
        msg.includes('could not find this content') ||
        msg.includes('could not find content') ||
        msg.includes('check back another time') ||
        msg.includes('video not found') ||
        msg.includes('media unavailable') ||
        msg.includes('video unavailable') ||
        msg.includes('video is unavailable') ||
        msg.includes('content unavailable') ||
        msg.includes('no sources') ||
        msg.includes('error 404') ||
        msg.includes('unable to play') ||
        msg.includes('playback error') ||
        msg.includes('source failed') ||
        (typeof event.data === 'object' && (event.data.type === 'error' || event.data.event === 'error'));
      if (isUnavailable) {
        markServerFailed(activeServerKey);
        return;
      }

      const progress = readPlayerPosition(event.data);
      if (progress) {
        const duration = progress.duration && progress.duration > 0
          ? progress.duration
          : details?.runtime ? details.runtime * 60 : (item.mediaType === 'movie' ? 7200 : 2700);
        const position = Math.min(progress.time, duration);
        // Some players report a fresh playhead before applying the requested seek.
        if (!isPlayerPositionSynced && isResumed && position < embedStartTime - 5) return;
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
  }, [activeServerKey, currentSeason, currentEpisode, details?.runtime, embedStartTime, isPlayerPositionSynced, isResumed, item.id, item.mediaType, onRecordHistory]);

  // Auto-failover logic when a server is marked as failed
  useEffect(() => {
    if (!isChoosingServer && mediaUnavailable && failedServers.has(activeServerKey)) {
      const availableProviders = SERVER_PROVIDERS.filter(p => canAutoSelectProvider(p.key, playbackTime) && !failedServers.has(p.key) && serverPings[p.key]?.status !== 'offline');
      if (availableProviders.length > 0) {
        const nextVerified = verifiedWorkingServers.find(k => availableProviders.some(provider => provider.key === k));
        const nextKey = nextVerified || availableProviders[0].key;
        const nextProvider = SERVER_PROVIDERS.find(p => p.key === nextKey);

        showToast(`⚠️ Stream failed. Auto-switching to: ${nextProvider?.name || nextKey}`, 'warning');
        keepPositionForServerSwitch();
        selectServer(nextKey, true);
        setAutoSelectedInfo(null);
        setMediaUnavailable(false);
      } else {
        showToast('No other reachable servers found. Try Auto-Find again or choose a source manually.', 'warning');
      }
    }
  }, [failedServers, mediaUnavailable, activeServerKey, verifiedWorkingServers, serverPings, isChoosingServer]);

  // Auto-failover if embed iframe takes too long to load (>11 seconds)
  useEffect(() => {
    if (isEmbedLoading && isPlayerStarted && !isChoosingServer && !mediaUnavailable) {
      if (failoverTimeoutRef.current) clearTimeout(failoverTimeoutRef.current);
      failoverTimeoutRef.current = setTimeout(() => {
        markServerFailed(activeServerKey);
      }, 11000);
    } else {
      if (failoverTimeoutRef.current) clearTimeout(failoverTimeoutRef.current);
    }
    return () => {
      if (failoverTimeoutRef.current) clearTimeout(failoverTimeoutRef.current);
    };
  }, [isEmbedLoading, isPlayerStarted, activeServerKey, isChoosingServer, mediaUnavailable, iframeReloadKey, currentSeason, currentEpisode]);

  const isTv = item.mediaType === 'tv';

  const handleShare = () => {
    setShareUrl(createShareLink({ id: item.id, type: item.mediaType, view: 'watch', season: currentSeason, episode: currentEpisode }));
  };

  const handleAutoFind = () => {
    if (SERVER_PROVIDERS.every((provider) => !canAutoSelectProvider(provider.key, playbackTime) || failedServersRef.current.has(provider.key) || serverPings[provider.key]?.status === 'offline')) {
      updateFailedServers(new Set());
    }
    keepPositionForServerSwitch();
    setIsPlayerStarted(true);
    fastAutoConnectWorkingServer({ findDifferentServer: true, resumeTime: playbackTime });
  };

  const handleNextServer = () => {
    const availableProviders = SERVER_PROVIDERS.filter(p => canAutoSelectProvider(p.key, playbackTime) && p.key !== activeServerKey && !failedServers.has(p.key));
    if (availableProviders.length === 0) {
      showToast('No other servers available. Run Auto-Find to check again.', 'info');
      return;
    }

    if (isPlayerStarted && isResumed && !isPlayerPositionSynced) {
      updateFailedServers(new Set(failedServersRef.current).add(activeServerKey));
    }

    if (verifiedWorkingServers.length > 0) {
      const currentIdx = verifiedWorkingServers.indexOf(activeServerKey);
      let nextKey = null;
      for (let i = 1; i <= verifiedWorkingServers.length; i++) {
        const candidate = verifiedWorkingServers[(currentIdx + i) % verifiedWorkingServers.length];
        if (availableProviders.some(provider => provider.key === candidate)) {
          nextKey = candidate;
          break;
        }
      }
      if (nextKey) {
        const nextProvider = SERVER_PROVIDERS.find((p) => p.key === nextKey);
        chooseManualServer(nextKey);
        showToast(`Trying ${nextProvider?.name || nextKey}`, 'info');
        return;
      }
    }

    const nextProvider = availableProviders.find(provider => serverPings[provider.key]?.status !== 'offline') || availableProviders[0];
    chooseManualServer(nextProvider.key);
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

  const startPlayback = (resume = true) => {
    const position = resume ? playbackTime : 0;
    if (!resume) {
      clearPlayback(item.id, currentSeason, currentEpisode);
      onRecordHistory?.(currentSeason, currentEpisode, 0);
    }
    setPlaybackTime(position);
    setEmbedStartTime(position);
    setIsResumed(position > 5);
    setIsPlayerStarted(true);
    setIsEmbedLoading(true);
    fastAutoConnectWorkingServer({ quiet: true, resumeTime: position });
  };

  const chooseEpisode = (season: number, episode: number) => {
    const saved = getSavedPlayback(item.id, season, episode);
    const position = saved?.currentTime ?? 0;
    setCurrentSeason(season);
    setCurrentEpisode(episode);
    setPlaybackTime(position);
    setEmbedStartTime(position);
    setIsResumed(position > 5);
    setIsPlayerPositionSynced(false);
    updateFailedServers(new Set());
    onRecordHistory?.(season, episode, position, saved?.duration);
    fastAutoConnectWorkingServer({ targetSeason: season, targetEpisode: episode, resumeTime: position });
  };

  const closeMoreTools = () => {
    const menu = moreToolsRef.current;
    if (!menu) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  };

  const toggleFullscreen = async () => {
    if (!isPlayerStarted && !isUnreleasedTitle) startPlayback();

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
    imdbId: embedImdbId,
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
  const rating = details?.rating || item.rating;
  const overview = details?.overview || item.overview;
  const recommendations = details?.similar?.slice(0, 12) || [];
  const effectiveTrailerUrl =
    unreleasedTrailerUrl ||
    details?.trailerEmbedUrl ||
    (details?.trailerKey ? `https://www.youtube-nocookie.com/embed/${details.trailerKey}?autoplay=1&rel=0` : null);

  return (
    <div className="wp-root wp-cinema-room watch-room-clean">
      <div ref={playerRef} className="wp-player-section wp-player-section--visible">
        <div className="wp-player-inner">
          <header className="wp-player-header">
            <div className="watch-heading-group">
              <button type="button" className="watch-room-button" onClick={onBackToDetails || onBack} aria-label="Back">
                <ArrowLeft size={18} />
              </button>
              <div className="watch-heading">
                <h1 title={title}>{title}</h1>
                <span>{isTv ? `Season ${currentSeason} · Episode ${currentEpisode}` : item.year || 'Movie'}</span>
              </div>
            </div>
            <div className="watch-header-actions">
              <details ref={moreToolsRef} className="watch-more-tools" onKeyDown={event => { if (event.key === 'Escape') closeMoreTools(); }}>
                <summary className="watch-room-button" aria-label="More playback options">
                  <Sliders size={17} /><span>More</span>
                </summary>
                <div className="watch-more-panel">
                  <button type="button" onClick={() => { setShowCastModal(true); closeMoreTools(); }}><Cast size={17} /> Cast to TV</button>
                  <button type="button" onClick={() => { onToggleFavorite(item); closeMoreTools(); }}><Heart size={17} fill={isFavorite(item.id) ? 'currentColor' : 'none'} /> {isFavorite(item.id) ? 'Remove from Watchlist' : 'Add to Watchlist'}</button>
                  <button type="button" onClick={() => { handleShare(); closeMoreTools(); }}><Share2 size={17} /> Share</button>
                  <button type="button" onClick={() => { setShowShieldModal(true); closeMoreTools(); }}><ShieldCheck size={17} /> Ad Shield</button>
                  {!isUnreleasedTitle && <button type="button" onClick={() => { setShowPlaybackControls(value => !value); closeMoreTools(); }}><Clock size={17} /> {showPlaybackControls ? 'Hide playback position' : 'Playback position'}</button>}
                </div>
              </details>
              <button type="button" className="watch-room-button" onClick={toggleFullscreen} aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'} title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            </div>
          </header>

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
                  <button type="button" className="wp-launch-play" onClick={() => startPlayback()} aria-label={playbackTime > 15 ? `Resume ${title}` : `Play ${title}`}>
                    <Play size={32} fill="currentColor" />
                  </button>
                  <span className="watch-launch-label">{playbackTime > 15 ? `Resume at ${formatPlaybackTime(playbackTime)}` : 'Play now'}</span>
                  {playbackTime > 15 && <button type="button" className="watch-restart" onClick={() => startPlayback(false)}>Start over</button>}
                </div>
              </div>
            )}
            {!isUnreleasedTitle && !isPlayingTrailer && isPlayerStarted && (isChoosingServer || isEmbedLoading) && !mediaUnavailable && (
              <div className="wp-frame-loading">
                <Loader2 size={40} className="spin-icon" color="#2563eb" />
                <span>
                  {isChoosingServer
                    ? 'Finding a reachable server…'
                    : `Connecting to ${SERVER_PROVIDERS.find((p) => p.key === activeServerKey)?.name || 'Stream Server'}…`}
                </span>
                {autoSelectedInfo?.key === activeServerKey && (
                  <span style={{ fontSize: '0.75rem', color: '#10b981', marginTop: '4px' }}>
                    Server responded in {autoSelectedInfo.latency}ms
                  </span>
                )}
              </div>
            )}
            {!isUnreleasedTitle && !isPlayingTrailer && isPlayerStarted && !isChoosingServer && !mediaUnavailable && <iframe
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
              onLoad={() => {
                isEmbedLoadingRef.current = false;
                setIsEmbedLoading(false);
              }}
              onError={() => markServerFailed(activeServerKey)}
            />}
          </div>

          {mediaUnavailable && !isUnreleasedTitle && (
            <p className="watch-source-error" role="status">
              <AlertTriangle size={16} /> This server couldn’t load the video. Try another server below.
            </p>
          )}

          {!isUnreleasedTitle && (
            <div className="watch-source-bar">
              <div className="watch-source-field">
                <label htmlFor="watch-server">Server</label>
                <select id="watch-server" value={activeServerKey} onChange={event => chooseManualServer(event.target.value)}>
                  {SERVER_PROVIDERS.map(provider => {
                    const ping = serverPings[provider.key];
                    let status = '';
                    if (ping?.status === 'offline') status = ' · Unavailable';
                    else if (!canAutoSelectProvider(provider.key)) status = ' · Manual only';
                    else if (ping && ping.status !== 'unknown') status = ` · ${ping.latency}ms`;
                    return <option key={provider.key} value={provider.key}>{provider.name}{status}</option>;
                  })}
                </select>
              </div>
              <div className="watch-source-actions">
                <button type="button" className="watch-room-button watch-source-auto" onClick={handleAutoFind} disabled={isChoosingServer}>
                  {isAutoSearching ? <Loader2 size={16} className="spin-icon" /> : <Zap size={16} />}
                  {isChoosingServer ? 'Finding…' : 'Auto-Find'}
                </button>
                <button type="button" className="watch-room-button" onClick={handleNextServer} disabled={isChoosingServer}>
                  <SkipForward size={16} /> {isPlayerStarted && isResumed && !isPlayerPositionSynced ? 'Try another server' : 'Next server'}
                </button>
              </div>
            </div>
          )}

          {!isUnreleasedTitle && !mediaUnavailable && isPlayerStarted && isResumed && !isPlayerPositionSynced && !isChoosingServer && (
            <p className="watch-resume-position">
              Saved at <strong>{formatPlaybackTime(playbackTime)}</strong>. If playback starts at the beginning, seek to this time in the player.
            </p>
          )}

          {!isUnreleasedTitle && showPlaybackControls && (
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
                      onClick={() => chooseEpisode(s.seasonNumber, 1)}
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
                    onClick={() => chooseEpisode(currentSeason, currentEpisode - 1)}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="wp-ep-counter">Ep {currentEpisode} / {maxEpisodes}</span>
                  <button
                    type="button"
                    className="wp-ep-arrow"
                    disabled={currentEpisode >= maxEpisodes}
                    onClick={() => chooseEpisode(currentSeason, currentEpisode + 1)}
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
                        <button
                          type="button"
                          key={ep.id || `ep-${currentSeason}-${epNum}`}
                          className={`wp-episode-card ${isCurrent ? 'active' : ''}`}
                          aria-current={isCurrent ? 'true' : undefined}
                          onClick={() => {
                            chooseEpisode(currentSeason, epNum);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          <span className="wp-episode-card-thumb-wrap">
                            <img
                              src={thumb || undefined}
                              alt=""
                              className="wp-episode-card-img"
                              loading="lazy"
                            />
                            <span className="wp-episode-card-gradient">
                              <span className="wp-episode-card-num">E{epNum}</span>
                            </span>
                            {isCurrent && (
                              <span className="wp-episode-card-playing-badge">
                                Playing
                              </span>
                            )}
                          </span>
                          <span className="wp-episode-card-info">
                            <span className="wp-episode-card-title">
                              {epTitle}
                            </span>
                            <span className="wp-episode-card-desc">
                              {ep.overview || 'No overview available for this episode.'}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <section className="wp-compact-details" aria-labelledby="watch-details-title">
        <div className="wp-compact-title-row">
          <div>
            <span className="wp-compact-type">{isTv ? 'TV Series' : 'Feature Film'}</span>
            <h2 id="watch-details-title">{title}</h2>
          </div>
          {rating && <span className="wp-compact-rating" aria-label={`Rating ${rating} out of 10`}><span aria-hidden="true">★ </span>{rating}</span>}
        </div>
        {overview && <p className="wp-compact-overview">{overview}</p>}

        {recommendations.length > 0 && (
          <div className="wp-compact-similar">
            <h3 className="wp-compact-section-heading">Recommended for you</h3>
            <div className="wp-compact-poster-grid">
              {recommendations.map(recommendation => (
                <button
                  key={`${recommendation.mediaType}-${recommendation.id}`}
                  type="button"
                  className="wp-compact-poster-card"
                  onClick={() => onSelectMedia(recommendation)}
                  title={recommendation.title}
                >
                  {recommendation.poster ? (
                    <img src={recommendation.poster} alt="" width={200} height={300} loading="lazy" decoding="async" />
                  ) : (
                    <span className="wp-compact-poster-fallback" aria-hidden="true">{recommendation.title.slice(0, 1)}</span>
                  )}
                  <span className="wp-compact-poster-title">{recommendation.title}</span>
                  <span className="wp-compact-poster-meta">{recommendation.year || (recommendation.mediaType === 'tv' ? 'Series' : 'Movie')}</span>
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

      {shareUrl && <ShareLinkDialog title={title} url={shareUrl} onClose={() => setShareUrl(null)} />}

      {/* Cast to TV & Big Screen Modal */}
      <CastModal
        isOpen={showCastModal}
        onClose={() => setShowCastModal(false)}
        title={title}
        mediaType={item.mediaType}
        mediaId={item.id}
        season={currentSeason}
        episode={currentEpisode}
        serverKey={activeServerKey}
        imdbId={embedImdbId || imdbId}
        playbackTime={playbackTime}
        showToast={showToast}
      />
    </div>
  );
};
