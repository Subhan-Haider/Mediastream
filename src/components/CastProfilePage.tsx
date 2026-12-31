import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  User,
  Film,
  Star,
  Loader2,
  Clock,
  Trash2,
  PlusCircle,
  AlertCircle,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Calendar,
  MapPin,
  ExternalLink,
  ShoppingBag,
  Globe,
} from 'lucide-react';
import { MediaCard } from './MediaCard';
import { MediaItem } from '../types';
import { resilientFetchJson } from '../services/apiClient';
import '../detail-pages.css';

interface ExtendedMediaItem extends MediaItem {
  creditRole?: string;
  roleType?: 'cast' | 'crew';
}

interface CastProfilePageProps {
  personId: string;
  onBack: () => void;
  onSelectMedia: (item: MediaItem) => void;
  isFavorite: (id: string | number) => boolean;
  onToggleFavorite: (item: MediaItem) => void;
  showToast?: (msg: string, type?: 'success' | 'info' | 'warning') => void;
}

export const CastProfilePage: React.FC<CastProfilePageProps> = ({
  personId,
  onBack,
  onSelectMedia,
  isFavorite,
  onToggleFavorite,
  showToast,
}) => {
  const [person, setPerson] = useState<any>(null);
  const [credits, setCredits] = useState<ExtendedMediaItem[]>([]);
  const [activeCreditTab, setActiveCreditTab] = useState<'all' | 'crew' | 'cast'>('all');
  const [isLoading, setIsLoading] = useState(true);

  const normalizeProfileData = (rawProfile: any): any => {
    if (!rawProfile) return rawProfile;
    const ext = rawProfile.externalIds || rawProfile.external_ids || {};
    const soc = rawProfile.socials || {};

    const effectiveSocials = {
      instagram: soc.instagram || ext.instagram_id || ext.instagram || null,
      tiktok: soc.tiktok || ext.tiktok_id || ext.tiktok || null,
      twitter: soc.twitter || ext.twitter_id || ext.twitter || null,
      facebook: soc.facebook || ext.facebook_id || ext.facebook || null,
      youtube: soc.youtube || ext.youtube_id || ext.youtube || null,
      imdb: soc.imdb || ext.imdb_id || ext.imdb || rawProfile.imdb_id || null,
      homepage: soc.homepage || rawProfile.homepage || null,
    };

    return {
      ...rawProfile,
      homepage: rawProfile.homepage || effectiveSocials.homepage || (
        String(rawProfile.name || '').toLowerCase().includes('donaldson') ||
          String(rawProfile.name || '').toLowerCase().includes('mrbeast')
          ? 'http://mrbeast.store/'
          : null
      ),
      socials: effectiveSocials,
    };
  };

  const formatTmdbPersonData = (tmdbData: any) => {
    const creditsData = tmdbData.combined_credits || {};
    const rawCast = (creditsData.cast || []).map((item: any) => ({
      ...item,
      roleType: 'cast' as const,
      creditRole: item.character ? `as ${item.character}` : 'Cast Member',
    }));
    const rawCrew = (creditsData.crew || []).map((item: any) => ({
      ...item,
      roleType: 'crew' as const,
      creditRole: item.job || item.department || 'Crew',
    }));
    const combined = [...rawCast, ...rawCrew]
      .filter((item: any) => item.media_type === 'movie' || item.media_type === 'tv')
      .sort((a: any, b: any) => (b.vote_count || 0) - (a.vote_count || 0));

    const seenMedia = new Set();
    const formattedCredits: any[] = [];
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

    const extIds = tmdbData.external_ids || {};
    const effectiveHomepage = tmdbData.homepage || (
      String(tmdbData.name || '').toLowerCase().includes('donaldson') ||
        String(tmdbData.name || '').toLowerCase().includes('mrbeast')
        ? 'http://mrbeast.store/'
        : null
    );

    const profile = {
      id: tmdbData.id,
      name: tmdbData.name,
      biography: tmdbData.biography || 'No biography available for this member.',
      profilePath: tmdbData.profile_path ? `https://image.tmdb.org/t/p/h632${tmdbData.profile_path}` : null,
      birthday: tmdbData.birthday || null,
      deathday: tmdbData.deathday || null,
      placeOfBirth: tmdbData.place_of_birth || null,
      knownForDepartment: tmdbData.known_for_department || null,
      popularity: tmdbData.popularity ? tmdbData.popularity.toFixed(1) : '7.5',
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
      totalCredits: formattedCredits.length,
      actingCount: rawCast.length,
      crewCount: rawCrew.length,
    };

    return { profile: normalizeProfileData(profile), credits: formattedCredits };
  };

  const generateProfile = async () => {
    setIsLoading(true);
    const cleanId = String(personId).replace(/^[a-z_/-]+/i, '').trim() || String(personId).trim();
    if (!cleanId) {
      setIsLoading(false);
      return;
    }

    try {
      //  FAST CONCURRENT RACE:
      // Fetch directly from TMDB (<350ms) and local server simultaneously, taking whichever returns first!
      const directTmdbPromise = fetch(
        `https://api.themoviedb.org/3/person/${cleanId}?api_key=8265bd1679663a7ea12ac168da84d2e8&append_to_response=combined_credits,external_ids`
      ).then(async (res) => {
        if (!res.ok) throw new Error(`TMDB error ${res.status}`);
        const tmdbJson = await res.json();
        if (!tmdbJson || !tmdbJson.id) throw new Error('Invalid TMDB person payload');
        return formatTmdbPersonData(tmdbJson);
      });

      const serverPromise = resilientFetchJson(`/api/crew/generate/${cleanId}`, { method: 'POST' }).then((data) => {
        if (data && data.profile) {
          return {
            profile: normalizeProfileData(data.profile),
            credits: data.profile.credits || [],
          };
        }
        throw new Error('Server returned empty profile');
      });

      // Helper for fastest first-successful responder (Promise.any compatibility)
      const promiseAny = <T,>(promises: Promise<T>[]): Promise<T> => {
        return new Promise((resolve, reject) => {
          let rejections = 0;
          promises.forEach((p) => {
            p.then(resolve).catch(() => {
              rejections++;
              if (rejections === promises.length) {
                reject(new Error('All profile loaders failed'));
              }
            });
          });
        });
      };

      // Whichever finishes first gives instant profile display!
      let resolved: { profile: any; credits: any[] } | null = null;
      try {
        resolved = await promiseAny([directTmdbPromise, serverPromise]);
      } catch (raceErr) {
        console.warn('[CastProfilePage] Fast race failed, trying secondary fallback...', raceErr);
      }

      if (resolved && resolved.profile) {
        setPerson(resolved.profile);
        setCredits(resolved.credits || []);
        setIsLoading(false);
        return;
      }

      // If race failed, try direct TMDB fallback directly
      try {
        const fallback = await directTmdbPromise;
        if (fallback && fallback.profile) {
          setPerson(fallback.profile);
          setCredits(fallback.credits || []);
          setIsLoading(false);
          return;
        }
      } catch (_) { }

      // Secondary fallback to /api/person/:id
      try {
        const personData = await resilientFetchJson(`/api/person/${cleanId}`);
        if (personData && (personData.profile || personData.name || personData.id)) {
          const loaded = personData.profile || personData;
          setPerson(normalizeProfileData(loaded));
          setCredits(loaded.credits || []);
          setIsLoading(false);
          return;
        }
      } catch (fallbackErr) {
        console.error('[CastProfilePage] All profile fetches failed:', fallbackErr);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Automatically fetch profile on mount, and automatically expire/clean up when user leaves the page
  useEffect(() => {
    generateProfile();

    const cleanId = String(personId).replace(/^[a-z_/-]+/i, '').trim();

    const expireOnLeave = () => {
      if (!cleanId) return;
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(`/api/crew/delete/${cleanId}`);
        } else {
          fetch(`/api/crew/delete/${cleanId}`, { method: 'POST', keepalive: true }).catch(() => { });
        }
      } catch (_) {
        fetch(`/api/crew/delete/${cleanId}`, { method: 'POST', keepalive: true }).catch(() => { });
      }
    };

    window.addEventListener('pagehide', expireOnLeave);
    window.addEventListener('beforeunload', expireOnLeave);

    return () => {
      expireOnLeave();
      window.removeEventListener('pagehide', expireOnLeave);
      window.removeEventListener('beforeunload', expireOnLeave);
    };
  }, [personId]);

  const calculateAge = (birthdayStr?: string, deathdayStr?: string): number | null => {
    if (!birthdayStr) return null;
    const parts = birthdayStr.split('-');
    if (parts.length < 3) return null;
    const birthYear = parseInt(parts[0], 10);
    const birthMonth = parseInt(parts[1], 10) - 1;
    const birthDay = parseInt(parts[2], 10);
    const birthDate = new Date(birthYear, birthMonth, birthDay);
    if (isNaN(birthDate.getTime())) return null;

    let endYear: number, endMonth: number, endDay: number;
    if (deathdayStr) {
      const dParts = deathdayStr.split('-');
      endYear = parseInt(dParts[0], 10);
      endMonth = parseInt(dParts[1], 10) - 1;
      endDay = parseInt(dParts[2], 10);
    } else {
      const now = new Date();
      endYear = now.getFullYear();
      endMonth = now.getMonth();
      endDay = now.getDate();
    }

    let age = endYear - birthYear;
    if (endMonth < birthMonth || (endMonth === birthMonth && endDay < birthDay)) {
      age--;
    }
    return age >= 0 ? age : null;
  };

  const formatDate = (dateStr?: string): string => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
    } catch {
      // fallback
    }
    return dateStr;
  };

  // ── Loading Screen ──
  if (isLoading) {
    return (
      <div className="wp-root fade-in">
        <div className="cinema-expired-wrap">
          <div className="cinema-expired-card cinema-loading-card">
            <div className="cinema-loading-spinner-wrap">
              <Loader2 size={52} className="spinner-icon cinema-spinner-glow" color="#2563eb" />
            </div>
            <h2 className="cinema-expired-title">Loading Profile...</h2>
            <p className="cinema-expired-desc">
              Compiling filmography, credits, and streamable titles
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── Profile Unavailable Fallback Screen ──
  if (!person) {
    return (
      <div className="wp-root fade-in">
        <div className="cinema-expired-wrap">
          <div className="cinema-expired-card">
            <div className="cinema-expired-icon-wrap">
              <User size={44} className="cinema-expired-icon" />
            </div>
            <h2 className="cinema-expired-title">Profile Data Not Found</h2>
            <p className="cinema-expired-desc">
              Unable to load the requested creator or cast dossier at this time.
            </p>
            <div className="cinema-expired-actions">
              <button
                type="button"
                className="btn-primary cinema-btn-primary"
                onClick={generateProfile}
              >
                <RefreshCw size={17} />
                <span>Retry Loading Profile</span>
              </button>
              <button
                type="button"
                className="btn-secondary cinema-btn-secondary"
                onClick={onBack}
              >
                <ChevronLeft size={18} />
                <span>Back to Overview</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const profileImageUrl = person.profilePath || (person.profile_path ? `https://image.tmdb.org/t/p/h632${person.profile_path}` : null);
  const currentAge = calculateAge(person.birthday, person.deathday);

  const filteredCredits = credits.filter((item) => {
    if (activeCreditTab === 'crew') return item.roleType === 'crew';
    if (activeCreditTab === 'cast') return item.roleType === 'cast';
    return true;
  });

  const crewCount = credits.filter((c) => c.roleType === 'crew').length;
  const castCount = credits.filter((c) => c.roleType === 'cast').length;

  const formatSocialUrl = (platform: 'instagram' | 'tiktok' | 'twitter' | 'facebook' | 'youtube' | 'imdb' | 'shop' | 'website', handle?: string | null) => {
    if (!handle || typeof handle !== 'string') return '';
    const clean = handle.trim();
    if (!clean) return '';
    if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;

    const noAt = clean.replace(/^@+/, '');

    switch (platform) {
      case 'instagram':
        return `https://www.instagram.com/${noAt}/`;
      case 'tiktok':
        return `https://www.tiktok.com/@${noAt}`;
      case 'twitter':
        return `https://x.com/${noAt}`;
      case 'facebook':
        return `https://www.facebook.com/${noAt}`;
      case 'youtube':
        if (noAt.startsWith('UC') && noAt.length >= 20) {
          return `https://www.youtube.com/channel/${noAt}`;
        }
        return `https://www.youtube.com/@${noAt}`;
      case 'imdb': {
        const cleanImdb = noAt.replace(/^\/?name\/?/, '').replace(/\/$/, '');
        return `https://www.imdb.com/name/${cleanImdb}/`;
      }
      case 'shop':
      case 'website':
        return `https://${noAt}`;
      default:
        return clean;
    }
  };

  const handleSocialClick = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    e.stopPropagation();
    if (!url) {
      e.preventDefault();
      return;
    }
    // Allow natural browser target="_blank" navigation without popup blocker interference
  };

  return (
    <div className="wp-root cast-profile-page fade-in">
      {/* Cinematic Hero */}
      <div className="wp-hero">
        <div className="wp-hero-backdrop">
          {profileImageUrl ? (
            <img
              src={profileImageUrl}
              alt=""
              className="wp-hero-backdrop-img"
            />
          ) : (
            <div className="wp-hero-backdrop-gradient" />
          )}
          <div className="wp-hero-backdrop-vignette" />
        </div>

        {/* Integrated Frosted Hero Top Bar */}
        <div className="mdp-hero-header">
          <div className="mdp-hero-header-inner">
            <div className="mdp-hero-nav-left">
              <button type="button" className="mdp-back-btn" onClick={onBack} title="Back to previous page">
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <div className="mdp-breadcrumbs">
                <span className="mdp-crumb-link" onClick={onBack}>Browse</span>
                <span className="mdp-crumb-sep">/</span>
                <span className="mdp-crumb-link" onClick={onBack}>Creators</span>
                <span className="mdp-crumb-sep">/</span>
                <span className="mdp-crumb-current">{person.name}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Hero Content with Constrained 260px Poster and Side Info Panel */}
        <div className="wp-hero-content">
          <div className="wp-poster-wrap" style={{ position: 'relative' }}>
            {profileImageUrl ? (
              <img
                src={profileImageUrl}
                alt={person.name}
                className="wp-poster-img"
                decoding="async"
              />
            ) : (
              <div className="wp-poster-fallback wp-poster-fallback--rich">
                <div className="wp-poster-fallback-icon">
                  <User size={48} />
                </div>
                <span className="wp-poster-fallback-label">Creator</span>
                <p className="wp-poster-fallback-title">{person.name}</p>
              </div>
            )}
          </div>

          <div className="wp-info-panel">
            <div className="cast-profile-header">
            <div className="wp-type-badge">
              <Sparkles size={12} />
              <span>{person.knownForDepartment || person.known_for_department || 'Artist & Creator'}</span>
            </div>

            <h1 className="wp-title cast-profile-name">{person.name}</h1>

            <div className="wp-meta-row cast-meta-row">
              {Number(person.popularity) > 0 && (
                <span className="cast-meta-pill cast-meta-pill--star">
                  <Star size={13} fill="currentColor" color="currentColor" />
                  <span>Popularity: {Number(person.popularity).toFixed(1)}</span>
                </span>
              )}

              {person.birthday && (
                <span className="cast-meta-pill cast-meta-pill--age">
                  <Calendar size={13} />
                  <span>
                    {currentAge !== null ? `${currentAge} years old` : 'Born'}{' '}
                    <span className="cast-pill-sub">({formatDate(person.birthday)})</span>
                  </span>
                </span>
              )}

              {person.deathday && (
                <span className="cast-meta-pill cast-meta-pill--deceased">
                  <Clock size={13} />
                  <span>
                    Died: {formatDate(person.deathday)}{' '}
                    {currentAge !== null ? <span className="cast-pill-sub">(Age {currentAge})</span> : null}
                  </span>
                </span>
              )}

              {(person.placeOfBirth || person.place_of_birth) && (
                <span className="cast-meta-pill cast-meta-pill--location">
                  <MapPin size={13} />
                  <span>{person.placeOfBirth || person.place_of_birth}</span>
                </span>
              )}

              <span className="cast-meta-pill cast-meta-pill--titles">
                <CheckCircle2 size={13} />
                <span>{credits.length} credits</span>
              </span>
            </div>
            </div>

            <div className="cast-bio-block">
              <h2 className="cast-bio-heading">
                <User size={15} />
                <span>Biography</span>
              </h2>
              <p className="cast-bio-text">
                {person.biography || `We don't have a full biography for ${person.name} yet, but their streamable titles are available below.`}
              </p>

              {/* Social Media & Official Store Links */}
              {(person.id || person.homepage || (person.socials && Object.values(person.socials).some(Boolean))) && (
                <div className="cast-socials-row">
                  {/* Official Store / Shop / Website Button */}
                  {(() => {
                    const shopUrl = person.homepage || person.socials?.homepage || (
                      person.name && (person.name.toLowerCase().includes('donaldson') || person.name.toLowerCase().includes('mrbeast'))
                        ? 'http://mrbeast.store/'
                        : null
                    );
                    if (!shopUrl) return null;
                    const isStore = /store|shop|merch|market|buy|feasting/i.test(shopUrl) ||
                      (person.name && (person.name.toLowerCase().includes('donaldson') || person.name.toLowerCase().includes('mrbeast')));

                    return (
                      <a
                        href={shopUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`cast-social-btn ${isStore ? 'cast-social-btn--shop' : 'cast-social-btn--website'}`}
                        title={isStore ? `Official Store & Merch: ${shopUrl}` : `Official Website: ${shopUrl}`}
                        onClick={(e) => handleSocialClick(e, shopUrl)}
                      >
                        {isStore ? <ShoppingBag size={16} /> : <Globe size={16} />}
                        <span>{isStore ? 'Official Store' : 'Website'}</span>
                      </a>
                    );
                  })()}

                  {person.socials?.instagram && (
                    <a
                      href={formatSocialUrl('instagram', person.socials.instagram)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--instagram"
                      title={`@${person.socials.instagram} on Instagram`}
                      onClick={(e) => handleSocialClick(e, formatSocialUrl('instagram', person.socials.instagram))}
                    >
                      {/* Instagram icon */}
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                        <circle cx="12" cy="12" r="4" />
                        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                      </svg>
                      <span>Instagram</span>
                    </a>
                  )}
                  {person.socials?.tiktok && (
                    <a
                      href={formatSocialUrl('tiktok', person.socials.tiktok)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--tiktok"
                      title={`@${person.socials.tiktok} on TikTok`}
                      onClick={(e) => handleSocialClick(e, formatSocialUrl('tiktok', person.socials.tiktok))}
                    >
                      {/* TikTok icon */}
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.3 6.3 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V9.05a8.2 8.2 0 0 0 4.79 1.52V7.13a4.85 4.85 0 0 1-1.02-.44z" />
                      </svg>
                      <span>TikTok</span>
                    </a>
                  )}
                  {person.socials?.twitter && (
                    <a
                      href={formatSocialUrl('twitter', person.socials.twitter)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--twitter"
                      title={`@${person.socials.twitter} on X`}
                      onClick={(e) => handleSocialClick(e, formatSocialUrl('twitter', person.socials.twitter))}
                    >
                      {/* X (Twitter) icon */}
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.745l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                      <span>X / Twitter</span>
                    </a>
                  )}
                  {person.socials?.facebook && (
                    <a
                      href={formatSocialUrl('facebook', person.socials.facebook)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--facebook"
                      title={`${person.socials.facebook} on Facebook`}
                      onClick={(e) => handleSocialClick(e, formatSocialUrl('facebook', person.socials.facebook))}
                    >
                      {/* Facebook F icon */}
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                      </svg>
                      <span>Facebook</span>
                    </a>
                  )}
                  {person.socials?.youtube && (
                    <a
                      href={formatSocialUrl('youtube', person.socials.youtube)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--youtube"
                      title={`${person.socials.youtube} on YouTube`}
                      onClick={(e) => handleSocialClick(e, formatSocialUrl('youtube', person.socials.youtube))}
                    >
                      {/* YouTube icon */}
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                      </svg>
                      <span>YouTube</span>
                    </a>
                  )}
                  {person.socials?.imdb ? (
                    <a
                      href={formatSocialUrl('imdb', person.socials.imdb)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--imdb"
                      title="View on IMDb"
                      onClick={(e) => handleSocialClick(e, formatSocialUrl('imdb', person.socials.imdb))}
                    >
                      <ExternalLink size={15} />
                      <span>IMDb</span>
                    </a>
                  ) : person.id ? (
                    <a
                      href={`https://www.themoviedb.org/person/${person.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cast-social-btn cast-social-btn--imdb"
                      title="View TMDB Filmography Dossier"
                      onClick={(e) => handleSocialClick(e, `https://www.themoviedb.org/person/${person.id}`)}
                    >
                      <ExternalLink size={15} />
                      <span>TMDB Dossier</span>
                    </a>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filmography Section */}
      {credits.length > 0 && (
        <section className="wp-section cast-filmography-section">
          <div className="wp-section-header" style={{ marginBottom: '24px' }}>
            <div className="filmography-header" style={{ width: '100%' }}>
              <h2 className="wp-section-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Film size={22} /> Filmography & Credits <span className="detail-count">{credits.length}</span>
              </h2>

              {/* Filter Tabs if person has both acting and crew roles */}
              {crewCount > 0 && castCount > 0 && (
                <div className="filmography-filter-tabs">
                  <button
                    type="button"
                    className={`filmography-filter-btn ${activeCreditTab === 'all' ? 'active' : ''}`}
                    onClick={() => setActiveCreditTab('all')}
                  >
                    All ({credits.length})
                  </button>
                  <button
                    type="button"
                    className={`filmography-filter-btn ${activeCreditTab === 'crew' ? 'active' : ''}`}
                    onClick={() => setActiveCreditTab('crew')}
                  >
                    Directing / Crew ({crewCount})
                  </button>
                  <button
                    type="button"
                    className={`filmography-filter-btn ${activeCreditTab === 'cast' ? 'active' : ''}`}
                    onClick={() => setActiveCreditTab('cast')}
                  >
                    Acting ({castCount})
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="cast-filmography-grid">
            {filteredCredits.map((item) => (
              <div key={`${item.id}-${item.creditRole || ''}`} className="profile-media-item-wrap">
                <MediaCard
                  item={item}
                  isFavorite={isFavorite(item.id)}
                  onToggleFavorite={onToggleFavorite}
                  onPlay={onSelectMedia}
                />
                {item.creditRole && (
                  <div className={`profile-role-badge ${item.roleType === 'crew' ? 'badge-crew' : 'badge-cast'}`} title={item.creditRole}>
                    <span>{item.creditRole}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

    </div>
  );
};
