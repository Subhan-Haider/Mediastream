import { ServerProvider, MediaType } from './types';

export const SERVER_PROVIDERS: ServerProvider[] = [
  // Row 1
  { name: 'vidsrc.mov', key: 'vidsrcto', badge: 'Primary HD' },
  { name: 'VidSrc.fyi', key: 'vidsrcfyi' },
  { name: 'VIP (No ADS) ⭐', key: 'vipnoads', badge: 'VIP Fast' },
  { name: 'VidFast', key: 'vidfast', badge: 'Ultra 4K' },
  { name: 'VidUp', key: 'vidup' },
  { name: 'VidRock', key: 'vidrock' },
  { name: 'Vidnest', key: 'vidnest' },
  { name: 'VidLink', key: 'vidlink', badge: 'Fast 4K' },
  { name: '111Movies.net', key: '111movies' },

  // Row 2
  { name: 'MultiEmbed', key: 'multiembed', badge: 'Multi-Mirror' },
  { name: 'MappleTV', key: 'mappletv' },
  { name: 'MoviesAPI', key: 'moviesapi' },
  { name: 'VidZee', key: 'vidzee' },
  { name: 'VidRift', key: 'vidrift' },
  { name: 'Videm', key: 'videm' },
  { name: 'VidSrc.sh', key: 'vidsrcsh' },
  { name: 'VidSrc.su', key: 'vidsrcsu' },
  { name: 'VidSrc.sbs', key: 'vidsrcsbs' },
  { name: 'VidSrc.buzz', key: 'vidsrcbuzz' },

  // Row 3
  { name: 'APIPlayer', key: 'apiplayer' },
  { name: 'NontonGo', key: 'nontongo' },
  { name: 'VidAPI.xyz', key: 'vidapixyz' },
  { name: 'VidAPI.ru', key: 'vidapiru' },
  { name: 'VidCore.org', key: 'vidcoreorg' },
  { name: 'VidCore.io', key: 'vidcoreio' },
  { name: 'VixSrc (Italian)', key: 'vixsrc' },
  { name: 'Strigil', key: 'strigil' },
  { name: 'CineSrc', key: 'cinesrc' },

  // Row 4
  { name: 'EmbedBandit', key: 'embedbandit' },
  { name: 'VidLux', key: 'vidlux' },
  { name: 'VidSpark', key: 'vidspark' },
  { name: 'WaveEmbed', key: 'waveembed' },
  { name: 'Embed-API', key: 'embedapi' },
  { name: 'NsrPlay (Portuguese)', key: 'nsrplay' },
  { name: 'VidZen', key: 'vidzen' },
  { name: 'Cinextream', key: 'cinextream' },
  { name: 'StreamVault', key: 'streamvault' },

  // Row 5
  { name: 'YapGrid', key: 'yapgrid' },
  { name: 'VidBolt', key: 'vidbolt' },
  { name: 'Net79', key: 'net79' },
  { name: 'EmbedMaster', key: 'embedmaster' },
  { name: 'Screenscape', key: 'screenscape' },
  { name: 'RiveStream', key: 'rivestream' },
  { name: 'Videasy.xyz', key: 'videasy', badge: 'High-Speed' },
  { name: 'VidPhantom', key: 'vidphantom' },
  { name: '2Embed', key: '2embed', badge: 'Global Mirror' },

  // Row 6
  { name: '2Embed.online', key: '2embedonline' },
  { name: 'AutoEmbed', key: 'autoembed' },
  { name: 'Peachify', key: 'peachify' },
  { name: 'MegaEmbed', key: 'megaembed' },
  { name: 'Frembed (French)', key: 'frembed' },
  { name: 'SuperFlix (Portuguese)', key: 'superflix' },
];

export function buildServerUrl(
  serverKey: string,
  media: { id: string; type: MediaType; season?: number; episode?: number; imdbId?: string | null; time?: number }
): string {
  const { id, type, imdbId, time } = media;
  const season = media.season || 1;
  const episode = media.episode || 1;

  const getRawUrl = (): string => {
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
  };

  let finalUrl = getRawUrl();
  if (time && time > 5) {
    const t = Math.floor(time);
    const sep = finalUrl.includes('?') ? '&' : '?';
    const providerStart = serverKey === 'vidsrcfyi' || serverKey === 'vidsrcto' ? `&startAt=${t}` : '';
    finalUrl = `${finalUrl}${sep}t=${t}&start=${t}${providerStart}#t=${t}`;
  }

  return finalUrl;
}

export const POPULAR_SUGGESTIONS = [
  'Stranger Things',
  'Interstellar',
  'Dune: Part Two',
  'Breaking Bad',
  'Moana 2',
  'Wednesday',
  'Deadpool & Wolverine',
  'Arcane',
  'Severance',
  'The Last of Us',
  'Gladiator II',
];
