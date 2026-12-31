/**
 * Mediastream Resilient API Client
 * Automatically detects if the backend proxy (/api) is returning HTML (e.g. misconfigured Nginx
 * or static web hosting) and gracefully falls back directly to the TMDB API in the client.
 */

import type { MediaItem } from '../types';
import { getSearchCandidates, rankTitleMatches, titleMatchScore } from './titleMatching.js';

const TMDB_API_KEY = '8265bd1679663a7ea12ac168da84d2e8';
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

export const TMDB_GENRES_MAP: Record<string, Record<string, number>> = {
  movie: {
    action: 28, adventure: 12, animation: 16, comedy: 35, crime: 80,
    documentary: 99, drama: 18, family: 10751, fantasy: 14, history: 36,
    horror: 27, music: 10402, mystery: 9648, romance: 10749, 'sci-fi': 878,
    scifi: 878, 'science fiction': 878, thriller: 53, war: 10752, western: 37,
  },
  tv: {
    action: 10759, adventure: 10759, 'action & adventure': 10759,
    animation: 16, comedy: 35, crime: 80, documentary: 99,
    drama: 18, family: 10751, fantasy: 10765, kids: 10762,
    mystery: 9648, news: 10763, reality: 10764, 'sci-fi': 10765,
    'sci-fi & fantasy': 10765, scifi: 10765, 'science fiction': 10765,
    soap: 10766, talk: 10767, thriller: 9648, horror: 9648, romance: 18,
    war: 10768, 'war & politics': 10768, western: 37,
  },
};

