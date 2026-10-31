import React, { useEffect } from 'react';
import {
  ArrowLeft,
  Scale,
  Lock,
  FileText,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  Trash2,
  ExternalLink,
  ChevronRight,
  Home,
  Database,
  EyeOff,
  Cookie,
  Server,
  Share2,
} from 'lucide-react';

export type LegalTabType = 'terms' | 'privacy' | 'dmca' | 'disclaimer';

interface LegalPageProps {
  activeTab: LegalTabType;
  onSelectTab: (tab: LegalTabType) => void;
  onBack: () => void;
  onNavigateHome: () => void;
  showToast?: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({
  activeTab,
  onSelectTab,
  onBack,
  onNavigateHome,
  showToast,
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // Smooth scroll the active tab pill into view on mobile devices
    const activeBtn = document.querySelector('.legal-tab-btn--active');
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeTab]);

  const handleClearLocalStorage = () => {
    try {
      localStorage.removeItem('Mediastream_watchlist');
      localStorage.removeItem('Mediastream_watch_history');
      showToast?.('Local browser storage (watchlist & history) cleared', 'info');
    } catch (_) { }
  };

  const getTabTitle = () => {
    switch (activeTab) {
      case 'terms':
        return 'Terms of Service & Acceptable Use';
      case 'privacy':
        return 'Privacy Policy & Data Transparency';
      case 'dmca':
        return 'DMCA Copyright Takedown Procedure';
      case 'disclaimer':
        return 'Educational Purpose & Non-Hosting Disclaimer';
    }
  };

  const getTabSubtitle = () => {
    switch (activeTab) {
      case 'terms':
        return 'Please review the conditions, user liability declarations, and rules governing the use of the Mediastream demonstration platform.';
      case 'privacy':
        return 'We believe in absolute privacy. Mediastream operates zero user tracking, zero remote database logs, and strictly client-side caching.';
      case 'dmca':
        return 'Information regarding intellectual property rights, external embed scraping, and copyright takedown notice guidelines.';
      case 'disclaimer':
        return 'Mediastream is a non-commercial educational open-source study exploring distributed web aggregators and modern React interfaces.';
    }
  };

