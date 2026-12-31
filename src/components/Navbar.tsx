import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Search, X, Heart, Menu } from 'lucide-react';
import { MobileSidebar } from './MobileSidebar';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  activeNav: 'home' | 'movies' | 'tv' | 'watchlist';
  onSelectNav: (nav: 'home' | 'movies' | 'tv' | 'watchlist') => void;
  onGoHome: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchClear: () => void;
  watchlistCount: number;
  mobileSearchOpen: boolean;
  setMobileSearchOpen: (open: boolean) => void;
  onOpenLegal?: (tab: 'terms' | 'privacy' | 'dmca' | 'disclaimer') => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  theme,
  onToggleTheme,
  activeNav,
  onSelectNav,
  onGoHome,
  searchQuery,
  onSearchChange,
  onSearchClear,
  watchlistCount,
  mobileSearchOpen,
  setMobileSearchOpen,
  onOpenLegal,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-focus mobile search input when expanded
  useEffect(() => {
    if (mobileSearchOpen && mobileInputRef.current) {
      mobileInputRef.current.focus();
    }
  }, [mobileSearchOpen]);

  const handleCloseMobileSearch = () => {
    setMobileSearchOpen(false);
    if (!searchQuery) {
      onSearchClear();
    }
  };

  return (
    <nav className={`cinematic-nav ${mobileSearchOpen ? 'mobile-search-active' : ''}`}>
      <div className="nav-container">
        {/* Left: Mobile Hamburger & Brand */}
        <div className="nav-left-cluster">
          <button
            type="button"
            className="nav-hamburger-btn"
            onClick={() => { setMobileSearchOpen(false); setSidebarOpen(true); }}
            title="Open Menu"
            aria-label="Open mobile navigation menu"
            aria-expanded={sidebarOpen}
          >
            <Menu size={20} />
            {watchlistCount > 0 && <span className="hamburger-badge-dot" />}
          </button>

          <button
            type="button"
            className="nav-brand"
            onClick={() => { setMobileSearchOpen(false); onGoHome(); }}
            title="Go to home"
            aria-label="Mediastream home"
          >
            <BrandLogo size={34} showText />
          </button>
        </div>

        {/* Center Nav Links (Desktop / Tablet) */}
        <div className="nav-links">
          <button
            type="button"
            className={`nav-link-btn ${activeNav === 'home' && !searchQuery ? 'active' : ''}`}
            aria-current={activeNav === 'home' && !searchQuery ? 'page' : undefined}
            onClick={() => { onSearchClear(); onSelectNav('home'); }}
          >
            Home
          </button>
          <button
            type="button"
            className={`nav-link-btn ${activeNav === 'movies' && !searchQuery ? 'active' : ''}`}
            aria-current={activeNav === 'movies' && !searchQuery ? 'page' : undefined}
            onClick={() => { onSearchClear(); onSelectNav('movies'); }}
          >
            Movies
          </button>
          <button
            type="button"
            className={`nav-link-btn ${activeNav === 'tv' && !searchQuery ? 'active' : ''}`}
            aria-current={activeNav === 'tv' && !searchQuery ? 'page' : undefined}
            onClick={() => { onSearchClear(); onSelectNav('tv'); }}
          >
            TV Shows
          </button>
          <button
            type="button"
            className={`nav-link-btn ${activeNav === 'watchlist' && !searchQuery ? 'active' : ''}`}
            aria-current={activeNav === 'watchlist' && !searchQuery ? 'page' : undefined}
            onClick={() => { onSearchClear(); onSelectNav('watchlist'); }}
          >
            <Heart size={14} fill={activeNav === 'watchlist' ? 'currentColor' : 'none'} />
            <span>Watchlist</span>
            {watchlistCount > 0 && <span className="nav-count-pill">{watchlistCount}</span>}
          </button>
        </div>

        {/* Right Actions: Search & Theme & Admin */}
        <div className="nav-right-actions">
          {/* Desktop Search Bar */}
          <div className="nav-search-wrap desktop-search-only">
            <Search size={16} className="nav-search-icon" />
            <input
              type="text"
              className="nav-search-input"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search movies, shows..."
              aria-label="Search movies and TV shows"
              spellCheck={false}
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                className="nav-search-clear"
                onClick={onSearchClear}
                title="Clear search"
                aria-label="Clear search text"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Mobile Search Trigger Icon Button */}
          <button
            type="button"
            className={`nav-mobile-search-btn ${mobileSearchOpen ? 'active' : ''}`}
            onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
            title="Search movies & shows"
            aria-label="Toggle search input"
            aria-expanded={mobileSearchOpen}
            aria-controls={mobileSearchOpen ? 'mobile-nav-search' : undefined}
          >
            {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
          </button>

          {/* Theme Toggle Button */}
          <button
            type="button"
            className="nav-theme-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            aria-label="Toggle theme mode"
          >
            {theme === 'dark' ? <Sun size={18} color="#fbbf24" /> : <Moon size={18} color="#0f172a" />}
          </button>
        </div>
      </div>

      {/* Mobile Full-Width Search Drawer */}
      {mobileSearchOpen && (
        <div className="mobile-search-overlay fade-enter" id="mobile-nav-search">
          <form role="search" className="mobile-search-box" onSubmit={event => { event.preventDefault(); handleCloseMobileSearch(); }}>
            <Search size={18} className="mobile-search-icon" />
            <input
              ref={mobileInputRef}
              type="search"
              enterKeyHint="search"
              className="mobile-search-input"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Movies, shows, actors"
              aria-label="Search movies, TV shows, and actors"
              spellCheck={false}
              onKeyDown={event => { if (event.key === 'Escape') handleCloseMobileSearch(); }}
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                className="mobile-search-action-btn"
                onClick={onSearchClear}
                aria-label="Clear query"
              >
                <X size={16} />
              </button>
            )}
            <button
              type="submit"
              className="mobile-search-action-btn close-btn"
              aria-label="Close search bar"
            >
              <span>Done</span>
            </button>
          </form>
        </div>
      )}

      {/* Mobile Sidebar Drawer */}
      <MobileSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeNav={activeNav}
        onSelectNav={(nav) => {
          onSearchClear();
          onSelectNav(nav);
        }}
        watchlistCount={watchlistCount}
        onGoHome={onGoHome}
        onOpenLegal={onOpenLegal}
      />
    </nav>
  );
};
