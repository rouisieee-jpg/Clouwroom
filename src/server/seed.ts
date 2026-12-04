import { db } from '../db/index.ts';
import {
  badges,
  conversationMembers,
  conversations,
  musicItems,
  playlists,
  playlistTracks,
  activities,
} from '../db/schema.ts';
import { count, eq, inArray } from 'drizzle-orm';

let seedPromise: Promise<void> | null = null;

export function ensureInitialTeamData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      console.error('Initial team seed skipped/error:', err);
      seedPromise = null;
    });
  }
  return seedPromise;
}

export async function ensureUserInDefaultChats(userId: number): Promise<number | null> {
  await ensureInitialTeamData();

  let [activitiesConv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.type, 'activities'));

  if (!activitiesConv) {
    const [created] = await db
      .insert(conversations)
      .values({
        type: 'activities',
        title: 'Actividades del Equipo',
      })
      .returning();
    activitiesConv = created;
  }

  let [generalConv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.type, 'general'));

  if (!generalConv) {
    const [created] = await db
      .insert(conversations)
      .values({
        type: 'general',
        title: 'Chat General del Equipo',
      })
      .returning();
    generalConv = created;
  }

  const defaultConvs = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(inArray(conversations.type, ['general', 'activities']));

  for (const conv of defaultConvs) {
    await db
      .insert(conversationMembers)
      .values({ conversationId: conv.id, userId })
      .onConflictDoNothing();
  }

  return activitiesConv?.id || null;
}

