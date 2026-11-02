import React, { useState, useEffect } from 'react';
import {
  Tv,
  Cast,
  Airplay,
  QrCode,
  ExternalLink,
  Copy,
  Check,
  X,
  Smartphone,
  Laptop,
  Radio,
  Monitor,
  Wifi,
  Sparkles,
  Info,
} from 'lucide-react';
import QRCode from 'qrcode';

interface CastModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  mediaType: 'movie' | 'tv';
  mediaId: string | number;
  season?: number;
  episode?: number;
  currentEmbedUrl: string;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

export const CastModal: React.FC<CastModalProps> = ({
  isOpen,
  onClose,
  title,
  mediaType,
  mediaId,
  season = 1,
  episode = 1,
  currentEmbedUrl,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'wireless' | 'qr' | 'tvbrowser'>('wireless');
  const [networkIp, setNetworkIp] = useState<string>('');
  const [port, setPort] = useState<number>(3001);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedEmbed, setCopiedEmbed] = useState<boolean>(false);
  const [isCastingActive, setIsCastingActive] = useState<boolean>(false);

  // Fetch local LAN network IP from server
  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen]);

  // Build the direct TV watch URL
  const tvWatchPath =
    mediaType === 'tv'
      ? `#/watch/tv/${mediaId}?s=${season}&e=${episode}`
      : `#/watch/movie/${mediaId}`;

  const hostAddress = networkIp && networkIp !== '0.0.0.0' ? networkIp : window.location.hostname;
  const currentPort = window.location.port ? window.location.port : port;
  const protocol = window.location.protocol;
  const fullTvUrl = `${protocol}//${hostAddress}${currentPort ? `:${currentPort}` : ''}/${tvWatchPath}`;

  // Generate QR Code
  useEffect(() => {
    if (!isOpen || !fullTvUrl) return;

    QRCode.toDataURL(fullTvUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        setQrCodeDataUrl(url);
      })
      .catch((err) => {
        console.error('Failed to generate QR code:', err);
      });
  }, [isOpen, fullTvUrl]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // 1. Programmatic Cast Trigger
  const handleStartCast = () => {
    setIsCastingActive(true);
    let launched = false;

    // A. Try Google Cast Sender SDK
    const win = window as any;
    if (win.cast && win.cast.framework) {
      try {
        const castContext = win.cast.framework.CastContext.getInstance();
        castContext.requestSession();
        showToast('Connecting to Google Cast / TV receiver...', 'info');
        launched = true;
      } catch (err) {
        console.warn('Google Cast framework session error:', err);
      }
    }

    // B. Try W3C Presentation API
    if (!launched && typeof (window as any).PresentationRequest !== 'undefined') {
      try {
        const PresentationRequest = (window as any).PresentationRequest;
        const request = new PresentationRequest([fullTvUrl, currentEmbedUrl]);
        request
          .start()
          .then(() => {
            showToast('Cast presentation started on TV display!', 'success');
            launched = true;
          })
          .catch((err: any) => {
            console.log('Presentation dismissed:', err);
          });
      } catch (err) {
        console.warn('Presentation API error:', err);
      }
    }

    // C. Try Apple AirPlay target picker on HTMLMediaElements if present
    if (!launched && (win.WebKitPlaybackTargetAvailabilityEvent || (document.createElement('video') as any).webkitShowPlaybackTargetPicker)) {
      try {
        const video = document.createElement('video') as any;
        if (typeof video.webkitShowPlaybackTargetPicker === 'function') {
          video.webkitShowPlaybackTargetPicker();
          launched = true;
          showToast('AirPlay device selector opened!', 'success');
        }
      } catch (e) {}
    }

    setTimeout(() => {
      setIsCastingActive(false);
      if (!launched) {
        showToast('Cast prompt ready! Use Chrome menu (⋮) → "Cast..." or Win + K', 'info');
      }
    }, 1200);
  };

  const handleCopyTvLink = () => {
    navigator.clipboard.writeText(fullTvUrl);
    setCopiedLink(true);
    showToast('TV Watch URL copied to clipboard!', 'success');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyEmbedUrl = () => {
    navigator.clipboard.writeText(currentEmbedUrl);
    setCopiedEmbed(true);
    showToast('Direct stream link copied!', 'success');
    setTimeout(() => setCopiedEmbed(false), 2000);
  };

  const handleOpenCinemaPopout = () => {
    const popoutWidth = 1280;
    const popoutHeight = 720;
    const left = (window.screen.width - popoutWidth) / 2;
    const top = (window.screen.height - popoutHeight) / 2;
    window.open(
      fullTvUrl,
      'Mediastream_TV_Player',
      `width=${popoutWidth},height=${popoutHeight},left=${left},top=${top},resizable=yes,scrollbars=no,status=no`
    );
    showToast('TV Cinema Mode launched in separate window!', 'success');
  };

  const titleWithEpisode =
    mediaType === 'tv'
      ? `${title} (Season ${season}, Ep ${episode})`
      : title;

  return (
    <div className="cast-modal-backdrop" onClick={onClose}>
      <div className="cast-modal-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="cast-modal-header">
          <div className="cast-modal-title-wrap">
            <div className="cast-modal-icon-badge">
              <Tv size={22} color="#38bdf8" />
            </div>
            <div>
              <h3 className="cast-modal-title">
                Cast to TV / Big Screen
                <span className="cast-modal-badge">Smart TV & AirPlay</span>
              </h3>
              <p className="cast-modal-subtitle">
                Playing: <strong>{titleWithEpisode}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="cast-modal-close"
            onClick={onClose}
            title="Close (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="cast-modal-tabs">
          <button
            type="button"
            className={`cast-tab-btn ${activeTab === 'wireless' ? 'active' : ''}`}
            onClick={() => setActiveTab('wireless')}
          >
            <Cast size={15} />
            <span>Wireless Cast</span>
          </button>
          <button
            type="button"
            className={`cast-tab-btn ${activeTab === 'qr' ? 'active' : ''}`}
            onClick={() => setActiveTab('qr')}
          >
            <QrCode size={15} />
            <span>Phone QR Scan</span>
          </button>
          <button
            type="button"
            className={`cast-tab-btn ${activeTab === 'tvbrowser' ? 'active' : ''}`}
            onClick={() => setActiveTab('tvbrowser')}
          >
            <Tv size={15} />
            <span>Smart TV Browser</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="cast-modal-body">
          {/* TAB 1: WIRELESS CAST (Chromecast / AirPlay / Windows Miracast) */}
          {activeTab === 'wireless' && (
            <div className="cast-content-pane">
              <div className="cast-hero-action-card">
                <div className="cast-hero-icon-cluster">
                  <div className="cast-device-icon-bubble">
                    <Laptop size={20} color="#38bdf8" />
                  </div>
                  <div className="cast-wave-signal">
                    <Wifi size={18} color="#a855f7" className="cast-pulse-icon" />
                  </div>
                  <div className="cast-device-icon-bubble tv-bubble">
                    <Tv size={24} color="#10b981" />
                  </div>
                </div>

                <h4 className="cast-hero-title">Cast Directly to Any Smart TV or Chromecast</h4>
                <p className="cast-hero-desc">
                  Connect your movie instantly to Google TV, Chromecast, Samsung TV, LG webOS, Roku, Fire TV, or Apple TV.
                </p>

                <div className="cast-button-group">
                  <button
                    type="button"
                    className="cast-btn-primary"
                    onClick={handleStartCast}
                    disabled={isCastingActive}
                  >
                    <Cast size={18} />
                    <span>{isCastingActive ? 'Connecting to TV...' : 'Cast to TV Now'}</span>
                  </button>

                  <button
                    type="button"
                    className="cast-btn-secondary"
                    onClick={handleOpenCinemaPopout}
                    title="Launch fullscreen popout for second monitor or HDMI cable"
                  >
                    <ExternalLink size={16} />
                    <span>Open Popout Cinema</span>
                  </button>
                </div>
              </div>

              {/* Supported Platforms & Quick Shortcuts */}
              <div className="cast-methods-grid">
                <div className="cast-method-box">
                  <div className="cast-method-header">
                    <span className="cast-platform-tag chrome">Google Chrome & Edge</span>
                  </div>
                  <p className="cast-method-instruction">
                    Click browser menu <strong>⋮ (3 dots) → Cast...</strong>, or right-click anywhere and select <strong>Cast</strong> to stream this video tab directly to your TV.
                  </p>
                </div>

                <div className="cast-method-box">
                  <div className="cast-method-header">
                    <span className="cast-platform-tag windows">Windows 10 / 11</span>
                  </div>
                  <p className="cast-method-instruction">
                    Press <kbd className="cast-kbd">Win</kbd> + <kbd className="cast-kbd">K</kbd> to wirelessly project video and audio to any Samsung, LG, Roku, or Fire TV in seconds.
                  </p>
                </div>

                <div className="cast-method-box">
                  <div className="cast-method-header">
                    <span className="cast-platform-tag apple">Apple TV & AirPlay</span>
                  </div>
                  <p className="cast-method-instruction">
                    From Safari or Mac Control Center, tap <Airplay size={13} style={{ display: 'inline', verticalAlign: '-1px' }} /> <strong>Screen Mirroring</strong> and pick your Apple TV or Smart TV.
                  </p>
                </div>

                <div className="cast-method-box">
                  <div className="cast-method-header">
                    <span className="cast-platform-tag android">Android Smart View</span>
                  </div>
                  <p className="cast-method-instruction">
                    Swipe down on Android quick settings and tap <strong>Smart View</strong> or <strong>Screen Cast</strong> to mirror your stream to your television.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PHONE QR SCAN (Scan with phone, then Cast / AirPlay) */}
          {activeTab === 'qr' && (
            <div className="cast-content-pane">
              <div className="cast-qr-layout">
                <div className="cast-qr-preview-box">
                  {qrCodeDataUrl ? (
                    <img src={qrCodeDataUrl} alt="TV Stream QR Code" className="cast-qr-image" />
                  ) : (
                    <div className="cast-qr-placeholder">
                      <QrCode size={48} color="#94a3b8" />
                      <span>Generating QR...</span>
                    </div>
                  )}
                  <span className="cast-qr-hint">Scan with Camera or QR Reader</span>
                </div>

                <div className="cast-qr-steps-box">
                  <h4 className="cast-qr-steps-title">Stream from your Phone to TV</h4>
                  <ol className="cast-qr-steps-list">
                    <li>
                      <span className="step-num">1</span>
                      <div>
                        <strong>Scan this QR Code</strong> with your iPhone or Android camera app.
                      </div>
                    </li>
                    <li>
                      <span className="step-num">2</span>
                      <div>
                        The movie will immediately open in your phone’s browser.
                      </div>
                    </li>
                    <li>
                      <span className="step-num">3</span>
                      <div>
                        Tap the <strong>Cast</strong> or <strong>AirPlay</strong> button on your phone to beam the video to your Smart TV in full 4K / HD!
                      </div>
                    </li>
                  </ol>

                  <div className="cast-link-copy-container">
                    <span className="cast-link-label">Local Wi-Fi Network Link:</span>
                    <div className="cast-input-copy-row">
                      <input
                        type="text"
                        readOnly
                        value={fullTvUrl}
                        className="cast-readonly-input"
                      />
                      <button
                        type="button"
                        className="cast-copy-btn"
                        onClick={handleCopyTvLink}
                      >
                        {copiedLink ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                        <span>{copiedLink ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SMART TV BROWSER (Samsung Tizen, LG webOS, Fire TV Silk, Roku) */}
          {activeTab === 'tvbrowser' && (
            <div className="cast-content-pane">
              <div className="cast-tvbrowser-guide">
                <div className="cast-tv-guide-header">
                  <Monitor size={20} color="#3b82f6" />
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>
                      Watch in your Smart TV's Built-in Web Browser
                    </h4>
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                      No casting stick or app needed. Works directly through your TV's browser!
                    </p>
                  </div>
                </div>

                <div className="cast-tv-platforms-list">
                  <div className="cast-tv-card">
                    <span className="tv-brand-name">Samsung Smart TV</span>
                    <p className="tv-brand-text">
                      Open <strong>Internet</strong> app from Home Bar → enter URL below → hit Fullscreen.
                    </p>
                  </div>
                  <div className="cast-tv-card">
                    <span className="tv-brand-name">LG Smart TV (webOS)</span>
                    <p className="tv-brand-text">
                      Open <strong>Web Browser</strong> from LG Launcher → navigate to URL → enjoy cinema view.
                    </p>
                  </div>
                  <div className="cast-tv-card">
                    <span className="tv-brand-name">Amazon Fire TV</span>
                    <p className="tv-brand-text">
                      Open the <strong>Amazon Silk Browser</strong> → paste or type the TV URL.
                    </p>
                  </div>
                  <div className="cast-tv-card">
                    <span className="tv-brand-name">Android TV / Google TV</span>
                    <p className="tv-brand-text">
                      Open <strong>Chrome</strong> or <strong>TV Bro</strong> browser on your Android TV.
                    </p>
                  </div>
                </div>

                <div className="cast-link-copy-container" style={{ marginTop: '14px' }}>
                  <span className="cast-link-label">Direct TV Address to type into your Smart TV browser:</span>
                  <div className="cast-input-copy-row">
                    <input
                      type="text"
                      readOnly
                      value={fullTvUrl}
                      className="cast-readonly-input"
                    />
                    <button
                      type="button"
                      className="cast-copy-btn"
                      onClick={handleCopyTvLink}
                    >
                      {copiedLink ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                      <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="cast-modal-footer">
          <div className="cast-direct-stream-row">
            <span className="cast-footer-tip">
              <Info size={14} color="#38bdf8" style={{ flexShrink: 0 }} />
              <span>Direct Server URL (for VLC / TV video players):</span>
            </span>
            <button
              type="button"
              className="cast-btn-text-copy"
              onClick={handleCopyEmbedUrl}
            >
              {copiedEmbed ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
              <span>{copiedEmbed ? 'Stream Copied' : 'Copy Embed Stream'}</span>
            </button>
          </div>

          <button type="button" className="cast-btn-done" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
