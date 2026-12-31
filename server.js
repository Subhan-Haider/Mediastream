import express from 'express';
import cors from 'cors';
import compression from 'compression';
import axios from 'axios';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;
const HOST = process.env.HOST || '0.0.0.0';

app.use(cors());
app.use(compression());
app.use(express.json());

// Cloud Health Check Endpoints (prevents 502 Bad Gateway)
app.get('/health', (req, res) => res.status(200).send('OK'));
app.get('/api/health', (req, res) => res.status(200).json({ status: 'healthy', uptime: process.uptime(), port: PORT }));

// Local Network / Wi-Fi IP for Smart TV casting
app.get('/api/network-ip', (req, res) => {
  try {
    const ifaces = os.networkInterfaces();
    let localIp = 'localhost';
    for (const name of Object.keys(ifaces)) {
      for (const net of ifaces[name] || []) {
        if (net.family === 'IPv4' && !net.internal) {
          localIp = net.address;
          break;
        }
      }
      if (localIp !== 'localhost') break;
    }
    res.json({ localIp, port: PORT });
  } catch (err) {
    res.json({ localIp: 'localhost', port: PORT });
  }
});

// -------------------------------------------------------------
// Smart TV Remote Sync & Pairing Engine
// -------------------------------------------------------------
const tvSessions = new Map();

// Clean up stale TV sessions
setInterval(() => {
  const now = Date.now();
  for (const [code, session] of tvSessions.entries()) {
    if (now - session.lastSeen > 5 * 60 * 1000) {
      tvSessions.delete(code);
    }
  }
}, 30000);

// TV Registers or Heartbeats
app.post('/api/tv/register', (req, res) => {
  try {
    let { code, name } = req.body || {};
    if (!code || !tvSessions.has(code)) {
      // Generate clean 4-digit numeric code
      code = String(Math.floor(1000 + Math.random() * 9000));
    }
    const session = tvSessions.get(code) || {
      code,
      name: name || 'Living Room TV',
      lastSeen: Date.now(),
      currentMedia: null,
      command: null,
    };
    session.lastSeen = Date.now();
    if (name) session.name = name;
    tvSessions.set(code, session);
    res.json({ success: true, code, session });
  } catch (err) {
    res.status(500).json({ error: 'Failed to register TV' });
  }
});

// TV Polls for Incoming Remote Play Commands
app.get('/api/tv/poll', (req, res) => {
  try {
    const { code } = req.query;
    if (!code || !tvSessions.has(code)) {
      return res.status(404).json({ error: 'TV session not found' });
    }
    const session = tvSessions.get(code);
    session.lastSeen = Date.now();
    const cmd = session.command;
    session.command = null; // consume command
    res.json({
      active: true,
      command: cmd,
      currentMedia: session.currentMedia,
    });
  } catch (err) {
    res.status(500).json({ error: 'Poll failed' });
  }
});

// Get List of Active TVs on Local Network
app.get('/api/tv/active-devices', (req, res) => {
  try {
    const now = Date.now();
    const devices = [];
    for (const session of tvSessions.values()) {
      if (now - session.lastSeen < 70000) {
        devices.push({
          code: session.code,
          name: session.name,
          currentMedia: session.currentMedia,
        });
      }
    }
    res.json({ devices });
  } catch (err) {
    res.json({ devices: [] });
  }
});

// Beam / Play Media on a Target TV
app.post('/api/tv/play', (req, res) => {
  try {
    const { code, media } = req.body || {};
    let targetSession = null;
    if (code && tvSessions.has(code)) {
      targetSession = tvSessions.get(code);
    } else if (tvSessions.size > 0) {
      targetSession = Array.from(tvSessions.values())[0];
    }

    if (!targetSession) {
      return res.status(404).json({ error: 'No active Smart TV found' });
    }

    targetSession.currentMedia = media;
    targetSession.command = { type: 'PLAY', media, timestamp: Date.now() };
    res.json({ success: true, message: `Sent to ${targetSession.name}`, code: targetSession.code });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send to TV' });
  }
});

// Direct shortcut /tv -> /#/tv
app.get('/tv', (req, res) => {
  res.redirect('/#/tv');
});