async function runSeed() {
  // 1. Seed Badges
  const defaultBadges = [
    {
      key: 'first_star',
      name: 'Primera Estrella',
      description: 'Completa tu primera actividad o partida válida en PLAYCLOUW.',
      iconName: 'Sparkles',
      category: 'estrellas',
      threshold: 1,
    },
    {
      key: 'five_stars',
      name: 'Brillo Lavanda',
      description: 'Alcanza 5 estrellas permanentes completando retos y juegos.',
      iconName: 'Star',
      category: 'estrellas',
      threshold: 5,
    },
    {
      key: 'ten_stars',
      name: 'Constelación',
      description: 'Suma 10 estrellas permanentes en tu historial auditable.',
      iconName: 'Crown',
      category: 'estrellas',
      threshold: 10,
    },
    {
      key: 'twenty_five_stars',
      name: 'Leyenda del Salón',
      description: 'Supera las 25 estrellas permanentes dentro del equipo.',
      iconName: 'Trophy',
      category: 'estrellas',
      threshold: 25,
    },
    {
      key: 'duo_spark',
      name: 'Dúo en Sintonía',
      description: 'Completa una partida cooperativa en modalidad de dúo.',
      iconName: 'Users',
      category: 'duos',
      threshold: 1,
    },
    {
      key: 'team_spirit',
      name: 'Espíritu de Equipo',
      description: 'Participa y finaliza una dinámica o juego grupal.',
      iconName: 'HeartHandshake',
      category: 'grupales',
      threshold: 1,
    },
    {
      key: 'creative_brush',
      name: 'Trazo Creativo',
      description: 'Publica tu primera obra en la galería del estudio de dibujo.',
      iconName: 'Palette',
      category: 'creatividad',
      threshold: 1,
    },
    {
      key: 'consistent_player',
      name: 'Constancia Clouw',
      description: 'Completa 5 partidas en la biblioteca de juegos.',
      iconName: 'Flame',
      category: 'juegos',
      threshold: 5,
    },
  ];

  for (const b of defaultBadges) {
    await db.insert(badges).values(b).onConflictDoNothing({ target: badges.key });
  }

  // 2. Ensure General Team Chat and Activities Chat exist
  const existingGeneral = await db
    .select()
    .from(conversations)
    .where(eq(conversations.type, 'general'));

  if (existingGeneral.length === 0) {
    await db.insert(conversations).values({
      type: 'general',
      title: 'Chat General del Equipo',
    });
  }

  const existingActivities = await db
    .select()
    .from(conversations)
    .where(eq(conversations.type, 'activities'));

  if (existingActivities.length === 0) {
    await db.insert(conversations).values({
      type: 'activities',
      title: 'Actividades del Equipo',
    });
  }

  // 3. Seed curated Music items if empty
  const [{ value: musicCount }] = await db.select({ value: count() }).from(musicItems);
  if (Number(musicCount) === 0) {
    await db.insert(musicItems).values([
      {
        title: 'Supernatural',
        artist: 'NewJeans',
        album: 'Supernatural EP',
        moodTag: 'pop',
        externalUrl: 'https://open.spotify.com/search/NewJeans%20Supernatural',
        provider: 'Spotify',
        itemType: 'song_of_day',
        coverUrl: '/src/assets/images/playclouw_music_cover_1796159383049.jpg',
        note: 'Ritmo fresco y nostálgico ideal para arrancar el día en equipo.',
      },
      {
        title: 'LE SSERAFIM',
        artist: 'LE SSERAFIM',
        album: 'CRAZY / EASY',
        moodTag: 'energia',
        externalUrl: 'https://music.youtube.com/search?q=LE+SSERAFIM',
        provider: 'YouTube Music',
        itemType: 'artist_of_week',
        coverUrl: '/src/assets/images/playclouw_artist_portrait_1796159383408.jpg',
        note: 'Artista destacada de la semana por su energía y estética escénica.',
      },
      {
        title: 'Lover (Live From Paris)',
        artist: 'Taylor Swift',
        album: 'Lover',
        moodTag: 'chill',
        externalUrl: 'https://open.spotify.com/search/Taylor%20Swift%20Lover',
        provider: 'Spotify',
        itemType: 'album_rec',
        coverUrl: '/src/assets/images/playclouw_music_cover_1796159383049.jpg',
        note: 'Álbum recomendado para sesiones de dibujo y acuarela.',
      },
      {
        title: 'APT.',
        artist: 'ROSÉ & Bruno Mars',
        album: 'rosie',
        moodTag: 'fiesta',
        externalUrl: 'https://open.spotify.com/search/ROSE%20Bruno%20Mars%20APT',
        provider: 'Spotify',
        itemType: 'vote_candidate',
        note: 'Candidata de la semana para la playlist oficial de partidas grupales.',
      },
      {
        title: 'Birds of a Feather',
        artist: 'Billie Eilish',
        album: 'HIT ME HARD AND SOFT',
        moodTag: 'focus',
        externalUrl: 'https://open.spotify.com/search/Billie%20Eilish%20Birds%20of%20a%20Feather',
        provider: 'Spotify',
        itemType: 'vote_candidate',
        note: 'Atmósfera suave y luminosa para tardes de convivencia.',
      },
    ]);
  }

  // 4. Seed Playlists if empty
  const [{ value: playlistCount }] = await db.select({ value: count() }).from(playlists);
  if (Number(playlistCount) === 0) {
    const insertedPlaylists = await db
      .insert(playlists)
      .values([
        {
          title: 'Mañanas Lavanda',
          description: 'Selección colaborativa suave para empezar el día con buena vibra.',
          mood: 'chill',
          isCollaborative: true,
        },
        {
          title: 'Modo Trivia & Energía',
          description: 'Temas animados para jugar en salas en tiempo real.',
          mood: 'energia',
          isCollaborative: true,
        },
        {
          title: 'Estudio & Trazos',
          description: 'Melodías instrumentales y dream-pop para sesiones de pintura.',
          mood: 'focus',
          isCollaborative: true,
        },
      ])
      .returning();

    if (insertedPlaylists[0]) {
      await db.insert(playlistTracks).values([
        {
          playlistId: insertedPlaylists[0].id,
          title: 'Ditto',
          artist: 'NewJeans',
          externalUrl: 'https://open.spotify.com/search/NewJeans%20Ditto',
        },
        {
          playlistId: insertedPlaylists[0].id,
          title: 'Daydreamin',
          artist: 'Ariana Grande',
          externalUrl: 'https://open.spotify.com/search/Ariana%20Grande%20Daydreamin',
        },
      ]);
    }
    if (insertedPlaylists[1]) {
      await db.insert(playlistTracks).values([
        {
          playlistId: insertedPlaylists[1].id,
          title: 'Magnetic',
          artist: 'ILLIT',
          externalUrl: 'https://open.spotify.com/search/ILLIT%20Magnetic',
        },
      ]);
    }
  }

  // 5. Seed initial published team activities & upcoming events if empty
  const [{ value: activityCount }] = await db.select({ value: count() }).from(activities);
  if (Number(activityCount) === 0) {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await db.insert(activities).values([
      {
        title: 'Desafío Diario: Trivia K-Pop & Cultura',
        description: 'Completa la trivia del día en modo individual o reta a alguien en tiempo real para sumar una estrella.',
        category: 'trivia',
        mode: 'individual',
        playType: 'both',
        gameKey: 'trivia_kpop',
        rules: 'Responde las 5 rondas sin abandonar la partida. Al confirmar tu resultado final recibirás 1 estrella automática.',
        status: 'published',
        isActivityOfDay: true,
        isEvent: false,
        deadlineAt: nextWeek,
      },
      {
        title: 'Noche de Pictionary y Trazos en Equipo',
        description: 'Sesión grupal de dibujo rápido y adivinanzas en vivo para todo el equipo.',
        category: 'creatividad',
        mode: 'group',
        playType: 'realtime',
        gameKey: 'group_pictionary',
        rules: 'Cada ronda tiene 60 segundos. Todos los participantes que completen la sesión reciben 1 estrella.',
        status: 'published',
        isActivityOfDay: false,
        isEvent: true,
        scheduledAt: tomorrow,
        deadlineAt: nextWeek,
      },
      {
        title: 'Dinámica de Dúo: ¿Qué tanto se conocen?',
        description: 'Forma pareja con otro integrante, responde en directo o a tu ritmo y descubre su nivel de sintonía.',
        category: 'duos',
        mode: 'duo',
        playType: 'both',
        gameKey: 'duo_know_each_other',
        rules: 'Ambos integrantes completan sus turnos antes de la fecha límite para desbloquear su estrella.',
        status: 'published',
        isActivityOfDay: false,
        isEvent: false,
        deadlineAt: nextWeek,
      },
      {
        title: 'Torneo Relámpago de Fin de Semana',
        description: 'Competencia amistosa por eliminatorias entre integrantes activos del equipo.',
        category: 'competencias',
        mode: 'group',
        playType: 'realtime',
        gameKey: 'group_tournament',
        rules: 'Inscríbete y completa al menos una ronda válida del torneo para acreditar tu estrella.',
        status: 'published',
        isActivityOfDay: false,
        isEvent: true,
        scheduledAt: nextWeek,
        deadlineAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    ]);
  }
}
