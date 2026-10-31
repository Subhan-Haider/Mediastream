export type MediaType = 'movie' | 'tv';

export interface MediaItem {
  id: string;
  imdbId?: string | null;
  title: string;
  mediaType: MediaType;
  year: string;
  releaseDate?: string;
  poster: string | null;
  backdrop?: string | null;
  overview: string;
  rating: string | null;
}

export interface SeasonData {
  seasonNumber: number;
  episodeCount: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profilePath: string | null;
}

export interface TitleDetails {
  id: string;
  imdbId?: string | null;
  title: string;
  type: MediaType;
  tagline?: string;
  overview?: string;
  poster?: string | null;
  backdrop?: string | null;
  rating?: string | null;
  voteCount?: number;
  releaseDate?: string;
  year?: string;
  runtimeFormatted?: string;
  contentRating?: string;
  genres?: string[];
  directors?: string[];
  writers?: string[];
  studios?: string[];
  keywords?: string[];
  cast?: CastMember[];
  crew?: CrewMember[];
  similar?: MediaItem[];
  status?: string;
  originalLanguage?: string;
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  seasons?: SeasonData[];
  runtime?: number;
  trailerKey?: string | null;
  trailerEmbedUrl?: string | null;
  trailerUrl?: string | null;
}

export interface ServerProvider {
  name: string;
  key: string;
  badge?: string;
}

export interface WatchlistItem {
  id: string;
  title: string;
  mediaType: MediaType;
  poster: string | null;
  rating?: string;
  year?: string;
  overview?: string;
  addedAt: number;
}

export interface ContinueWatchingItem {
  id: string;
  title: string;
  mediaType: MediaType;
  season: number;
  episode: number;
  poster: string | null;
  timestamp: number;
  progress?: number;
  currentTime?: number;
  duration?: number;
}

export type FilterType = 'all' | 'movie' | 'tv' | 'watchlist';

export interface ActivePlayback {
  id: string;
  title: string;
  type: MediaType;
  season: number;
  episode: number;
  poster: string | null;
  serverKey: string;
  seasonsData?: SeasonData[];
}