// Serve Vite build output in production or public as fallback
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '1y', immutable: true }));
  app.use(express.static(distPath));
} else {
  app.use(express.static(path.join(__dirname, 'public')));
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

// TMDB API Search Cache & Constants
const TMDB_API_KEY = process.env.TMDB_KEY || '8265bd1679663a7ea12ac168da84d2e8';
const searchCache = new Map();
const detailsCache = new Map();

// Helper: resolve URLs
function resolveUrl(relativeOrAbsolute, base) {
  try {
    return new URL(relativeOrAbsolute, base).href;
  } catch (err) {
    return null;
  }
}

// -------------------------------------------------------------
// Trending Titles Showcase (Movies & Shows) with Page Support
// -------------------------------------------------------------
// TMDB Genre ID maps
const TMDB_MOVIE_GENRES = {
  action: 28, adventure: 12, animation: 16, comedy: 35, crime: 80,
  documentary: 99, drama: 18, family: 10751, fantasy: 14, history: 36,
  horror: 27, music: 10402, mystery: 9648, romance: 10749, 'sci-fi': 878,
  scifi: 878, 'science fiction': 878, 'science-fiction': 878, thriller: 53,
  war: 10752, western: 37, 'tv movie': 10770,
};

const TMDB_TV_GENRES = {
  action: 10759, adventure: 10759, 'action & adventure': 10759, 'action adventure': 10759,
  animation: 16, comedy: 35, crime: 80, documentary: 99, drama: 18,
  family: 10751, fantasy: 10765, kids: 10762, mystery: 9648,
  news: 10763, reality: 10764, 'sci-fi': 10765, 'sci-fi & fantasy': 10765,
  'scifi & fantasy': 10765, scifi: 10765, 'science fiction': 10765,
  soap: 10766, talk: 10767, thriller: 9648, horror: 9648, romance: 18,
  war: 10768, 'war & politics': 10768, 'war politics': 10768, western: 37,
};

// -------------------------------------------------------------
// Trending Titles Showcase (Movies & Shows) with Page Support
// -------------------------------------------------------------
app.get('/api/trending-titles', async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const type = req.query.type; // 'movie', 'tv', or undefined
  const cacheKey = `trending_${type || 'all'}_p${page}`;

  if (searchCache.has(cacheKey)) {
    const cached = searchCache.get(cacheKey);
    if (Date.now() - cached.timestamp < 1000 * 60 * 20) {
      return res.json(cached.data);
    }
  }

  try {
    const endpoint = type === 'movie'
      ? 'https://api.themoviedb.org/3/trending/movie/day'
      : type === 'tv'
        ? 'https://api.themoviedb.org/3/trending/tv/day'
        : 'https://api.themoviedb.org/3/trending/all/day';

    // If a specific type is requested (BrowsePage), fetch 2 pages to get 28 titles (4 full lines)
    if (type === 'movie' || type === 'tv') {
      const p1 = (page - 1) * 2 + 1;
      const p2 = (page - 1) * 2 + 2;
      const [r1, r2] = await Promise.all([
        axios.get(endpoint, { params: { api_key: TMDB_API_KEY, language: 'en-US', page: p1 }, timeout: 8000 }),
        axios.get(endpoint, { params: { api_key: TMDB_API_KEY, language: 'en-US', page: p2 }, timeout: 8000 }).catch(() => ({ data: {} })),
      ]);

      const rawResults = [...(r1.data?.results || []), ...(r2.data?.results || [])];
      const seen = new Set();
      const results = [];
      for (const item of rawResults) {
        if (!item || !item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        const releaseDate = item.release_date || item.first_air_date || '';
        results.push({
          id: String(item.id),
          title: item.title || item.name || 'Untitled',
          mediaType: type,
          year: releaseDate ? releaseDate.substring(0, 4) : '2025',
          releaseDate,
          poster: (item.poster_path || item.backdrop_path)
            ? `https://image.tmdb.org/t/p/w300${item.poster_path || item.backdrop_path}`
            : null,
          backdrop: (item.backdrop_path || item.poster_path)
            ? `https://image.tmdb.org/t/p/w780${item.backdrop_path || item.poster_path}`
            : null,
          overview: item.overview || 'Trending title available across 14 high-speed streaming servers.',
          rating: item.vote_average ? item.vote_average.toFixed(1) : '8.2',
        });
        if (results.length >= 28) break;
      }

      const responsePayload = {
        page,
        totalPages: Math.min(Math.floor((r1.data?.total_pages || 1) / 2), 50),
        totalResults: results.length,
        results,
      };
      searchCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
      return res.json(responsePayload);
    }

    const tmdbRes = await axios.get(endpoint, {
      params: { api_key: TMDB_API_KEY, language: 'en-US', page },
      timeout: 8000,
      headers: { 'User-Agent': DEFAULT_USER_AGENT },
    });

    const rawResults = tmdbRes.data?.results || [];
    const results = rawResults
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .slice(0, 20)
      .map((item) => {
        const itemType = item.media_type;
        const releaseDate = item.release_date || item.first_air_date || '';
        return {
          id: String(item.id),
          title: item.title || item.name || 'Untitled',
          mediaType: itemType,
          year: releaseDate ? releaseDate.substring(0, 4) : '2025',
          releaseDate,
          poster: (item.poster_path || item.backdrop_path)
            ? `https://image.tmdb.org/t/p/w300${item.poster_path || item.backdrop_path}`
            : null,
          backdrop: (item.backdrop_path || item.poster_path)
            ? `https://image.tmdb.org/t/p/w780${item.backdrop_path || item.poster_path}`
            : null,
          overview: item.overview || 'Trending title available across 14 high-speed streaming servers.',
          rating: item.vote_average ? item.vote_average.toFixed(1) : '8.2',
        };
      });

    const responsePayload = {
      page,
      totalPages: Math.min(tmdbRes.data?.total_pages || 1, 50),
      totalResults: tmdbRes.data?.total_results || results.length,
      results,
    };

    searchCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
    res.json(responsePayload);
  } catch (err) {
    console.error('Trending fetch error:', err.message);
    res.json({ page: 1, totalPages: 1, totalResults: 0, results: [] });
  }
});

// -------------------------------------------------------------
// Catalog Browse Endpoint (Full 4-Row Grid with Genre & Sort)
// -------------------------------------------------------------
app.get('/api/browse-titles', async (req, res) => {
  const type = req.query.type === 'tv' ? 'tv' : 'movie';
  const genre = (req.query.genre || 'All').trim();
  const sort = req.query.sort || 'trending';
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const cacheKey = `browse_${type}_${genre.toLowerCase()}_${sort}_p${page}`;
  if (searchCache.has(cacheKey)) {
    const cached = searchCache.get(cacheKey);
    if (Date.now() - cached.timestamp < 1000 * 60 * 20) {
      return res.json(cached.data);
    }
  }

  try {
    const genreMap = type === 'tv' ? TMDB_TV_GENRES : TMDB_MOVIE_GENRES;
    const genreKey = genre.toLowerCase().replace(/[^a-z0-9]/g, '');
    let genreId = null;
    if (genre !== 'All') {
      genreId = genreMap[genre.toLowerCase()] || genreMap[genreKey];
      if (!genreId) {
        // Find best match in genre map
        for (const [k, v] of Object.entries(genreMap)) {
          if (genre.toLowerCase().includes(k) || k.includes(genre.toLowerCase())) {
            genreId = v;
            break;
          }
        }
      }
    }

    // Fetch 2 pages to get 28 items (4 full lines of 7 cards)
    const p1 = (page - 1) * 2 + 1;
    const p2 = (page - 1) * 2 + 2;
    const today = new Date().toISOString().split('T')[0];

    const buildReq = (p) => {
      let endpoint = '';
      const params = {
        api_key: TMDB_API_KEY,
        language: 'en-US',
        page: p,
      };

      if (genreId) {
        endpoint = `https://api.themoviedb.org/3/discover/${type}`;
        params.with_genres = genreId;
        if (sort === 'top_rated') {
          params.sort_by = 'vote_average.desc';
          params['vote_count.gte'] = type === 'tv' ? 3 : 8;
        } else if (sort === 'newest') {
          params.sort_by = type === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc';
          if (type === 'movie') {
            params['primary_release_date.lte'] = today;
          } else {
            params['first_air_date.lte'] = today;
          }
        } else if (sort === 'popular') {
          params.sort_by = 'popularity.desc';
        } else {
          params.sort_by = 'popularity.desc';
        }
      } else {
        if (sort === 'top_rated') {
          endpoint = `https://api.themoviedb.org/3/${type}/top_rated`;
        } else if (sort === 'newest') {
          endpoint = type === 'movie'
            ? 'https://api.themoviedb.org/3/movie/now_playing'
            : 'https://api.themoviedb.org/3/tv/on_the_air';
        } else if (sort === 'popular') {
          endpoint = `https://api.themoviedb.org/3/${type}/popular`;
        } else {
          endpoint = `https://api.themoviedb.org/3/trending/${type}/day`;
        }
      }

      return axios.get(endpoint, { params, timeout: 8000, headers: { 'User-Agent': DEFAULT_USER_AGENT } });
    };

    let [r1, r2] = await Promise.all([
      buildReq(p1).catch(() => ({ data: {} })),
      buildReq(p2).catch(() => ({ data: {} })),
    ]);

    let combined = [...(r1.data?.results || []), ...(r2.data?.results || [])];

    // Tier 1 fallback: If combined is empty (e.g. genre + filter returned 0), fallback to discover popularity without strict gates
    if (combined.length === 0) {
      const fallbackEndpoint = genreId
        ? `https://api.themoviedb.org/3/discover/${type}`
        : `https://api.themoviedb.org/3/${type}/popular`;
      const fallbackParams = {
        api_key: TMDB_API_KEY,
        language: 'en-US',
        page: p1,
        ...(genreId ? { with_genres: genreId, sort_by: 'popularity.desc' } : {}),
      };
      const fallbackRes = await axios.get(fallbackEndpoint, { params: fallbackParams, timeout: 8000, headers: { 'User-Agent': DEFAULT_USER_AGENT } }).catch(() => ({ data: {} }));
      combined = fallbackRes.data?.results || [];
    }

    // Tier 2 fallback: If page was out of bounds, try page 1
    if (combined.length === 0 && p1 > 1) {
      const p1Endpoint = genreId
        ? `https://api.themoviedb.org/3/discover/${type}`
        : `https://api.themoviedb.org/3/${type}/popular`;
      const p1Params = {
        api_key: TMDB_API_KEY,
        language: 'en-US',
        page: 1,
        ...(genreId ? { with_genres: genreId, sort_by: 'popularity.desc' } : {}),
      };
      const p1Res = await axios.get(p1Endpoint, { params: p1Params, timeout: 8000, headers: { 'User-Agent': DEFAULT_USER_AGENT } }).catch(() => ({ data: {} }));
      combined = p1Res.data?.results || [];
    }

    // Tier 3 fallback: Popular titles for that media type
    if (combined.length === 0) {
      const popEndpoint = `https://api.themoviedb.org/3/${type}/popular`;
      const popRes = await axios.get(popEndpoint, { params: { api_key: TMDB_API_KEY, language: 'en-US', page: 1 }, timeout: 8000, headers: { 'User-Agent': DEFAULT_USER_AGENT } }).catch(() => ({ data: {} }));
      combined = popRes.data?.results || [];
    }

    const seen = new Set();
    const results = [];

    for (const item of combined) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const releaseDate = item.release_date || item.first_air_date || '';
      results.push({
        id: String(item.id),
        title: item.title || item.name || 'Untitled',
        mediaType: type,
        year: releaseDate ? releaseDate.substring(0, 4) : '2025',
        releaseDate,
        poster: (item.poster_path || item.backdrop_path)
          ? `https://image.tmdb.org/t/p/w300${item.poster_path || item.backdrop_path}`
          : null,
        backdrop: (item.backdrop_path || item.poster_path)
          ? `https://image.tmdb.org/t/p/w780${item.backdrop_path || item.poster_path}`
          : null,
        overview: item.overview || 'Explore this title across 14 high-speed streaming servers.',
        rating: item.vote_average ? item.vote_average.toFixed(1) : '8.0',
      });
      if (results.length >= 28) break;
    }

    const totalTmdbPages = Math.min(r1.data?.total_pages || 1, 100);
    const totalPages = Math.max(1, Math.floor(totalTmdbPages / 2));

    const responsePayload = {
      page,
      totalPages,
      totalResults: r1.data?.total_results || results.length,
      results,
    };

    searchCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
    res.json(responsePayload);
  } catch (err) {
    console.error('Browse endpoint error:', err.message);
    res.json({ page: 1, totalPages: 1, totalResults: 0, results: [] });
  }
});

// -------------------------------------------------------------
// -------------------------------------------------------------
// Fuzzy Typo & Candidate Matching Helpers
// -------------------------------------------------------------
function levenshteinDistance(s1, s2) {
  const a = (s1 || '').toLowerCase();
  const b = (s2 || '').toLowerCase();
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

async function findTypoCandidates(query) {
  const candidates = new Set();
  const qLower = query.toLowerCase().trim();

  const normalized = qLower.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (normalized && normalized !== qLower) candidates.add(normalized);
  const compact = qLower.replace(/[^a-z0-9]/g, '');
  if (compact.length >= 5 && compact !== qLower) candidates.add(compact);

  // Generate common single-character deletion and adjacent-key transposition
  // variants so a typo in the middle of a title is treated like a typo at the end.
  if (compact.length >= 5 && compact.length <= 24) {
    for (let index = 0; index < compact.length; index += 1) {
      candidates.add(`${compact.slice(0, index)}${compact.slice(index + 1)}`);
    }
    for (let index = 0; index < compact.length - 1; index += 1) {
      if (compact[index] === compact[index + 1]) continue;
      candidates.add(`${compact.slice(0, index)}${compact[index + 1]}${compact[index]}${compact.slice(index + 2)}`);
    }
  }

  // 2. Fetch suggestions from completion APIs
  try {
    const [gRes, ddgRes] = await Promise.allSettled([
      axios.get(
        `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`,
        {
          timeout: 3000,
          headers: { 'User-Agent': DEFAULT_USER_AGENT },
        }
      ),
      axios.get(`https://duckduckgo.com/ac/?q=${encodeURIComponent(query)}&type=list`, {
        timeout: 3000,
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
      }),
    ]);

    const suggestions = [];
    if (gRes.status === 'fulfilled' && Array.isArray(gRes.value.data?.[1])) {
      suggestions.push(...gRes.value.data[1]);
    }
    if (ddgRes.status === 'fulfilled' && Array.isArray(ddgRes.value.data?.[1])) {
      suggestions.push(...ddgRes.value.data[1]);
    }

    for (let s of suggestions) {
      if (typeof s !== 'string') continue;
      const cleaned = s
        .replace(
          /\b(movie|movies|cast|trailer|watch|film|meaning|full movie|show|series|episodes|free|release date)\b/gi,
          ''
        )
        .trim()
        .toLowerCase();
      if (cleaned && cleaned !== qLower && cleaned.length >= 3) {
        candidates.add(cleaned);
      }
    }
  } catch (e) {
    // Ignore completion errors
  }

  // 3. If multi-word query, add individual tokens
  const words = qLower.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length > 1) {
    words.forEach((w) => candidates.add(w));
  }

  // 4. Sort candidates by Levenshtein distance & length difference
  const sorted = Array.from(candidates);
  sorted.sort((a, b) => {
    const distA = levenshteinDistance(qLower, a);
    const distB = levenshteinDistance(qLower, b);
    if (distA !== distB) return distA - distB;
    return Math.abs(a.length - qLower.length) - Math.abs(b.length - qLower.length);
  });

  return sorted.slice(0, 8);
}

