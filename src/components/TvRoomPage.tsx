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
  QrCode,
  ExternalLink,
  Layers,
} from 'lucide-react';
import QRCode from 'qrcode';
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
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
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

  // 3. Generate QR code for phone pairing
  const currentHost = networkIp !== '0.0.0.0' ? networkIp : window.location.hostname;
  const currentPort = window.location.port ? window.location.port : port;
  const pairUrl = `${window.location.protocol}//${currentHost}${currentPort ? `:${currentPort}` : ''}/#/tv?pair=${tvCode}`;

  useEffect(() => {
    if (!tvCode) return;
    QRCode.toDataURL(pairUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrCodeUrl(url))
      .catch(() => {});
  }, [tvCode, pairUrl]);

  // 4. Poll for Remote Commands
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

  // URL for player
  const currentStreamUrl = currentMedia
    ? buildServerUrl(activeServerKey, {
        id: currentMedia.id,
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
              Play any movie or series directly from your Phone, Tablet, or Computer.
            </p>

            <div className="tv-pairing-cards-container">
              {/* Card 1: 4-Digit TV Code */}
              <div className="tv-code-card">
                <span className="tv-card-step">OPTION 1: TV CODE</span>
                <span className="tv-card-instruction">
                  On your PC or Phone, enter this TV Code:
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
                  Device Name: <strong>{tvName}</strong>
                </span>
              </div>

              {/* Card 2: QR Code Scan */}
              <div className="tv-qr-card">
                <span className="tv-card-step">OPTION 2: SCAN & CONTROL</span>
                {qrCodeUrl ? (
                  <img src={qrCodeUrl} alt="TV Remote Pairing QR" className="tv-qr-img" />
                ) : (
                  <div className="tv-qr-loading">Generating QR...</div>
                )}
                <span className="tv-qr-tip">Scan with Phone Camera to beam movies</span>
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
              💡 <strong>Tip:</strong> Keep this screen open on your Smart TV (Samsung, LG, FireStick, Android TV). When you tap <strong>Cast to TV</strong> on your PC, it will start playing here automatically!
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
