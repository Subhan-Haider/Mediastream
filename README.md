<div align="center">
  <img src="public/mediastream-mark.png" width="76" height="76" alt="" />
  <h1>Mediastream</h1>
  <p>A movie and TV discovery app with a saved library, playback controls, and TV browser pairing.</p>
  <p><a href="https://mediastream.subhanh.com/">Open Mediastream</a> · <a href="#screenshots">Screenshots</a> · <a href="#local-development">Run locally</a></p>
</div>

[![Mediastream home page with a featured title and navigation](docs/screenshots/home.jpg)](docs/screenshots/home.jpg)

## What you can do

- Browse movies, TV shows, and curated collections. Search for titles and people, including close matches for misspelled titles.
- Save titles to a Watchlist and filter by movies or TV shows. Sort by recently saved or title A–Z.
- Open title details, browse cast and crew, and explore related titles and filmographies.
- Resume an episode from a saved position and switch sources from the watch page. Auto-Find uses provider availability checks, and resume accuracy depends on the selected player.
- Open [the TV pairing screen](https://mediastream.subhanh.com/tv) in a TV browser and enter its six-digit code in **Cast to TV**. The handoff includes the title, episode, selected source, and playback position.
- Switch between light and dark themes. On phones, use the navigation drawer and swipe through poster rows.

## Screenshots

The gallery uses the current local build with sample saved titles and playback history. Click any screenshot to view it at full size.

### Discover and save

| Movies | TV Shows |
| --- | --- |
| [![Movie catalog with genre filters and poster cards](docs/screenshots/movies.jpg)](docs/screenshots/movies.jpg) | [![TV catalog with genre filters and poster cards](docs/screenshots/tv-shows.jpg)](docs/screenshots/tv-shows.jpg) |

| Search | Watchlist |
| --- | --- |
| [![Search results with movie and TV filters](docs/screenshots/search.jpg)](docs/screenshots/search.jpg) | [![Watchlist with saved posters, filters, and sorting](docs/screenshots/watchlist.jpg)](docs/screenshots/watchlist.jpg) |

### Titles and people

| Movie details | Series details |
| --- | --- |
| [![Interstellar title page with synopsis and actions](docs/screenshots/movie-details.jpg)](docs/screenshots/movie-details.jpg) | [![Stranger Things title page with synopsis and cast](docs/screenshots/series-details.jpg)](docs/screenshots/series-details.jpg) |

[![Cast profile page showing a biography and filmography](docs/screenshots/cast-profile.jpg)](docs/screenshots/cast-profile.jpg)

### Watch and cast

| Watch page | Cast to TV |
| --- | --- |
| [![Watch page with a saved position, source selector, and episode controls](docs/screenshots/watch.jpg)](docs/screenshots/watch.jpg) | [![Cast to TV dialog with a clean TV address and pairing-code field](docs/screenshots/cast-to-tv.jpg)](docs/screenshots/cast-to-tv.jpg) |

### TV and phone layouts

| TV pairing | Mobile home |
| --- | --- |
| [![Light theme TV pairing screen with a six-digit code](docs/screenshots/tv-pairing.jpg)](docs/screenshots/tv-pairing.jpg) | <a href="docs/screenshots/mobile.jpg"><img src="docs/screenshots/mobile.jpg" width="185" alt="Phone layout with mobile navigation and featured title" /></a> |

<details>
<summary>Legal pages</summary>

| Terms of Service | Privacy Policy |
| --- | --- |
| [![Terms of Service page](docs/screenshots/terms.jpg)](docs/screenshots/terms.jpg) | [![Privacy Policy page](docs/screenshots/privacy.jpg)](docs/screenshots/privacy.jpg) |

| DMCA Notice | Non-Hosting Disclaimer |
| --- | --- |
| [![DMCA Notice page](docs/screenshots/dmca.jpg)](docs/screenshots/dmca.jpg) | [![Non-Hosting Disclaimer page](docs/screenshots/disclaimer.jpg)](docs/screenshots/disclaimer.jpg) |

</details>

## Local development

Use Node.js 22 or newer and npm.

```sh
git clone https://github.com/Subhan-Haider/Mediastream.git
cd Mediastream
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The development frontend proxies API requests to Express on port `3001`.

To build and run the production app locally, use the following commands and open [localhost:3001](http://localhost:3001).

```sh
npm run build
npm start
```

| Setting | Purpose |
| --- | --- |
| `TMDB_KEY` | Optional TMDB API key supplied to the Express process. |
| `HOST` | Express bind address. Defaults to `0.0.0.0`. |
| `PORT` | Express port when running `npm start`. Defaults to `3001`. |
| `VITE_PUBLIC_SITE_URL` | Optional public origin for share links, read by Vite at build time. See [.env.example](.env.example). |

Run `npx tsc --noEmit` to check TypeScript.

## Project map

| Location | Purpose |
| --- | --- |
| [src/App.tsx](src/App.tsx) | Navigation, page routing, and shared application state |
| [src/components/](src/components/) | Catalog, details, Watchlist, player, casting, and legal UI |
| [src/services/](src/services/) | API calls, title matching, and recommendations |
| [src/utils/playbackStorage.ts](src/utils/playbackStorage.ts) | Browser storage for resume positions |
| [server.js](server.js) | Express API, metadata requests, and production app serving |
| [server-health.js](server-health.js) | Source availability checks |
| [tv-casting.js](tv-casting.js) | TV pairing and playback commands |

Mediastream uses React, TypeScript, Vite, and Express. Catalog metadata and poster artwork come from [The Movie Database](https://www.themoviedb.org/).