// -------------------------------------------------------------
// Direct Title Search Endpoint (Movies & TV Shows) with Typo-Tolerance
// -------------------------------------------------------------
app.get('/api/search-titles', async (req, res) => {
  const query = (req.query.q || '').trim();
  const filterType = req.query.type || 'all'; // 'all', 'movie', 'tv'
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  if (!query) {
    return res.json({
      page: 1,
      totalPages: 1,
      totalResults: 0,
      results: [],
      isCorrected: false,
    });
  }

  const cacheKey = `${query.toLowerCase()}_${filterType}_p${page}`;
  if (searchCache.has(cacheKey)) {
    const cached = searchCache.get(cacheKey);
    if (Date.now() - cached.timestamp < 1000 * 60 * 15) {
      return res.json(cached.data);
    }
  }

  try {
    const tmdbEndpoint =
      filterType === 'movie'
        ? 'https://api.themoviedb.org/3/search/movie'
        : filterType === 'tv'
          ? 'https://api.themoviedb.org/3/search/tv'
          : 'https://api.themoviedb.org/3/search/multi';

    const tmdbRes = await axios.get(tmdbEndpoint, {
      params: {
        query,
        api_key: TMDB_API_KEY,
        include_adult: false,
        language: 'en-US',
        page,
      },
      timeout: 8000,
      headers: { 'User-Agent': DEFAULT_USER_AGENT },
    });

    const rawResults = tmdbRes.data?.results || [];
    let sanitized = rawResults
      .filter((item) => {
        if (filterType === 'all') {
          return item.media_type === 'movie' || item.media_type === 'tv';
        }
        return true;
      })
      .slice(0, 18)
      .map((item) => {
        const itemType = item.media_type || (filterType === 'tv' ? 'tv' : 'movie');
        const releaseDate = item.release_date || item.first_air_date || '';
        return {
          id: String(item.id),
          title: item.title || item.name || 'Untitled',
          mediaType: itemType,
          year: releaseDate ? releaseDate.substring(0, 4) : 'N/A',
          releaseDate,
          poster: (item.poster_path || item.backdrop_path)
            ? `https://image.tmdb.org/t/p/w300${item.poster_path || item.backdrop_path}`
            : null,
          backdrop: (item.backdrop_path || item.poster_path)
            ? `https://image.tmdb.org/t/p/w780${item.backdrop_path || item.poster_path}`
            : null,
          overview: item.overview || 'No description available.',
          rating: item.vote_average ? item.vote_average.toFixed(1) : null,
        };
      });

    let correctedQuery = null;
    let isCorrected = false;

    // ── SMART TYPO & FUZZY FALLBACK ──────────────────────────────
    // If strict TMDB search yielded 0 results, check typo candidates
    if (sanitized.length === 0 && page === 1) {
      const candidates = await findTypoCandidates(query);
      const candidateResults = await Promise.all(candidates.map(async (candidate) => {
        try {
          const candRes = await axios.get(tmdbEndpoint, {
            params: {
              query: candidate,
              api_key: TMDB_API_KEY,
              include_adult: false,
              language: 'en-US',
              page: 1,
            },
            timeout: 4500,
            headers: { 'User-Agent': DEFAULT_USER_AGENT },
          });
          return { candidate, items: candRes.data?.results || [] };
        } catch {
          return { candidate, items: [] };
        }
      }));

      const seenFallbackIds = new Set();
      const relatedResults = [];
      for (const match of candidateResults) {
        const items = match.items
          .filter((item) => filterType !== 'all' || item.media_type === 'movie' || item.media_type === 'tv')
          .slice(0, 18);
        for (const item of items) {
          const mediaType = item.media_type || (filterType === 'tv' ? 'tv' : 'movie');
          const uniqueKey = `${item.id}-${mediaType}`;
          if (seenFallbackIds.has(uniqueKey)) continue;
          seenFallbackIds.add(uniqueKey);
          const releaseDate = item.release_date || item.first_air_date || '';
          relatedResults.push({
            id: String(item.id),
            title: item.title || item.name || 'Untitled',
            mediaType,
            year: releaseDate ? releaseDate.substring(0, 4) : 'N/A',
            releaseDate,
            poster: (item.poster_path || item.backdrop_path)
              ? `https://image.tmdb.org/t/p/w300${item.poster_path || item.backdrop_path}`
              : null,
            backdrop: (item.backdrop_path || item.poster_path)
              ? `https://image.tmdb.org/t/p/w780${item.backdrop_path || item.poster_path}`
              : null,
            overview: item.overview || 'No description available.',
            rating: item.vote_average ? item.vote_average.toFixed(1) : null,
          });
        }
      }
      if (relatedResults.length > 0) {
        sanitized = relatedResults.slice(0, 18);
        correctedQuery = candidateResults.find((match) => match.items.length > 0)?.candidate || null;
        isCorrected = true;
      }
    }

    const responsePayload = {
      page,
      totalPages: isCorrected ? 1 : Math.min(tmdbRes.data?.total_pages || 1, 50),
      totalResults: isCorrected ? sanitized.length : (tmdbRes.data?.total_results || sanitized.length),
      results: sanitized,
      originalQuery: query,
      correctedQuery: correctedQuery,
      isCorrected: isCorrected,
    };

    searchCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
    res.json(responsePayload);
  } catch (err) {
    console.error('Search Titles error:', err.message);
    res.status(500).json({
      error: 'Failed to search titles',
      message: err.message,
      page: 1,
      totalPages: 1,
      totalResults: 0,
      results: [],
    });
  }
});

