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
  CheckCircle2,
  Send,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';

interface ActiveTvDevice {
  code: string;
  name: string;
  currentMedia?: any;
}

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
  const [activeTab, setActiveTab] = useState<'smarttv' | 'qr' | 'browsercast'>('smarttv');
  const [networkIp, setNetworkIp] = useState<string>('');
  const [port, setPort] = useState<number>(3001);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedEmbed, setCopiedEmbed] = useState<boolean>(false);
  const [activeTvs, setActiveTvs] = useState<ActiveTvDevice[]>([]);
  const [manualCode, setManualCode] = useState<string>('');
  const [isBeaming, setIsBeaming] = useState<boolean>(false);

  // 1. Fetch Local Network IP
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

  // 2. Discover Active Smart TVs on local Wi-Fi
  useEffect(() => {
    if (!isOpen) return;

    const checkActiveTvs = () => {
      fetch('/api/tv/active-devices')
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data.devices)) {
            setActiveTvs(data.devices);
          }
        })
        .catch(() => {});
    };

    checkActiveTvs();
    const interval = setInterval(checkActiveTvs, 2000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Direct URLs
  const hostAddress = networkIp && networkIp !== '0.0.0.0' ? networkIp : window.location.hostname;
  const currentPort = window.location.port ? window.location.port : port;
  const protocol = window.location.protocol;
  const tvRoomUrl = `${protocol}//${hostAddress}${currentPort ? `:${currentPort}` : ''}/tv`;

  const tvWatchPath =
    mediaType === 'tv'
      ? `#/watch/tv/${mediaId}?s=${season}&e=${episode}`
      : `#/watch/movie/${mediaId}`;
  const fullTvWatchUrl = `${protocol}//${hostAddress}${currentPort ? `:${currentPort}` : ''}/${tvWatchPath}`;

  // 3. Generate QR Code for Phone/TV
  useEffect(() => {
    if (!isOpen || !fullTvWatchUrl) return;

    QRCode.toDataURL(fullTvWatchUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrCodeDataUrl(url))
      .catch((err) => console.error('Failed to generate QR:', err));
  }, [isOpen, fullTvWatchUrl]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // 4. Send Movie to Smart TV
  const handleBeamToTv = (targetCode?: string) => {
    const code = targetCode || (activeTvs.length > 0 ? activeTvs[0].code : manualCode.trim());
    if (!code) {
      showToast('Please open the TV Room on your TV or enter your 4-digit code', 'warning');
      return;
    }

    setIsBeaming(true);
    fetch('/api/tv/play', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        media: {
          id: mediaId,
          mediaType,
          type: mediaType,
          title,
          season,
          episode,
        },
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        setIsBeaming(false);
        if (data.success) {
          showToast(`🎉 Beamed to ${data.message || 'TV'}! Playing now...`, 'success');
          onClose();
        } else {
          showToast(data.error || 'Could not find that TV session', 'warning');
        }
      })
      .catch(() => {
        setIsBeaming(false);
        showToast('Network error: ensure both devices are on the same Wi-Fi', 'warning');
      });
  };

  const handleCopyTvRoomLink = () => {
    navigator.clipboard.writeText(tvRoomUrl);
    setCopiedLink(true);
    showToast('TV address copied to clipboard!', 'success');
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
      fullTvWatchUrl,
      'Mediastream_TV_Player',
      `width=${popoutWidth},height=${popoutHeight},left=${left},top=${top},resizable=yes,scrollbars=no,status=no`
    );
    showToast('TV Cinema Mode launched in separate window!', 'success');
  };

  const titleWithEpisode =
    mediaType === 'tv'
      ? `${title} (S${season}:E${episode})`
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
                Cast & Stream on TV
                <span className="cast-modal-badge">Smart TV • PC • Mobile</span>
              </h3>
              <p className="cast-modal-subtitle">
                Movie: <strong>{titleWithEpisode}</strong>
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
            className={`cast-tab-btn ${activeTab === 'smarttv' ? 'active' : ''}`}
            onClick={() => setActiveTab('smarttv')}
          >
            <Tv size={15} />
            <span>Smart TV Direct</span>
          </button>
          <button
            type="button"
            className={`cast-tab-btn ${activeTab === 'browsercast' ? 'active' : ''}`}
            onClick={() => setActiveTab('browsercast')}
          >
            <Cast size={15} />
            <span>Windows & Chrome Cast</span>
          </button>
          <button
            type="button"
            className={`cast-tab-btn ${activeTab === 'qr' ? 'active' : ''}`}
            onClick={() => setActiveTab('qr')}
          >
            <QrCode size={15} />
            <span>Phone QR Scan</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="cast-modal-body">
          {/* TAB 1: SMART TV DIRECT SYNC */}
          {activeTab === 'smarttv' && (
            <div className="cast-content-pane">
              {/* If TV is detected online */}
              {activeTvs.length > 0 ? (
                <div className="cast-tv-online-card">
                  <div className="cast-tv-online-header">
                    <span className="cast-tv-live-indicator" />
                    <div>
                      <h4 className="cast-tv-online-title">
                        {activeTvs[0].name} Connected & Ready!
                      </h4>
                      <p className="cast-tv-online-desc">
                        Code: <strong>{activeTvs[0].code}</strong> on your local Wi-Fi.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="cast-btn-beam-primary"
                    onClick={() => handleBeamToTv(activeTvs[0].code)}
                    disabled={isBeaming}
                  >
                    <Send size={16} />
                    <span>{isBeaming ? 'Beaming to TV...' : '▶ Beam Movie to TV Now'}</span>
                  </button>
                </div>
              ) : (
                /* Setup Guide for Smart TV */
                <div className="cast-tv-setup-card">
                  <div className="cast-tv-setup-badge">
                    <Wifi size={14} />
                    <span>Step 1: Open TV Room on your Smart TV</span>
                  </div>

                  <p className="cast-tv-setup-instruction">
                    Open the built-in browser on your TV (Samsung Internet, LG Web Browser, FireStick Silk, or Apple/Android TV) and visit:
                  </p>

                  <div className="cast-url-pill-box">
                    <code className="cast-url-code">{tvRoomUrl}</code>
                    <button
                      type="button"
                      className="cast-copy-btn"
                      onClick={handleCopyTvRoomLink}
                    >
                      {copiedLink ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                      <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="cast-divider-line">
                    <span>OR ENTER 4-DIGIT TV CODE</span>
                  </div>

                  <div className="cast-code-input-row">
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="e.g. 5821"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value.replace(/\D/g, ''))}
                      className="cast-code-input"
                    />
                    <button
                      type="button"
                      className="cast-btn-beam-code"
                      onClick={() => handleBeamToTv(manualCode)}
                      disabled={isBeaming || manualCode.length < 4}
                    >
                      <Zap size={15} />
                      <span>{isBeaming ? 'Connecting...' : 'Connect & Play'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Supported Smart TV Brands */}
              <div className="cast-tv-brands-row">
                <span className="brand-chip">Samsung Tizen</span>
                <span className="brand-chip">LG webOS</span>
                <span className="brand-chip">Amazon Fire TV</span>
                <span className="brand-chip">Roku TV</span>
                <span className="brand-chip">Android TV</span>
                <span className="brand-chip">Apple TV</span>
              </div>
            </div>
          )}

          {/* TAB 2: NATIVE WINDOWS & CHROME CAST */}
          {activeTab === 'browsercast' && (
            <div className="cast-content-pane">
              <div className="cast-native-card highlight-win">
                <div className="cast-native-header">
                  <Laptop size={20} color="#c084fc" />
                  <span className="cast-badge-shortcut">Windows 10 / 11 Shortcut</span>
                </div>
                <h4 className="cast-native-title">
                  Press <kbd className="cast-kbd">Win</kbd> + <kbd className="cast-kbd">K</kbd> on your Keyboard
                </h4>
                <p className="cast-native-desc">
                  Windows will instantly open the wireless display sidebar and connect directly to your <strong>Samsung TV, LG TV, Roku, or Fire TV</strong> with sound and video in full HD.
                </p>
              </div>

              <div className="cast-native-card">
                <div className="cast-native-header">
                  <Cast size={20} color="#38bdf8" />
                  <span className="cast-badge-shortcut">Google Chrome & Edge</span>
                </div>
                <h4 className="cast-native-title">
                  Cast Video Tab via Chrome Menu
                </h4>
                <p className="cast-native-desc">
                  1. Right-click anywhere on this page, or click Chrome's menu <strong>⋮ (3 dots)</strong>.<br />
                  2. Select <strong>Cast...</strong> (or <em>Save and share → Cast...</em>).<br />
                  3. Select your <strong>Chromecast or Google TV</strong> from the list.
                </p>
              </div>

              <div className="cast-native-card">
                <div className="cast-native-header">
                  <ExternalLink size={20} color="#10b981" />
                  <span className="cast-badge-shortcut">Second Screen / HDMI</span>
                </div>
                <h4 className="cast-native-title">Open Borderless Cinema Popout</h4>
                <p className="cast-native-desc">
                  Connected via HDMI cable or secondary TV screen? Launch a clean, distraction-free player window:
                </p>
                <button
                  type="button"
                  className="cast-btn-secondary"
                  onClick={handleOpenCinemaPopout}
                  style={{ marginTop: '8px' }}
                >
                  <ExternalLink size={15} />
                  <span>Launch Popout Window</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: PHONE QR SCAN */}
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
                  <span className="cast-qr-hint">Scan with Camera</span>
                </div>

                <div className="cast-qr-steps-box">
                  <h4 className="cast-qr-steps-title">Stream from Phone to TV</h4>
                  <ol className="cast-qr-steps-list">
                    <li>
                      <span className="step-num">1</span>
                      <div>
                        <strong>Scan this QR Code</strong> with your phone's camera.
                      </div>
                    </li>
                    <li>
                      <span className="step-num">2</span>
                      <div>
                        The movie immediately opens in your phone’s browser.
                      </div>
                    </li>
                    <li>
                      <span className="step-num">3</span>
                      <div>
                        On iPhone: tap <strong>AirPlay</strong> in Control Center.<br />
                        On Android: tap <strong>Smart View / Cast</strong> to beam to TV!
                      </div>
                    </li>
                  </ol>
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
              <span>Direct embed stream URL (for VLC / TV apps):</span>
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
