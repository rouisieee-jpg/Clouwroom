export interface GameMeta {
  key: string;
  title: string;
  category: 'individual' | 'duo' | 'group';
  shortDesc: string;
  instructions: string;
  rules: string[];
  estimatedMinutes: number;
  supportsRealtime: boolean;
  supportsAsync: boolean;
  engineType:
    | 'quiz'
    | 'song_clue'
    | 'artist_clue'
    | 'image_puzzle'
    | 'phrase'
    | 'memory'
    | 'riddles'
    | 'word_search'
    | 'timed_quiz'
    | 'who_am_i'
    | 'duo_prompt'
    | 'duo_draw'
    | 'duo_story'
    | 'duo_coord'
    | 'group_pictionary'
    | 'group_collab_paint'
    | 'group_vote'
    | 'group_escape'
    | 'group_mystery'
    | 'group_media_contest'
    | 'group_tournament';
}

export const GAME_CATALOG: GameMeta[] = [
  // ================= INDIVIDUAL (11) =================
  {
    key: 'trivia_kpop',
    title: 'Trivia K-pop',
    category: 'individual',
    shortDesc: 'Pon a prueba tu conocimiento sobre grupos, debuts, álbumes e historia del K-pop.',
    instructions: 'Responde las 5 preguntas seleccionando la opción correcta antes de que termine el tiempo.',
    rules: ['5 preguntas por partida.', '100 puntos por acierto más bono por racha.', 'Completa todas las rondas para ganar +1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'quiz',
  },
  {
    key: 'trivia_general',
    title: 'Trivia de cultura general',
    category: 'individual',
    shortDesc: 'Ciencia, arte, geografía y curiosidades del mundo en una partida ágil.',
    instructions: 'Lee cada pregunta y elige la respuesta correcta.',
    rules: ['5 preguntas variadas.', 'No abandones antes del resultado final.', 'Acredita +1 estrella al finalizar.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'quiz',
  },
  {
    key: 'guess_song',
    title: 'Adivina la canción',
    category: 'individual',
    shortDesc: 'Descubre el tema oculto a partir de sus pistas de ritmo, letra y año.',
    instructions: 'Escucha el patrón de notas sintetizado y analiza las pistas de letra para elegir la canción.',
    rules: ['4 rondas musicales.', 'Puedes repetir la secuencia de notas.', 'Completa las 4 rondas para sumar 1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'song_clue',
  },
  {
    key: 'guess_artist',
    title: 'Adivina el artista',
    category: 'individual',
    shortDesc: 'Revela pistas progresivas hasta identificar al artista o banda secreta.',
    instructions: 'Empiezas con la pista 1. Si necesitas ayuda, revela más pistas y escribe o selecciona al artista.',
    rules: ['3 rondas.', 'Menos pistas usadas = mayor puntaje.', 'Finaliza las 3 rondas para ganar tu estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'artist_clue',
  },
  {
    key: 'guess_image',
    title: 'Adivina la imagen',
    category: 'individual',
    shortDesc: 'Identifica la escena o ícono ilustrado mientras se enfoca progresivamente.',
    instructions: 'Observa el mosaico geométrico y selecciona qué representa antes de usar todos los enfoques.',
    rules: ['4 desafíos visuales.', 'Cada enfoque extra reduce el puntaje máximo.', 'Completa todos para recibir 1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'image_puzzle',
  },
  {
    key: 'complete_phrase',
    title: 'Completa la frase',
    category: 'individual',
    shortDesc: 'Encuentra la palabra exacta que completa frases célebres, letras y dichos.',
    instructions: 'Lee la frase incompleta y elige o escribe la palabra que encaja perfectamente.',
    rules: ['5 frases por ronda.', 'Acierta al primer intento para máxima puntuación.', 'Otorga 1 estrella al confirmar finalización.'],
    estimatedMinutes: 2,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'phrase',
  },
  {
    key: 'memory',
    title: 'Memoria',
    category: 'individual',
    shortDesc: 'Tablero de pares ilustrados con símbolos lavanda y cielo para entrenar la mente.',
    instructions: 'Voltea dos tarjetas por turno hasta emparejar los 8 pares del tablero.',
    rules: ['8 pares (16 tarjetas).', 'Se registran tus movimientos y tiempo.', 'Empareja todos para obtener 1 estrella.'],
    estimatedMinutes: 2,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'memory',
  },
  {
    key: 'riddles',
    title: 'Acertijos',
    category: 'individual',
    shortDesc: 'Enigmas de lógica y pensamiento lateral para resolver con ingenio.',
    instructions: 'Lee cada acertijo, solicita una pista si la necesitas y valida tu respuesta.',
    rules: ['4 acertijos por sesión.', 'Sin límite de intentos, pero las pistas restan puntos.', 'Resuelve los 4 para ganar 1 estrella.'],
    estimatedMinutes: 4,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'riddles',
  },
  {
    key: 'word_search',
    title: 'Sopa de letras',
    category: 'individual',
    shortDesc: 'Encuentra todas las palabras creativas ocultas en la cuadrícula interactiva.',
    instructions: 'Toca la primera y la última letra de cada palabra en línea recta (horizontal, vertical o diagonal).',
    rules: ['6 palabras ocultas.', 'Encuentra todas para completar el tablero.', 'Entrega 1 estrella permanente al terminar.'],
    estimatedMinutes: 4,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'word_search',
  },
  {
    key: 'timed_quiz',
    title: 'Preguntas contrarreloj',
    category: 'individual',
    shortDesc: 'Sprint de 45 segundos donde cada acierto consecutivo multiplica tu racha.',
    instructions: 'Responde tantas preguntas como puedas antes de que el reloj llegue a cero.',
    rules: ['Duración fija de 45 segundos.', 'Racha x2 a partir de 3 aciertos seguidos.', 'Termina el cronómetro para registrar tu estrella.'],
    estimatedMinutes: 1,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'timed_quiz',
  },
  {
    key: 'who_am_i',
    title: '¿Quién soy?',
    category: 'individual',
    shortDesc: 'Deduce el personaje misterioso usando pistas progresivas de identidad.',
    instructions: 'Destapa pistas una a una y elige quién se esconde detrás del perfil secreto.',
    rules: ['3 personajes por partida.', 'Cada pista extra cuesta 25 puntos.', 'Completa los 3 para recibir 1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'who_am_i',
  },

  // ================= DÚOS (8) =================
  {
    key: 'duo_know_each_other',
    title: '¿Qué tanto se conocen?',
    category: 'duo',
    shortDesc: 'Responde sobre ti y descubre si tu compañero adivina tus gustos reales.',
    instructions: 'Cada participante envía sus respuestas por turno o en vivo y luego adivina las de su compañero.',
    rules: ['3 rondas de afinidad.', 'Compatible en tiempo real y por turnos.', 'Ambos reciben +1 estrella al completar.'],
    estimatedMinutes: 4,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_prompt',
  },
  {
    key: 'duo_same_answer',
    title: 'Respuestas iguales',
    category: 'duo',
    shortDesc: 'Sincronía mental: intenten escribir exactamente la misma palabra ante cada tema.',
    instructions: 'Sin ponerse de acuerdo antes, respondan 4 disparadores y comparen coincidencias.',
    rules: ['4 disparadores.', 'Coincidencia exacta suma +150 pts.', 'Completen los 4 para ganar 1 estrella cada uno.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_prompt',
  },
  {
    key: 'duo_turn_drawing',
    title: 'Dibujo por turnos',
    category: 'duo',
    shortDesc: 'Uno inicia el trazo sobre el lienzo compartido y su pareja lo continúa y termina.',
    instructions: 'Dibuja tu parte en el lienzo y envía el turno para que tu compañero añada los siguientes detalles.',
    rules: ['Mínimo 2 turnos alternados.', 'Ideal en vivo o a tu ritmo.', 'Al finalizar la obra ambos ganan 1 estrella.'],
    estimatedMinutes: 5,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_draw',
  },
  {
    key: 'duo_guess_drawing',
    title: 'Adivina el dibujo de tu compañero',
    category: 'duo',
    shortDesc: 'Dibuja un concepto secreto sin palabras y deja que tu compañero lo descifre.',
    instructions: 'El primer turno dibuja la palabra secreta; el segundo observa el lienzo y escribe su respuesta.',
    rules: ['Prohibido escribir letras en el lienzo.', 'Funciona en vivo o por turnos.', 'Completen el ciclo para sumar 1 estrella.'],
    estimatedMinutes: 4,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_draw',
  },
  {
    key: 'duo_trivia_duel',
    title: 'Duelo de trivia',
    category: 'duo',
    shortDesc: 'Cara a cara en 5 preguntas rápidas para definir al campeón del dúo.',
    instructions: 'Ambos responden las mismas 5 preguntas; el marcador compara aciertos automáticamente.',
    rules: ['5 preguntas compartidas.', 'El desempate se define por mayor puntaje.', 'Ambos reciben 1 estrella por completar el duelo.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'quiz',
  },
  {
    key: 'duo_shared_story',
    title: 'Historias compartidas',
    category: 'duo',
    shortDesc: 'Construyan juntos un micro-relato alternando frases con giros inesperados.',
    instructions: 'Escribe un párrafo siguiendo la frase inicial y pasa el turno a tu pareja hasta completar 4 capítulos.',
    rules: ['4 aportes alternados.', 'Se guarda un relato final en el historial.', 'Otorga 1 estrella al cerrar la historia.'],
    estimatedMinutes: 5,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_story',
  },
  {
    key: 'duo_guess_song',
    title: 'Adivina la canción (Dúo)',
    category: 'duo',
    shortDesc: 'Describe una canción usando solo 3 emojis y una pista de ritmo para tu pareja.',
    instructions: 'Crea la pista de emojis y envía el turno; tu compañero intentará nombrar la canción.',
    rules: ['Solo pistas creativas sin poner el título.', 'Pueden intercambiar roles.', 'Completa para ganar 1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_prompt',
  },
  {
    key: 'duo_coordination',
    title: 'Juegos de coordinación',
    category: 'duo',
    shortDesc: 'Sincroniza secuencias de colores y números con tu compañero sin equivocarse.',
    instructions: 'Completen juntos la secuencia compartida de símbolos en orden exacto.',
    rules: ['3 niveles de coordinación.', 'Cada acierto suma al marcador común.', 'Finalicen los 3 niveles para ganar 1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'duo_coord',
  },

  // ================= GRUPALES (10) =================
  {
    key: 'group_pictionary',
    title: 'Pictionary',
    category: 'group',
    shortDesc: 'Uno dibuja en el lienzo en vivo y todo el equipo compite por adivinar primero.',
    instructions: 'Usa el lienzo sincronizado para representar la palabra secreta mientras el equipo escribe sus intentos.',
    rules: ['60 segundos por ronda.', 'Sin letras ni números en el dibujo.', 'Completa la sesión para ganar 1 estrella.'],
    estimatedMinutes: 6,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_pictionary',
  },
  {
    key: 'group_collab_paint',
    title: 'Pintura colaborativa',
    category: 'group',
    shortDesc: 'Mural abierto donde todo el equipo pinta simultáneamente sobre un mismo lienzo.',
    instructions: 'Elige color y pincel para aportar tu trazo al mural colectivo y guarda la obra final en la galería.',
    rules: ['Lienzo sincronizado en tiempo real.', 'Respeta los trazos del equipo.', 'Guarda tu participación final para sumar 1 estrella.'],
    estimatedMinutes: 6,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_collab_paint',
  },
  {
    key: 'group_draw_battle',
    title: 'Batallas de dibujo',
    category: 'group',
    shortDesc: 'Todos dibujan sobre la misma temática contra reloj y el equipo vota al ganador.',
    instructions: 'Completa tu ilustración antes de que termine el temporizador y envíala a votación grupal.',
    rules: ['Temática única por batalla.', 'Un voto por integrante.', 'Participar y enviar tu obra otorga 1 estrella.'],
    estimatedMinutes: 5,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_collab_paint',
  },
  {
    key: 'group_most_likely',
    title: '¿Quién es más probable que...?',
    category: 'group',
    shortDesc: 'Votaciones divertidas entre integrantes sobre situaciones cotidianas del equipo.',
    instructions: 'Lee cada situación y vota por el integrante del equipo que mejor encaja.',
    rules: ['4 preguntas grupales.', 'Los resultados se revelan automáticamente.', 'Completa todas las votaciones para ganar 1 estrella.'],
    estimatedMinutes: 3,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_vote',
  },
  {
    key: 'group_this_or_that',
    title: 'Esto o aquello',
    category: 'group',
    shortDesc: 'Dilemas rápidos en grupo para descubrir los gustos mayoritarios del equipo.',
    instructions: 'Elige entre dos opciones en cada ronda y observa qué porcentaje del equipo coincidió contigo.',
    rules: ['5 dilemas rápidos.', 'Compatible en directo o a tu ritmo.', 'Finaliza los 5 para acreditar 1 estrella.'],
    estimatedMinutes: 2,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_vote',
  },
  {
    key: 'group_escape_room',
    title: 'Escape room',
    category: 'group',
    shortDesc: 'Descifren 3 candados lógicos en equipo antes de que acabe la cuenta regresiva.',
    instructions: 'Analiza las pistas de cada sala, introduce el código correcto y desbloquea la salida.',
    rules: ['3 candados secuenciales.', 'Las pistas están compartidas en la sala.', 'Escapar confirma 1 estrella por integrante.'],
    estimatedMinutes: 6,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_escape',
  },
  {
    key: 'group_mystery',
    title: 'Misterios por resolver',
    category: 'group',
    shortDesc: 'Caso detectivesco grupal: examinen expedientes, coartadas y señalen al culpable.',
    instructions: 'Revisa los 3 testimonios y las pruebas de la escena para emitir la acusación final.',
    rules: ['Analicen contradicciones en los horarios.', 'Decisión grupal o individual dentro de sala.', 'Resolver el caso entrega 1 estrella.'],
    estimatedMinutes: 5,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_mystery',
  },
  {
    key: 'group_photo_contest',
    title: 'Concursos de fotografía',
    category: 'group',
    shortDesc: 'Comparte una fotografía temática y vota por las capturas del equipo.',
    instructions: 'Sube una foto desde tu dispositivo con un título creativo y vota por tus favoritas.',
    rules: ['Una foto principal por participante.', 'Temática libre o definida en sala.', 'Enviar participación otorga 1 estrella.'],
    estimatedMinutes: 4,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'group_media_contest',
  },
  {
    key: 'group_collage_contest',
    title: 'Concursos de edición y collage',
    category: 'group',
    shortDesc: 'Arma un collage visual combinando colores, marcos, stickers e imágenes.',
    instructions: 'Usa el editor de collage de la sala para componer tu pieza y envíala a votación.',
    rules: ['Combina al menos 2 elementos visuales.', 'Votación abierta al equipo.', 'Publicar tu collage otorga 1 estrella.'],
    estimatedMinutes: 5,
    supportsRealtime: false,
    supportsAsync: true,
    engineType: 'group_media_contest',
  },
  {
    key: 'group_tournament',
    title: 'Torneos entre integrantes',
    category: 'group',
    shortDesc: 'Llave eliminatoria donde los integrantes compiten en duelos hasta la gran final.',
    instructions: 'Únete al cuadro del torneo, completa tu duelo de puntos y avanza de ronda.',
    rules: ['Sistema de eliminación directa o puntos.', 'Resultados automáticos.', 'Completar tu participación otorga 1 estrella.'],
    estimatedMinutes: 5,
    supportsRealtime: true,
    supportsAsync: true,
    engineType: 'group_tournament',
  },
];

export const QUIZ_BANKS: Record<
  string,
  { q: string; options: string[]; answer: number; info: string }[]
> = {
  trivia_kpop: [
    {
      q: '¿Qué grupo femenino debutó en 2022 con el EP homónimo que incluye "Attention" y "Hype Boy"?',
      options: ['IVE', 'NewJeans', 'LE SSERAFIM', 'aespa'],
      answer: 1,
      info: 'NewJeans sorprendió en julio de 2022 lanzando "Attention" sin teasers previos.',
    },
    {
      q: '¿Cómo se llama el fandom oficial de Stray Kids?',
      options: ['MOA', 'STAY', 'ATINY', 'ENGENE'],
      answer: 1,
      info: 'STAY significa "Where Stray Kids STAY", el lugar donde el grupo permanece.',
    },
    {
      q: '¿Cuál fue el primer sencillo en inglés de BTS que alcanzó el #1 en el Billboard Hot 100?',
      options: ['Butter', 'Permission to Dance', 'Dynamite', 'Boy With Luv'],
      answer: 2,
      info: 'Dynamite debutó en el puesto #1 del Billboard Hot 100 en agosto de 2020.',
    },
    {
      q: '¿Qué integrante de BLACKPINK lanzó el álbum solista "rosie" en 2024?',
      options: ['Jisoo', 'Jennie', 'ROSÉ', 'Lisa'],
      answer: 2,
      info: 'ROSÉ lanzó "rosie" con el éxito global "APT." junto a Bruno Mars.',
    },
    {
      q: '¿Qué grupo masculino cuenta con 13 integrantes divididos en unidades Vocal, Hip-Hop y Performance?',
      options: ['SEVENTEEN', 'EXO', 'TXT', 'ENHYPEN'],
      answer: 0,
      info: 'SEVENTEEN se organiza en 13 miembros + 3 subunidades + 1 equipo.',
    },
  ],
  trivia_general: [
    {
      q: '¿Cuál es el planeta más grande del sistema solar?',
      options: ['Saturno', 'Júpiter', 'Neptuno', 'Urano'],
      answer: 1,
      info: 'Júpiter tiene más del doble de masa que todos los demás planetas juntos.',
    },
    {
      q: '¿Quién pintó "La noche estrellada" en 1889?',
      options: ['Claude Monet', 'Pablo Picasso', 'Vincent van Gogh', 'Salvador Dalí'],
      answer: 2,
      info: 'Van Gogh la pintó en Saint-Rémy-de-Provence en junio de 1889.',
    },
    {
      q: '¿Qué elemento químico tiene el símbolo "Au" en la tabla periódica?',
      options: ['Plata', 'Aluminio', 'Oro', 'Argón'],
      answer: 2,
      info: 'Proviene del latín "aurum", que significa oro.',
    },
    {
      q: '¿Cuál es el océano más extenso de la Tierra?',
      options: ['Atlántico', 'Índico', 'Ártico', 'Pacífico'],
      answer: 3,
      info: 'El océano Pacífico cubre aproximadamente un tercio de la superficie terrestre.',
    },
    {
      q: '¿En qué ciudad se encuentra la famosa Ópera con techos en forma de velas?',
      options: ['Melbourne', 'Sídney', 'Auckland', 'Wellington'],
      answer: 1,
      info: 'Diseñada por Jørn Utzon e inaugurada en 1973 en la bahía de Sídney.',
    },
  ],
  duo_trivia_duel: [
    {
      q: '¿Cuántas teclas tiene normalmente un piano estándar moderno?',
      options: ['76', '88', '92', '104'],
      answer: 1,
      info: '52 teclas blancas y 36 teclas negras suman 88.',
    },
    {
      q: '¿Qué color resulta al mezclar azul cielo con lavanda suave en acuarela?',
      options: ['Periwinkle / Azul bígaro', 'Verde esmeralda', 'Naranja coral', 'Ocre'],
      answer: 0,
      info: 'El tono bígaro combina matices azulados con violetas pastel.',
    },
    {
      q: '¿Qué país es conocido como la "Tierra del Sol Naciente"?',
      options: ['Corea del Sur', 'Tailandia', 'Japón', 'Vietnam'],
      answer: 2,
      info: 'Nihon / Nippon significa literalmente "origen del sol".',
    },
    {
      q: '¿Qué instrumento mide la presión atmosférica?',
      options: ['Anemómetro', 'Higrómetro', 'Barómetro', 'Termómetro'],
      answer: 2,
      info: 'El barómetro fue inventado por Evangelista Torricelli en 1643.',
    },
    {
      q: '¿Cuántos lados tiene un dodecágono?',
      options: ['10', '12', '14', '20'],
      answer: 1,
      info: 'Dodeca proviene del griego doce.',
    },
  ],
};

export const SONG_CLUES = [
  {
    clue: 'Tema K-Pop de 2024 con estética retro 90s y un estribillo que habla de una conexión "sobrenatural".',
    lyricSnippet: '"It’s supernatural, golden hour glow..."',
    notes: [523.25, 659.25, 587.33, 783.99, 659.25],
    options: ['Supernatural — NewJeans', 'Magnetic — ILLIT', 'Smart — LE SSERAFIM', 'Drama — aespa'],
    answer: 0,
  },
  {
    clue: 'Colaboración pop energética inspirada en un clásico juego de mesa coreano de bebidas y ritmo.',
    lyricSnippet: '"Kissy face, kissy face, sent to your phone..."',
    notes: [440, 440, 523.25, 587.33, 659.25],
    options: ['Espresso — Sabrina Carpenter', 'APT. — ROSÉ & Bruno Mars', 'Seven — Jung Kook', 'Cupid — FIFTY FIFTY'],
    answer: 1,
  },
  {
    clue: 'Éxito dream-pop que invita a "volar juntos como pájaros de un mismo plumaje".',
    lyricSnippet: '"I want you to stay, til I’m in the grave..."',
    notes: [392.0, 493.88, 587.33, 659.25, 587.33],
    options: ['Lover — Taylor Swift', 'Levitating — Dua Lipa', 'Birds of a Feather — Billie Eilish', 'Flowers — Miley Cyrus'],
    answer: 2,
  },
  {
    clue: 'Canción debut viral con sintetizadores brillantes que describe una atracción "magnética".',
    lyricSnippet: '"This time I want you, you, you, you, like it’s magnetic..."',
    notes: [587.33, 698.46, 880.0, 783.99, 698.46],
    options: ['Magnetic — ILLIT', 'Hype Boy — NewJeans', 'After LIKE — IVE', 'Antifragile — LE SSERAFIM'],
    answer: 0,
  },
];

export const ARTIST_CLUES = [
  {
    clues: [
      'Banda británica formada en 1996 en Londres, famosa por sus conciertos llenos de pulseras luminosas.',
      'Sus álbumes incluyen "Parachutes", "A Rush of Blood to the Head" y "Music of the Spheres".',
      'Cantan éxitos como "Yellow", "Viva La Vida" y "Fix You".',
    ],
    options: ['Imagine Dragons', 'Coldplay', 'Muse', 'OneRepublic'],
    answer: 1,
  },
  {
    clues: [
      'Cantautora estadounidense que comenzó en el country y revolucionó el pop con álbumes por "Eras".',
      'Regrabó gran parte de su catálogo bajo la etiqueta "(Taylor’s Version)".',
      'Es autora de "Cruel Summer", "Anti-Hero" y "Blank Space".',
    ],
    options: ['Olivia Rodrigo', 'Dua Lipa', 'Taylor Swift', 'Ariana Grande'],
    answer: 2,
  },
  {
    clues: [
      'Grupo surcoreano de 5 integrantes debutado en 2022 bajo Source Music / HYBE.',
      'Su nombre es un anagrama de la frase "I’M FEARLESS".',
      'Sus sencillos incluyen "FEARLESS", "ANTIFRAGILE" y "CRAZY".',
    ],
    options: ['LE SSERAFIM', 'ITZY', 'NMIXX', 'TWICE'],
    answer: 0,
  },
];

export const PHRASE_BANK = [
  { prefix: 'Más vale tarde que', blank: 'nunca', suffix: '.', options: ['siempre', 'nunca', 'pronto', 'lejos'] },
  { prefix: 'La imaginación es más importante que el', blank: 'conocimiento', suffix: '.', options: ['dinero', 'tiempo', 'conocimiento', 'talento'] },
  { prefix: 'En la unión está la', blank: 'fuerza', suffix: '.', options: ['suerte', 'fuerza', 'calma', 'meta'] },
  { prefix: 'Donde hay música no puede haber nada', blank: 'malo', suffix: '.', options: ['malo', 'lento', 'gris', 'frío'] },
  { prefix: 'Cada estrella suma cuando el equipo juega en', blank: 'armonía', suffix: '.', options: ['silencio', 'armonía', 'prisa', 'soledad'] },
];

export const RIDDLES_BANK = [
  {
    q: 'Tiene ciudades pero no casas, montañas pero no árboles, y agua pero no peces. ¿Qué es?',
    hint: 'Lo usas para ubicarte en viajes o geografía.',
    answers: ['mapa', 'un mapa', 'el mapa'],
  },
  {
    q: 'Cuanto más le quitas, más grande se vuelve. ¿Qué es?',
    hint: 'Piensa en excavar en la tierra.',
    answers: ['agujero', 'un agujero', 'hoyo', 'un hoyo'],
  },
  {
    q: 'Sube y baja pero siempre se queda en el mismo lugar. ¿Qué es?',
    hint: 'Conecta dos pisos de una casa.',
    answers: ['escalera', 'la escalera', 'unas escaleras', 'escaleras'],
  },
  {
    q: 'Blanco por dentro, verde por fuera; si quieres que te lo diga, espera. ¿Qué fruta es?',
    hint: 'La respuesta está escondida al final de la frase.',
    answers: ['pera', 'la pera', 'una pera'],
  },
];

export const WHO_AM_I_BANK = [
  {
    clues: [
      'Fui científica pionera en el estudio de la radiactividad.',
      'Fui la primera persona en recibir dos Premios Nobel en distintas especialidades.',
      'Descubrí el polonio y el radio.',
    ],
    options: ['Rosalind Franklin', 'Marie Curie', 'Ada Lovelace', 'Jane Goodall'],
    answer: 1,
  },
  {
    clues: [
      'Nací en Japón y dirijo películas animadas dibujadas a mano llenas de fantasía.',
      'Cofundé el legendario Studio Ghibli.',
      'Dirigí "El viaje de Chihiro" y "Mi vecino Totoro".',
    ],
    options: ['Makoto Shinkai', 'Hayao Miyazaki', 'Mamoru Hosoda', 'Satoshi Kon'],
    answer: 1,
  },
  {
    clues: [
      'Soy un pintor neerlandés del siglo XIX apasionado por el amarillo y los cielos nocturnos.',
      'Escribí cientos de cartas a mi hermano Theo.',
      'Pinté "Los girasoles" y "La noche estrellada".',
    ],
    options: ['Claude Monet', 'Vincent van Gogh', 'Paul Cézanne', 'Gustav Klimt'],
    answer: 1,
  },
];

export const WORD_SEARCH_WORDS = ['LAVANDA', 'MUSICA', 'LIENZO', 'ESTRELLA', 'EQUIPO', 'TRIVIA'];

export const DUO_PROMPTS: Record<string, string[]> = {
  duo_know_each_other: [
    '¿Cuál es la bebida favorita de tu compañero/a para empezar la mañana?',
    '¿Qué género musical escucha cuando necesita relajarse?',
    '¿Prefiere planes tranquilos en casa o salir a explorar lugares nuevos?',
  ],
  duo_same_answer: [
    'Un color que represente paz',
    'Un sabor de helado clásico',
    'Un destino soñado para viajar en equipo',
    'Una palabra que defina a PLAYCLOUW',
  ],
  duo_guess_song: [
    'Describe tu canción favorita usando solo emojis y una pista de ambiente',
    'Describe un hit de K-Pop o Pop actual sin decir el nombre del artista',
  ],
};

export const GROUP_VOTE_PROMPTS: Record<string, string[]> = {
  group_most_likely: [
    '¿Quién es más probable que llegue primero con café a una reunión?',
    '¿Quién es más probable que gane una trivia de música en 5 segundos?',
    '¿Quién es más probable que llene el lienzo colaborativo de estrellas?',
    '¿Quién es más probable que organice la próxima noche de juegos?',
  ],
  group_this_or_that: [
    '¿Café helado o Té matcha?',
    '¿Noche de Pictionary o Duelo de Trivia?',
    '¿Playlist Chill Lavanda o Pop Energético?',
    '¿Dibujar en digital o Pintar en acuarela real?',
    '¿Jugar en tiempo real o Jugar a tu propio ritmo?',
  ],
};

export const ESCAPE_ROOM_STAGES = [
  {
    title: 'Candado 1: La Galería Lavanda',
    story: 'En la puerta hay 4 cuadros numerados: Estrella (4 puntas), Luna (1 curva), Trébol (3 hojas), Sol (8 rayos). El cartel dice: "Suma el cielo y la suerte, luego multiplica por la luz".',
    hint: 'Cuenta: 4 + 3 = 7... espera: la nota dice "Estrella - Luna, Trébol, y rayos del Sol". Código de 3 dígitos: [Estrella][Trébol][Sol].',
    code: '438',
  },
  {
    title: 'Candado 2: La Sala del Vinilo',
    story: 'El tocadiscos repite las notas DO - MI - SOL. En la pared hay un teclado con números: DO=1, RE=2, MI=3, FA=4, SOL=5, LA=6, SI=7.',
    hint: 'Convierte DO, MI, SOL a sus números en orden.',
    code: '135',
  },
  {
    title: 'Candado 3: La Bóveda PLAYCLOUW',
    story: 'Último cierre: escribe la palabra de 4 letras que forman las iniciales de: Pintura, Luz, Arte, Y... (P-L-A-Y).',
    hint: 'Es el inicio del nombre de nuestra comunidad.',
    code: 'PLAY',
  },
];

export const MYSTERY_CASE = {
  title: 'El Misterio del Trofeo de Porcelana',
  summary:
    'Durante la noche de gala en el lounge lavanda, alguien movió el trofeo central de porcelana antes de la ceremonia. Solo tres integrantes estuvieron cerca de la vitrina entre las 20:00 y las 20:30.',
  suspects: [
    {
      name: 'Leo (Diseñador)',
      alibi: 'Estuve preparando los pinceles en el estudio de dibujo de 20:00 a 20:30. Mis manos estaban cubiertas de gouache azul cielo.',
      clue: 'El guante encontrado junto a la vitrina tenía manchas de tinta lavanda, no azul cielo.',
    },
    {
      name: 'Maya (DJ del equipo)',
      alibi: 'Estuve conectando el vinilo en la cabina de música desde las 19:55. Nunca me acerqué al pasillo de trofeos.',
      clue: 'La cámara de música confirma que la playlist sonó sin interrupción desde las 19:55.',
    },
    {
      name: 'Santi (Organizador)',
      alibi: 'Fui a buscar las tarjetas de trivia al almacén y volví a las 20:25.',
      clue: 'El almacén cerró a las 19:45 y se encontraron huellas de polvo lavanda en sus zapatos junto a la vitrina.',
    },
  ],
  culpritIndex: 2,
  explanation: 'El almacén estaba cerrado desde las 19:45 y el polvo lavanda de la vitrina coincidía con sus zapatos.',
};
