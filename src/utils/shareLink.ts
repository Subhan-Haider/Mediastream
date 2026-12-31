import type { MediaType } from '../types';

interface ShareLinkOptions {
  id: string;
  type: MediaType;
  view: 'movie' | 'watch';
  season?: number;
  episode?: number;
}

export function createShareLink({ id, type, view, season, episode }: ShareLinkOptions): string {
  const configuredSite = import.meta.env.VITE_PUBLIC_SITE_URL;
  const hostname = window.location.hostname;
  const localOrigin = hostname === 'localhost' || hostname === '[::1]' || hostname.endsWith('.local') ||
    /^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(hostname);
  const defaultSite = localOrigin ? 'https://movie.subhanh.com/' : `${window.location.origin}${window.location.pathname}`;
  let url = new URL(defaultSite);
  if (configuredSite) {
    try {
      const configured = new URL(configuredSite);
      if (configured.protocol === 'https:' || configured.protocol === 'http:') url = configured;
    } catch {
      // Use the current site's default if the deployment setting is invalid.
    }
  }

  const expiration = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
  const params = new URLSearchParams({ exp: String(expiration) });
  if (view === 'watch' && type === 'tv') {
    params.set('s', String(season || 1));
    params.set('e', String(episode || 1));
  }
  url.hash = `/${view}/${type}/${encodeURIComponent(id)}?${params}`;
  return url.toString();
}
