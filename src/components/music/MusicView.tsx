import React, { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Heart,
  ListMusic,
  Music2,
  Plus,
  ThumbsUp,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { MusicItem, PlaylistItem, User } from '../../types';

interface MusicViewProps {
  currentUser: User;
}

const MOODS = [
  { id: 'all', label: 'Todos' },
  { id: 'chill', label: 'Chill' },
  { id: 'pop', label: 'Pop / K-Pop' },
  { id: 'energia', label: 'Energía' },
  { id: 'focus', label: 'Focus' },
  { id: 'fiesta', label: 'Fiesta' },
];

export const MusicView: React.FC<MusicViewProps> = ({ currentUser }) => {
  const [items, setItems] = useState<MusicItem[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [moodFilter, setMoodFilter] = useState('all');
  const [tab, setTab] = useState<'discover' | 'playlists' | 'votes' | 'favorites'>('discover');

  // Forms
  const [showRecModal, setShowRecModal] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recArtist, setRecArtist] = useState('');
  const [recAlbum, setRecAlbum] = useState('');
  const [recMood, setRecMood] = useState('chill');
  const [recProvider, setRecProvider] = useState('Spotify');
  const [recUrl, setRecUrl] = useState('');
  const [recType, setRecType] = useState('member_rec');
  const [recNote, setRecNote] = useState('');

  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [plTitle, setPlTitle] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [plMood, setPlMood] = useState('chill');

  const [addingTrackPlId, setAddingTrackPlId] = useState<number | null>(null);
  const [trTitle, setTrTitle] = useState('');
  const [trArtist, setTrArtist] = useState('');
  const [trUrl, setTrUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadMusic = async () => {
    try {
      const res = await apiFetch<{ items: MusicItem[]; playlists: PlaylistItem[] }>('/api/music');
      setItems(res.items || []);
      setPlaylists(res.playlists || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadMusic();
  }, []);

  const songOfDay = items.find((i) => i.itemType === 'song_of_day');
  const artistOfWeek = items.find((i) => i.itemType === 'artist_of_week');

  const filteredItems = useMemo(() => {
    return items.filter((i) => {
      if (tab === 'favorites' && !i.favoritedByMe) return false;
      if (tab === 'votes' && i.itemType !== 'vote_candidate' && i.itemType !== 'member_rec') return false;
      if (moodFilter !== 'all' && i.moodTag !== moodFilter) return false;
      return true;
    });
  }, [items, moodFilter, tab]);

  const filteredPlaylists = useMemo(() => {
    return moodFilter === 'all' ? playlists : playlists.filter((p) => p.mood === moodFilter);
  }, [playlists, moodFilter]);

  const handleVote = async (id: number) => {
    await apiFetch(`/api/music/${id}/vote`, { method: 'POST' });
    await loadMusic();
  };

  const handleFavorite = async (id: number) => {
    await apiFetch(`/api/music/${id}/favorite`, { method: 'POST' });
    await loadMusic();
  };

  const handleSubmitRecommendation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/music/recommend', {
        method: 'POST',
        body: JSON.stringify({
          title: recTitle,
          artist: recArtist,
          album: recAlbum,
          moodTag: recMood,
          provider: recProvider,
          externalUrl: recUrl,
          itemType: recType,
          note: recNote,
        }),
      });
      setShowRecModal(false);
      setRecTitle('');
      setRecArtist('');
      setRecAlbum('');
      setRecUrl('');
      setRecNote('');
      await loadMusic();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({ title: plTitle, description: plDesc, mood: plMood, isCollaborative: true }),
      });
      setShowPlaylistModal(false);
      setPlTitle('');
      setPlDesc('');
      await loadMusic();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddTrackToPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingTrackPlId) return;
    try {
      await apiFetch(`/api/playlists/${addingTrackPlId}/tracks`, {
        method: 'POST',
        body: JSON.stringify({ title: trTitle, artist: trArtist, externalUrl: trUrl }),
      });
      setAddingTrackPlId(null);
      setTrTitle('');
      setTrArtist('');
      setTrUrl('');
      await loadMusic();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#181528] dark:text-white">
            Música y Playlists
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Descubre, recomienda, vota y abre cada pista directamente en Spotify, YouTube Music o Apple Music.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowRecModal(true)}
            className="min-h-[42px] px-4 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Recomendar canción / álbum</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPlaylistModal(true)}
            className="min-h-[42px] px-4 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ListMusic className="w-4 h-4 text-sky-500" />
            <span>Nueva playlist</span>
          </button>
        </div>
      </div>

      {/* Featured Row: Song of Day & Artist of Week */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {songOfDay && (
          <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 flex items-center gap-4 shadow-sm">
            <img
              src={songOfDay.coverUrl || '/src/assets/images/playclouw_music_cover_1796159383049.jpg'}
              alt={songOfDay.title}
              referrerPolicy="no-referrer"
              className="w-24 h-24 rounded-2xl object-cover border border-violet-100 dark:border-violet-800 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                Canción del día
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-[#181528] dark:text-white truncate">
                {songOfDay.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 truncate">{songOfDay.artist}</p>
              <div className="mt-3 flex items-center gap-2">
                <a
                  href={songOfDay.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Abrir en {songOfDay.provider}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => handleFavorite(songOfDay.id)}
                  className="min-h-[36px] min-w-[36px] rounded-xl border border-violet-200 dark:border-violet-800 flex items-center justify-center"
                >
                  <Heart className={`w-4 h-4 ${songOfDay.favoritedByMe ? 'text-rose-500 fill-current' : 'text-slate-400'}`} />
                </button>
              </div>
            </div>
          </div>
        )}

        {artistOfWeek && (
          <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 flex items-center gap-4 shadow-sm">
            <img
              src={artistOfWeek.coverUrl || '/src/assets/images/playclouw_artist_portrait_1796159383408.jpg'}
              alt={artistOfWeek.artist}
              referrerPolicy="no-referrer"
              className="w-24 h-24 rounded-2xl object-cover border border-violet-100 dark:border-violet-800 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                Artista de la semana
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-[#181528] dark:text-white truncate">
                {artistOfWeek.artist}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
                {artistOfWeek.note}
              </p>
              <div className="mt-3">
                <a
                  href={artistOfWeek.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3.5 rounded-xl border border-violet-200 dark:border-violet-800 text-xs font-semibold text-violet-700 dark:text-violet-200 inline-flex items-center gap-1.5"
                >
                  <span>Explorar en {artistOfWeek.provider}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation & Mood Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] overflow-x-auto no-scrollbar">
          {[
            { id: 'discover', label: 'Descubrir y álbumes' },
            { id: 'playlists', label: 'Playlists colaborativas' },
            { id: 'votes', label: 'Votaciones' },
            { id: 'favorites', label: 'Mis favoritos' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMoodFilter(m.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border ${
                moodFilter === m.id
                  ? 'bg-violet-600 text-white border-violet-600'
                  : 'bg-white dark:bg-[#181528] border-violet-100 dark:border-violet-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {tab === 'playlists' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPlaylists.map((pl) => (
            <div
              key={pl.id}
              className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{pl.isCollaborative ? 'Playlist colaborativa' : 'Playlist'} · {pl.mood}</span>
                  <span className="font-mono-num">{pl.tracks.length} temas</span>
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-[#181528] dark:text-white">{pl.title}</h3>
                {pl.description && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{pl.description}</p>
                )}

                <div className="mt-4 space-y-2 max-h-52 overflow-y-auto">
                  {pl.tracks.length === 0 ? (
                    <p className="text-xs text-slate-400">Aún sin canciones. ¡Añade la primera!</p>
                  ) : (
                    pl.tracks.map((tr) => (
                      <a
                        key={tr.id}
                        href={tr.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] hover:bg-[#F3F0FF] px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#181528] dark:text-white truncate">
                            {tr.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {tr.artist} · por {tr.addedByAlias}
                          </p>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      </a>
                    ))
                  )}
                </div>
              </div>

              {pl.isCollaborative && (
                <button
                  type="button"
                  onClick={() => setAddingTrackPlId(pl.id)}
                  className="mt-4 w-full min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 text-xs font-semibold text-violet-700 dark:text-violet-200 hover:bg-violet-50 dark:hover:bg-violet-950/60 inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar canción</span>
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.length === 0 ? (
            <div className="md:col-span-2 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-8 text-center">
              <Music2 className="w-9 h-9 text-violet-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-500">
                No hay elementos musicales en esta vista todavía.
              </p>
            </div>
          ) : (
            filteredItems.map((item) => (
              <div
                key={item.id}
                className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {item.itemType === 'album_rec'
                        ? 'Álbum recomendado'
                        : item.itemType === 'vote_candidate'
                          ? 'Votación musical'
                          : 'Recomendación'}{' '}
                      · {item.moodTag}
                    </span>
                    <span>por {item.recommendedByAlias}</span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-[#181528] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {item.artist} {item.album ? `· ${item.album}` : ''}
                  </p>
                  {item.note && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{item.note}</p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-violet-100 dark:border-violet-900/50 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleVote(item.id)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                        item.votedByMe
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#F3F0FF] dark:bg-[#211D35] text-violet-900 dark:text-violet-100'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span className="font-mono-num">{item.votesCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFavorite(item.id)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                        item.favoritedByMe
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300'
                          : 'bg-[#FAF9FE] dark:bg-[#211D35] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${item.favoritedByMe ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <a
                    href={item.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3.5 rounded-xl border border-sky-200 dark:border-sky-800 text-xs font-semibold text-sky-700 dark:text-sky-200 inline-flex items-center gap-1.5"
                  >
                    <span>Escuchar ({item.provider})</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Recommend Song/Album Modal */}
      {showRecModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitRecommendation}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-violet-100 dark:border-violet-900 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#181528] dark:text-white">Recomendar música</h3>
              <button type="button" onClick={() => setShowRecModal(false)} className="p-2 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <input
              type="text"
              required
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Título de la canción o álbum"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={recArtist}
                onChange={(e) => setRecArtist(e.target.value)}
                placeholder="Artista"
                className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
              />
              <input
                type="text"
                value={recAlbum}
                onChange={(e) => setRecAlbum(e.target.value)}
                placeholder="Álbum (opcional)"
                className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={recType}
                onChange={(e) => setRecType(e.target.value)}
                className="min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-2.5 text-xs"
              >
                <option value="member_rec">Recomendación</option>
                <option value="album_rec">Álbum</option>
                <option value="vote_candidate">Votación</option>
                {currentUser.role === 'admin' && <option value="song_of_day">Canción del día</option>}
                {currentUser.role === 'admin' && <option value="artist_of_week">Artista semana</option>}
              </select>
              <select
                value={recMood}
                onChange={(e) => setRecMood(e.target.value)}
                className="min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-2.5 text-xs"
              >
                {MOODS.filter((m) => m.id !== 'all').map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
              <select
                value={recProvider}
                onChange={(e) => setRecProvider(e.target.value)}
                className="min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-2.5 text-xs"
              >
                <option value="Spotify">Spotify</option>
                <option value="YouTube Music">YouTube Music</option>
                <option value="Apple Music">Apple Music</option>
              </select>
            </div>
            <input
              type="url"
              required
              value={recUrl}
              onChange={(e) => setRecUrl(e.target.value)}
              placeholder="https://open.spotify.com/..."
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <input
              type="text"
              value={recNote}
              onChange={(e) => setRecNote(e.target.value)}
              placeholder="¿Por qué la recomiendas? (opcional)"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-violet-600 text-white text-sm font-semibold">
              Publicar en Música
            </button>
          </form>
        </div>
      )}

      {/* New Playlist Modal */}
      {showPlaylistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreatePlaylist}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-violet-100 dark:border-violet-900 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#181528] dark:text-white">Nueva playlist colaborativa</h3>
              <button type="button" onClick={() => setShowPlaylistModal(false)} className="p-2 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={plTitle}
              onChange={(e) => setPlTitle(e.target.value)}
              placeholder="Nombre de la playlist"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <input
              type="text"
              value={plDesc}
              onChange={(e) => setPlDesc(e.target.value)}
              placeholder="Descripción o temática"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <select
              value={plMood}
              onChange={(e) => setPlMood(e.target.value)}
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            >
              {MOODS.filter((m) => m.id !== 'all').map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-violet-600 text-white text-sm font-semibold">
              Crear playlist
            </button>
          </form>
        </div>
      )}

      {/* Add Track to Playlist Modal */}
      {addingTrackPlId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleAddTrackToPlaylist}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-violet-100 dark:border-violet-900 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#181528] dark:text-white">Agregar tema a playlist</h3>
              <button type="button" onClick={() => setAddingTrackPlId(null)} className="p-2 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={trTitle}
              onChange={(e) => setTrTitle(e.target.value)}
              placeholder="Título de la canción"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <input
              type="text"
              required
              value={trArtist}
              onChange={(e) => setTrArtist(e.target.value)}
              placeholder="Artista"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <input
              type="url"
              required
              value={trUrl}
              onChange={(e) => setTrUrl(e.target.value)}
              placeholder="https://open.spotify.com/..."
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <button type="submit" className="w-full min-h-[44px] rounded-2xl bg-violet-600 text-white text-sm font-semibold">
              Añadir a playlist
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