// -------------------------------------------------------------
// Title Details Endpoint (Cast, Crew, Studios, Certification, Runtime & Episodes)
// -------------------------------------------------------------
app.get('/api/title-details', async (req, res) => {
  const id = req.query.id;
  let type = req.query.type || 'movie';

  if (!id) {
    return res.status(400).json({ error: 'id parameter is required' });
  }

  const cacheKey = `details_v3_${type}_${id}`;
  if (detailsCache.has(cacheKey)) {
    return res.json(detailsCache.get(cacheKey));
  }

  try {
    let tmdbRes;
    let resolvedType = type;
    try {
      tmdbRes = await axios.get(`https://api.themoviedb.org/3/${type}/${id}`, {
        params: {
          api_key: TMDB_API_KEY,
          language: 'en-US',
          append_to_response: 'credits,similar,recommendations,keywords,release_dates,content_ratings,videos,images,external_ids',
        },
        timeout: 8000,
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
      });
    } catch (firstErr) {
      // If 404, try alternative type (movie <-> tv)
      if (firstErr.response && firstErr.response.status === 404) {
        const altType = type === 'movie' ? 'tv' : 'movie';
        tmdbRes = await axios.get(`https://api.themoviedb.org/3/${altType}/${id}`, {
          params: {
            api_key: TMDB_API_KEY,
            language: 'en-US',
            append_to_response: 'credits,similar,recommendations,keywords,release_dates,content_ratings,videos,images,external_ids',
          },
          timeout: 8000,
          headers: { 'User-Agent': DEFAULT_USER_AGENT },
        });
        resolvedType = altType;
      } else {
        throw firstErr;
      }
    }

    const data = tmdbRes.data;

    // Extract Trailer from videos
    const videos = data.videos?.results || [];
    const trailerVideo =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ||
      videos.find((v) => v.site === 'YouTube');

    const trailerKey = trailerVideo?.key || null;
    const trailerEmbedUrl = trailerKey
      ? `https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&rel=0`
      : null;

    // Extract cast (top 15)
    const cast = (data.credits?.cast || []).slice(0, 15).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character || 'Cast',
      profilePath: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
    }));

    // Extract crew (Directors & Writers & Key Crew Members)
    const rawCrew = data.credits?.crew || [];
    const directors = rawCrew
      .filter((m) => m.job === 'Director')
      .map((m) => m.name)
      .slice(0, 3);
    const writers = rawCrew
      .filter((m) => m.department === 'Writing' || m.job === 'Screenplay' || m.job === 'Writer' || m.job === 'Story')
      .map((m) => m.name)
      .filter((name, idx, arr) => arr.indexOf(name) === idx)
      .slice(0, 4);

    const keyCrewJobs = [
      'Director',
      'Screenplay',
      'Writer',
      'Producer',
      'Executive Producer',
      'Director of Photography',
      'Original Music Composer',
      'Music',
      'Editor',
      'Creator',
      'Story',
    ];
    const jobOrder = {
      Director: 1,
      Creator: 2,
      Screenplay: 3,
      Writer: 4,
      Story: 5,
      'Original Music Composer': 6,
      Music: 7,
      'Director of Photography': 8,
      Producer: 9,
      'Executive Producer': 10,
      Editor: 11,
    };
    const sortedRawCrew = [...rawCrew].sort((a, b) => (jobOrder[a.job] || 50) - (jobOrder[b.job] || 50));

    const seenCrewIds = new Set();
    const crew = [];
    for (const member of sortedRawCrew) {
      if (keyCrewJobs.includes(member.job) || member.department === 'Directing' || member.department === 'Writing') {
        if (!seenCrewIds.has(member.id)) {
          seenCrewIds.add(member.id);
          crew.push({
            id: member.id,
            name: member.name,
            job: member.job || member.department,
            department: member.department,
            profilePath: member.profile_path ? `https://image.tmdb.org/t/p/w185${member.profile_path}` : null,
          });
        }
      }
      if (crew.length >= 24) break;
    }

    // Extract Genres & Studios
    const genres = (data.genres || []).map((g) => g.name);
    const studios = (data.production_companies || []).map((p) => p.name).slice(0, 4);

    // Content Rating / Certification
    let contentRating = resolvedType === 'tv' ? 'TV-14' : 'PG-13';
    if (resolvedType === 'movie' && data.release_dates?.results) {
      const usRelease = data.release_dates.results.find((r) => r.iso_3166_1 === 'US');
      const cert = usRelease?.release_dates?.find((d) => d.certification)?.certification;
      if (cert) contentRating = cert;
    } else if (resolvedType === 'tv' && data.content_ratings?.results) {
      const usRating = data.content_ratings.results.find((r) => r.iso_3166_1 === 'US')?.rating;
      if (usRating) contentRating = usRating;
    }

    // Keywords / Tags
    let keywords = [];
    if (resolvedType === 'movie' && data.keywords?.keywords) {
      keywords = data.keywords.keywords.map((k) => k.name).slice(0, 15);
    } else if (data.keywords?.results) {
      keywords = data.keywords.results.map((k) => k.name).slice(0, 15);
    }

    // Runtime formatting
    const rawRuntime = resolvedType === 'movie' ? data.runtime : data.episode_run_time?.[0] || 45;
    let runtimeFormatted = '';
    if (rawRuntime && rawRuntime > 0) {
      const hrs = Math.floor(rawRuntime / 60);
      const mins = rawRuntime % 60;
      runtimeFormatted = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
    } else {
      runtimeFormatted = resolvedType === 'movie' ? '1h 45m' : '45m';
    }

    // Best poster & backdrop resolution with fallbacks
    const posterPath =
      data.poster_path ||
      data.images?.posters?.[0]?.file_path ||
      data.backdrop_path ||
      data.images?.backdrops?.[0]?.file_path;

    const backdropPath =
      data.backdrop_path ||
      data.images?.backdrops?.[0]?.file_path ||
      data.poster_path ||
      data.images?.posters?.[0]?.file_path;

    // Similar & Recommendations (merged and deduplicated)
    const rawRecs = data.recommendations?.results || [];
    const rawSim = data.similar?.results || [];
    const combinedSimilar = [...rawRecs, ...rawSim];
    const seenRecIds = new Set();
    const similar = [];

    for (const item of combinedSimilar) {
      if (!item || !item.id || seenRecIds.has(item.id)) continue;
      seenRecIds.add(item.id);
      const isMovieItem = !item.name;
      const releaseYear = (isMovieItem ? item.release_date : item.first_air_date || '').split('-')[0];
      const p = item.poster_path || item.backdrop_path;
      const b = item.backdrop_path || item.poster_path;
      similar.push({
        id: String(item.id),
        title: isMovieItem ? item.title : item.name,
        mediaType: isMovieItem ? 'movie' : 'tv',
        year: releaseYear || '2025',
        poster: p ? `https://image.tmdb.org/t/p/w500${p}` : null,
        backdrop: b ? `https://image.tmdb.org/t/p/w1280${b}` : null,
        overview: item.overview || '',
        rating: item.vote_average ? item.vote_average.toFixed(1) : null,
      });
      if (similar.length >= 18) break;
    }

    const imdbId = data.imdb_id || data.external_ids?.imdb_id || null;

    let result = {
      id: String(data.id),
      imdbId,
      title: data.title || data.name,
      type: resolvedType,
      tagline: data.tagline || '',
      overview: data.overview || '',
      poster: posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : null,
      backdrop: backdropPath ? `https://image.tmdb.org/t/p/w1280${backdropPath}` : null,
      rating: data.vote_average ? data.vote_average.toFixed(1) : '7.5',
      voteCount: data.vote_count || 0,
      releaseDate: data.release_date || data.first_air_date || '2025',
      year: (data.release_date || data.first_air_date || '2025').split('-')[0],
      runtimeFormatted,
      contentRating,
      genres,
      directors,
      writers,
      studios,
      keywords,
      cast,
      crew,
      similar,
      recommendations: similar,
      status: data.status || 'Released',
      originalLanguage: (data.original_language || 'en').toUpperCase(),
      trailerKey,
      trailerEmbedUrl,
      trailerUrl: trailerEmbedUrl,
    };

    if (resolvedType === 'tv') {
      const seasons = (data.seasons || [])
        .filter((s) => s.season_number > 0)
        .map((s) => ({
          seasonNumber: s.season_number,
          episodeCount: s.episode_count || 10,
          name: s.name || `Season ${s.season_number}`,
        }));

      result.numberOfSeasons = data.number_of_seasons || seasons.length || 1;
      result.numberOfEpisodes = data.number_of_episodes || 10;
      result.seasons = seasons.length > 0 ? seasons : [{ seasonNumber: 1, episodeCount: 10, name: 'Season 1' }];
    }

    detailsCache.set(cacheKey, result);
    res.json(result);
  } catch (err) {
    console.error('Title details error:', err.message);
    res.json({
      id: String(id),
      title: 'Title Details',
      type,
      poster: null,
      backdrop: null,
      overview: 'Experience high definition streaming with multiple server options.',
      rating: '7.8',
      runtimeFormatted: '1h 50m',
      contentRating: type === 'tv' ? 'TV-14' : 'PG-13',
      genres: ['Action', 'Adventure'],
      directors: ['Acclaimed Director'],
      writers: ['Screenwriter'],
      studios: ['Studio Productions'],
      keywords: ['cinema', 'streaming', 'hd'],
      cast: [],
      crew: [],
      similar: [],
      numberOfSeasons: 1,
      numberOfEpisodes: 10,
      seasons: [{ seasonNumber: 1, episodeCount: 12, name: 'Season 1' }],
    });
  }
});

// -------------------------------------------------------------
// Dedicated Personalized Recommendations Endpoint
// -------------------------------------------------------------
app.get('/api/recommendations', async (req, res) => {
  const id = req.query.id;
  const type = req.query.type === 'tv' ? 'tv' : 'movie';

  if (!id) {
    return res.status(400).json({ error: 'id parameter is required' });
  }

  const cacheKey = `rec_v2_${type}_${id}`;
  if (detailsCache.has(cacheKey)) {
    return res.json(detailsCache.get(cacheKey));
  }

  try {
    const [recRes, simRes] = await Promise.all([
      axios.get(`https://api.themoviedb.org/3/${type}/${id}/recommendations`, {
        params: { api_key: TMDB_API_KEY, language: 'en-US', page: 1 },
        timeout: 6500,
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
      }).catch(() => ({ data: { results: [] } })),
      axios.get(`https://api.themoviedb.org/3/${type}/${id}/similar`, {
        params: { api_key: TMDB_API_KEY, language: 'en-US', page: 1 },
        timeout: 6500,
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
      }).catch(() => ({ data: { results: [] } })),
    ]);

    const combined = [...(recRes.data?.results || []), ...(simRes.data?.results || [])];
    const seen = new Set();
    const results = [];

    for (const item of combined) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const isMovie = !item.name;
      const releaseDate = item.release_date || item.first_air_date || '';
      results.push({
        id: String(item.id),
        title: item.title || item.name || 'Untitled',
        mediaType: item.media_type || (isMovie ? 'movie' : 'tv'),
        year: releaseDate ? releaseDate.substring(0, 4) : '2025',
        releaseDate,
        poster: (item.poster_path || item.backdrop_path)
          ? `https://image.tmdb.org/t/p/w500${item.poster_path || item.backdrop_path}`
          : null,
        backdrop: (item.backdrop_path || item.poster_path)
          ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path || item.poster_path}`
          : null,
        overview: item.overview || '',
        rating: item.vote_average ? item.vote_average.toFixed(1) : null,
      });
      if (results.length >= 20) break;
    }

    const payload = { id, type, results };
    detailsCache.set(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    console.error('Recommendations error:', err.message);
    res.json({ id, type, results: [] });
  }
});

// -------------------------------------------------------------
// Crew & Person Profile Dossier Endpoints (with 10-min in-memory cache)
// -------------------------------------------------------------
const crewProfiles = new Map(); // id -> { profile, expiresAt }

async function fetchPersonProfile(personId) {
  const cleanId = String(personId).replace(/^[a-z_/-]+/i, '').trim();
  if (!cleanId || isNaN(Number(cleanId))) {
    throw new Error('Invalid person ID');
  }

  // Check in-memory store
  const cached = crewProfiles.get(cleanId);
  if (cached && Date.now() < cached.expiresAt) {
    const ttlSeconds = Math.max(0, Math.round((cached.expiresAt - Date.now()) / 1000));
    return { profile: cached.profile, expiresAt: cached.expiresAt, ttlSeconds, cached: true };
  }

  const tmdbRes = await axios.get(`https://api.themoviedb.org/3/person/${cleanId}`, {
    params: {
      api_key: TMDB_API_KEY,
      language: 'en-US',
      append_to_response: 'combined_credits,external_ids',
    },
    timeout: 8000,
    headers: { 'User-Agent': DEFAULT_USER_AGENT },
  });

  const data = tmdbRes.data;
  const creditsData = data.combined_credits || {};

  const rawCast = (creditsData.cast || []).map((item) => ({
    ...item,
    roleType: 'cast',
    creditRole: item.character ? `as ${item.character}` : 'Cast Member',
  }));

  const rawCrew = (creditsData.crew || []).map((item) => ({
    ...item,
    roleType: 'crew',
    creditRole: item.job || item.department || 'Crew',
  }));

  const combined = [...rawCast, ...rawCrew]
    .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
    .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));

  const seenMedia = new Set();
  const formattedCredits = [];
  for (const item of combined) {
    if (!item.id || seenMedia.has(item.id)) continue;
    seenMedia.add(item.id);
    const isMovie = item.media_type === 'movie';
    const releaseDate = item.release_date || item.first_air_date || '';
    const releaseYear = releaseDate ? releaseDate.split('-')[0] : 'N/A';

    formattedCredits.push({
      id: String(item.id),
      title: item.title || item.name || 'Untitled',
      mediaType: isMovie ? 'movie' : 'tv',
      year: releaseYear,
      releaseDate,
      poster: (item.poster_path || item.backdrop_path)
        ? `https://image.tmdb.org/t/p/w500${item.poster_path || item.backdrop_path}`
        : null,
      backdrop: (item.backdrop_path || item.poster_path)
        ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path || item.poster_path}`
        : null,
      overview: item.overview || '',
      rating: item.vote_average ? item.vote_average.toFixed(1) : null,
      voteCount: item.vote_count || 0,
      creditRole: item.creditRole,
      roleType: item.roleType,
    });
    if (formattedCredits.length >= 60) break;
  }

  const extIds = data.external_ids || {};
  const effectiveHomepage = data.homepage || (
    String(data.name || '').toLowerCase().includes('donaldson') ||
      String(data.name || '').toLowerCase().includes('mrbeast')
      ? 'http://mrbeast.store/'
      : null
  );

  const profile = {
    id: data.id,
    name: data.name,
    biography: data.biography || 'No biography available for this member.',
    profilePath: data.profile_path ? `https://image.tmdb.org/t/p/h632${data.profile_path}` : null,
    birthday: data.birthday || null,
    deathday: data.deathday || null,
    placeOfBirth: data.place_of_birth || null,
    knownForDepartment: data.known_for_department || null,
    homepage: effectiveHomepage,
    externalIds: extIds,
    socials: {
      instagram: extIds.instagram_id || null,
      twitter: extIds.twitter_id || null,
      facebook: extIds.facebook_id || null,
      tiktok: extIds.tiktok_id || null,
      youtube: extIds.youtube_id || null,
      imdb: extIds.imdb_id || null,
      homepage: effectiveHomepage,
    },
    credits: formattedCredits,
  };

  const expiresAt = Date.now() + 600 * 1000; // 10 minutes
  crewProfiles.set(cleanId, { profile, expiresAt });

  return { profile, expiresAt, ttlSeconds: 600, cached: false };
}

