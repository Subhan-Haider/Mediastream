import React, { useEffect, useRef, useState } from 'react';
import { Cast, Copy, Square, Tv, X } from 'lucide-react';
import './cast-to-tv.css';

interface CastModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  mediaType: 'movie' | 'tv';
  mediaId: string | number;
  season?: number;
  episode?: number;
  serverKey: string;
  imdbId?: string | null;
  playbackTime?: number;
  showToast: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

type PresentationBrowser = Window & {
  PresentationRequest?: new (url: string) => { start: () => Promise<unknown> };
};

export const CastModal: React.FC<CastModalProps> = ({
  isOpen, onClose, title, mediaType, mediaId, season = 1, episode = 1,
  serverKey, imdbId, playbackTime, showToast,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [connection, setConnection] = useState<{ code: string; controllerToken: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tvUrl, setTvUrl] = useState(() => new URL('/#/tv', window.location.origin).href);
  const { PresentationRequest } = window as PresentationBrowser;

  useEffect(() => {
    if (!isOpen || !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) return;
    const controller = new AbortController();
    fetch('/api/network-ip', { signal: controller.signal })
      .then(response => response.json())
      .then(({ localIp }) => {
        if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(localIp)) return;
        const address = new URL('/#/tv', window.location.origin);
        address.hostname = localIp;
        setTvUrl(address.href);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  const sendToTv = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/tv/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, media: { id: mediaId, type: mediaType, title, season, episode, serverKey, imdbId, time: playbackTime } }),
      });
      const data = await response.json();
      if (!response.ok || !data.controllerToken) throw new Error(data.error || 'Could not send to the TV.');
      setConnection({ code, controllerToken: data.controllerToken });
      showToast('Sent to TV. If prompted, press Play on the TV.', 'success');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not reach the TV.');
    } finally {
      setBusy(false);
    }
  };

  const stopCasting = async () => {
    if (!connection || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/tv/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(connection),
      });
      if (response.status === 404) {
        setConnection(null);
        setError('That TV session has ended.');
      } else if (!response.ok) {
        setError('Could not stop the TV. Try again.');
      } else {
        setConnection(null);
        showToast('Playback stopped on the TV.', 'success');
      }
    } catch {
      setError('Could not reach the TV. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const openDisplayPicker = async () => {
    if (!PresentationRequest) return;
    setError('');
    try {
      await new PresentationRequest(tvUrl).start();
    } catch (failure) {
      if (failure instanceof DOMException && ['AbortError', 'NotAllowedError'].includes(failure.name)) return;
      setError('No compatible display opened. Use the TV browser or the mirroring options below.');
    }
  };

  const copyTvAddress = async () => {
    try {
      await navigator.clipboard.writeText(tvUrl);
      showToast('TV address copied.', 'success');
    } catch {
      addressRef.current?.select();
      if (document.execCommand('copy')) showToast('TV address copied.', 'success');
      else setError('Select and copy the TV address using your browser.');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cast-to-tv-dialog"
      aria-labelledby="cast-to-tv-title"
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}
      onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="cast-to-tv-content">
        <header className="cast-to-tv-header">
          <Cast size={22} />
          <div>
            <h2 id="cast-to-tv-title">Cast to TV</h2>
            <p>{title}{mediaType === 'tv' ? ` · S${season} E${episode}` : ''}</p>
          </div>
          <button type="button" className="cast-to-tv-close" aria-label="Close" onClick={onClose}><X size={19} /></button>
        </header>

        <section className="cast-to-tv-pairing" aria-labelledby="cast-pairing-title">
          <h3 id="cast-pairing-title"><Tv size={17} /> Pair with a TV</h3>
          <p>Open this address in your TV browser, then enter the code shown on the TV.</p>
          <div className="cast-to-tv-address">
            <input ref={addressRef} readOnly aria-label="TV screen address" value={tvUrl} />
            <button type="button" className="cast-to-tv-button" onClick={copyTvAddress}><Copy size={15} /> Copy</button>
          </div>
          <form onSubmit={sendToTv}>
            <label htmlFor="cast-to-tv-code">TV pairing code</label>
            <div className="cast-to-tv-form">
              <input id="cast-to-tv-code" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="000000" readOnly={Boolean(connection)} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
              <button className="cast-to-tv-button cast-to-tv-primary" disabled={busy || code.length !== 6} type="submit"><Cast size={16} /> {busy ? 'Please wait…' : 'Play on TV'}</button>
            </div>
          </form>
          {connection && <div className="cast-to-tv-status">
            <span role="status">Sent to TV ending in {connection.code.slice(-3)}.</span>
            <button className="cast-to-tv-button" disabled={busy} type="button" onClick={stopCasting}><Square size={14} /> Stop</button>
          </div>}
        </section>

        {error && <p className="cast-to-tv-error" role="alert">{error}</p>}

        <details className="cast-to-tv-mirror">
          <summary>Chromecast, AirPlay, and screen mirroring</summary>
          {PresentationRequest && <button type="button" className="cast-to-tv-button" onClick={openDisplayPicker}>Open TV screen on a display</button>}
          <p><strong>Chromecast</strong> · In desktop Chrome, open the menu and select <strong>Cast</strong> under <strong>Cast, save, and share</strong>.</p>
          <p><strong>AirPlay</strong> · Open Control Center and select <strong>Screen Mirroring</strong>.</p>
          <p><strong>Windows wireless display</strong> · Press <kbd>Win</kbd> + <kbd>K</kbd> for a compatible display.</p>
        </details>
      </div>
    </dialog>
  );
};
