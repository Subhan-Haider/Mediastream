import React from 'react';
import { Search, X, Sparkles, Film, Tv, Heart } from 'lucide-react';
import { FilterType } from '../types';
import { POPULAR_SUGGESTIONS } from '../constants';

interface HeroSearchProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  onClearSearch: () => void;
  activeFilter: FilterType;
  onFilterChange: (f: FilterType) => void;
  watchlistCount: number;
}

export const HeroSearch: React.FC<HeroSearchProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onClearSearch,
  activeFilter,
  onFilterChange,
  watchlistCount,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSearchSubmit();
    }
  };

  return (
    <div className="hero-card">
      <div className="hero-top-badge">
        <Sparkles size={14} />
        <span>Find your next favorite</span>
      </div>

      <h2 className="hero-title">
        Find movies and shows <span className="gradient-text">you’ll love</span>
      </h2>
      <p className="hero-desc">
        Search by title, explore what’s popular, and save picks to your watchlist.
      </p>

      {/* Search Input Bar */}
      <div className="search-input-wrap">
        <div className="search-icon-left">
          <Search size={20} />
        </div>
        <input
          type="text"
          className="search-input"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search any title (e.g. Stranger Things, Interstellar, Breaking Bad, Wednesday, Moana 2)..."
          aria-label="Search movies and TV shows by title"
          spellCheck={false}
          autoComplete="off"
        />
        {searchQuery.length > 0 && (
          <button
            type="button"
            className="search-btn-clear"
            onClick={onClearSearch}
            title="Clear search query"
            aria-label="Clear search query"
          >
            <X size={18} />
          </button>
        )}
        <button
          type="button"
          className="search-btn-submit"
          onClick={onSearchSubmit}
          aria-label="Search titles"
        >
          <Search size={16} strokeWidth={2.5} />
          <span>Search</span>
        </button>
      </div>

      {/* Popular Suggestions */}
      <div className="popular-pills-row">
        <span className="popular-label">Trending:</span>
        {POPULAR_SUGGESTIONS.map((title) => (
          <button
            key={title}
            type="button"
            className="popular-pill"
            onClick={() => {
              onSearchChange(title);
            }}
          >
            {title}
          </button>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="filter-tabs-bar" style={{ marginTop: '28px', marginBottom: '0' }}>
        <div className="filter-chips-group">
          <button
            type="button"
            className={`filter-chip-btn ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => onFilterChange('all')}
          >
            <span>All Titles</span>
          </button>
          <button
            type="button"
            className={`filter-chip-btn ${activeFilter === 'movie' ? 'active' : ''}`}
            onClick={() => onFilterChange('movie')}
          >
            <Film size={15} />
            <span>Movies</span>
          </button>
          <button
            type="button"
            className={`filter-chip-btn ${activeFilter === 'tv' ? 'active' : ''}`}
            onClick={() => onFilterChange('tv')}
          >
            <Tv size={15} />
            <span>TV Series</span>
          </button>
          <button
            type="button"
            className={`filter-chip-btn ${activeFilter === 'watchlist' ? 'active' : ''}`}
            onClick={() => onFilterChange('watchlist')}
          >
            <Heart size={15} />
            <span>Watchlist</span>
            {watchlistCount > 0 && (
              <span className="watchlist-badge-count">{watchlistCount}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