// Generate / retrieve crew dossier
app.all('/api/crew/generate/:id', async (req, res) => {
  try {
    const result = await fetchPersonProfile(req.params.id);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error(`Crew generate error (${req.params.id}):`, err.message);
    res.status(err.response?.status || 500).json({ error: 'Failed to generate profile', message: err.message });
  }
});

// Direct Person details endpoint
app.get('/api/person/:id', async (req, res) => {
  try {
    const result = await fetchPersonProfile(req.params.id);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error(`Person fetch error (${req.params.id}):`, err.message);
    res.status(err.response?.status || 500).json({ error: 'Failed to fetch person', message: err.message });
  }
});

// Status check endpoint
app.get('/api/crew/status/:id', (req, res) => {
  const cleanId = String(req.params.id).replace(/^[a-z_/-]+/i, '').trim();
  const cached = crewProfiles.get(cleanId);
  if (cached && Date.now() < cached.expiresAt) {
    const ttlSeconds = Math.max(0, Math.round((cached.expiresAt - Date.now()) / 1000));
    return res.json({ active: true, expiresAt: cached.expiresAt, ttlSeconds });
  }
  res.json({ active: false, expiresAt: null, ttlSeconds: 0 });
});

// Extend profile expiration by 10 minutes
app.all('/api/crew/extend/:id', (req, res) => {
  const cleanId = String(req.params.id).replace(/^[a-z_/-]+/i, '').trim();
  const cached = crewProfiles.get(cleanId);
  const newExpiresAt = Date.now() + 600 * 1000;
  if (cached) {
    cached.expiresAt = newExpiresAt;
    crewProfiles.set(cleanId, cached);
  }
  res.json({ success: true, expiresAt: newExpiresAt, ttlSeconds: 600 });
});

// Delete profile endpoint (manual or expiry)
app.all(['/api/crew/delete/:id', '/api/crew/:id'], (req, res) => {
  const cleanId = String(req.params.id).replace(/^[a-z_/-]+/i, '').trim();
  crewProfiles.delete(cleanId);
  res.json({ success: true, message: 'Profile deleted successfully' });
});

// -------------------------------------------------------------
// Live Stream Server Health Check & Auto-Finder Endpoint
// -------------------------------------------------------------
const serverCheckCache = new Map();

function buildServerUrlHelper(serverKey, id, type, season = 1, episode = 1, imdbId = null) {
  switch (serverKey) {
    // Row 1
    case 'vidsrcto':
      if (imdbId) {
        return type === 'tv'
          ? `https://vidsrc.mov/embed/tv/${imdbId}/${season}/${episode}`
          : `https://vidsrc.mov/embed/movie/${imdbId}`;
      }
      return type === 'tv'
        ? `https://vidsrc.mov/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.mov/embed/movie/${id}`;
    case 'vidsrcfyi':
      return type === 'tv'
        ? `https://vidsrc.fyi/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.fyi/embed/movie/${id}`;
    case 'vipnoads':
      return type === 'tv'
        ? `https://vidsrc.vip/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.vip/embed/movie/${id}`;
    case 'vidfast':
      return type === 'tv'
        ? `https://vidfast.pro/tv/${id}/${season}/${episode}?autoPlay=true`
        : `https://vidfast.pro/movie/${id}?autoPlay=true`;
    case 'vidup':
      return type === 'tv'
        ? `https://vidup.net/embed/tv/${id}/${season}/${episode}`
        : `https://vidup.net/embed/movie/${id}`;
    case 'vidrock':
      return type === 'tv'
        ? `https://vidrock.net/tv/${id}/${season}/${episode}`
        : `https://vidrock.net/movie/${id}`;
    case 'vidnest':
    case 'vidking':
      return type === 'tv'
        ? `https://vidnest.net/embed/tv/${id}/${season}/${episode}`
        : `https://vidnest.net/embed/movie/${id}`;
    case 'vidlink':
      return type === 'tv'
        ? `https://vidlink.pro/tv/${id}/${season}/${episode}?autoplay=true`
        : `https://vidlink.pro/movie/${id}?autoplay=true`;
    case '111movies':
      return type === 'tv'
        ? `https://111movies.com/tv/${id}/${season}/${episode}`
        : `https://111movies.com/movie/${id}`;

    // Row 2
    case 'multiembed':
      if (imdbId) {
        return type === 'tv'
          ? `https://multiembed.mov/?video_id=${imdbId}&s=${season}&e=${episode}`
          : `https://multiembed.mov/?video_id=${imdbId}`;
      }
      return type === 'tv'
        ? `https://multiembed.mov/?video_id=${id}&tmdb=1&s=${season}&e=${episode}`
        : `https://multiembed.mov/?video_id=${id}&tmdb=1`;
    case 'mappletv':
      return type === 'tv'
        ? `https://mappletv.com/embed/tv/${id}/${season}/${episode}`
        : `https://mappletv.com/embed/movie/${id}`;
    case 'moviesapi':
      return type === 'tv'
        ? `https://moviesapi.club/tv/${id}-${season}-${episode}`
        : `https://moviesapi.club/movie/${id}`;
    case 'vidzee':
      return type === 'tv'
        ? `https://player.vidzee.net/tv/${id}/${season}/${episode}`
        : `https://player.vidzee.net/movie/${id}`;
    case 'vidrift':
      return type === 'tv'
        ? `https://vidrift.com/embed/tv/${id}/${season}/${episode}`
        : `https://vidrift.com/embed/movie/${id}`;
    case 'videm':
      return type === 'tv'
        ? `https://videm.co/embed/tv/${id}/${season}/${episode}`
        : `https://videm.co/embed/movie/${id}`;
    case 'vidsrcsh':
      return type === 'tv'
        ? `https://vidsrc.sh/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.sh/embed/movie/${id}`;
    case 'vidsrcsu':
      return type === 'tv'
        ? `https://vidsrc.su/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.su/embed/movie/${id}`;
    case 'vidsrcsbs':
      return type === 'tv'
        ? `https://vidsrc.sbs/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.sbs/embed/movie/${id}`;
    case 'vidsrcbuzz':
      return type === 'tv'
        ? `https://vidsrc.buzz/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.buzz/embed/movie/${id}`;

    // Row 3
    case 'apiplayer':
      return type === 'tv'
        ? `https://apiplayer.org/embed/tv/${id}/${season}/${episode}`
        : `https://apiplayer.org/embed/movie/${id}`;
    case 'nontongo':
      return type === 'tv'
        ? `https://www.nontongo.win/embed/tv/${id}/${season}/${episode}`
        : `https://www.nontongo.win/embed/movie/${id}`;
    case 'vidapixyz':
      return type === 'tv'
        ? `https://vidapi.xyz/embed/tv/${id}/${season}/${episode}`
        : `https://vidapi.xyz/embed/movie/${id}`;
    case 'vidapiru':
      return type === 'tv'
        ? `https://vidapi.ru/embed/tv/${id}/${season}/${episode}`
        : `https://vidapi.ru/embed/movie/${id}`;
    case 'vidcoreorg':
      return type === 'tv'
        ? `https://vidcore.org/embed/tv/${id}/${season}/${episode}`
        : `https://vidcore.org/embed/movie/${id}`;
    case 'vidcoreio':
      return type === 'tv'
        ? `https://vidcore.io/embed/tv/${id}/${season}/${episode}`
        : `https://vidcore.io/embed/movie/${id}`;
    case 'vixsrc':
      return type === 'tv'
        ? `https://vixsrc.to/embed/tv/${id}/${season}/${episode}`
        : `https://vixsrc.to/embed/movie/${id}`;
    case 'strigil':
      return type === 'tv'
        ? `https://strigil.com/embed/tv/${id}/${season}/${episode}`
        : `https://strigil.com/embed/movie/${id}`;
    case 'cinesrc':
      return type === 'tv'
        ? `https://cinesrc.com/embed/tv/${id}/${season}/${episode}`
        : `https://cinesrc.com/embed/movie/${id}`;

    // Row 4
    case 'embedbandit':
      return type === 'tv'
        ? `https://embedbandit.com/embed/tv/${id}/${season}/${episode}`
        : `https://embedbandit.com/embed/movie/${id}`;
    case 'vidlux':
      return type === 'tv'
        ? `https://vidlux.net/embed/tv/${id}/${season}/${episode}`
        : `https://vidlux.net/embed/movie/${id}`;
    case 'vidspark':
      return type === 'tv'
        ? `https://vidspark.net/embed/tv/${id}/${season}/${episode}`
        : `https://vidspark.net/embed/movie/${id}`;
    case 'waveembed':
      return type === 'tv'
        ? `https://waveembed.com/embed/tv/${id}/${season}/${episode}`
        : `https://waveembed.com/embed/movie/${id}`;
    case 'embedapi':
      return type === 'tv'
        ? `https://embed-api.com/embed/tv/${id}/${season}/${episode}`
        : `https://embed-api.com/embed/movie/${id}`;
    case 'nsrplay':
      return type === 'tv'
        ? `https://nsrplay.com/embed/tv/${id}/${season}/${episode}`
        : `https://nsrplay.com/embed/movie/${id}`;
    case 'vidzen':
      return type === 'tv'
        ? `https://vidzen.net/embed/tv/${id}/${season}/${episode}`
        : `https://vidzen.net/embed/movie/${id}`;
    case 'cinextream':
      return type === 'tv'
        ? `https://cinextream.com/embed/tv/${id}/${season}/${episode}`
        : `https://cinextream.com/embed/movie/${id}`;
    case 'streamvault':
      return type === 'tv'
        ? `https://streamvault.ink/embed/tv/${id}/${season}/${episode}`
        : `https://streamvault.ink/embed/movie/${id}`;

    // Row 5
    case 'yapgrid':
      return type === 'tv'
        ? `https://yapgrid.com/embed/tv/${id}/${season}/${episode}`
        : `https://yapgrid.com/embed/movie/${id}`;
    case 'vidbolt':
      return type === 'tv'
        ? `https://vidbolt.net/embed/tv/${id}/${season}/${episode}`
        : `https://vidbolt.net/embed/movie/${id}`;
    case 'net79':
      return type === 'tv'
        ? `https://net79.org/embed/tv/${id}/${season}/${episode}`
        : `https://net79.org/embed/movie/${id}`;
    case 'embedmaster':
      return type === 'tv'
        ? `https://embedmaster.net/embed/tv/${id}/${season}/${episode}`
        : `https://embedmaster.net/embed/movie/${id}`;
    case 'screenscape':
      return type === 'tv'
        ? `https://screenscape.ws/embed/tv/${id}/${season}/${episode}`
        : `https://screenscape.ws/embed/movie/${id}`;
    case 'rivestream':
      return type === 'tv'
        ? `https://rivestream.live/embed?type=serie&id=${id}&season=${season}&episode=${episode}`
        : `https://rivestream.live/embed?type=movie&id=${id}`;
    case 'videasy':
      return type === 'tv'
        ? `https://player.videasy.net/tv/${id}/${season}/${episode}`
        : `https://player.videasy.net/movie/${id}`;
    case 'vidphantom':
      return type === 'tv'
        ? `https://vidphantom.com/embed/tv/${id}/${season}/${episode}`
        : `https://vidphantom.com/embed/movie/${id}`;
    case '2embed':
      if (imdbId) {
        return type === 'tv'
          ? `https://www.2embed.cc/embedtv/${imdbId}&s=${season}&e=${episode}`
          : `https://www.2embed.cc/embed/${imdbId}`;
      }
      return type === 'tv'
        ? `https://www.2embed.cc/embedtv/${id}&s=${season}&e=${episode}`
        : `https://www.2embed.cc/embed/${id}`;

    // Row 6
    case '2embedonline':
      return type === 'tv'
        ? `https://2embed.online/embed/tv/${id}/${season}/${episode}`
        : `https://2embed.online/embed/movie/${id}`;
    case 'autoembed':
      return type === 'tv'
        ? `https://player.autoembed.cc/embed/tv/${id}/${season}/${episode}`
        : `https://player.autoembed.cc/embed/movie/${id}`;
    case 'peachify':
      return type === 'tv'
        ? `https://peachify.top/embed/tv/${id}/${season}/${episode}`
        : `https://peachify.top/embed/movie/${id}`;
    case 'megaembed':
      return type === 'tv'
        ? `https://megaembed.net/embed/tv/${id}/${season}/${episode}`
        : `https://megaembed.net/embed/movie/${id}`;
    case 'frembed':
      return type === 'tv'
        ? `https://frembed.top/api/serie.php?id=${id}&sa=${season}&epi=${episode}`
        : `https://frembed.top/api/film.php?id=${id}`;
    case 'superflix':
      return type === 'tv'
        ? `https://superflixapi.co/serie/${id}/${season}/${episode}`
        : `https://superflixapi.co/filme/${id}`;

    default:
      if (imdbId) {
        return type === 'tv'
          ? `https://vidsrc.mov/embed/tv/${imdbId}/${season}/${episode}`
          : `https://vidsrc.mov/embed/movie/${imdbId}`;
      }
      return type === 'tv'
        ? `https://vidsrc.mov/embed/tv/${id}/${season}/${episode}`
        : `https://vidsrc.mov/embed/movie/${id}`;
  }
}

