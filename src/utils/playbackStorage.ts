/**
 * Utility functions for saving and retrieving movie & TV playback timestamps
 * so users can resume precisely where they left off.
 */

const PLAYBACK_PREFIX = 'Mediastream_playback_';

export interface PlaybackPosition {
  currentTime: number; // in seconds
  duration: number;    // in seconds
  progress: number;    // 0 - 100
  lastUpdated: number;
}

export function getPlaybackStorageKey(id: string | number, season = 1, episode = 1): string {
  return `${PLAYBACK_PREFIX}${id}_s${season}_e${episode}`;
}

export function formatPlaybackTime(totalSeconds: number): string {
  if (!totalSeconds || isNaN(totalSeconds) || totalSeconds < 0) return '0:00';
  const sec = Math.floor(totalSeconds);
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const remainingSeconds = sec % 60;

  const paddedSeconds = remainingSeconds < 10 ? `0${remainingSeconds}` : `${remainingSeconds}`;

  if (hours > 0) {
    const paddedMinutes = minutes < 10 ? `0${minutes}` : `${minutes}`;
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

export function formatRemainingTime(currentSec: number, durationSec: number): string {
  if (!durationSec || durationSec <= currentSec) return '';
  const diff = durationSec - currentSec;
  return `${formatPlaybackTime(diff)} remaining`;
}

export function getSavedPlayback(id: string | number, season = 1, episode = 1): PlaybackPosition | null {
  try {
    const key = getPlaybackStorageKey(id, season, episode);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.currentTime === 'number' && parsed.currentTime > 5) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to read playback time from localStorage:', err);
  }
  return null;
}

export function savePlayback(
  id: string | number,
  season = 1,
  episode = 1,
  currentTime: number,
  duration = 7200
): PlaybackPosition {
  const safeTime = Math.max(0, Math.floor(currentTime));
  const safeDuration = Math.max(safeTime, Math.floor(duration || 7200));
  const progress = safeDuration > 0 ? Math.min(100, Math.round((safeTime / safeDuration) * 100)) : 0;

  const data: PlaybackPosition = {
    currentTime: safeTime,
    duration: safeDuration,
    progress,
    lastUpdated: Date.now(),
  };

  try {
    const key = getPlaybackStorageKey(id, season, episode);
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed to save playback time to localStorage:', err);
  }

  return data;
}

export function clearPlayback(id: string | number, season = 1, episode = 1): void {
  try {
    const key = getPlaybackStorageKey(id, season, episode);
    localStorage.removeItem(key);
  } catch (err) {
    console.warn('Failed to clear playback time:', err);
  }
}
