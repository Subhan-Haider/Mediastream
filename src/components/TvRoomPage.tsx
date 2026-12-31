import React, { useState, useEffect, useRef } from 'react';
import { Tv, RotateCcw, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';
import { SERVER_PROVIDERS, buildServerUrl } from '../constants';

interface TvMediaState {
  id: string | number;
  type: 'movie' | 'tv';
  title: string;
  season?: number;
  episode?: number;
  serverKey?: string;
  imdbId?: string;
  time?: number;
}

interface TvRoomPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const TvRoomPage: React.FC<TvRoomPageProps> = ({ theme, onToggleTheme }) => {
  const [tvCode, setTvCode] = useState<string>('');
  const [pairingUnavailable, setPairingUnavailable] = useState(false);
  const [currentMedia, setCurrentMedia] = useState<TvMediaState | null>(null);
  const [playRequest, setPlayRequest] = useState(0);
  const [activeServerKey, setActiveServerKey] = useState<string>('vidsrcto');
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    let nextPoll: ReturnType<typeof setTimeout>;
    let receiver: { code: string; receiverToken: string } | undefined;

    const poll = async () => {
      try {
        if (!receiver) {
          const response = await fetch('/api/tv/register', { method: 'POST', signal: abort.signal });
          if (!response.ok) throw new Error('TV registration failed');
          const data = await response.json();
          if (!data.code || !data.receiverToken) throw new Error('TV registration did not return a code');
          receiver = { code: data.code, receiverToken: data.receiverToken };
          setTvCode(data.code);
        }
        const response = await fetch('/api/tv/poll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(receiver),
          signal: abort.signal,
        });
        if (response.status === 404) {
          receiver = undefined;
          setTvCode('');
          throw new Error('TV pairing expired');
        }
        if (!response.ok) throw new Error('TV pairing unavailable');
        const { command } = await response.json();
        if (abort.signal.aborted) return;
        setPairingUnavailable(false);
        if (command?.type === 'PLAY') {
          const media: TvMediaState = command.media;
          setCurrentMedia(media);
          setPlayRequest(previous => previous + 1);
          setActiveServerKey(SERVER_PROVIDERS.find(server => server.key === media.serverKey)?.key || 'vidsrcto');
          resetControlsTimeout();
        } else if (command?.type === 'STOP') {
          setCurrentMedia(null);
        }
      } catch {
        if (!abort.signal.aborted) setPairingUnavailable(true);
      } finally {
        if (!abort.signal.aborted) nextPoll = setTimeout(poll, 1200);
      }
    };
    void poll();

    return () => {
      abort.abort();
      clearTimeout(nextPoll);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, []);

  // Handle Controls Auto-hide
  const resetControlsTimeout = () => {
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    setShowControls(true);
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
    }, 4000);
  };

  const handleMouseMove = () => {
    resetControlsTimeout();
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleExitToStandby = () => {
    setCurrentMedia(null);
  };

  const visibleServers = SERVER_PROVIDERS.filter((server, index) => index < 10 || server.key === activeServerKey);
  const pairingStatus = pairingUnavailable ? 'reconnecting' : tvCode ? 'ready' : 'connecting';
  const visibleCode = pairingStatus === 'ready' ? tvCode : '';
  const themeLabel = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';

  // URL for player
  const currentStreamUrl = currentMedia
    ? buildServerUrl(activeServerKey, {
        id: String(currentMedia.id),
        type: currentMedia.type,
        season: currentMedia.season || 1,
        episode: currentMedia.episode || 1,
        imdbId: currentMedia.imdbId,
        time: currentMedia.time,
      })
    : '';

  return (
    <div
      className="tv-room-container"
      onMouseMove={handleMouseMove}
      onClick={resetControlsTimeout}
    >
      {/* ── VIEW 1: ACTIVE STREAM PLAYBACK ON TV ── */}
      {currentMedia ? (
        <div className="tv-player-active-wrap">
          {/* Top Floating TV Controls Overlay (Auto-hides) */}
          <div className={`tv-player-overlay ${showControls ? 'visible' : 'hidden'}`}>
            <div className="tv-player-overlay-inner">
              <div className="tv-player-info">
                <span className="tv-live-pill">
                  <span className="tv-live-dot" /> TV PLAYBACK
                </span>
                <h2 className="tv-player-title">
                  {currentMedia.title}
                  {currentMedia.type === 'tv' && (
                    <span className="tv-season-tag">
                      S{currentMedia.season}:E{currentMedia.episode}
                    </span>
                  )}
                </h2>
              </div>

              <div className="tv-player-actions">
                <button
                  type="button"
                  className="tv-btn-action"
                  onClick={toggleFullscreen}
                  title="Toggle Fullscreen"
                >
                  {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                  <span>{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
                </button>

                <button
                  type="button"
                  className="tv-btn-action tv-btn-exit"
                  onClick={handleExitToStandby}
                  title="Return to TV Standby"
                >
                  <RotateCcw size={16} />
                  <span>Exit to Standby</span>
                </button>
              </div>
            </div>

            {/* Server Quick-Switcher for TV Remote */}
            <div className="tv-server-bar">
              <span className="tv-server-label">Server:</span>
              <div className="tv-server-scroll">
                {visibleServers.map((srv) => (
                  <button
                    key={srv.key}
                    type="button"
                    className={`tv-server-chip ${activeServerKey === srv.key ? 'active' : ''}`}
                    onClick={() => setActiveServerKey(srv.key)}
                  >
                    {srv.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Fullscreen Video Stream */}
          <iframe
            key={playRequest}
            src={currentStreamUrl}
            title={currentMedia.title}
            className="tv-fullscreen-iframe"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen; presentation; remote-playback"
            allowFullScreen
          />
        </div>
      ) : (
        /* ── VIEW 2: TV STANDBY & PAIRING SCREEN ── */
        <div className="tv-standby-screen">
          <header className="tv-standby-header">
            <div className="tv-brand-pill">
              <span className="tv-brand-icon"><Tv size={22} aria-hidden="true" /></span>
              <span className="tv-brand-text-lg">
                Media<span>stream</span> TV
              </span>
            </div>
            <div className="tv-standby-actions">
              <div className="tv-status-badge" data-status={pairingStatus} role="status">
                <span className="tv-status-dot" aria-hidden="true" />
                <span>{pairingUnavailable ? 'Reconnecting' : tvCode ? 'Ready to cast' : 'Connecting'}</span>
              </div>
              <button className="tv-theme-toggle" type="button" onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel}>
                {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
              </button>
            </div>
          </header>

          <section className="tv-standby-hero" aria-labelledby="tv-pairing-heading">
            <h1 className="tv-hero-headline" id="tv-pairing-heading">Pair this TV</h1>
            <p className="tv-hero-sub">Open <strong>Cast to TV</strong> on your phone or computer and enter this code.</p>
            <div className="tv-code-card">
              <span className="tv-card-step">Pairing code</span>
              <div className="tv-digit-boxes" role="status" data-waiting={!visibleCode} aria-label={visibleCode ? `TV pairing code ${visibleCode.split('').join(' ')}` : 'Waiting for a pairing code'}>
                {(visibleCode || '------').split('').map((digit, index) => (
                  <span key={index} className="tv-digit-box" aria-hidden="true">{digit}</span>
                ))}
              </div>
            </div>
            <p className="tv-card-footnote">{pairingUnavailable ? 'Connection interrupted. Retrying…' : 'Keep this screen open while pairing.'}</p>
          </section>
        </div>
      )}
    </div>
  );
};