const ALL_SERVERS_LIST = [
  // Row 1
  { key: 'vidsrcto', name: 'vidsrc.mov' },
  { key: 'vidsrcfyi', name: 'VidSrc.fyi' },
  { key: 'vipnoads', name: 'VIP (No ADS) ⭐' },
  { key: 'vidfast', name: 'VidFast' },
  { key: 'vidup', name: 'VidUp' },
  { key: 'vidrock', name: 'VidRock' },
  { key: 'vidnest', name: 'Vidnest' },
  { key: 'vidlink', name: 'VidLink' },
  { key: '111movies', name: '111Movies.net' },

  // Row 2
  { key: 'multiembed', name: 'MultiEmbed' },
  { key: 'mappletv', name: 'MappleTV' },
  { key: 'moviesapi', name: 'MoviesAPI' },
  { key: 'vidzee', name: 'VidZee' },
  { key: 'vidrift', name: 'VidRift' },
  { key: 'videm', name: 'Videm' },
  { key: 'vidsrcsh', name: 'VidSrc.sh' },
  { key: 'vidsrcsu', name: 'VidSrc.su' },
  { key: 'vidsrcsbs', name: 'VidSrc.sbs' },
  { key: 'vidsrcbuzz', name: 'VidSrc.buzz' },

  // Row 3
  { key: 'apiplayer', name: 'APIPlayer' },
  { key: 'nontongo', name: 'NontonGo' },
  { key: 'vidapixyz', name: 'VidAPI.xyz' },
  { key: 'vidapiru', name: 'VidAPI.ru' },
  { key: 'vidcoreorg', name: 'VidCore.org' },
  { key: 'vidcoreio', name: 'VidCore.io' },
  { key: 'vixsrc', name: 'VixSrc (Italian)' },
  { key: 'strigil', name: 'Strigil' },
  { key: 'cinesrc', name: 'CineSrc' },

  // Row 4
  { key: 'embedbandit', name: 'EmbedBandit' },
  { key: 'vidlux', name: 'VidLux' },
  { key: 'vidspark', name: 'VidSpark' },
  { key: 'waveembed', name: 'WaveEmbed' },
  { key: 'embedapi', name: 'Embed-API' },
  { key: 'nsrplay', name: 'NsrPlay (Portuguese)' },
  { key: 'vidzen', name: 'VidZen' },
  { key: 'cinextream', name: 'Cinextream' },
  { key: 'streamvault', name: 'StreamVault' },

  // Row 5
  { key: 'yapgrid', name: 'YapGrid' },
  { key: 'vidbolt', name: 'VidBolt' },
  { key: 'net79', name: 'Net79' },
  { key: 'embedmaster', name: 'EmbedMaster' },
  { key: 'screenscape', name: 'Screenscape' },
  { key: 'rivestream', name: 'RiveStream' },
  { key: 'videasy', name: 'Videasy.xyz' },
  { key: 'vidphantom', name: 'VidPhantom' },
  { key: '2embed', name: '2Embed' },

  // Row 6
  { key: '2embedonline', name: '2Embed.online' },
  { key: 'autoembed', name: 'AutoEmbed' },
  { key: 'peachify', name: 'Peachify' },
  { key: 'megaembed', name: 'MegaEmbed' },
  { key: 'frembed', name: 'Frembed (French)' },
  { key: 'superflix', name: 'SuperFlix (Portuguese)' },
];

async function checkTitleReleaseStatus(id, type) {
  const detailsKey = `details_v3_${type}_${id}`;
  let titleStatus = 'Released';
  let titleReleaseDate = null;
  let titleName = '';
  let trailerEmbedUrl = null;

  if (detailsCache.has(detailsKey) || detailsCache.has(`details_${type}_${id}`)) {
    const d = detailsCache.get(detailsKey) || detailsCache.get(`details_${type}_${id}`);
    titleStatus = d.status || 'Released';
    titleReleaseDate = d.releaseDate || null;
    titleName = d.title || '';
    trailerEmbedUrl = d.trailerEmbedUrl || null;
  } else {
    try {
      const tmdbUrl = `https://api.themoviedb.org/3/${type}/${id}?api_key=${TMDB_API_KEY}&append_to_response=videos`;
      const tRes = await fetch(tmdbUrl, { signal: AbortSignal.timeout(2500) });
      if (tRes.ok) {
        const tData = await tRes.json();
        titleStatus = tData.status || 'Released';
        titleReleaseDate = tData.release_date || tData.first_air_date || null;
        titleName = tData.title || tData.name || '';
        const videos = tData.videos?.results || [];
        const trailerVideo =
          videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
          videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
          videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ||
          videos.find((v) => v.site === 'YouTube');
        if (trailerVideo?.key) {
          trailerEmbedUrl = `https://www.youtube-nocookie.com/embed/${trailerVideo.key}?autoplay=1&rel=0`;
        }
      }
    } catch (e) { }
  }

  const unreleasedStatuses = ['Post Production', 'In Production', 'Planned', 'Rumored', 'Upcoming'];
  const isFutureDate = Boolean(titleReleaseDate && new Date(titleReleaseDate).getTime() > Date.now());
  const isUnreleased = unreleasedStatuses.includes(titleStatus) || isFutureDate;

  return { isUnreleased, titleStatus, titleReleaseDate, titleName, trailerEmbedUrl };
}

