export function normalizeTitle(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Adjacent transpositions are a single edit, just like missing or extra letters.
function editDistance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, index) => [index]);
  rows[0] = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

export function titleMatchScore(query, title) {
  const normalizedQuery = normalizeTitle(query).slice(0, 120);
  const normalizedTitle = normalizeTitle(title).slice(0, 140);
  if (!normalizedQuery || !normalizedTitle) return 0;
  if (normalizedQuery === normalizedTitle) return 1;

  const compactQuery = normalizedQuery.replace(/ /g, '');
  const titleWords = normalizedTitle.split(' ');
  const queryWordCount = normalizedQuery.split(' ').length;
  const allowedEdits = compactQuery.length < 4 ? 0 : Math.min(5, Math.max(1, Math.floor(compactQuery.length * 0.25)));
  let best = 0;

  // Compare full titles and sequences of words within titles with subtitles.
  const candidates = new Set([normalizedTitle]);
  for (let start = 0; start < titleWords.length; start++) {
    for (let count = Math.max(1, queryWordCount - 1); count <= queryWordCount + 1; count++) {
      if (start + count <= titleWords.length) candidates.add(titleWords.slice(start, start + count).join(' '));
    }
  }

  for (const candidate of candidates) {
    const compact = candidate.replace(/ /g, '');
    if (Math.abs(compact.length - compactQuery.length) > allowedEdits) continue;
    const distance = editDistance(compactQuery, compact);
    if (distance > allowedEdits) continue;
    const score = 1 - distance / Math.max(compact.length, compactQuery.length) - (candidate === normalizedTitle ? 0 : 0.06);
    best = Math.max(best, score);
  }
  return best;
}

export function rankTitleMatches(query, items) {
  return items
    .map((item) => {
      const displayScore = titleMatchScore(query, item.title || item.name);
      const originalScore = titleMatchScore(query, item.original_title || item.original_name);
      return { item, score: Math.max(displayScore, originalScore - 0.14) };
    })
    .filter(({ score }) => score >= 0.7)
    .sort((a, b) => b.score - a.score || (b.item.popularity || 0) - (a.item.popularity || 0))
    .map(({ item }) => item);
}

export function getSearchCandidates(query, suggestions = []) {
  const normalized = normalizeTitle(query);
  const words = normalized.split(' ').filter(Boolean);
  const candidates = new Set();
  const add = (candidate) => {
    if (candidate && candidate.length >= 3 && candidate !== query.toLowerCase().trim()) candidates.add(candidate);
  };

  // Corrected phrases deserve priority over blind character variations.
  for (const suggestion of suggestions) {
    if (typeof suggestion !== 'string') continue;
    const cleaned = normalizeTitle(suggestion).replace(/\b(?:movie|movies|trailer|cast|watch|film|series|show|episodes|release date)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (titleMatchScore(normalized, cleaned) >= 0.65) add(cleaned);
  }
  add(normalized);
  add(normalized.replace(/ /g, ''));

  const orderedWords = [...words].sort((a, b) => b.length - a.length);
  for (const word of orderedWords) {
    if (words.length > 1 && word.length >= 3) add(word);
    if (word.length >= 5) {
      add(word.slice(0, Math.max(3, word.length - 2)));
      add(word.slice(0, Math.max(3, Math.ceil(word.length / 2))));
    }
  }

  const primary = [...candidates].slice(0, 12);
  // Preserve word boundaries when generating transposition/deletion variants.
  for (let wordIndex = 0; wordIndex < words.length; wordIndex++) {
    const word = words[wordIndex];
    if (word.length < 4 || word.length > 24) continue;
    for (let i = 0; i < word.length - 1; i++) {
      if (word[i] === word[i + 1]) continue;
      add(words.map((value, index) => index === wordIndex ? word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2) : value).join(' '));
    }
    for (let i = 0; i < word.length; i++) {
      add(words.map((value, index) => index === wordIndex ? word.slice(0, i) + word.slice(i + 1) : value).join(' '));
    }
  }

  return { primary, secondary: [...candidates].filter((candidate) => !primary.includes(candidate)).slice(0, 20) };
}