  return (
    <div className="legal-fullpage-wrapper">
      {/* Top Breadcrumb & Return Bar */}
      <div className="legal-top-bar">
        <button type="button" className="legal-back-btn" onClick={onBack} title="Return to previous screen">
          <ArrowLeft size={16} />
          <span>Back to Browse</span>
        </button>

        <div className="legal-breadcrumbs">
          <button type="button" className="legal-crumb-link" onClick={onNavigateHome}>
            <Home size={14} /> <span>Home</span>
          </button>
          <ChevronRight size={14} className="legal-crumb-sep" />
          <span className="legal-crumb-active legal-crumb-active--desktop">Legal</span>
          <ChevronRight size={14} className="legal-crumb-sep legal-crumb-sep--desktop" />
          <span className="legal-crumb-tab">{getTabTitle().split('&')[0].trim()}</span>
        </div>
      </div>

      {/* Main Full-Page Hero Header */}
      <header className="legal-hero-header">

        <h1 className="legal-hero-title">{getTabTitle()}</h1>
        <p className="legal-hero-subtitle">{getTabSubtitle()}</p>
        <div className="legal-meta-row">
          <span className="legal-meta-tag">Effective: October 2026</span>
          <span className="legal-meta-sep">•</span>
          <span className="legal-meta-tag">Version 2.4</span>
          <span className="legal-meta-sep">•</span>
          <span className="legal-meta-tag">Mediastream Educational Project</span>
        </div>
      </header>

      {/* Document Tab Navigation Segmented Bar */}
      <nav className="legal-tabs-nav" aria-label="Legal documents navigation">
        <button
          type="button"
          className={`legal-tab-btn ${activeTab === 'terms' ? 'legal-tab-btn--active' : ''}`}
          onClick={() => onSelectTab('terms')}
        >
          <Scale size={17} />
          <span>Terms of Service</span>
        </button>

        <button
          type="button"
          className={`legal-tab-btn ${activeTab === 'privacy' ? 'legal-tab-btn--active' : ''}`}
          onClick={() => onSelectTab('privacy')}
        >
          <Lock size={17} />
          <span>Privacy Policy</span>
        </button>

        <button
          type="button"
          className={`legal-tab-btn ${activeTab === 'dmca' ? 'legal-tab-btn--active' : ''}`}
          onClick={() => onSelectTab('dmca')}
        >
          <FileText size={17} />
          <span>DMCA Notice</span>
        </button>

        <button
          type="button"
          className={`legal-tab-btn ${activeTab === 'disclaimer' ? 'legal-tab-btn--active' : ''}`}
          onClick={() => onSelectTab('disclaimer')}
        >
          <ShieldAlert size={17} />
          <span>Non-Hosting Disclaimer</span>
        </button>
      </nav>

      {/* Document Content Card */}
      <div className="legal-document-card">
        {/* ===================================================================== */}
        {/* 1. TERMS OF SERVICE */}
        {/* ===================================================================== */}
        {activeTab === 'terms' && (
          <article className="legal-article fade-enter">
            <div className="legal-callout legal-callout--warning">
              <AlertTriangle size={22} className="legal-callout-icon" />
              <div>
                <strong>Notice of User Liability & Self-Responsibility:</strong> By accessing or using
                Mediastream, you explicitly agree that this web application is exclusively an educational
                demonstration tool. You assume complete personal liability for your network activity and must
                verify full compliance with your municipal and national media consumption laws.
              </div>
            </div>

            <section className="legal-section-block">
              <h3>1. Acceptance of Terms</h3>
              <p>
                By visiting, viewing, or interacting with the Mediastream interface, you agree to be bound by
                these Terms of Service. If you do not agree with any portion of these terms, your sole remedy is
                to discontinue use of this site immediately.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>2. Educational Demonstration Scope</h3>
              <p>
                Mediastream is engineered strictly as a client-side proof-of-concept exploring modern web
                technologies, including:
              </p>
              <ul>
                <li>React single-page architecture with Vite and HMR.</li>
                <li>Dynamic multi-theme CSS variable engines (Dark Cyber / Light Slate).</li>
                <li>Client-side multi-host failover algorithms and streaming latency measurement.</li>
                <li>Consuming public REST APIs (such as TMDB for cinema metadata).</li>
              </ul>
              <p>
                Mediastream is not intended for commercial media distribution, paid subscriptions, or monetary gain.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>3. User Conduct & Legal Compliance</h3>
              <p>
                As a user, you agree that you will not:
              </p>
              <ul>
                <li>Use this tool to engage in unlawful copyright circumvention in your jurisdiction.</li>
                <li>Attempt to attack, overload, or launch Denial of Service (DoS) attacks against upstream providers.</li>
                <li>Decompile or exploit proprietary media assets without appropriate authorization from rights holders.</li>
              </ul>
              <p>
                Mediastream does not track users or restrict access by geographical region; compliance with local
                media regulations remains entirely the responsibility of the individual visitor.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>4. Third-Party Content & External Embeds</h3>
              <p>
                Mediastream does not host, upload, maintain, or control any multimedia files, videos, or HLS/M3U8
                streams. All video playback occurs inside sandboxed iframes pointing to third-party file indexers
                (e.g., VidSrc, MultiEmbed, 2Embed, VidFast). We do not endorse and cannot guarantee the uptime,
                safety, or legality of any external source.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>5. Disclaimer of Warranties & Limitation of Liability</h3>
              <p>
                THE APPLICATION IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
                BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND
                NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
                DAMAGES, OR OTHER LIABILITY ARISING OUT OF THE USE OF THIS SOFTWARE.
              </p>
            </section>
          </article>
        )}

        {/* ===================================================================== */}
        {/* 2. PRIVACY POLICY */}
        {/* ===================================================================== */}
        {activeTab === 'privacy' && (
          <article className="legal-article fade-enter">
            <div className="legal-callout legal-callout--info">
              <Lock size={22} className="legal-callout-icon" />
              <div>
                <strong>Zero-Telemetry, Privacy-First Architecture:</strong> Mediastream does not collect your
                identity, does not require user accounts or email registration, and does not maintain any remote
                database of your browsing or viewing history.
              </div>
            </div>

            {/* Quick Privacy Highlights Grid */}
            <div className="legal-highlights-grid">
              <div className="legal-highlight-card">
                <EyeOff size={22} color="#10b981" />
                <h4>No Accounts Required</h4>
                <p>No registration, passwords, email collection, or identity tracking whatsoever.</p>
              </div>

              <div className="legal-highlight-card">
                <Database size={22} color="#3b82f6" />
                <h4>Local Storage Only</h4>
                <p>Your Watchlist, theme choice, and playback progress live exclusively on your device.</p>
              </div>

              <div className="legal-highlight-card">
                <Cookie size={22} color="#f59e0b" />
                <h4>No Ad Tracking Cookies</h4>
                <p>Mediastream sets zero marketing, advertising, or cross-site fingerprinting cookies.</p>
              </div>
            </div>

            <section className="legal-section-block">
              <h3>1. Personal Data Collection: Absolute Zero</h3>
              <p>
                We do not collect names, phone numbers, email addresses, credit card data, home addresses, or
                social security numbers. There is no cloud user authentication system or centralized user profile
                database.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>2. Browser Local Storage (Client-Side Storage)</h3>
              <p>
                Mediastream utilizes standard browser <code>localStorage</code> purely to remember your user
                preferences across sessions on the same device:
              </p>
              <ul>
                <li><strong>Theme Preference:</strong> Remembers whether you selected Dark Cyber or Light Slate mode.</li>
                <li><strong>Saved Watchlist:</strong> Movies and TV shows you clicked the heart icon to save for later.</li>
                <li><strong>Playback Position:</strong> Resume timestamp, season, and episode number for continue watching.</li>
              </ul>
              <p>
                This information never leaves your device and is never synchronized to our servers. You can erase it
                at any time:
              </p>
              <button
                type="button"
                className="legal-action-btn"
                onClick={handleClearLocalStorage}
                title="Wipe local browser storage for Mediastream"
              >
                <Trash2 size={15} />
                <span>Clear All Local Storage Now</span>
              </button>
            </section>

            <section className="legal-section-block">
              <h3>3. Third-Party Embeds, Iframes & Sandboxing</h3>
              <p>
                When a video stream is requested, it is loaded inside an isolated HTML iframe served by external
                video host providers. These third-party websites may attempt to set their own cookies or track
                embed requests.
              </p>
              <p>
                Mediastream implements a client-side sandbox shield (<code>allow-scripts allow-same-origin</code>)
                to suppress unauthorized popups, scam redirects, and intrusive banner hijacks. We strongly encourage
                pairing your browser with an adblocker such as <strong>uBlock Origin Lite</strong> or <strong>Brave Shields</strong>.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>4. Server Logs & Analytics</h3>
              <p>
                Mediastream does not log visitor IP addresses, browser user-agents, or session durations. Any proxy
                requests routed through the backend proxy pass video segments ephemerally in memory without disk persistence.
              </p>
            </section>
          </article>
        )}

        {/* ===================================================================== */}
        {/* 3. DMCA COPYRIGHT NOTICE */}
        {/* ===================================================================== */}
        {activeTab === 'dmca' && (
          <article className="legal-article fade-enter">
            <div className="legal-callout legal-callout--cyan">
              <FileText size={22} className="legal-callout-icon" />
              <div>
                <strong>Digital Millennium Copyright Act (DMCA) Compliance:</strong> Mediastream respects
                intellectual property rights and operates strictly as a metadata search aggregator. We do not host,
                upload, store, or stream any copyrighted multimedia files on our servers.
              </div>
            </div>

            <section className="legal-section-block">
              <h3>1. How Mediastream Works (Non-Hosting Mechanism)</h3>
              <p>
                Mediastream does not possess, store, host, encode, or transmit any video files, media streams, MP4s,
                or MKVs. The application functions exclusively as a client-side search index and query aggregator
                that links to publicly accessible third-party embed providers across the World Wide Web.
              </p>
              <p>
                Because no multimedia content is hosted on Mediastream servers, we do not possess the technical
                ability to delete files from third-party hosting infrastructure.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>2. Direct Removal at Upstream Source</h3>
              <p>
                To permanently remove infringing material from the Internet, copyright owners should direct takedown
                notices to the actual webmasters of the specific file-storage platforms hosting the media. Once a file
                is deleted from the upstream hosting provider, it will immediately cease functioning inside
                Mediastream and any other web scraper.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>3. Index Delisting Procedure</h3>
              <p>
                If you are a copyright owner or authorized agent and wish to have a specific title link or metadata
                index entry removed from Mediastream's search index, please provide an official notification containing:
              </p>
              <ul>
                <li>A physical or electronic signature of the copyright holder or authorized representative.</li>
                <li>Clear identification of the copyrighted work claimed to have been infringed.</li>
                <li>The specific URL(s) on Mediastream where the index entry appears.</li>
                <li>Sufficient contact information (including your name, address, telephone number, and email).</li>
                <li>A statement that you have a good faith belief that the disputed use is not authorized by the copyright owner.</li>
                <li>A statement under penalty of perjury that the information in the notification is accurate.</li>
              </ul>
            </section>

            <section className="legal-section-block">
              <h3>4. Contact & Submission</h3>
              <p>
                Properly formatted DMCA delisting notices can be submitted via our development repository issue
                tracker. Valid requests will be processed promptly within 48 to 72 business hours.
              </p>
            </section>
          </article>
        )}

        {/* ===================================================================== */}
        {/* 4. NON-HOSTING DISCLAIMER */}
        {/* ===================================================================== */}
        {activeTab === 'disclaimer' && (
          <article className="legal-article fade-enter">
            <div className="legal-callout legal-callout--danger">
              <ShieldAlert size={22} className="legal-callout-icon" />
              <div>
                <strong>Non-Hosting Declaration:</strong> Mediastream does not store, host, or broadcast media files.
                All streams are sourced from third-party, publicly available embed endpoints.
              </div>
            </div>

            <section className="legal-section-block">
              <h3>1. Independent External Web Scrapers</h3>
              <p>
                Mediastream operates as a search directory and client-side aggregator that queries publicly available
                online embed APIs (including MultiEmbed, VidSrc, 2Embed, VidFast, and others). None of the video
                streams originate from Mediastream's domain or servers.
              </p>
            </section>

            <section className="legal-section-block">
              <h3>2. TMDB Metadata Attribution</h3>
              <p>
                All movie and TV show titles, overviews, ratings, release years, season counts, cast directories,
                crew dossiers, and promotional posters are queried in real time from The Movie Database (TMDB) via
                their public API.
              </p>
              <div className="legal-tmdb-callout">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 185.04 133.4"
                  className="legal-tmdb-logo"
                  aria-label="The Movie Database (TMDB) Official Logo"
                  role="img"
                >
                  <defs>
                    <linearGradient id="tmdb-primary-gradient" y1="66.7" x2="185.04" y2="66.7" gradientUnits="userSpaceOnUse">
                      <stop offset="0" stopColor="#90cea1" />
                      <stop offset="0.56" stopColor="#3cbec9" />
                      <stop offset="1" stopColor="#00b3e5" />
                    </linearGradient>
                  </defs>
                  <path
                    fill="url(#tmdb-primary-gradient)"
                    d="M51.06,66.7h0A17.67,17.67,0,0,1,68.73,49h-.1A17.67,17.67,0,0,1,86.3,66.7h0A17.67,17.67,0,0,1,68.63,84.37h.1A17.67,17.67,0,0,1,51.06,66.7Zm82.67-31.33h32.9A17.67,17.67,0,0,0,184.3,17.7h0A17.67,17.67,0,0,0,166.63,0h-32.9A17.67,17.67,0,0,0,116.06,17.7h0A17.67,17.67,0,0,0,133.73,35.37Zm-113,98h63.9A17.67,17.67,0,0,0,102.3,115.7h0A17.67,17.67,0,0,0,84.63,98H20.73A17.67,17.67,0,0,0,3.06,115.7h0A17.67,17.67,0,0,0,20.73,133.37Zm83.92-49h6.25L125.5,49h-8.35l-8.9,23.2h-.1L99.4,49H90.5Zm32.45,0h7.8V49h-7.8Zm22.2,0h24.95V77.2H167.1V70h15.35V62.8H167.1V56.2h16.25V49h-24ZM10.1,35.4h7.8V6.9H28V0H0V6.9H10.1ZM39,35.4h7.8V20.1H61.9V35.4h7.8V0H61.9V13.2H46.75V0H39Zm41.25,0h25V28.2H88V21h15.35V13.8H88V7.2h16.25V0h-24Zm-79,49H9V57.25h.1l9,27.15H24l9.3-27.15h.1V84.4h7.8V49H29.45l-8.2,23.1h-.1L13,49H1.2Zm112.09,49H126a24.59,24.59,0,0,0,7.56-1.15,19.52,19.52,0,0,0,6.35-3.37,16.37,16.37,0,0,0,4.37-5.5A16.91,16.91,0,0,0,146,115.8a18.5,18.5,0,0,0-1.68-8.25,15.1,15.1,0,0,0-4.52-5.53A18.55,18.55,0,0,0,133.07,99,33.54,33.54,0,0,0,125,98H113.29Zm7.81-28.2h4.6a17.43,17.43,0,0,1,4.67.62,11.68,11.68,0,0,1,3.88,1.88,9,9,0,0,1,2.62,3.18,9.87,9.87,0,0,1,1,4.52,11.92,11.92,0,0,1-1,5.08,8.69,8.69,0,0,1-2.67,3.34,10.87,10.87,0,0,1-4,1.83,21.57,21.57,0,0,1-5,.55H121.1Zm36.14,28.2h14.5a23.11,23.11,0,0,0,4.73-.5,13.38,13.38,0,0,0,4.27-1.65,9.42,9.42,0,0,0,3.1-3,8.52,8.52,0,0,0,1.2-4.68,9.16,9.16,0,0,0-.55-3.2,7.79,7.79,0,0,0-1.57-2.62,8.38,8.38,0,0,0-2.45-1.85,10,10,0,0,0-3.18-1v-.1a9.28,9.28,0,0,0,4.43-2.82,7.42,7.42,0,0,0,1.67-5,8.34,8.34,0,0,0-1.15-4.65,7.88,7.88,0,0,0-3-2.73,12.9,12.9,0,0,0-4.17-1.3,34.42,34.42,0,0,0-4.63-.32h-13.2Zm7.8-28.8h5.3a10.79,10.79,0,0,1,1.85.17,5.77,5.77,0,0,1,1.7.58,3.33,3.33,0,0,1,1.23,1.13,3.22,3.22,0,0,1,.47,1.82,3.63,3.63,0,0,1-.42,1.8,3.34,3.34,0,0,1-1.13,1.2,4.78,4.78,0,0,1-1.57.65,8.16,8.16,0,0,1-1.78.2H165Zm0,14.15h5.9a15.12,15.12,0,0,1,2.05.15,7.83,7.83,0,0,1,2,.55,4,4,0,0,1,1.58,1.17,3.13,3.13,0,0,1,.62,2,3.71,3.71,0,0,1-.47,1.95,4,4,0,0,1-1.23,1.3,4.78,4.78,0,0,1-1.67.7,8.91,8.91,0,0,1-1.83.2h-7Z"
                  />
                </svg>
                <p>
                  This product uses the TMDB API but is not endorsed, certified, or affiliated with The Movie Database (TMDB).
                </p>
              </div>
            </section>

            <section className="legal-section-block">
              <h3>3. Educational Research Scope</h3>
              <p>
                This codebase was created for computer science students, frontend developers, and web architects to
                study:
              </p>
              <ul>
                <li>Modern React 18 single-page application patterns with TypeScript.</li>
                <li>Dynamic CSS variables supporting full dark/light theme switching.</li>
                <li>Resilient fallback engines that gracefully handle network failure and server downtime.</li>
                <li>Iframe sandbox isolation techniques to protect users from aggressive advertising scripts.</li>
              </ul>
            </section>
          </article>
        )}

        {/* Bottom Document Switcher Footer Card */}
        <footer className="legal-doc-footer">
          <div className="legal-doc-footer-left">
            <span className="legal-doc-footer-note">Need another document?</span>
            <div className="legal-doc-footer-links">
              {activeTab !== 'terms' && (
                <button type="button" onClick={() => onSelectTab('terms')}>Terms of Service</button>
              )}
              {activeTab !== 'privacy' && (
                <button type="button" onClick={() => onSelectTab('privacy')}>Privacy Policy</button>
              )}
              {activeTab !== 'dmca' && (
                <button type="button" onClick={() => onSelectTab('dmca')}>DMCA Notice</button>
              )}
              {activeTab !== 'disclaimer' && (
                <button type="button" onClick={() => onSelectTab('disclaimer')}>Disclaimer</button>
              )}
            </div>
          </div>

          <button
            type="button"
            className="legal-doc-back-top-btn"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <span>Back to Top ↑</span>
          </button>
        </footer>
      </div>
    </div>
  );
};

