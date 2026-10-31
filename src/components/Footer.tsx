import React, { useState } from 'react';
import { BrandLogo } from './BrandLogo';
import {
  ShieldAlert,
  FileText,
  Scale,
  Lock,
  AlertTriangle,
  Info,
  X,
} from 'lucide-react';

interface FooterProps {
  onNavigate?: (tab: 'home' | 'movies' | 'tv' | 'watchlist') => void;
  onOpenLegal?: (tab: 'terms' | 'privacy' | 'dmca' | 'disclaimer') => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  watchlistCount?: number;
}

type LegalModalType = 'terms' | 'privacy' | 'disclaimer' | 'dmca' | 'about' | null;

export const Footer: React.FC<FooterProps> = ({
  onNavigate,
  onOpenLegal,
  theme = 'light',
  onToggleTheme,
  watchlistCount = 0,
}) => {
  const [activeModal, setActiveModal] = useState<LegalModalType>(null);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLegalClick = (tab: 'terms' | 'privacy' | 'dmca' | 'disclaimer' | 'about') => {
    if (tab === 'about') {
      setActiveModal('about');
    } else if (onOpenLegal) {
      onOpenLegal(tab);
    } else {
      setActiveModal(tab);
    }
  };

  const handleNavClick = (tab: 'home' | 'movies' | 'tv' | 'watchlist') => {
    onNavigate?.(tab);
    scrollToTop();
  };

  return (
    <>
      <footer className="loot-footer" role="contentinfo">
        <div className="loot-footer-container">
          {/* 1. Top Centered Headline */}
          <p className="loot-footer-lead">
            Discover popular movies and the best streaming entertainment.
          </p>

          {/* 2. Three Balanced, Centered Link Columns */}
          <div className="loot-footer-columns">
            {/* Column 1: EXPLORE */}
            <div className="loot-footer-col">
              <h4 className="loot-footer-col-heading">EXPLORE</h4>
              <ul className="loot-footer-nav-list">
                <li>
                  <button type="button" onClick={() => handleNavClick('home')}>
                    Home
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('movies')}>
                    Free Movies
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('tv')}>
                    TV Series
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('watchlist')}>
                    Watchlist
                    {watchlistCount > 0 && (
                      <span className="loot-footer-count">({watchlistCount})</span>
                    )}
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 2: DISCOVER */}
            <div className="loot-footer-col loot-footer-discover-col">
              <h4 className="loot-footer-col-heading">DISCOVER</h4>
              <ul className="loot-footer-nav-list">
                <li>
                  <button type="button" onClick={() => handleNavClick('movies')}>
                    Trending Hits
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('movies')}>
                    New Releases
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('movies')}>
                    Top Rated
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNavClick('movies')}>
                    Action & Sci-Fi
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 3: ABOUT */}
            <div className="loot-footer-col">
              <h4 className="loot-footer-col-heading">ABOUT</h4>
              <ul className="loot-footer-nav-list">
                <li>
                  <button type="button" onClick={() => handleLegalClick('about')}>
                    About Mediastream
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleLegalClick('privacy')}>
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleLegalClick('terms')}>
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleLegalClick('disclaimer')}>
                    Contact & DMCA
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* 3. Center Brand Emblem & Logo */}
          <div
            className="loot-footer-brand-center"
            onClick={() => handleNavClick('home')}
            title="Return to Mediastream Home"
          >
            <div className="loot-footer-icon-wrap">
              <BrandLogo size={42} />
            </div>
            <h2 className="loot-footer-brand-title">
              <span className="brand-primary">Media</span>
              <span className="brand-accent">stream</span>
            </h2>
          </div>

          {/* 4. Thin Divider */}
          <hr className="loot-footer-divider" />

          {/* 5. Bottom Slogan & Quick Links */}
          <div className="loot-footer-bottom-row">
            <button
              type="button"
              className="loot-footer-inline-link"
              onClick={() => handleLegalClick('privacy')}
            >
              Privacy Policy
            </button>
            <span className="loot-footer-pipe">|</span>
            <button
              type="button"
              className="loot-footer-inline-link"
              onClick={() => handleLegalClick('disclaimer')}
            >
              Contact
            </button>
            <span className="loot-footer-pipe">|</span>
            <span className="loot-footer-slogan">Free movies. Great streams.</span>
          </div>

          {/* 6. Copyright Row */}
          <p className="loot-footer-copyright">
            © {new Date().getFullYear()} Mediastream. All rights reserved.
          </p>
        </div>
      </footer>

      {/* ── LEGAL & POLICY MODAL DIALOGS ─────────────────────────────── */}
      {activeModal && (
        <div
          className="sr-legal-modal-backdrop"
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="sr-legal-modal-container"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="sr-legal-modal-header">
              <div className="sr-legal-modal-header-info">
                {activeModal === 'about' && <Info size={20} color="#3b82f6" />}
                {activeModal === 'terms' && <Scale size={20} color="#f59e0b" />}
                {activeModal === 'privacy' && <Lock size={20} color="#2563eb" />}
                {activeModal === 'disclaimer' && <ShieldAlert size={20} color="#ef4444" />}
                {activeModal === 'dmca' && <FileText size={20} color="#06b6d4" />}
                <h3>
                  {activeModal === 'about' && 'About Mediastream Cinema Engine'}
                  {activeModal === 'terms' && 'Terms of Service & User Responsibility'}
                  {activeModal === 'privacy' && 'Privacy Policy & Data Transparency'}
                  {activeModal === 'disclaimer' && 'Educational Purpose & Non-Hosting Disclaimer'}
                  {activeModal === 'dmca' && 'DMCA & Copyright Takedown Procedure'}
                </h3>
              </div>
              <button
                type="button"
                className="sr-legal-modal-close"
                onClick={() => setActiveModal(null)}
                title="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="sr-legal-modal-body">
              {/* About Mediastream */}
              {activeModal === 'about' && (
                <div className="sr-legal-section">
                  <div className="sr-legal-callout sr-legal-callout--info">
                    <Info size={18} />
                    <div>
                      <strong>Mediastream Architecture:</strong> Next-generation distributed cinema search index and client-side streaming engine connecting to independent streaming servers with sub-second failover.
                    </div>
                  </div>
                  <h4>Zero-Tracking Cinema Experience</h4>
                  <p>
                    Mediastream is engineered with privacy-first principles. We do not require account registration, collect personal data, or store your viewing history on any remote database. Everything remains strictly inside your local browser.
                  </p>
                  <h4>Fast Failover Mirroring</h4>
                  <p>
                    Our engine benchmarks server latencies in real time so you always get the fastest, most reliable buffer-free stream for movies and TV episodes.
                  </p>
                </div>
              )}

              {/* Terms of Service */}
              {activeModal === 'terms' && (
                <div className="sr-legal-section">
                  <div className="sr-legal-callout sr-legal-callout--warning">
                    <AlertTriangle size={18} />
                    <div>
                      <strong>Important Notice of User Liability:</strong> By accessing or using Mediastream, you agree
                      that this application is solely an educational demonstration tool. You accept complete personal responsibility for
                      any streams you access and must verify compliance with local laws.
                    </div>
                  </div>

                  <h4>1. Educational Demonstration Use</h4>
                  <p>
                    Mediastream is provided on an "AS IS" and "AS AVAILABLE" basis strictly for educational research, web
                    development testing, and user interface experimentation. It is not intended for commercial exploitation or
                    unauthorized media distribution.
                  </p>

                  <h4>2. User Responsibilities & Conduct</h4>
                  <p>
                    You agree that you will not use Mediastream for any illegal activities or to circumvent local copyright
                    laws. You acknowledge that Mediastream does not verify the licensing status of third-party media and you
                    bear all legal risks associated with your viewing habits and network activity.
                  </p>

                  <h4>3. Third-Party Links & Embeds</h4>
                  <p>
                    Mediastream acts solely as an indexing directory that connects to third-party streaming engines. We do not
                    exercise editorial control over, nor do we host, maintain, or endorse any external servers, embeds, or video files.
                  </p>

                  <h4>4. Limitation of Liability</h4>
                  <p>
                    In no event shall the creators, developers, or contributors of Mediastream be held liable for any damages,
                    legal penalties, losses, or claims arising out of or related to your use of this application.
                  </p>
                </div>
              )}

              {/* Privacy Policy */}
              {activeModal === 'privacy' && (
                <div className="sr-legal-section">
                  <div className="sr-legal-callout sr-legal-callout--info">
                    <Lock size={18} />
                    <div>
                      <strong>Privacy-First Architecture:</strong> Mediastream does not track your identity, require registration,
                      or store your viewing history on any remote server.
                    </div>
                  </div>

                  <h4>1. Zero Personal Data Collection</h4>
                  <p>
                    We do not collect names, email addresses, payment information, IP address logs, or personally identifiable
                    information. There are no user accounts, passwords, or cloud user profiles.
                  </p>

                  <h4>2. Local Browser Storage Only</h4>
                  <p>
                    Your preferences (such as Light/Dark Theme mode, saved Watchlist items, and Continue Watching history)
                    are stored exclusively inside your own browser's local storage (<code>localStorage</code>).
                  </p>
                </div>
              )}

              {/* Non-Hosting Disclaimer */}
              {activeModal === 'disclaimer' && (
                <div className="sr-legal-section">
                  <div className="sr-legal-callout sr-legal-callout--danger">
                    <ShieldAlert size={18} />
                    <div>
                      <strong>Non-Hosting Declaration:</strong> Mediastream does not operate any video storage, streaming media
                      servers, or torrent trackers.
                    </div>
                  </div>

                  <h4>1. Independent Web Scrapers & Providers</h4>
                  <p>
                    Mediastream functions as a search interface and client-side aggregator that queries publicly available online
                    embed APIs. None of the video streams originate from Mediastream's domain or servers.
                  </p>

                  <h4>2. TMDB Metadata Attribution</h4>
                  <p>
                    All film metadata, cast directories, crew biographies, and promotional posters are fetched from The Movie Database
                    (TMDB) via their public API. This product uses the TMDB API but is not endorsed or certified by TMDB.
                  </p>
                </div>
              )}

              {/* DMCA Policy */}
              {activeModal === 'dmca' && (
                <div className="sr-legal-section">
                  <div className="sr-legal-callout sr-legal-callout--info">
                    <FileText size={18} />
                    <div>
                      <strong>DMCA & Content Takedown Information:</strong> Because Mediastream does not host any media files,
                      takedown requests must be addressed to the respective file hosting platforms.
                    </div>
                  </div>

                  <h4>1. Copyright Infringement Claims</h4>
                  <p>
                    Mediastream respects intellectual property rights and complies with the Digital Millennium Copyright Act (DMCA).
                    However, because Mediastream does not host or store any multimedia files, videos, or streams on any server, we
                    have no ability to delete files directly from third-party hosts.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="sr-legal-modal-footer">
              <span className="sr-legal-modal-timestamp">
                Last reviewed: October 2026 • Mediastream Educational Project
              </span>
              <button
                type="button"
                className="sr-legal-modal-acknowledge-btn"
                onClick={() => setActiveModal(null)}
              >
                I Understand & Acknowledge
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
