import { ContinueWatchingItem, MediaItem, WatchlistItem } from '../types';
import { resilientFetchJson } from './apiClient';

export interface BecauseYouWatchedSection {
  sourceItem: ContinueWatchingItem;
  items: MediaItem[];
}

export interface PersonalizedRecommendations {
  becauseYouWatched: BecauseYouWatchedSection | null;
  recommendedForYou: MediaItem[];
  sourceGenres: string[];
}

// In-memory cache to guarantee zero delay and zero duplicate network hits
const memoryCache = new Map<string, PersonalizedRecommendations>();

/**
 * Creates a unique fingerprint representing the user's current watch state
 */
function createHistoryFingerprint(history: ContinueWatchingItem[]): string {
  if (!history || history.length === 0) return 'empty_history';
  return history
    .slice(0, 5)
    .map((h) => `${h.id}:${h.mediaType}`)
    .join('|');
}

/**
 * Fetches recommendations for a specific title via resilient API / TMDB
 */
async function fetchTitleRecommendations(id: string, type: 'movie' | 'tv'): Promise<MediaItem[]> {
  try {
    const data = await resilientFetchJson(`/api/recommendations?id=${id}&type=${type}`);
    if (data && Array.isArray(data.results) && data.results.length > 0) {
      return data.results;
    }
  } catch (err) {
    console.warn(`[RecommendationEngine] Primary rec fetch failed for ${type} ${id}, trying title-details...`, err);
  }

  // Secondary fallback: title-details has similar/recommendations array
  try {
    const details = await resilientFetchJson(`/api/title-details?id=${id}&type=${type}`);
    if (details && Array.isArray(details.similar) && details.similar.length > 0) {
      return details.similar;
    }
  } catch (err) {
    console.warn(`[RecommendationEngine] Fallback details rec fetch failed for ${type} ${id}`, err);
  }

  return [];
}

/**
 * Computes personalized recommendations based dynamically on the user's watch history.
 */
export async function getPersonalizedRecommendations(
  history: ContinueWatchingItem[],
  watchlist: WatchlistItem[] = []
): Promise<PersonalizedRecommendations> {
  if (!history || history.length === 0) {
    return {
      becauseYouWatched: null,
      recommendedForYou: [],
      sourceGenres: [],
    };
  }

  const fingerprint = createHistoryFingerprint(history);

  // Check in-memory cache first
  if (memoryCache.has(fingerprint)) {
    return memoryCache.get(fingerprint)!;
  }

  // Check sessionStorage
  try {
    const cachedSession = sessionStorage.getItem(`Mediastream_rec_${fingerprint}`);
    if (cachedSession) {
      const parsed = JSON.parse(cachedSession) as PersonalizedRecommendations;
      memoryCache.set(fingerprint, parsed);
      return parsed;
    }
  } catch { }

  const watchedIdSet = new Set<string>(history.map((h) => String(h.id)));
  const latestWatched = history[0];

  // 1. "Because You Watched [Latest Title]" Row
  let becauseYouWatched: BecauseYouWatchedSection | null = null;
  const primaryRecsRaw = await fetchTitleRecommendations(latestWatched.id, latestWatched.mediaType);

  const primaryFiltered = primaryRecsRaw.filter(
    (item) => item && item.id && !watchedIdSet.has(String(item.id)) && item.poster
  );

  if (primaryFiltered.length > 0) {
    becauseYouWatched = {
      sourceItem: latestWatched,
      items: primaryFiltered.slice(0, 16),
    };
  }

  // 2. "Recommended For You" Row (Cross-title taste aggregation)
  const candidateScores = new Map<string, { item: MediaItem; score: number }>();
  const becauseYouWatchedIds = new Set(
    (becauseYouWatched?.items || []).map((i) => String(i.id))
  );

  // Collect from older history items (up to 3 older titles)
  const historyTastes = history.slice(1, 4);

  // Also include items from watchlist if history has only 1 title
  const additionalSources: Array<{ id: string; mediaType: 'movie' | 'tv' }> = [...historyTastes];
  if (additionalSources.length < 2 && watchlist.length > 0) {
    for (const w of watchlist.slice(0, 3)) {
      if (!watchedIdSet.has(String(w.id))) {
        additionalSources.push({ id: w.id, mediaType: w.mediaType });
      }
    }
  }

  const secondaryPromises = additionalSources.map((src) =>
    fetchTitleRecommendations(src.id, src.mediaType).catch(() => [])
  );

  const secondaryResultsArray = await Promise.all(secondaryPromises);

  // Score candidate items based on frequency and quality
  secondaryResultsArray.forEach((recs, sourceIndex) => {
    recs.forEach((item, itemRank) => {
      if (!item || !item.id || !item.poster) return;
      const id = String(item.id);
      if (watchedIdSet.has(id)) return; // Already watched!
      if (becauseYouWatchedIds.has(id)) return; // Avoid duplicate between the two rows

      const rankScore = Math.max(1, 20 - itemRank);
      const ratingBonus = item.rating ? parseFloat(item.rating) * 2 : 10;
      const totalPoints = rankScore + ratingBonus + (sourceIndex === 0 ? 5 : 0);

      const existing = candidateScores.get(id);
      if (existing) {
        existing.score += totalPoints + 25; // Bonus for cross-recommendation!
      } else {
        candidateScores.set(id, { item, score: totalPoints });
      }
    });
  });

  // If history had only 1 item and no secondary results, supply remaining items from primary recs
  if (candidateScores.size < 6 && primaryRecsRaw.length > 16) {
    const extraPrimary = primaryRecsRaw.slice(16);
    extraPrimary.forEach((item) => {
      if (!item || !item.id || !item.poster) return;
      const id = String(item.id);
      if (!watchedIdSet.has(id) && !becauseYouWatchedIds.has(id)) {
        candidateScores.set(id, { item, score: 50 });
      }
    });
  }

  // Sort candidates by score descending
  const recommendedForYou = Array.from(candidateScores.values())
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item)
    .slice(0, 16);

  const result: PersonalizedRecommendations = {
    becauseYouWatched,
    recommendedForYou,
    sourceGenres: [],
  };

  // Cache result
  memoryCache.set(fingerprint, result);
  try {
    sessionStorage.setItem(`Mediastream_rec_${fingerprint}`, JSON.stringify(result));
  } catch { }

  return result;
}
