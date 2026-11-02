import React, { useState, useEffect } from 'react';
import {
  Tv,
  ExternalLink,
  Copy,
  Check,
  X,
  Laptop,
  Wifi,
  Sparkles,
  Info,
  Send,
  Zap,
} from 'lucide-react';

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
  const [networkIp, setNetworkIp] = useState<string>('');
  const [port, setPort] = useState<number>(3001);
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

  // Direct TV Address
  const hostAddress = networkIp && networkIp !== '0.0.0.0' ? networkIp : window.location.hostname;
  const currentPort = window.location.port ? window.location.port : port;
  const protocol = window.location.protocol;
  const tvRoomUrl = `${protocol}//${hostAddress}${currentPort ? `:${currentPort}` : ''}/tv`;

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Send Movie to Smart TV
  const handleBeamToTv = (targetCode?: string) => {
    const code = targetCode || (activeTvs.length > 0 ? activeTvs[0].code : manualCode.trim());
    if (!code) {
      showToast('Please open the TV Screen or enter your 4-digit code', 'warning');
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
                Cast to TV
                <span className="cast-modal-badge">Smart TV & Big Screen</span>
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

        {/* Modal Body */}
        <div className="cast-modal-body">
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
                  <span>{isBeaming ? 'Connecting to TV...' : '▶ Beam Movie to TV Now'}</span>
                </button>
              </div>
            ) : (
              /* TV Pairing & Connect Card */
              <div className="cast-tv-setup-card">
                <div className="cast-tv-setup-badge">
                  <Wifi size={14} />
                  <span>Step 1: Open TV Screen</span>
                </div>

                <p className="cast-tv-setup-instruction">
                  On your TV (Samsung, LG, FireStick, Roku, Apple/Android TV), open:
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

            {/* Wireless Screen Mirroring Shortcut */}
            <div className="cast-native-card highlight-win">
              <div className="cast-native-header">
                <Laptop size={18} color="#c084fc" />
                <span className="cast-badge-shortcut">Wireless Mirroring Shortcut</span>
              </div>
              <p className="cast-native-desc" style={{ marginTop: '2px' }}>
                Press <kbd className="cast-kbd">Win</kbd> + <kbd className="cast-kbd">K</kbd> on your keyboard to instantly cast your screen and audio wirelessly to any Smart TV or Roku.
              </p>
            </div>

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
