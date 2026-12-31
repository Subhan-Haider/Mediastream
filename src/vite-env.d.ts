/// <reference types="vite/client" />

interface Window {
  __mediastreamTrending?: Promise<{ results: import('./types').MediaItem[] } | null>;
}
