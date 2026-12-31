import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Link2, Share2, X } from 'lucide-react';
import './share-link.css';

interface ShareLinkDialogProps {
  title: string;
  url: string;
  onClose: () => void;
}

export const ShareLinkDialog: React.FC<ShareLinkDialogProps> = ({ title, url, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual' | 'shared'>('idle');
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.showModal();
    setCanShare(typeof navigator.share === 'function');
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const copyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setStatus('copied');
        return;
      }
    } catch {
      // Some browsers deny clipboard permissions or run over an insecure origin.
    }

    const input = inputRef.current;
    input?.focus();
    input?.select();
    try {
      if (document.execCommand('copy')) {
        setStatus('copied');
        return;
      }
    } catch {
      // Keep the link selected so users can copy it themselves.
    }
    setStatus('manual');
  };

  const shareNatively = async () => {
    try {
      await navigator.share({ title, url });
      setStatus('shared');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setStatus('manual');
    }
  };

  return createPortal(
    <dialog
      className="share-link-dialog"
      ref={dialogRef}
      aria-labelledby="share-link-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="share-link-card">
        <header className="share-link-header">
          <span className="share-link-icon" aria-hidden="true"><Share2 size={21} /></span>
          <div className="share-link-heading">
            <span>Share this title</span>
            <h2 id="share-link-title">{title}</h2>
          </div>
          <button type="button" className="share-link-close" aria-label="Close share dialog" onClick={onClose}><X size={20} /></button>
        </header>
        <p className="share-link-description">Send this link to someone you want to watch with. It expires after 24 hours.</p>
        <label className="share-link-label" htmlFor="share-link-field">Shareable link</label>
        <div className="share-link-field">
          <Link2 size={18} aria-hidden="true" />
          <input id="share-link-field" ref={inputRef} value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
        </div>
        <div className="share-link-actions">
          <button type="button" className="share-link-copy" onClick={copyLink}>
            {status === 'copied' ? <Check size={18} /> : <Copy size={18} />}
            {status === 'copied' ? 'Link copied' : 'Copy link'}
          </button>
          {canShare && <button type="button" className="share-link-native" onClick={shareNatively}><Share2 size={18} /> Share via…</button>}
        </div>
        <p className="share-link-status" role="status">
          {status === 'copied' ? 'Link copied to your clipboard.' : status === 'shared' ? 'Link shared.' : status === 'manual' ? 'Select the link above and copy it using your browser.' : ''}
        </p>
      </div>
    </dialog>,
    document.body,
  );
};
