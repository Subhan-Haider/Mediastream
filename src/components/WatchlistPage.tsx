import React, { useState } from 'react';
import { ArrowUpRight, Bookmark, Film, Tv } from 'lucide-react';
import type { MediaItem, MediaType } from '../types';
import { MediaCard } from './MediaCard';
import './watchlist.css';

interface WatchlistPageProps {
  items: MediaItem[];
  onBrowse: () => void;
  onSelect: (item: MediaItem) => void;
  onRemove: (item: MediaItem) => void;
}

const filters = [
  { value: 'all', label: 'All titles', Icon: null },
  { value: 'movie', label: 'Movies', Icon: Film },
  { value: 'tv', label: 'TV shows', Icon: Tv },
] as const;

export function WatchlistPage({ items, onBrowse, onSelect, onRemove }: WatchlistPageProps) {
  const [filter, setFilter] = useState<MediaType | 'all'>('all');
  const [sortByTitle, setSortByTitle] = useState(false);
  const movieCount = items.filter(item => item.mediaType === 'movie').length;
  const counts = { all: items.length, movie: movieCount, tv: items.length - movieCount };
  const visibleItems = items.filter(item => filter === 'all' || item.mediaType === filter);
  if (sortByTitle) visibleItems.sort((first, second) => first.title.localeCompare(second.title));

  return (
    <section className="watchlist-page" aria-labelledby="watchlist-title">
      <header className="watchlist-heading">
        <div className="watchlist-heading-content">
          <span className="watchlist-heading-icon"><Bookmark size={26} aria-hidden="true" /></span>
          <div>
            <h1 id="watchlist-title">My Watchlist</h1>
            <p>{items.length} {items.length === 1 ? 'title' : 'titles'} saved</p>
          </div>
        </div>
        {items.length > 0 && <button type="button" className="watchlist-browse" onClick={onBrowse}>
          Browse titles <ArrowUpRight size={16} aria-hidden="true" />
        </button>}
      </header>

      {items.length === 0 ? (
        <div className="watchlist-empty">
          <h2>Your watchlist is empty</h2>
          <p>Tap the heart on a movie or TV show to save it here.</p>
          <button type="button" className="watchlist-browse" onClick={onBrowse}>Browse titles <ArrowUpRight size={16} aria-hidden="true" /></button>
        </div>
      ) : (
        <>
          <div className="watchlist-toolbar">
            <div className="watchlist-filters" role="group" aria-label="Filter saved titles">
              {filters.map(({ value, label, Icon }) => (
                <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                  {Icon && <Icon size={15} aria-hidden="true" />}
                  {label} <span>{counts[value]}</span>
                </button>
              ))}
            </div>
            <label className="watchlist-sort">
              <span>Sort by</span>
              <select value={sortByTitle ? 'title' : 'saved'} onChange={event => setSortByTitle(event.target.value === 'title')}>
                <option value="saved">Recently saved</option>
                <option value="title">Title A–Z</option>
              </select>
            </label>
          </div>

          {visibleItems.length > 0 ? (
            <div className="watchlist-poster-grid">
              {visibleItems.map(item => (
                <MediaCard
                  key={`${item.mediaType}-${item.id}`}
                  item={item}
                  isFavorite
                  onToggleFavorite={onRemove}
                  onPlay={onSelect}
                  imageSizes="(max-width: 430px) 46vw, (max-width: 635px) 30vw, 200px"
                />
              ))}
            </div>
          ) : (
            <div className="watchlist-empty">
              <h2>No saved {filter === 'movie' ? 'movies' : 'TV shows'}</h2>
              <button type="button" className="watchlist-browse" onClick={() => setFilter('all')}>Show all titles</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