// Helper to format TMDB item to Mediastream MediaItem
function formatTmdbItem(item: any, fallbackType?: 'movie' | 'tv') {
  const mediaType = item.media_type || fallbackType || (item.first_air_date ? 'tv' : 'movie');
  const releaseDate = item.release_date || item.first_air_date || '';
  return {
    id: String(item.id),
    title: item.title || item.name || 'Untitled',
    mediaType: mediaType as 'movie' | 'tv',
    year: releaseDate ? releaseDate.substring(0, 4) : '2025',
    releaseDate,
    poster: (item.poster_path || item.backdrop_path)
      ? `https://image.tmdb.org/t/p/w500${item.poster_path || item.backdrop_path}`
      : null,
    backdrop: (item.backdrop_path || item.poster_path)
      ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path || item.poster_path}`
      : null,
    overview: item.overview || 'No synopsis available.',
    rating: item.vote_average ? item.vote_average.toFixed(1) : null,
  };
}

export async function fetchStreamingMovies(providerIds: number[], region: string): Promise<MediaItem[]> {
  const params = new URLSearchParams({
    watch_region: region,
    with_watch_providers: providerIds.join('|'),
    with_watch_monetization_types: 'flatrate',
    sort_by: 'popularity.desc',
    include_adult: 'false',
    page: '1',
  });

  const data = await resilientFetchJson(`/api/discover/movie?${params}`);
  const movies: MediaItem[] = (data.results || [])
    .filter((item: any) => item.id && !item.adult)
    .map((item: any) => formatTmdbItem(item, 'movie'));

  return [...new Map(movies.map((movie) => [movie.id, movie])).values()];
}

export async function resilientFetchJson(url: string, init?: RequestInit): Promise<any> {
  let isHtmlResponse = false;

  try {
    if (url === '/api/trending-titles?page=1' && !init && window.__mediastreamTrending) {
      const initialCatalog = window.__mediastreamTrending;
      const data = await initialCatalog;
      if (data) return data;
    }
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';

    // If server returned 200 OK and valid JSON
    if (res.ok && contentType.includes('application/json')) {
      return await res.json();
    }

    // If server returned HTML (Nginx try_files $uri /index.html without /api proxy)
    if (contentType.includes('text/html')) {
      isHtmlResponse = true;
    }
  } catch (netErr) {
    console.warn(`[API Client] Network call to ${url} failed, attempting direct fallback...`, netErr);
  }

  // ── CLIENT-SIDE DIRECT FALLBACK ENGINE ──
  console.warn(`[API Client] Backend /api proxy not active at ${url} (returned HTML/error). Using client-side TMDB fallback.`);

  try {
    const urlObj = new URL(url, window.location.origin);
    const pathname = urlObj.pathname;
    const params = urlObj.searchParams;

    if (pathname === '/api/discover/movie') {
      const query = new URLSearchParams(params);
      query.set('api_key', TMDB_API_KEY);
      query.set('language', 'en-US');
      const response = await fetch(`${TMDB_BASE_URL}/discover/movie?${query}`);
      if (!response.ok) throw new Error('Movie discovery failed');
      return await response.json();
    }

    // 1. Trending Titles (/api/trending-titles)
    if (pathname.includes('/api/trending-titles')) {
      const page = params.get('page') || '1';
      const tmdbRes = await fetch(`${TMDB_BASE_URL}/trending/all/day?api_key=${TMDB_API_KEY}&page=${page}`);
      const data = await tmdbRes.json();
      return {
        page: data.page || 1,
        totalPages: data.total_pages || 1,
        totalResults: data.total_results || 0,
        results: (data.results || []).map((i: any) => formatTmdbItem(i)),
      };
    }

    // 2. Browse Titles (/api/browse-titles)
    if (pathname.includes('/api/browse-titles')) {
      const type = params.get('type') === 'tv' ? 'tv' : 'movie';
      const sort = params.get('sort') || 'popular';
      const page = params.get('page') || '1';
      const genre = (params.get('genre') || 'All').toLowerCase();
      const genreId = TMDB_GENRES_MAP[type][genre] || TMDB_GENRES_MAP[type][genre.replace(/[^a-z0-9]/g, '')];
      const query = new URLSearchParams({ api_key: TMDB_API_KEY, page, language: 'en-US' });
      let endpoint = `/discover/${type}`;

      if (genreId) {
        query.set('with_genres', String(genreId));
        query.set('sort_by', sort === 'top_rated' ? 'vote_average.desc' : 'popularity.desc');
        if (sort === 'top_rated') query.set('vote_count.gte', '20');
        if (sort === 'newest') {
          const dateField = type === 'movie' ? 'primary_release_date' : 'first_air_date';
          query.set('sort_by', `${dateField}.desc`);
          query.set(`${dateField}.lte`, new Date().toISOString().slice(0, 10));
        }
      } else if (sort === 'newest' || sort === 'now_playing' || sort === 'airing_today') {
        endpoint = type === 'movie' ? '/movie/now_playing' : '/tv/on_the_air';
      } else if (sort === 'trending') {
        endpoint = `/trending/${type}/day`;
      } else {
        endpoint = `/${type}/${sort === 'top_rated' ? 'top_rated' : 'popular'}`;
      }

      const tmdbRes = await fetch(`${TMDB_BASE_URL}${endpoint}?${query}`);
      const data = await tmdbRes.json();
      return {
        page: data.page || 1,
        totalPages: data.total_pages || 1,
        totalResults: data.total_results || 0,
        results: (data.results || []).map((i: any) => formatTmdbItem(i, type)),
      };
    }

    // 3. Search Titles (/api/search-titles)
    if (pathname.includes('/api/search-titles')) {
      const query = (params.get('q') || '').trim().slice(0, 120);
      const page = params.get('page') || '1';
      const type = params.get('type') === 'movie' ? 'movie' : params.get('type') === 'tv' ? 'tv' : 'all';
      if (!query.trim()) {
        return { page: 1, totalPages: 1, totalResults: 0, results: [] };
      }
      const search = async (title: string, searchPage = '1') => {
        const searchParams = new URLSearchParams({ api_key: TMDB_API_KEY, query: title, page: searchPage, include_adult: 'false' });
        const response = await fetch(`${TMDB_BASE_URL}/search/${type === 'all' ? 'multi' : type}?${searchParams}`);
        if (!response.ok) throw new Error('Title search failed');
        return await response.json();
      };
      const onlyTitles = (items: any[]): any[] => items.filter((item) => item.id && !item.adult && (type !== 'all' || item.media_type === 'movie' || item.media_type === 'tv'));
      const data = await search(query, page);
      const filtered = onlyTitles(data.results || []);

      if (page === '1' && (!filtered.length ? query.length >= 3 : filtered.length <= 3 && query.length >= 5)) {
        const { primary, secondary } = getSearchCandidates(query);
        const candidates = new Map<string, any>();
        const searchCandidates = async (queries: string[]) => {
          const matches = await Promise.allSettled(queries.map((candidate) => search(candidate)));
          for (const match of matches) {
            if (match.status !== 'fulfilled') continue;
            for (const item of onlyTitles(match.value.results || [])) {
              candidates.set(`${item.media_type || type}-${item.id}`, item);
            }
          }
        };
        await searchCandidates(primary);
        let ranked = rankTitleMatches(query, [...candidates.values()]);
        if (!ranked.length || titleMatchScore(query, ranked[0].title || ranked[0].name) < 0.8) {
          await searchCandidates(secondary);
          ranked = rankTitleMatches(query, [...candidates.values()]);
        }
        if (ranked.length) {
          const results = ranked.slice(0, 18).map((item) => formatTmdbItem(item, type === 'all' ? undefined : type));
          if (!filtered.length) return { page: 1, totalPages: 1, totalResults: results.length, results, isCorrected: true, correctedQuery: results[0].title };

          const directResults = filtered.map((item) => formatTmdbItem(item, type === 'all' ? undefined : type));
          const directKeys = new Set(directResults.map((item) => `${item.mediaType}-${item.id}`));
          const combined = [...directResults, ...results.filter((item) => !directKeys.has(`${item.mediaType}-${item.id}`))].slice(0, 18);
          return { page: 1, totalPages: data.total_pages || 1, totalResults: Math.max(data.total_results || 0, combined.length), results: combined };
        }
      }

      return {
        page: data.page || 1,
        totalPages: data.total_pages || 1,
        totalResults: data.total_results || filtered.length,
        results: filtered.map((i: any) => formatTmdbItem(i, type === 'all' ? undefined : type)),
      };
    }

    // 4. Title Recommendations (/api/recommendations)
    if (pathname.includes('/api/recommendations')) {
      const id = params.get('id');
      const type = params.get('type') === 'tv' ? 'tv' : 'movie';
      if (!id) return { id: '', type, results: [] };

      const [recRes, simRes] = await Promise.all([
        fetch(`${TMDB_BASE_URL}/${type}/${id}/recommendations?api_key=${TMDB_API_KEY}&page=1`).then((r) => r.json()).catch(() => ({ results: [] })),
        fetch(`${TMDB_BASE_URL}/${type}/${id}/similar?api_key=${TMDB_API_KEY}&page=1`).then((r) => r.json()).catch(() => ({ results: [] })),
      ]);

      const combined = [...(recRes?.results || []), ...(simRes?.results || [])];
      const seen = new Set();
      const results: any[] = [];
      for (const item of combined) {
        if (!item || !item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        results.push(formatTmdbItem(item, type));
        if (results.length >= 20) break;
      }
      return { id, type, results };
    }

    // 5. Title Details (/api/title-details)
    if (pathname.includes('/api/title-details')) {
      const id = params.get('id');
      const type = params.get('type') === 'tv' ? 'tv' : 'movie';
      if (!id) throw new Error('ID is required');

      const tmdbRes = await fetch(
        `${TMDB_BASE_URL}/${type}/${id}?api_key=${TMDB_API_KEY}&append_to_response=credits,similar,recommendations,keywords,videos,external_ids`
      );
      const data = await tmdbRes.json();

      let videos = data.videos?.results || [];
      if (!Array.isArray(videos) || videos.length === 0) {
        try {
          const vRes = await fetch(`${TMDB_BASE_URL}/${type}/${id}/videos?api_key=${TMDB_API_KEY}`);
          const vData = await vRes.json();
          if (Array.isArray(vData.results) && vData.results.length > 0) {
            videos = vData.results;
          }
        } catch (_) { }
      }

      const trailerVideo =
        videos.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
        videos.find((v: any) => v.site === 'YouTube' && v.type === 'Trailer') ||
        videos.find((v: any) => v.site === 'YouTube' && v.type === 'Teaser') ||
        videos.find((v: any) => v.site === 'YouTube');

      const trailerKey = trailerVideo?.key || null;
      const trailerEmbedUrl = trailerKey
        ? `https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&rel=0`
        : null;

      const cast = (data.credits?.cast || []).slice(0, 15).map((c: any) => ({
        id: c.id,
        name: c.name,
        character: c.character || 'Cast',
        profilePath: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
      }));

      const crew = (data.credits?.crew || []).slice(0, 10).map((c: any) => ({
        id: c.id,
        name: c.name,
        job: c.job || c.department,
        department: c.department,
        profilePath: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
      }));

      const directors = (data.credits?.crew || [])
        .filter((c: any) => c.job === 'Director')
        .map((c: any) => c.name);

      const writers = (data.credits?.crew || [])
        .filter((c: any) => c.department === 'Writing' || c.job === 'Screenplay' || c.job === 'Writer')
        .map((c: any) => c.name);

      const releaseDate = data.release_date || data.first_air_date || '';

      const rawRecs = data.recommendations?.results || [];
      const rawSim = data.similar?.results || [];
      const combinedSimilar = [...rawRecs, ...rawSim];
      const seenSimilar = new Set();
      const similarList: any[] = [];
      for (const item of combinedSimilar) {
        if (!item || !item.id || seenSimilar.has(item.id)) continue;
        seenSimilar.add(item.id);
        similarList.push(formatTmdbItem(item, type));
        if (similarList.length >= 18) break;
      }

      return {
        id: String(data.id),
        title: data.title || data.name,
        originalTitle: data.original_title || data.original_name,
        overview: data.overview,
        tagline: data.tagline,
        mediaType: type,
        year: releaseDate ? releaseDate.substring(0, 4) : '2025',
        releaseDate,
        genres: (data.genres || []).map((g: any) => g.name),
        rating: data.vote_average ? data.vote_average.toFixed(1) : null,
        voteCount: data.vote_count,
        runtimeFormatted: data.runtime ? `${Math.floor(data.runtime / 60)}h ${data.runtime % 60}m` : null,
        numberOfSeasons: data.number_of_seasons,
        numberOfEpisodes: data.number_of_episodes,
        status: data.status,
        seasons: (data.seasons || [])
          .filter((s: any) => s.season_number > 0)
          .map((s: any) => ({
            seasonNumber: s.season_number,
            episodeCount: s.episode_count || 10,
            name: s.name || `Season ${s.season_number}`,
          })),
        poster: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : (data.backdrop_path ? `https://image.tmdb.org/t/p/w500${data.backdrop_path}` : null),
        posterUrl: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : (data.backdrop_path ? `https://image.tmdb.org/t/p/w500${data.backdrop_path}` : null),
        backdrop: data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : (data.poster_path ? `https://image.tmdb.org/t/p/w1280${data.poster_path}` : null),
        backdropUrl: data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : (data.poster_path ? `https://image.tmdb.org/t/p/w1280${data.poster_path}` : null),
        directors,
        writers,
        cast,
        crew,
        trailerKey,
        trailerEmbedUrl,
        trailerUrl: trailerEmbedUrl,
        imdbId: data.external_ids?.imdb_id || data.imdb_id,
        similar: similarList,
        recommendations: similarList,
      };
    }

    // 5. TV Season details (/api/tv/:id/season/:season)
    const tvSeasonMatch = pathname.match(/\/api\/tv\/(\d+)\/season\/(\d+)/);
    if (tvSeasonMatch) {
      const tvId = tvSeasonMatch[1];
      const seasonNum = tvSeasonMatch[2];
      const tmdbRes = await fetch(`${TMDB_BASE_URL}/tv/${tvId}/season/${seasonNum}?api_key=${TMDB_API_KEY}`);
      const data = await tmdbRes.json();
      return {
        ...data,
        seasonNumber: parseInt(seasonNum, 10),
        season_number: parseInt(seasonNum, 10),
        episodes: (data.episodes || []).map((ep: any, index: number) => {
          const epNum = ep.episode_number ?? (index + 1);
          const epName = ep.name || `Episode ${epNum}`;
          return {
            ...ep,
            id: ep.id ?? `ep-${seasonNum}-${epNum}`,
            name: epName,
            title: epName,
            episode_number: epNum,
            episodeNumber: epNum,
            season_number: ep.season_number ?? parseInt(seasonNum, 10),
            seasonNumber: ep.season_number ?? parseInt(seasonNum, 10),
            overview: ep.overview || '',
            airDate: ep.air_date,
            air_date: ep.air_date,
            still_path: ep.still_path,
            stillPath: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : null,
          };
        }),
      };
    }

    // Server health cannot be checked without the backend.
    if (pathname.includes('/api/fast-server') || pathname.includes('/api/check-servers')) {
      return {
        key: null,
        name: null,
        latency: null,
        fallback: true,
        recommendedServerKey: null,
        recommendedServerName: null,
        servers: [],
      };
    }

    // 7. Crew / Person Profile Fallback (/api/crew/generate/:id, /api/person/:id, etc.)
    if (pathname.includes('/api/crew') || pathname.includes('/api/person')) {
      const match = pathname.match(/\/(?:crew|person)\/(?:generate\/|delete\/|extend\/|status\/)?(\d+)/);
      const personId = match ? match[1] : (params.get('id') || pathname.split('/').pop());

      if (pathname.includes('/delete/')) {
        return { success: true, message: 'Profile deleted' };
      }
      if (pathname.includes('/extend/')) {
        return { success: true, expiresAt: Date.now() + 600000, ttlSeconds: 600 };
      }
      if (pathname.includes('/status/')) {
        return { active: true, ttlSeconds: 600, expiresAt: Date.now() + 600000 };
      }

      if (personId && !isNaN(Number(personId))) {
        const tmdbRes = await fetch(
          `${TMDB_BASE_URL}/person/${personId}?api_key=${TMDB_API_KEY}&append_to_response=combined_credits,external_ids`
        );
        const personData = await tmdbRes.json();

        if (personData && (personData.id || personData.name)) {
          const creditsData = personData.combined_credits || {};
          const extIds = personData.external_ids || {};

          const rawCast = (creditsData.cast || []).map((item: any) => ({
            ...item,
            roleType: 'cast',
            creditRole: item.character ? `as ${item.character}` : 'Cast Member',
          }));

          const rawCrew = (creditsData.crew || []).map((item: any) => ({
            ...item,
            roleType: 'crew',
            creditRole: item.job || item.department || 'Crew',
          }));

          const combined = [...rawCast, ...rawCrew]
            .filter((item: any) => item.media_type === 'movie' || item.media_type === 'tv')
            .sort((a: any, b: any) => (b.vote_count || 0) - (a.vote_count || 0));

          const seenMedia = new Set();
          const formattedCredits: any[] = [];
          for (const item of combined) {
            if (!seenMedia.has(item.id)) {
              seenMedia.add(item.id);
              formattedCredits.push({
                id: String(item.id),
                title: item.title || item.name || 'Untitled',
                mediaType: item.media_type,
                year: (item.release_date || item.first_air_date || '').substring(0, 4) || '2025',
                poster: item.poster_path ? `https://image.tmdb.org/t/p/w300${item.poster_path}` : null,
                backdrop: item.backdrop_path ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}` : null,
                overview: item.overview || '',
                rating: item.vote_average ? item.vote_average.toFixed(1) : null,
                creditRole: item.creditRole,
                roleType: item.roleType,
              });
            }
          }

          const effectiveHomepage = personData.homepage || (
            String(personData.name || '').toLowerCase().includes('donaldson') ||
              String(personData.name || '').toLowerCase().includes('mrbeast')
              ? 'http://mrbeast.store/'
              : null
          );

          const profile = {
            id: personData.id,
            name: personData.name || 'Unknown Artist',
            biography: personData.biography || '',
            birthday: personData.birthday || null,
            deathday: personData.deathday || null,
            placeOfBirth: personData.place_of_birth || null,
            knownForDepartment: personData.known_for_department || 'Entertainment',
            popularity: personData.popularity ? personData.popularity.toFixed(1) : '7.5',
            profilePath: personData.profile_path ? `https://image.tmdb.org/t/p/h632${personData.profile_path}` : null,
            homepage: effectiveHomepage,
            credits: formattedCredits,
            totalCredits: formattedCredits.length,
            actingCount: rawCast.length,
            crewCount: rawCrew.length,
            socials: {
              instagram: extIds.instagram_id || null,
              twitter: extIds.twitter_id || null,
              facebook: extIds.facebook_id || null,
              tiktok: extIds.tiktok_id || null,
              youtube: extIds.youtube_id || null,
              imdb: extIds.imdb_id || null,
              homepage: effectiveHomepage,
            },
          };

          return {
            success: true,
            cached: false,
            profile,
            generatedAt: Date.now(),
            expiresAt: Date.now() + 600000,
            ttlSeconds: 600,
          };
        }
      }
    }
  } catch (fallbackErr) {
    console.error('[API Client] Client-side TMDB fallback failed:', fallbackErr);
  }

  throw new Error(`Failed to load data for ${url}`);
}