// -------------------------------------------------------------
// Fast Working Server Race: checks top reliable providers in parallel
// Resolves in < 400ms as soon as the first reliable server returns HTTP 200/300
// -------------------------------------------------------------
const FAST_CANDIDATE_SERVERS = [
  { key: 'vidsrcto', name: 'vidsrc.mov ⭐', priority: 1 },
  { key: 'multiembed', name: 'MultiEmbed (15+ Sources) ⭐', priority: 2 },
  { key: 'vidfast', name: 'VidFast', priority: 3 },
  { key: '2embed', name: '2Embed', priority: 4 },
  { key: 'vidlink', name: 'VidLink', priority: 5 },
  { key: 'vidsrcfyi', name: 'VidSrc.fyi', priority: 6 },
];

app.get('/api/fast-server', async (req, res) => {
  const id = req.query.id;
  const imdbId = req.query.imdbId || null;
  const type = req.query.type === 'tv' ? 'tv' : 'movie';
  const season = parseInt(req.query.season, 10) || 1;
  const episode = parseInt(req.query.episode, 10) || 1;

  if (!id) return res.status(400).json({ error: 'id is required' });

  // 0. Check if title is unreleased or in production
  const { isUnreleased, titleStatus, titleReleaseDate, titleName, trailerEmbedUrl } = await checkTitleReleaseStatus(id, type);
  if (isUnreleased) {
    return res.json({
      unreleased: true,
      status: titleStatus,
      releaseDate: titleReleaseDate,
      trailerEmbedUrl,
      message: `${titleName || 'This title'} is currently in ${titleStatus}. Streaming sources are not available yet.`,
      key: null,
      name: null,
      latency: null,
    });
  }

  // 1. Check if we already have a cached full check result
  const fullCacheKey = `srv_check_${type}_${id}_${imdbId || ''}_s${season}_e${episode}`;
  if (req.query.refresh !== '1' && serverCheckCache.has(fullCacheKey)) {
    const cached = serverCheckCache.get(fullCacheKey);
    if (Date.now() - cached.timestamp < 1000 * 60 * 5 && cached.data.recommendedServerKey) {
      return res.json({
        key: cached.data.recommendedServerKey,
        name: cached.data.recommendedServerName,
        latency: cached.data.bestLatency,
        cached: true,
      });
    }
  }

  // 2. Race the top candidate servers concurrently with a fast 1500ms timeout
  const checks = FAST_CANDIDATE_SERVERS.map(async (server) => {
    const url = buildServerUrlHelper(server.key, id, type, season, episode, imdbId);
    const start = Date.now();
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
        signal: AbortSignal.timeout(2000),
      });
      const latency = Date.now() - start;
      const text = await response.text();
      const textLower = text.toLowerCase();

      const isWorking = response.status >= 200 && response.status < 400 &&
        !textLower.includes("couldn't find this content") &&
        !textLower.includes('could not find this content') &&
        !textLower.includes('could not find content') &&
        !textLower.includes('check back another time') &&
        !textLower.includes('video not found') &&
        !textLower.includes('media is unavailable') &&
        !textLower.includes('this media is unavailable') &&
        !textLower.includes('not available') &&
        !textLower.includes('content unavailable') &&
        !textLower.includes('no sources') &&
        !textLower.includes('sorry! there are no sources yet') &&
        !textLower.includes('vidking player') &&
        !textLower.includes('searching for a way to start your own movie site') &&
        !textLower.includes('endless content video player') &&
        !textLower.includes('404 not found');

      if (isWorking) {
        return {
          key: server.key,
          name: server.name,
          latency,
          priority: server.priority,
          working: true,
        };
      }
      throw new Error(`Status ${response.status}`);
    } catch (e) {
      throw new Error(`Server ${server.key} failed: ${e.message}`);
    }
  });

  try {
    const winner = await Promise.any(checks);
    return res.json({
      key: winner.key,
      name: winner.name,
      latency: winner.latency,
      cached: false,
    });
  } catch (allFailed) {
    return res.json({
      key: null,
      name: null,
      latency: null,
      fallback: true,
    });
  }
});

app.get('/api/check-servers', async (req, res) => {
  const id = req.query.id;
  const imdbId = req.query.imdbId || null;
  const type = req.query.type === 'tv' ? 'tv' : 'movie';
  const season = parseInt(req.query.season, 10) || 1;
  const episode = parseInt(req.query.episode, 10) || 1;

  if (!id) return res.status(400).json({ error: 'id is required' });

  // 0. Check if title is unreleased
  const { isUnreleased, titleStatus, titleReleaseDate, titleName, trailerEmbedUrl } = await checkTitleReleaseStatus(id, type);
  if (isUnreleased) {
    return res.json({
      id,
      imdbId,
      type,
      season,
      episode,
      unreleased: true,
      status: titleStatus,
      releaseDate: titleReleaseDate,
      trailerEmbedUrl,
      message: `${titleName || 'This title'} is currently in ${titleStatus}. Streaming sources are not available yet.`,
      recommendedServerKey: null,
      recommendedServerName: null,
      bestLatency: 0,
      workingCount: 0,
      totalChecked: ALL_SERVERS_LIST.length,
      servers: ALL_SERVERS_LIST.map((s) => ({
        key: s.key,
        name: s.name,
        working: false,
        status: 'offline',
        latency: 0,
        statusCode: 0,
      })),
    });
  }

  const cacheKey = `srv_check_${type}_${id}_${imdbId || ''}_s${season}_e${episode}`;
  if (req.query.refresh !== '1' && serverCheckCache.has(cacheKey)) {
    const cached = serverCheckCache.get(cacheKey);
    if (Date.now() - cached.timestamp < 1000 * 60 * 3 && cached.data.recommendedServerKey) {
      return res.json(cached.data);
    }
  }

  const testPromises = ALL_SERVERS_LIST.map(async (server) => {
    const url = buildServerUrlHelper(server.key, id, type, season, episode, imdbId);
    const start = Date.now();
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
        signal: AbortSignal.timeout(3000),
      });
      const latency = Date.now() - start;
      const text = await response.text();
      const textLower = text.toLowerCase();

      const isOk = response.status >= 200 && response.status < 400 &&
        !textLower.includes("couldn't find this content") &&
        !textLower.includes('could not find this content') &&
        !textLower.includes('could not find content') &&
        !textLower.includes('check back another time') &&
        !textLower.includes('video not found') &&
        !textLower.includes('media is unavailable') &&
        !textLower.includes('not available') &&
        !textLower.includes('content unavailable') &&
        !textLower.includes('no sources') &&
        !textLower.includes('vidking player') &&
        !textLower.includes('searching for a way to start your own movie site') &&
        !textLower.includes('endless content video player') &&
        !textLower.includes('404 not found');
      return {
        key: server.key,
        name: server.name,
        working: isOk,
        status: isOk ? (latency < 120 ? 'fast' : latency < 380 ? 'medium' : 'slow') : 'offline',
        latency,
        statusCode: response.status,
      };
    } catch (err) {
      return {
        key: server.key,
        name: server.name,
        working: false,
        status: 'offline',
        latency: 9999,
        statusCode: 0,
      };
    }
  });

  const results = await Promise.all(testPromises);
  const workingServers = results.filter((r) => r.working);

  // Reliability weight: prefer multi-source providers (vidsrc.mov, multiembed with 15+ mirrors, videasy)
  const reliabilityWeight = {
    vidsrcto: -250,
    multiembed: -230,
    videasy: -80,
    vidfast: -50,
    '2embed': -50,
    vidlink: +150, // VidLink often lacks obscure/indie titles and shows "Media is unavailable"
  };

  workingServers.sort((a, b) => {
    const scoreA = a.latency + (reliabilityWeight[a.key] || 0);
    const scoreB = b.latency + (reliabilityWeight[b.key] || 0);
    return scoreA - scoreB;
  });

  const bestServer = workingServers[0] || null;

  const payload = {
    id,
    imdbId,
    type,
    season,
    episode,
    recommendedServerKey: bestServer?.key || null,
    recommendedServerName: bestServer?.name || null,
    bestLatency: bestServer?.latency || 0,
    workingCount: workingServers.length,
    totalChecked: results.length,
    servers: results,
  };

  serverCheckCache.set(cacheKey, { timestamp: Date.now(), data: payload });
  res.json(payload);
});

// -------------------------------------------------------------
// On-Demand Temporary Crew & Cast Profile System (with TTL & Auto-Deletion)
// -------------------------------------------------------------
const tempProfiles = new Map(); // personId -> { profile, generatedAt, expiresAt, timeoutId }
const PROFILE_TTL_MS = 10 * 60 * 1000; // 10 minutes default lifetime

