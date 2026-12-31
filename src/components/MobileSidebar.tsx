import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { BrandLogo } from './BrandLogo';
import {
  Film,
  Flame,
  Tv,
  Heart,
  X,
} from 'lucide-react';

interface MobileSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeNav: 'home' | 'movies' | 'tv' | 'watchlist';
  onSelectNav: (nav: 'home' | 'movies' | 'tv' | 'watchlist') => void;
  watchlistCount: number;
  onGoHome: () => void;
  onOpenLegal?: (tab: 'terms' | 'privacy' | 'dmca' | 'disclaimer') => void;
}

export const MobileSidebar: React.FC<MobileSidebarProps> = ({
  isOpen,
  onClose,
  activeNav,
  onSelectNav,
  watchlistCount,
  onGoHome,
  onOpenLegal,
}) => {
  // Prevent background scroll when sidebar is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.removeProperty('overflow');
    }
    return () => {
      document.body.style.removeProperty('overflow');
    };
  }, [isOpen]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleItemClick = (nav: 'home' | 'movies' | 'tv' | 'watchlist') => {
    onSelectNav(nav);
    onClose();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!isOpen) return null;

  return createPortal(
    <>
      {/* Backdrop overlay */}
      <div
        className={`mobile-sidebar-backdrop ${isOpen ? 'active' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sliding Sidebar Drawer */}
      <aside
        className={`mobile-sidebar-drawer ${isOpen ? 'open' : ''}`}
        aria-label="Mobile Navigation Menu"
        aria-hidden={!isOpen}
      >
        <div className="mobile-sidebar-inner">
          {/* Top Header */}
          <div className="mobile-sidebar-header">
            <div
              className="mobile-sidebar-brand"
              onClick={() => {
                onGoHome();
                onClose();
              }}
            >
              <BrandLogo size={32} className="sidebar-logo-icon-wrap" />
              <div className="sidebar-brand-text">
                <span className="brand-primary">Media</span>
                <span className="brand-accent">stream</span>
              </div>
            </div>

            <button
              type="button"
              className="mobile-sidebar-close"
              onClick={onClose}
              aria-label="Close navigation menu"
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation Links List */}
          <div className="mobile-sidebar-nav">
            <span className="mobile-sidebar-section-title">Navigation</span>

            <button
              type="button"
              className={`mobile-nav-item ${activeNav === 'home' ? 'active' : ''}`}
              onClick={() => handleItemClick('home')}
            >
              <div className="mobile-nav-icon-box flame">
                <Flame size={18} />
              </div>
              <div className="mobile-nav-text-group">
                <span className="mobile-nav-title">Home Cinema</span>
                <span className="mobile-nav-desc">Trending hits & curated rows</span>
              </div>
              {activeNav === 'home' && <span className="mobile-nav-active-pill" />}
            </button>

            <button
              type="button"
              className={`mobile-nav-item ${activeNav === 'movies' ? 'active' : ''}`}
              onClick={() => handleItemClick('movies')}
            >
              <div className="mobile-nav-icon-box film">
                <Film size={18} />
              </div>
              <div className="mobile-nav-text-group">
                <span className="mobile-nav-title">Movies Catalog</span>
                <span className="mobile-nav-desc">Blockbusters & cinema releases</span>
              </div>
              {activeNav === 'movies' && <span className="mobile-nav-active-pill" />}
            </button>

            <button
              type="button"
              className={`mobile-nav-item ${activeNav === 'tv' ? 'active' : ''}`}
              onClick={() => handleItemClick('tv')}
            >
              <div className="mobile-nav-icon-box tv">
                <Tv size={18} />
              </div>
              <div className="mobile-nav-text-group">
                <span className="mobile-nav-title">TV Series & Shows</span>
                <span className="mobile-nav-desc">Binge seasons & episode picker</span>
              </div>
              {activeNav === 'tv' && <span className="mobile-nav-active-pill" />}
            </button>

            <button
              type="button"
              className={`mobile-nav-item ${activeNav === 'watchlist' ? 'active' : ''}`}
              onClick={() => handleItemClick('watchlist')}
            >
              <div className="mobile-nav-icon-box heart">
                <Heart size={18} fill={activeNav === 'watchlist' ? 'currentColor' : 'none'} />
              </div>
              <div className="mobile-nav-text-group">
                <span className="mobile-nav-title">My Watchlist</span>
                <span className="mobile-nav-desc">Saved bookmarks & favorites</span>
              </div>
              {watchlistCount > 0 ? (
                <span className="mobile-nav-count-badge">{watchlistCount}</span>
              ) : activeNav === 'watchlist' ? (
                <span className="mobile-nav-active-pill" />
              ) : null}
            </button>
          </div>

          {/* Sidebar Footer */}
          <div className="mobile-sidebar-footer">
            {onOpenLegal && (
              <div className="mobile-sidebar-legal-links">
                <button type="button" onClick={() => { onClose(); onOpenLegal('privacy'); }}>
                  Privacy
                </button>
                <span className="mobile-sidebar-legal-dot">•</span>
                <button type="button" onClick={() => { onClose(); onOpenLegal('terms'); }}>
                  Terms
                </button>
                <span className="mobile-sidebar-legal-dot">•</span>
                <button type="button" onClick={() => { onClose(); onOpenLegal('dmca'); }}>
                  DMCA
                </button>
              </div>
            )}
            <div className="sidebar-footer-version">Mediastream</div>
            <div className="sidebar-footer-note">Movie and TV discovery</div>
          </div>
        </div>
      </aside>
    </>,
    document.body
  );
};
