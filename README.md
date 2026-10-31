# 🎬 Mediastream - Next-Gen Cinema Streaming Engine

<div align="center">

<img src="public/logo-badge-256.png" alt="Mediastream Logo" width="130" />

### High-Performance Movie & TV Series Streaming Platform with 52 Redundant Server Providers, Real-Time Latency Benchmarking, and Built-In Ad Shield.

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Servers](https://img.shields.io/badge/Streaming%20Servers-52%20Live-f59e0b)](#-52-streaming-server-engine)
[![Privacy](https://img.shields.io/badge/Telemetry-Zero%20Tracking-10b981)](#-privacy-first--legal-compliance)

</div>

---

## 📖 Overview

**Mediastream** is a cinema streaming interface and distributed aggregator. It seamlessly connects users to over **52 streaming providers** with sub-second failover, real-time latency ping tests, continuous binge-watching playback, custom watchlists, and an aggressive client-side anti-popup shield.

---

## ✨ Key Features

### ⚡ 52 Redundant Streaming Servers
- **Multi-Server Switching**: Instantly switch between 52 global streaming mirrors if a source is buffered or blocked in your region.
- **Real-Time Latency Benchmark**: Pings server endpoints concurrently to recommend the lowest latency and highest stability source.
- **Failover & Auto-Recovery**: If a stream reports media unavailable, Mediastream automatically detects alternatives.

### 🛡️ Built-in Ad-Shield & Anti-Hijack Guard
- **uBlock-Inspired Protection**: Intercepts unauthorized `window.open` popup calls from third-party embed scripts.
- **Iframe Hijack Blocker**: Stops aggressive scripts from forcing parent window redirects.
- **Sandbox Security**: Runs embeds within controlled sandbox permissions (`allow-scripts allow-same-origin`).

### 📱 Universal Cross-Device Fullscreen Player
- **Universal Browser Support**: Native fullscreen with vendor prefixes (`webkit`, `moz`, `ms`).
- **iOS Safari Fallback**: Custom edge-to-edge cinema viewport mode for devices without native fullscreen API support.
- **Floating Controls**: Accessible exit fullscreen button, theater mode, and bookmark triggers.
- **Resume Playback**: Remembers playback progress and exact timestamps via `localStorage`.

### ⚡ Blazing Fast Cast & Crew Dossiers (~300ms)
- Concurrent racing engine querying TMDB endpoints directly alongside local proxy failovers.
- Delivers filmographies, directing credits, external social IDs, and biographical data in under 300ms.

### 🔍 Smart Search & Discovery
- Instant typeahead search with autocorrect suggestions.
- Media filters for Movies, TV Shows, Trending, and Curated Collections.
- Personalized recommendation engine based on watch history.

### 🌓 Cinema Dark & Light Themes
- Tailored color grading with warm gold/amber cinema accents.
- Responsive mobile drawer navigation and high-contrast accessibility.

---

## 🛰️ 52 Streaming Server Engine

Mediastream integrates 52 specialized streaming providers organized across 6 clusters:

| Cluster | Providers Included |
|---|---|
| **Tier 1 (High Performance)** | `vidsrc.mov`, `VidSrc.fyi`, `VIP (No ADS) ⭐`, `VidFast`, `VidUp`, `VidRock`, `Vidnest`, `VidLink`, `111Movies.net` |
| **Tier 2 (Multi-Mirrors)** | `MultiEmbed`, `MappleTV`, `MoviesAPI`, `VidZee`, `VidRift`, `Videm`, `VidSrc.sh`, `VidSrc.su`, `VidSrc.sbs`, `VidSrc.buzz` |
| **Tier 3 (Global & Regional)** | `APIPlayer`, `NontonGo`, `VidAPI.xyz`, `VidAPI.ru`, `VidCore.org`, `VidCore.io`, `VixSrc (Italian)`, `Strigil`, `CineSrc` |
| **Tier 4 (Alternative Feeds)** | `EmbedBandit`, `VidLux`, `VidSpark`, `WaveEmbed`, `Embed-API`, `NsrPlay (Portuguese)`, `VidZen`, `Cinextream`, `StreamVault` |
| **Tier 5 (Edge Mirrors)** | `YapGrid`, `VidBolt`, `Net79`, `EmbedMaster`, `Screenscape`, `RiveStream`, `Videasy.xyz`, `VidPhantom`, `2Embed` |
| **Tier 6 (Localized & Auto)** | `2Embed.online`, `AutoEmbed`, `Peachify`, `MegaEmbed`, `Frembed (French)`, `SuperFlix (Portuguese)` |

---

## 🛠️ Technology Stack

- **Frontend**: [React 18](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vitejs.dev/)
- **Styling**: Vanilla CSS3 with CSS Custom Properties, Glassmorphism, and responsive CSS Grid/Flexbox
- **Icons**: [Lucide React](https://lucide.dev/) & Custom Mediastream Vector Logo
- **Backend API**: [Node.js](https://nodejs.org/), [Express](https://expressjs.com/), [Axios](https://axios-http.com/)
- **Data Source**: [The Movie Database (TMDB) API](https://www.themoviedb.org/documentation/api)

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher

### Installation

1. **Clone or open the repository:**
   ```bash
   cd c:/Users/setup/Videos/Website/movie
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables (Optional):**
   Mediastream includes default development configurations. You can optionally set:
   ```env
   PORT=3001
   HOST=0.0.0.0
   TMDB_KEY=your_tmdb_api_key_here
   ```

---

## 💻 Running the Application

### Development Mode (Both Frontend + Backend)
Starts the Express API server on `http://localhost:3001` and Vite frontend on `http://localhost:5173` concurrently:
```bash
npm run dev
```

### Run Frontend Only
```bash
npm run dev:client
```

### Run Backend Server Only
```bash
npm run dev:server
```

### Production Build
Builds the optimized production client to `dist/`:
```bash
npm run build
```

### Preview Production Build
```bash
npm run preview
```

---

## 📁 Project Architecture

```
movie/
├── public/
│   ├── favicon.svg          # Mediastream Cinema Vector Favicon
│   ├── favicon.ico          # 32x32 multi-resolution fallback ICO
│   └── logo.svg             # Standalone master vector logo
├── src/
│   ├── components/
│   │   ├── BrandLogo.tsx        # Scalable Mediastream vector component
│   │   ├── BrowsePage.tsx       # Infinite scroll browse & catalog
│   │   ├── CastProfilePage.tsx  # Sub-300ms cast & crew dossier page
│   │   ├── ContinueWatching.tsx # Persistent watch progress shelf
│   │   ├── Footer.tsx           # Compact footer with branding & legal dialogs
│   │   ├── Header.tsx           # Engine status header
│   │   ├── HeroSearch.tsx       # Typeahead predictive search bar
│   │   ├── HeroSpotlight.tsx    # Featured title cinema backdrop
│   │   ├── LegalPage.tsx        # Terms, Privacy, DMCA & Disclaimers
│   │   ├── MediaCard.tsx        # Responsive poster card with rating & year
│   │   ├── MediaRow.tsx         # Horizontally scrolling curated category row
│   │   ├── MobileSidebar.tsx    # Mobile drawer navigation
│   │   ├── MovieDetailsPage.tsx # Overview, trailer, cast, and servers
│   │   ├── Navbar.tsx           # Global top navigation & search
│   │   ├── PlayerModal.tsx      # Modal player overlay
│   │   ├── Toast.tsx            # Floating toast notification system
│   │   └── WatchPage.tsx        # Core player page with 52-server switcher
│   ├── services/
│   │   ├── apiClient.ts             # Resilient TMDB & backend client
│   │   └── recommendationEngine.ts  # Watch-history personalized recommendations
│   ├── utils/
│   │   └── playbackStorage.ts       # LocalStorage playback state manager
│   ├── App.tsx                      # Root application & routing coordinator
│   ├── constants.ts                 # 52 server definitions & URL builders
│   ├── index.css                    # Complete cinematic stylesheet
│   ├── main.tsx                     # React application entry point
│   └── types.ts                     # TypeScript data contracts & models
├── index.html               # Main HTML entry with Anti-Redirect Shield
├── package.json             # Scripts & dependencies
├── server.js                # Express proxy, TMDB caching & server benchmark
├── tsconfig.json            # TypeScript compiler configuration
└── vite.config.ts           # Vite bundler configuration
```

---

## 🔌 API Endpoints (`server.js`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/check-servers` | Tests latency & availability across all 52 providers |
| `GET` | `/api/proxy` | Secure proxy for bypassing CORS restrictions |
| `GET` | `/api/person/:id` | Enriched cast/crew profile with credits and external links |
| `GET` | `/api/crew/generate` | Generates on-demand crew filmography dossiers |
| `GET` | `/api/health` | Backend status and cache statistics |

---

## 🔒 Privacy-First & Legal Compliance

- **Zero-Tracking**: Mediastream sets zero marketing, tracking, or cross-site fingerprinting cookies.
- **Client-Side Storage**: Watch history, custom watchlists, and resume timestamps are saved strictly inside your browser's `localStorage`.
- **Non-Hosting Declaration**: Mediastream does not host, upload, maintain, or control any multimedia files or streams. It operates strictly as an educational indexing interface that queries publicly available third-party video engines.

---

## 📄 License

This project is created for **educational and research purposes**. Please review local copyright laws before accessing third-party media sources.

