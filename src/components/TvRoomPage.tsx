import React, { useState, useEffect, useRef } from 'react';
import {
  Tv,
  Wifi,
  Cast,
  Play,
  RotateCcw,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { SERVER_PROVIDERS, buildServerUrl } from '../constants';

interface TvMediaState {
  id: string | number;
  type: 'movie' | 'tv';
  title: string;
  season?: number;
  episode?: number;
  serverKey?: string;
}

export const TvRoomPage: React.FC = () => {
  const [tvCode, setTvCode] = useState<string>('');
  const [tvName, setTvName] = useState<string>('Smart TV');
  const [networkIp, setNetworkIp] = useState<string>('localhost');
  const [port, setPort] = useState<number>(3001);
  const [currentMedia, setCurrentMedia] = useState<TvMediaState | null>(null);
  const [activeServerKey, setActiveServerKey] = useState<string>('vidsrcto');
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 1. Fetch Network IP
  useEffect(() => {
    fetch('/api/network-ip')
      .then((res) => res.json())
      .then((data) => {
        if (data.localIp && data.localIp !== 'localhost') {
          setNetworkIp(data.localIp);
        } else {
          setNetworkIp(window.location.hostname);
        }
        if (data.port) setPort(data.port);
      })
      .catch(() => {
        setNetworkIp(window.location.hostname);
      });
  }, []);

  // 2. Register TV with Server
  useEffect(() => {
    const savedCode = localStorage.getItem('mediastream_tv_code') || '';
    const name = localStorage.getItem('mediastream_tv_name') || 'Smart TV';
    setTvName(name);

    fetch('/api/tv/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: savedCode, name }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.code) {
          setTvCode(data.code);
          localStorage.setItem('mediastream_tv_code', data.code);
        }
      })
      .catch((err) => {
        console.error('TV Registration failed:', err);
      });
  }, []);

  // 3. Poll for Remote Commands
  useEffect(() => {
    if (!tvCode) return;

    const interval = setInterval(() => {
      fetch(`/api/tv/poll?code=${tvCode}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.command && data.command.type === 'PLAY' && data.command.media) {
            const m = data.command.media;
            setCurrentMedia({
              id: m.id,
              type: m.mediaType || m.type || 'movie',
              title: m.title || 'Movie Stream',
              season: m.season || 1,
              episode: m.episode || 1,
              serverKey: m.serverKey || 'vidsrcto',
            });
            if (m.serverKey) setActiveServerKey(m.serverKey);
            setShowControls(true);
            resetControlsTimeout();
          }
        })
        .catch(() => {});
    }, 1500);

    return () => clearInterval(interval);
  }, [tvCode]);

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

  const currentHost = networkIp !== '0.0.0.0' ? networkIp : window.location.hostname;
  const currentPort = window.location.port ? window.location.port : port;

  // URL for player
  const currentStreamUrl = currentMedia
    ? buildServerUrl(activeServerKey, {
        id: String(currentMedia.id),
        type: currentMedia.type,
        season: currentMedia.season || 1,
        episode: currentMedia.episode || 1,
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
                  <span className="tv-live-dot" /> LIVE TV STREAM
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
                {SERVER_PROVIDERS.slice(0, 10).map((srv) => (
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
          <div className="tv-ambient-glow" />

          <div className="tv-standby-header">
            <div className="tv-brand-pill">
              <Tv size={26} color="#38bdf8" />
              <span className="tv-brand-text-lg">
                Media<span style={{ color: '#38bdf8' }}>stream</span> TV
              </span>
            </div>
            <div className="tv-status-badge">
              <span className="tv-pulse-green-dot" />
              <span>Ready for Casting</span>
            </div>
          </div>

          <div className="tv-standby-hero">
            <h1 className="tv-hero-headline">Ready to Stream on your Big Screen</h1>
            <p className="tv-hero-sub">
              Tap <strong>Cast to TV</strong> on your PC to beam any movie or episode directly to this screen.
            </p>

            <div className="tv-pairing-cards-container" style={{ justifyContent: 'center' }}>
              {/* Central TV Code Card */}
              <div className="tv-code-card" style={{ maxWidth: '420px', width: '100%' }}>
                <span className="tv-card-step">TV PAIRING CODE</span>
                <span className="tv-card-instruction">
                  Enter this 4-digit code in the Cast to TV window:
                </span>
                <div className="tv-digit-boxes">
                  {tvCode ? (
                    tvCode.split('').map((digit, i) => (
                      <span key={i} className="tv-digit-box">
                        {digit}
                      </span>
                    ))
                  ) : (
                    <span className="tv-digit-box">----</span>
                  )}
                </div>
                <span className="tv-card-footnote">
                  Device: <strong>{tvName}</strong>
                </span>
              </div>
            </div>

            <div className="tv-network-bar">
              <Wifi size={16} color="#10b981" />
              <span>
                Wi-Fi Address: <strong>http://{currentHost}:{currentPort}</strong>
              </span>
            </div>
          </div>

          <div className="tv-standby-footer">
            <span>
              💡 <strong>Tip:</strong> Keep this screen open on your Smart TV (Samsung, LG, FireStick, Roku, Apple TV). When you click <strong>Cast to TV</strong>, it will automatically connect and play!
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