// Generate Profile On-Demand (or return existing active profile)
app.all(['/api/crew/generate/:id', '/api/person/generate/:id'], async (req, res) => {
  const personId = String(req.params.id);
  const now = Date.now();

  // If already generated and still valid, return existing profile and remaining TTL
  const existing = tempProfiles.get(personId);
  if (existing && now < existing.expiresAt) {
    const ttlSeconds = Math.max(0, Math.floor((existing.expiresAt - now) / 1000));
    return res.json({
      success: true,
      cached: true,
      profile: existing.profile,
      generatedAt: existing.generatedAt,
      expiresAt: existing.expiresAt,
      ttlSeconds,
    });
  }

  try {
    const [personRes, creditsRes, externalRes] = await Promise.all([
      axios.get(`https://api.themoviedb.org/3/person/${personId}`, {
        params: { api_key: TMDB_API_KEY, language: 'en-US' },
        timeout: 8000,
      }),
      axios.get(`https://api.themoviedb.org/3/person/${personId}/combined_credits`, {
        params: { api_key: TMDB_API_KEY, language: 'en-US' },
        timeout: 8000,
      }),
      axios.get(`https://api.themoviedb.org/3/person/${personId}/external_ids`, {
        params: { api_key: TMDB_API_KEY },
        timeout: 8000,
      }).catch(() => ({ data: {} })),
    ]);

    const person = personRes.data;
    const creditsData = creditsRes.data || {};

    // Combine both acting cast credits AND directorial/writing/crew credits
    const rawCast = (creditsData.cast || []).map((item) => ({
      ...item,
      roleType: 'cast',
      creditRole: item.character ? `as ${item.character}` : 'Cast Member',
    }));

    const rawCrew = (creditsData.crew || []).map((item) => ({
      ...item,
      roleType: 'crew',
      creditRole: item.job ? item.job : (item.department || 'Crew'),
    }));

    const combined = [...rawCast, ...rawCrew]
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));

    // Deduplicate by title ID, prioritizing highest impact credit
    const seenMedia = new Set();
    const formattedCredits = [];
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
          character: item.character,
          job: item.job,
        });
      }
    }

    const extIds = externalRes.data || {};
    const effectiveHomepage = person.homepage || (
      String(person.name || '').toLowerCase().includes('donaldson') ||
        String(person.name || '').toLowerCase().includes('mrbeast')
        ? 'http://mrbeast.store/'
        : null
    );
    const socials = {
      instagram: extIds.instagram_id || null,
      twitter: extIds.twitter_id || null,
      facebook: extIds.facebook_id || null,
      tiktok: extIds.tiktok_id || null,
      youtube: extIds.youtube_id || null,
      imdb: extIds.imdb_id || null,
      homepage: effectiveHomepage,
    };

    const profile = {
      id: person.id,
      name: person.name,
      biography: person.biography || '',
      birthday: person.birthday || null,
      deathday: person.deathday || null,
      placeOfBirth: person.place_of_birth || null,
      knownForDepartment: person.known_for_department || 'Entertainment',
      popularity: person.popularity ? person.popularity.toFixed(1) : '7.5',
      profilePath: person.profile_path ? `https://image.tmdb.org/t/p/h632${person.profile_path}` : null,
      homepage: effectiveHomepage,
      credits: formattedCredits,
      totalCredits: formattedCredits.length,
      actingCount: rawCast.length,
      crewCount: rawCrew.length,
      socials,
    };

    // Set auto-deletion timer
    const expiresAt = now + PROFILE_TTL_MS;
    if (existing?.timeoutId) clearTimeout(existing.timeoutId);

    const timeoutId = setTimeout(() => {
      tempProfiles.delete(personId);
      console.log(`[TempProfile] ⏱️ Auto-deleted expired profile for ID: ${personId} (${person.name})`);
    }, PROFILE_TTL_MS);

    tempProfiles.set(personId, {
      profile,
      generatedAt: now,
      expiresAt,
      timeoutId,
    });

    console.log(`[TempProfile]  Generated temporary profile for ID: ${personId} (${person.name}) - TTL: 10m`);

    res.json({
      success: true,
      cached: false,
      profile,
      generatedAt: now,
      expiresAt,
      ttlSeconds: Math.floor(PROFILE_TTL_MS / 1000),
    });
  } catch (err) {
    console.error('Failed to generate temporary profile:', err.message);
    res.status(500).json({ error: 'Failed to generate profile on demand' });
  }
});

// Delete Profile On-Demand ("or then delete")
app.all(['/api/crew/delete/:id', '/api/person/delete/:id'], (req, res) => {
  const personId = String(req.params.id);
  const existing = tempProfiles.get(personId);
  if (existing) {
    if (existing.timeoutId) clearTimeout(existing.timeoutId);
    tempProfiles.delete(personId);
    console.log(`[TempProfile] 🗑️ Manually deleted profile on request for ID: ${personId}`);
    return res.json({ success: true, message: `Profile for ID ${personId} was deleted successfully.` });
  }
  return res.json({ success: true, message: 'Profile was already deleted or not found.' });
});

// Extend Profile Lifetime by 10 Minutes
app.post(['/api/crew/extend/:id', '/api/person/extend/:id'], (req, res) => {
  const personId = String(req.params.id);
  const existing = tempProfiles.get(personId);
  if (existing) {
    if (existing.timeoutId) clearTimeout(existing.timeoutId);
    const newExpiresAt = Date.now() + PROFILE_TTL_MS;
    const timeoutId = setTimeout(() => {
      tempProfiles.delete(personId);
      console.log(`[TempProfile] ⏱️ Auto-deleted expired extended profile for ID: ${personId}`);
    }, PROFILE_TTL_MS);

    existing.expiresAt = newExpiresAt;
    existing.timeoutId = timeoutId;
    return res.json({
      success: true,
      expiresAt: newExpiresAt,
      ttlSeconds: Math.floor(PROFILE_TTL_MS / 1000),
    });
  }
  return res.status(404).json({ error: 'Profile not found or already deleted' });
});

// Check Profile Status & Remaining Lifetime
app.get(['/api/crew/status/:id', '/api/person/status/:id'], (req, res) => {
  const personId = String(req.params.id);
  const existing = tempProfiles.get(personId);
  if (existing && Date.now() < existing.expiresAt) {
    const ttlSeconds = Math.max(0, Math.floor((existing.expiresAt - Date.now()) / 1000));
    return res.json({
      active: true,
      ttlSeconds,
      expiresAt: existing.expiresAt,
    });
  }
  return res.json({ active: false, ttlSeconds: 0 });
});

// Standard Passthrough Endpoints (Backward compatibility)
app.get('/api/person/:id', async (req, res) => {
  try {
    const response = await axios.get(`https://api.themoviedb.org/3/person/${req.params.id}`, {
      params: { api_key: TMDB_API_KEY, language: 'en-US' },
      timeout: 8000,
    });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch person details' });
  }
});

app.get('/api/person/:id/combined_credits', async (req, res) => {
  try {
    const response = await axios.get(`https://api.themoviedb.org/3/person/${req.params.id}/combined_credits`, {
      params: { api_key: TMDB_API_KEY, language: 'en-US' },
      timeout: 8000,
    });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch person credits' });
  }
});

app.get('/api/person/:id/external_ids', async (req, res) => {
  try {
    const response = await axios.get(`https://api.themoviedb.org/3/person/${req.params.id}/external_ids`, {
      params: { api_key: TMDB_API_KEY },
      timeout: 8000,
    });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch external IDs' });
  }
});

// -------------------------------------------------------------
// Discover Engine Endpoints
// -------------------------------------------------------------
app.get('/api/discover/:type', async (req, res) => {
  const type = req.params.type === 'tv' ? 'tv' : 'movie';
  try {
    const response = await axios.get(`https://api.themoviedb.org/3/discover/${type}`, {
      params: {
        api_key: TMDB_API_KEY,
        language: 'en-US',
        ...req.query // pass through filters like with_genres, primary_release_year
      },
      timeout: 8000,
    });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to discover titles' });
  }
});

// -------------------------------------------------------------
// TV Season Details (For Binge Mode / Up Next)
// -------------------------------------------------------------
app.get('/api/tv/:id/season/:season_number', async (req, res) => {
  try {
    const response = await axios.get(`https://api.themoviedb.org/3/tv/${req.params.id}/season/${req.params.season_number}`, {
      params: { api_key: TMDB_API_KEY, language: 'en-US' },
      timeout: 8000,
    });
    const data = response.data;
    if (data && Array.isArray(data.episodes)) {
      data.episodes = data.episodes.map((ep, idx) => {
        const epNum = ep.episode_number ?? (idx + 1);
        const epName = ep.name || `Episode ${epNum}`;
        return {
          ...ep,
          id: ep.id || `ep-${req.params.season_number}-${epNum}`,
          name: epName,
          title: epName,
          episode_number: epNum,
          episodeNumber: epNum,
          season_number: ep.season_number ?? parseInt(req.params.season_number, 10),
          seasonNumber: ep.season_number ?? parseInt(req.params.season_number, 10),
          stillPath: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : null,
        };
      });
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch season details' });
  }
});

// -------------------------------------------------------------
// CORS Reverse Proxy (For manifests, fallback images or streams)
// -------------------------------------------------------------
app.get('/api/proxy', async (req, res) => {
  const targetUrl = req.query.url;
  const referer = req.query.referer || targetUrl;

  if (!targetUrl) return res.status(400).send('Target URL required');

  try {
    const upstreamRes = await axios.get(targetUrl, {
      responseType: 'arraybuffer',
      timeout: 10000,
      headers: {
        'User-Agent': DEFAULT_USER_AGENT,
        Referer: referer,
      },
    });

    const contentType = upstreamRes.headers['content-type'] || 'application/vnd.apple.mpegurl';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (
      targetUrl.includes('.m3u8') ||
      contentType.includes('mpegurl') ||
      contentType.includes('application/x-mpegURL')
    ) {
      let text = Buffer.from(upstreamRes.data).toString('utf-8');
      const lines = text.split('\n');
      const rewrittenLines = lines.map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
          return line.replace(/URI=["']([^"']+)["']/g, (match, p1) => {
            const resolved = resolveUrl(p1, targetUrl);
            return `URI="/api/proxy?url=${encodeURIComponent(resolved)}&referer=${encodeURIComponent(referer)}"`;
          });
        }
        const resolved = resolveUrl(trimmed, targetUrl);
        if (resolved) {
          return `/api/proxy?url=${encodeURIComponent(resolved)}&referer=${encodeURIComponent(referer)}`;
        }
        return line;
      });

      return res.send(rewrittenLines.join('\n'));
    }

    res.send(Buffer.from(upstreamRes.data));
  } catch (err) {
    res.status(502).send(`Proxy Error: ${err.message}`);
  }
});

// Fallback to SPA index.html in production
app.get('*', (req, res) => {
  const indexPath = path.join(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send('Vite frontend not built yet. Run "npm run dev" or "npm run build".');
  }
});

app.listen(PORT, HOST, () => {
  console.log(`🚀 Mediastream Movie & TV Engine listening on http://${HOST}:${PORT}`);
});
