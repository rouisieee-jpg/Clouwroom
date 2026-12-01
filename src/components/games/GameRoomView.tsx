import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Eraser,
  Flag,
  HelpCircle,
  PauseCircle,
  Play,
  Send,
  Star,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import {
  ARTIST_CLUES,
  DUO_PROMPTS,
  ESCAPE_ROOM_STAGES,
  GAME_CATALOG,
  GROUP_VOTE_PROMPTS,
  MYSTERY_CASE,
  PHRASE_BANK,
  QUIZ_BANKS,
  RIDDLES_BANK,
  SONG_CLUES,
  WHO_AM_I_BANK,
  WORD_SEARCH_WORDS,
} from '../../data/gameCatalog';
import { apiFetch, compressImageFile, queueOfflineCompletion } from '../../lib/api';
import { realtimeClient } from '../../lib/realtime';
import { GameRoom, GameTurn, User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface GameRoomViewProps {
  roomId: number;
  currentUser: User;
  onBack: () => void;
  onStarEarned: (activityName: string, newStars?: number, unlocked?: any[]) => void;
}

const MEMORY_SYMBOLS = ['★', '♫', '◈', '✿', '☀', '☾', '❖', '✦'];

function playSynthNotes(freqs: number[]) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.28);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.28 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.28 + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.28);
      osc.stop(ctx.currentTime + idx * 0.28 + 0.27);
    });
  } catch {
    // Audio playback optional if blocked
  }
}

function buildWordSearchGrid(words: string[]) {
  const size = 10;
  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(''));
  const placements: { word: string; cells: string[] }[] = [];

  words.forEach((word, idx) => {
    const horizontal = idx % 2 === 0;
    const row = horizontal ? (idx * 2) % size : 0;
    const col = horizontal ? 0 : (idx * 2 + 1) % size;
    const cells: string[] = [];
    for (let i = 0; i < word.length; i++) {
      const r = horizontal ? row : (row + i) % size;
      const c = horizontal ? (col + i) % size : col;
      grid[r][c] = word[i];
      cells.push(`${r}-${c}`);
    }
    placements.push({ word, cells });
  });

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!grid[r][c]) {
        grid[r][c] = alphabet[(r * 7 + c * 13 + 3) % alphabet.length];
      }
    }
  }
  return { grid, placements };
}

export const GameRoomView: React.FC<GameRoomViewProps> = ({
  roomId,
  currentUser,
  onBack,
  onStarEarned,
}) => {
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [turns, setTurns] = useState<GameTurn[]>([]);
  const [teamMembers, setTeamMembers] = useState<{ id: number; alias: string }[]>([]);
  const [presence, setPresence] = useState<{ userId: number; alias: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [showRules, setShowRules] = useState(false);

  // Shared gameplay state
  const [stepIndex, setStepIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [textInput, setTextInput] = useState('');
  const [clueLevel, setClueLevel] = useState(1);
  const [hintShown, setHintShown] = useState(false);
  const [finishedLocal, setFinishedLocal] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [timerSec, setTimerSec] = useState<number>(45);

  // Memory state
  const [memoryCards] = useState(() =>
    [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS]
      .map((sym, i) => ({ id: i, sym }))
      .sort((a, b) => ((a.id * 7 + 3) % 16) - ((b.id * 5 + 1) % 16))
  );
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  // Word Search state
  const wsData = useMemo(() => buildWordSearchGrid(WORD_SEARCH_WORDS), []);
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [selectedCells, setSelectedCells] = useState<string[]>([]);

  // Coordination sequence state
  const [coordTarget] = useState(['Lavanda', 'Cielo', 'Estrella', 'Blanco']);
  const [coordProgress, setCoordProgress] = useState<string[]>([]);

  // Drawing Canvas state for Pictionary / Collab Paint / Duo Draw
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [brushColor, setBrushColor] = useState('#7C3AED');
  const [brushSize, setBrushSize] = useState(5);
  const [isEraser, setIsEraser] = useState(false);

  // Media contest / Collage state
  const [contestImage, setContestImage] = useState<string | null>(null);
  const [collageText, setCollageText] = useState('PLAYCLOUW');

  const gameMeta = useMemo(
    () => GAME_CATALOG.find((g) => g.key === room?.gameKey) || GAME_CATALOG[0],
    [room?.gameKey]
  );

  const loadRoom = async () => {
    try {
      const [roomRes, memRes] = await Promise.all([
        apiFetch<{ room: GameRoom; participants: any[]; turns: GameTurn[] }>(`/api/games/rooms/${roomId}`),
        apiFetch<{ members: { id: number; alias: string }[] }>('/api/members'),
      ]);
      const fullRoom: GameRoom = { ...roomRes.room, participants: roomRes.participants };
      setRoom(fullRoom);
      setTurns(roomRes.turns || []);
      setTeamMembers(memRes.members || []);

      const mine = roomRes.participants.find((p) => p.userId === currentUser.id);
      if (mine) {
        setScore(mine.score || 0);
        if (mine.status === 'completed') {
          setFinishedLocal(true);
        } else if (mine.progressJson && typeof mine.progressJson.stepIndex === 'number') {
          setStepIndex(mine.progressJson.stepIndex);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoom();
    const channel = `room:${roomId}`;
    realtimeClient.subscribe(channel);
    const unsub = realtimeClient.onMessage((msg) => {
      if (msg.channel !== channel) return;
      if (msg.event === 'presence:update') {
        setPresence(msg.payload?.presence || []);
      } else if (msg.event === 'room:turn' || msg.event === 'room:completed' || msg.event === 'room:joined') {
        loadRoom();
      } else if (msg.event === 'draw:stroke') {
        drawRemoteStroke(msg.payload);
      }
    });
    return () => {
      realtimeClient.unsubscribe(channel);
      unsub();
    };
  }, [roomId]);

  // Timer for timed_quiz & group_pictionary / group_draw_battle
  useEffect(() => {
    if (!room || finishedLocal) return;
    if (gameMeta.engineType === 'timed_quiz' || (room.syncMode === 'realtime' && gameMeta.engineType === 'group_pictionary')) {
      const id = window.setInterval(() => {
        setTimerSec((prev) => {
          if (prev <= 1) {
            window.clearInterval(id);
            handleFinalizeParticipation(score);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => window.clearInterval(id);
    }
  }, [room?.id, finishedLocal, gameMeta.engineType]);

  const drawRemoteStroke = (p: any) => {
    const canvas = canvasRef.current;
    if (!canvas || !p) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = p.color || '#7C3AED';
    ctx.lineWidth = p.size || 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x0, p.y0);
    ctx.lineTo(p.x1, p.y1);
    ctx.stroke();
  };

  const getCanvasPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = true;
    lastPtRef.current = getCanvasPt(e);
  };

  const onCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current || !canvasRef.current) return;
    const pt = getCanvasPt(e);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const color = isEraser ? '#FFFFFF' : brushColor;
    ctx.strokeStyle = color;
    ctx.lineWidth = isEraser ? brushSize * 2.5 : brushSize;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    realtimeClient.send('draw:stroke', `room:${roomId}`, {
      x0: lastPtRef.current.x,
      y0: lastPtRef.current.y,
      x1: pt.x,
      y1: pt.y,
      color,
      size: isEraser ? brushSize * 2.5 : brushSize,
    });
    lastPtRef.current = pt;
  };

  const onCanvasUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleSaveProgressAndExit = async () => {
    try {
      await apiFetch(`/api/games/rooms/${roomId}/progress`, {
        method: 'POST',
        body: JSON.stringify({
          progressJson: { stepIndex, foundWords, moves },
          score,
        }),
      });
    } catch {
      // ignore if offline
    }
    onBack();
  };

  const handleAbandon = async () => {
    try {
      await apiFetch(`/api/games/rooms/${roomId}/abandon`, { method: 'POST' });
    } catch {
      // ignore
    }
    onBack();
  };

  const handleFinalizeParticipation = async (finalScoreValue: number) => {
    if (completing || finishedLocal || !room) return;
    setCompleting(true);
    setFinishedLocal(true);

    if (!navigator.onLine) {
      queueOfflineCompletion({ roomId: room.id, finalScore: finalScoreValue, queuedAt: Date.now() });
      setFeedback('Sin conexión: tu finalización quedó guardada y tu estrella se acreditará al reconectarte.');
      setCompleting(false);
      return;
    }

    try {
      const res = await apiFetch<{ starResult: any }>(`/api/games/rooms/${room.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ finalScore: finalScoreValue, progressJson: { stepIndex, completed: true } }),
      });
      await loadRoom();
      if (res.starResult?.awarded) {
        onStarEarned(room.title, res.starResult.newStars, res.starResult.newlyUnlocked);
      }
    } catch {
      queueOfflineCompletion({ roomId: room.id, finalScore: finalScoreValue, queuedAt: Date.now() });
      setFeedback('Se guardó la finalización pendiente para sincronizarla.');
    } finally {
      setCompleting(false);
    }
  };

  const handleQuizAnswer = async (idx: number, correctIdx: number, infoText: string, totalItems: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(idx);
    const correct = idx === correctIdx;
    const nextStreak = correct ? streak + 1 : 0;
    const gained = correct ? (nextStreak >= 3 ? 150 : 100) : 20;
    const nextScore = score + gained;
    setStreak(nextStreak);
    setScore(nextScore);
    setFeedback(correct ? `Correcto (+${gained} pts). ${infoText}` : `No era esa. ${infoText}`);

    try {
      await apiFetch(`/api/games/rooms/${roomId}/turn`, {
        method: 'POST',
        body: JSON.stringify({
          roundNumber: stepIndex + 1,
          payload: { chosen: idx, correct },
          isCorrect: correct,
          pointsEarned: gained,
        }),
      });
    } catch {
      // keep playing locally
    }

    window.setTimeout(() => {
      setSelectedOpt(null);
      setFeedback(null);
      if (stepIndex + 1 >= totalItems) {
        handleFinalizeParticipation(nextScore);
      } else {
        setStepIndex((s) => s + 1);
      }
    }, 1100);
  };

  if (loading || !room) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#181528] p-8 border border-violet-100 dark:border-violet-900 animate-pulse">
        <div className="h-8 w-48 bg-violet-100 dark:bg-[#211D35] rounded-xl mb-4" />
        <div className="h-64 bg-violet-50 dark:bg-[#211D35] rounded-2xl" />
      </div>
    );
  }

  // Render interactive game body by engineType
  const renderGameEngine = () => {
    if (finishedLocal) {
      return (
        <div className="text-center py-8 space-y-4">
          <div className="mx-auto w-16 h-16 rounded-3xl bg-[#F3F0FF] dark:bg-[#211D35] flex items-center justify-center">
            <Trophy className="w-8 h-8 text-violet-600 dark:text-violet-300" />
          </div>
          <h3 className="text-2xl font-bold text-[#181528] dark:text-white">
            Participación completada
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Puntaje registrado: <span className="font-mono-num font-bold text-violet-700 dark:text-violet-300">{score} pts</span>
          </p>
          {feedback && <p className="text-xs text-sky-700 dark:text-sky-300">{feedback}</p>}
          <div className="max-w-md mx-auto mt-6 space-y-2 text-left">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Marcador de la sala
            </p>
            {room.participants.map((p) => (
              <div
                key={p.userId}
                className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] px-4 py-2.5 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <Avatar src={p.avatarUrl} alias={p.alias} size="xs" />
                  <span className="text-sm font-semibold text-[#181528] dark:text-white">
                    {p.alias}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono-num font-bold">{p.score} pts</span>
                  {p.starAwarded && (
                    <span className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-300 font-medium">
                      <Star className="w-3.5 h-3.5 fill-amber-300" />
                      +1
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 1. QUIZ & TIMED QUIZ
    if (gameMeta.engineType === 'quiz' || gameMeta.engineType === 'timed_quiz') {
      const bank =
        QUIZ_BANKS[room.gameKey] ||
        (gameMeta.engineType === 'timed_quiz'
          ? [...QUIZ_BANKS.trivia_kpop, ...QUIZ_BANKS.trivia_general]
          : QUIZ_BANKS.trivia_general);
      const q = bank[stepIndex % bank.length];
      return (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Pregunta <span className="font-mono-num font-bold">{stepIndex + 1}</span> de{' '}
              <span className="font-mono-num">{bank.length}</span>
            </span>
            {gameMeta.engineType === 'timed_quiz' && (
              <span className="font-mono-num font-bold text-rose-600 dark:text-rose-300 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {timerSec}s
              </span>
            )}
            <span className="font-mono-num font-bold text-violet-700 dark:text-violet-300">
              {score} pts
            </span>
          </div>

          <h3 className="text-lg md:text-xl font-bold text-[#181528] dark:text-white leading-snug">
            {q.q}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((opt, idx) => {
              const isSelected = selectedOpt === idx;
              const isCorrect = idx === q.answer;
              let btnStyle =
                'border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] hover:border-violet-400';
              if (selectedOpt !== null) {
                if (isCorrect) btnStyle = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50';
                else if (isSelected) btnStyle = 'border-rose-400 bg-rose-50 dark:bg-rose-950/50';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleQuizAnswer(idx, q.answer, q.info, bank.length)}
                  className={`min-h-[52px] p-4 rounded-2xl border text-left text-sm font-medium transition-all ${btnStyle}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {feedback && (
            <p className="text-xs font-medium text-violet-800 dark:text-violet-200 bg-[#F3F0FF] dark:bg-[#211D35] px-4 py-3 rounded-2xl">
              {feedback}
            </p>
          )}
        </div>
      );
    }

    // 2. GUESS THE SONG
    if (gameMeta.engineType === 'song_clue') {
      const item = SONG_CLUES[stepIndex % SONG_CLUES.length];
      return (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ronda {stepIndex + 1} / {SONG_CLUES.length}</span>
            <span className="font-mono-num font-bold text-violet-700 dark:text-violet-300">{score} pts</span>
          </div>
          <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-5 space-y-3">
            <p className="text-sm font-medium text-[#181528] dark:text-white">{item.clue}</p>
            <p className="text-xs italic text-violet-700 dark:text-violet-300">{item.lyricSnippet}</p>
            <button
              type="button"
              onClick={() => playSynthNotes(item.notes)}
              className="min-h-[42px] px-4 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Volume2 className="w-4 h-4" />
              <span>Reproducir melodía guía</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {item.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleQuizAnswer(idx, item.answer, `Tema: ${item.options[item.answer]}`, SONG_CLUES.length)}
                className="min-h-[48px] p-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] hover:border-violet-400 text-left text-sm font-medium"
              >
                {opt}
              </button>
            ))}
          </div>
          {feedback && <p className="text-xs font-medium text-violet-700 dark:text-violet-300">{feedback}</p>}
        </div>
      );
    }

    // 3. ARTIST CLUE & WHO AM I
    if (gameMeta.engineType === 'artist_clue' || gameMeta.engineType === 'who_am_i') {
      const bank = gameMeta.engineType === 'artist_clue' ? ARTIST_CLUES : WHO_AM_I_BANK;
      const item = bank[stepIndex % bank.length];
      return (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Desafío {stepIndex + 1} / {bank.length}</span>
            <span className="font-mono-num font-bold text-violet-700 dark:text-violet-300">{score} pts</span>
          </div>
          <div className="space-y-2.5">
            {item.clues.slice(0, clueLevel).map((c, i) => (
              <div key={i} className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] px-4 py-3 text-sm text-[#181528] dark:text-white">
                <span className="font-semibold text-violet-700 dark:text-violet-300">Pista {i + 1}: </span>
                {c}
              </div>
            ))}
            {clueLevel < item.clues.length && (
              <button
                type="button"
                onClick={() => setClueLevel((l) => l + 1)}
                className="text-xs font-semibold text-sky-600 dark:text-sky-300 hover:underline min-h-[36px]"
              >
                + Revelar siguiente pista
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {item.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setClueLevel(1);
                  handleQuizAnswer(idx, item.answer, `Respuesta: ${item.options[item.answer]}`, bank.length);
                }}
                className="min-h-[48px] p-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] hover:border-violet-400 text-left text-sm font-medium"
              >
                {opt}
              </button>
            ))}
          </div>
          {feedback && <p className="text-xs font-medium text-violet-700 dark:text-violet-300">{feedback}</p>}
        </div>
      );
    }

    // 4. IMAGE PUZZLE (Progressive unblur SVG artworks)
    if (gameMeta.engineType === 'image_puzzle') {
      const puzzles = [
        { label: 'Un vinilo clásico', options: ['Un vinilo clásico', 'Una brújula', 'Un reloj de pared', 'Un planeta'], answer: 0 },
        { label: 'Una montaña al amanecer', options: ['Un castillo', 'Una montaña al amanecer', 'Un velero', 'Una guitarra'], answer: 1 },
        { label: 'Una taza de café', options: ['Una lámpara', 'Un trofeo', 'Una taza de café', 'Un libro abierto'], answer: 2 },
        { label: 'Una estrella fugaz', options: ['Un cometa / estrella', 'Un paraguas', 'Un faro', 'Una flor'], answer: 0 },
      ];
      const puz = puzzles[stepIndex % puzzles.length];
      const blurPx = Math.max(0, 14 - clueLevel * 5);

      return (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Imagen {stepIndex + 1} / {puzzles.length}</span>
            <button
              type="button"
              onClick={() => setClueLevel((c) => Math.min(3, c + 1))}
              className="text-sky-600 dark:text-sky-300 font-semibold"
            >
              Enfocar más ({clueLevel}/3)
            </button>
          </div>
          <div className="mx-auto w-56 h-56 rounded-3xl bg-gradient-to-br from-violet-100 to-sky-100 dark:from-violet-950 dark:to-sky-950 flex items-center justify-center overflow-hidden border border-violet-200 dark:border-violet-800">
            <svg viewBox="0 0 120 120" className="w-40 h-40 transition-all duration-300" style={{ filter: `blur(${blurPx}px)` }}>
              {stepIndex % 4 === 0 && (
                <>
                  <circle cx="60" cy="60" r="46" fill="#312E81" />
                  <circle cx="60" cy="60" r="32" fill="none" stroke="#A78BFA" strokeWidth="2" />
                  <circle cx="60" cy="60" r="14" fill="#BAE6FD" />
                  <circle cx="60" cy="60" r="4" fill="#FFFFFF" />
                </>
              )}
              {stepIndex % 4 === 1 && (
                <>
                  <circle cx="84" cy="34" r="14" fill="#FDE68A" />
                  <polygon points="15,100 52,42 88,100" fill="#8B5CF6" />
                  <polygon points="48,100 78,56 108,100" fill="#38BDF8" />
                </>
              )}
              {stepIndex % 4 === 2 && (
                <>
                  <rect x="30" y="45" width="52" height="44" rx="10" fill="#7C3AED" />
                  <path d="M82 54 C96 54, 96 78, 82 78" fill="none" stroke="#7C3AED" strokeWidth="7" />
                  <path d="M44 35 Q48 25 44 18 M58 35 Q62 25 58 18" stroke="#38BDF8" strokeWidth="4" fill="none" strokeLinecap="round" />
                </>
              )}
              {stepIndex % 4 === 3 && (
                <>
                  <path d="M18 85 L68 35" stroke="#BAE6FD" strokeWidth="8" strokeLinecap="round" />
                  <polygon points="75,20 82,36 98,38 86,49 89,65 75,57 61,65 64,49 52,38 68,36" fill="#8B5CF6" />
                </>
              )}
            </svg>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {puz.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setClueLevel(1);
                  handleQuizAnswer(idx, puz.answer, puz.label, puzzles.length);
                }}
                className="min-h-[48px] p-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] text-left text-sm font-medium"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      );
    }

    // 5. COMPLETE PHRASE
    if (gameMeta.engineType === 'phrase') {
      const item = PHRASE_BANK[stepIndex % PHRASE_BANK.length];
      const answerIdx = item.options.indexOf(item.blank);
      return (
        <div className="space-y-5">
          <p className="text-xs text-slate-500">Frase {stepIndex + 1} / {PHRASE_BANK.length}</p>
          <div className="rounded-3xl bg-[#F3F0FF] dark:bg-[#211D35] p-6 text-lg font-bold text-[#181528] dark:text-white">
            {item.prefix}{' '}
            <span className="inline-block min-w-[90px] border-b-2 border-violet-500 text-center text-violet-700 dark:text-violet-300">
              {selectedOpt !== null ? item.options[selectedOpt] : '______'}
            </span>
            {item.suffix}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {item.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleQuizAnswer(idx, answerIdx, `Palabra: ${item.blank}`, PHRASE_BANK.length)}
                className="min-h-[48px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] text-sm font-semibold"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      );
    }

    // 6. MEMORY
    if (gameMeta.engineType === 'memory') {
      const handleFlip = (idx: number) => {
        if (flipped.length === 2 || flipped.includes(idx) || matched.includes(idx)) return;
        const nextFlipped = [...flipped, idx];
        setFlipped(nextFlipped);
        if (nextFlipped.length === 2) {
          setMoves((m) => m + 1);
          const [a, b] = nextFlipped;
          if (memoryCards[a].sym === memoryCards[b].sym) {
            const nextMatched = [...matched, a, b];
            setMatched(nextMatched);
            setFlipped([]);
            const nextScore = score + 100;
            setScore(nextScore);
            if (nextMatched.length === memoryCards.length) {
              handleFinalizeParticipation(nextScore);
            }
          } else {
            window.setTimeout(() => setFlipped([]), 650);
          }
        }
      };

      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pares encontrados: <strong className="font-mono-num">{matched.length / 2} / 8</strong></span>
            <span>Movimientos: <strong className="font-mono-num">{moves}</strong></span>
          </div>
          <div className="grid grid-cols-4 gap-2.5 max-w-sm mx-auto">
            {memoryCards.map((card, idx) => {
              const isOpen = flipped.includes(idx) || matched.includes(idx);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleFlip(idx)}
                  className={`aspect-square rounded-2xl text-2xl font-bold flex items-center justify-center border transition-all ${
                    matched.includes(idx)
                      ? 'bg-sky-100 dark:bg-sky-900/60 border-sky-300 text-sky-800 dark:text-sky-100'
                      : isOpen
                        ? 'bg-white dark:bg-[#211D35] border-violet-400 text-violet-700 dark:text-violet-200'
                        : 'bg-[#F3F0FF] dark:bg-[#1E1A30] border-violet-200 dark:border-violet-800 text-violet-400 hover:bg-violet-100'
                  }`}
                >
                  {isOpen ? card.sym : '•'}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 7. RIDDLES
    if (gameMeta.engineType === 'riddles') {
      const r = RIDDLES_BANK[stepIndex % RIDDLES_BANK.length];
      const handleCheckRiddle = (e: React.FormEvent) => {
        e.preventDefault();
        const norm = textInput.trim().toLowerCase();
        if (r.answers.includes(norm)) {
          const gained = hintShown ? 80 : 120;
          const nextScore = score + gained;
          setScore(nextScore);
          setTextInput('');
          setHintShown(false);
          setFeedback(null);
          if (stepIndex + 1 >= RIDDLES_BANK.length) {
            handleFinalizeParticipation(nextScore);
          } else {
            setStepIndex((s) => s + 1);
          }
        } else {
          setFeedback('Aún no es la respuesta. Prueba otra palabra o abre la pista.');
        }
      };
      return (
        <form onSubmit={handleCheckRiddle} className="space-y-4">
          <p className="text-xs text-slate-500">Acertijo {stepIndex + 1} / {RIDDLES_BANK.length}</p>
          <div className="rounded-3xl bg-[#F3F0FF] dark:bg-[#211D35] p-5 text-base font-semibold text-[#181528] dark:text-white">
            {r.q}
          </div>
          {hintShown ? (
            <p className="text-xs text-sky-700 dark:text-sky-300">Pista: {r.hint}</p>
          ) : (
            <button
              type="button"
              onClick={() => setHintShown(true)}
              className="text-xs font-semibold text-sky-600 dark:text-sky-300 inline-flex items-center gap-1"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Ver pista
            </button>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Escribe tu respuesta..."
              className="flex-1 min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm"
            />
            <button type="submit" className="min-h-[44px] px-5 rounded-2xl bg-violet-600 text-white text-sm font-semibold">
              Comprobar
            </button>
          </div>
          {feedback && <p className="text-xs text-rose-600 dark:text-rose-400">{feedback}</p>}
        </form>
      );
    }

    // 8. WORD SEARCH
    if (gameMeta.engineType === 'word_search') {
      const toggleCell = (key: string) => {
        const next = selectedCells.includes(key)
          ? selectedCells.filter((k) => k !== key)
          : [...selectedCells, key];
        setSelectedCells(next);

        // Check if any hidden word's cells are fully selected
        for (const p of wsData.placements) {
          if (!foundWords.includes(p.word) && p.cells.every((c) => next.includes(c))) {
            const nextFound = [...foundWords, p.word];
            setFoundWords(nextFound);
            setSelectedCells([]);
            const nextScore = score + 100;
            setScore(nextScore);
            if (nextFound.length === WORD_SEARCH_WORDS.length) {
              handleFinalizeParticipation(nextScore);
            }
            return;
          }
        }
      };

      const solvedCellSet = new Set(
        wsData.placements.filter((p) => foundWords.includes(p.word)).flatMap((p) => p.cells)
      );

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {WORD_SEARCH_WORDS.map((w) => (
              <span
                key={w}
                className={`px-2.5 py-1 rounded-xl font-mono-num font-semibold ${
                  foundWords.includes(w)
                    ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 line-through'
                    : 'bg-[#F3F0FF] dark:bg-[#211D35] text-violet-900 dark:text-violet-200'
                }`}
              >
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-10 gap-1 max-w-md mx-auto">
            {wsData.grid.map((row, r) =>
              row.map((ch, c) => {
                const key = `${r}-${c}`;
                const isSolved = solvedCellSet.has(key);
                const isSel = selectedCells.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleCell(key)}
                    className={`aspect-square rounded-lg text-xs font-mono-num font-bold flex items-center justify-center transition-colors ${
                      isSolved
                        ? 'bg-sky-500 text-white'
                        : isSel
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#FAF9FE] dark:bg-[#211D35] border border-violet-100 dark:border-violet-800/60 text-[#181528] dark:text-white'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })
            )}
          </div>
          <p className="text-xs text-center text-slate-500">
            Toca las letras de cada palabra para marcarla ({foundWords.length} / {WORD_SEARCH_WORDS.length}).
          </p>
        </div>
      );
    }

    // 9. DUO PROMPTS & DUO STORY
    if (gameMeta.engineType === 'duo_prompt' || gameMeta.engineType === 'duo_story') {
      const prompts =
        gameMeta.engineType === 'duo_story'
          ? ['Capítulo 1: Todo comenzó cuando encontramos una llave lavanda en el estudio...', 'Capítulo 2: De pronto sonó la melodía del vinilo...', 'Capítulo 3: Al abrir el cajón secreto descubrimos...', 'Capítulo 4: Y así cerramos la aventura del equipo.']
          : DUO_PROMPTS[room.gameKey] || DUO_PROMPTS.duo_same_answer;

      const currentPrompt = prompts[Math.min(turns.length, prompts.length - 1)];

      const handleSubmitTurn = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!textInput.trim()) return;
        const nextScore = score + 100;
        setScore(nextScore);
        await apiFetch(`/api/games/rooms/${roomId}/turn`, {
          method: 'POST',
          body: JSON.stringify({
            roundNumber: turns.length + 1,
            payload: { prompt: currentPrompt, answer: textInput.trim() },
            pointsEarned: 100,
          }),
        });
        setTextInput('');
        await loadRoom();
        if (turns.length + 1 >= prompts.length) {
          handleFinalizeParticipation(nextScore);
        }
      };

      return (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-4">
            <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
              Turno {turns.length + 1} / {prompts.length}
            </p>
            <p className="mt-1 text-base font-bold text-[#181528] dark:text-white">{currentPrompt}</p>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto">
            {turns.map((t) => (
              <div key={t.id} className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] px-4 py-2.5 text-sm">
                <span className="font-semibold text-violet-700 dark:text-violet-300">{t.alias}: </span>
                <span className="text-[#181528] dark:text-white">{String(t.payload?.answer || '')}</span>
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmitTurn} className="flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Escribe tu aporte o respuesta..."
              className="flex-1 min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm"
            />
            <button type="submit" className="min-h-[44px] px-4 rounded-2xl bg-violet-600 text-white text-sm font-semibold inline-flex items-center gap-1.5">
              <Send className="w-4 h-4" />
              <span>Enviar</span>
            </button>
          </form>

          {turns.length >= 1 && (
            <button
              type="button"
              onClick={() => handleFinalizeParticipation(score)}
              className="w-full min-h-[42px] rounded-2xl border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-200 text-xs font-semibold"
            >
              Finalizar partida y confirmar estrella
            </button>
          )}
        </div>
      );
    }

    // 10. DUO COORDINATION
    if (gameMeta.engineType === 'duo_coord') {
      const handleTapCoord = (val: string) => {
        const expected = coordTarget[coordProgress.length];
        if (val === expected) {
          const next = [...coordProgress, val];
          setCoordProgress(next);
          const nextScore = score + 75;
          setScore(nextScore);
          setFeedback(null);
          if (next.length === coordTarget.length) {
            handleFinalizeParticipation(nextScore);
          }
        } else {
          setCoordProgress([]);
          setFeedback('Secuencia reiniciada. Sigue el orden: Lavanda -> Cielo -> Estrella -> Blanco.');
        }
      };

      return (
        <div className="space-y-4 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Pulsa los botones en sincronía exacta: <strong>{coordTarget.join(' → ')}</strong>
          </p>
          <p className="text-xs font-mono-num text-violet-700 dark:text-violet-300">
            Progreso: {coordProgress.length} / {coordTarget.length}
          </p>
          <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
            {['Estrella', 'Lavanda', 'Blanco', 'Cielo'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => handleTapCoord(opt)}
                className="min-h-[56px] rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] hover:bg-violet-600 hover:text-white font-bold text-sm transition-colors"
              >
                {opt}
              </button>
            ))}
          </div>
          {feedback && <p className="text-xs text-rose-600 dark:text-rose-400">{feedback}</p>}
        </div>
      );
    }

    // 11. LIVE DRAWING ROOMS (Pictionary, Collab Paint, Draw Battle, Duo Turn/Guess Draw)
    if (
      gameMeta.engineType === 'duo_draw' ||
      gameMeta.engineType === 'group_pictionary' ||
      gameMeta.engineType === 'group_collab_paint'
    ) {
      const secretWords = ['Estrella lavanda', 'Auriculares musicales', 'Taza de matcha', 'Cohete espacial'];
      const activeWord = secretWords[room.id % secretWords.length];

      const handleSendGuessOrSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!textInput.trim()) return;
        const isCorrect =
          gameMeta.engineType === 'group_pictionary' &&
          textInput.trim().toLowerCase().includes(activeWord.split(' ')[0].toLowerCase());
        const pts = isCorrect ? 150 : 40;
        const nextScore = score + pts;
        setScore(nextScore);
        await apiFetch(`/api/games/rooms/${roomId}/turn`, {
          method: 'POST',
          body: JSON.stringify({
            roundNumber: room.currentRound,
            payload: { message: textInput.trim() },
            isCorrect,
            pointsEarned: pts,
          }),
        });
        setTextInput('');
        await loadRoom();
      };

      const handleSaveRoomDrawing = async () => {
        const canvas = canvasRef.current;
        if (canvas) {
          const dataUrl = canvas.toDataURL('image/png');
          await apiFetch('/api/drawings', {
            method: 'POST',
            body: JSON.stringify({
              title: `${room.title} #${room.roomCode}`,
              mode: gameMeta.key === 'group_collab_paint' ? 'collab' : 'battle',
              imageDataUrl: dataUrl,
              roomId: room.id,
            }),
          });
        }
        await handleFinalizeParticipation(score + 100);
      };

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-violet-700 dark:text-violet-300">
              {gameMeta.engineType === 'group_pictionary'
                ? `Palabra guía para quien dibuja: "${activeWord}"`
                : 'Lienzo sincronizado en tiempo real'}
            </span>
            <div className="flex items-center gap-2">
              {['#7C3AED', '#0EA5E9', '#EC4899', '#181528'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    setIsEraser(false);
                    setBrushColor(col);
                  }}
                  className={`w-7 h-7 rounded-full border-2 ${brushColor === col && !isEraser ? 'border-slate-900 scale-110' : 'border-white'}`}
                  style={{ backgroundColor: col }}
                />
              ))}
              <button
                type="button"
                onClick={() => setIsEraser((v) => !v)}
                className={`min-h-[34px] px-2.5 rounded-xl border text-xs ${isEraser ? 'bg-violet-600 text-white border-violet-600' : 'border-violet-200 dark:border-violet-800'}`}
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={2}
                max={18}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-20 accent-violet-600"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-white overflow-hidden touch-none">
            <canvas
              ref={canvasRef}
              width={720}
              height={360}
              onPointerDown={onCanvasDown}
              onPointerMove={onCanvasMove}
              onPointerUp={onCanvasUp}
              onPointerLeave={onCanvasUp}
              className="w-full h-64 sm:h-80 cursor-crosshair bg-white"
            />
          </div>

          <form onSubmit={handleSendGuessOrSave} className="flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                gameMeta.engineType === 'group_pictionary'
                  ? 'Escribe tu intento para adivinar...'
                  : 'Comenta sobre el lienzo...'
              }
              className="flex-1 min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm"
            />
            <button type="submit" className="min-h-[42px] px-4 rounded-2xl bg-sky-500 text-white text-xs font-semibold">
              Enviar
            </button>
          </form>

          {turns.length > 0 && (
            <div className="max-h-28 overflow-y-auto space-y-1 text-xs">
              {turns.slice(-5).map((t) => (
                <p key={t.id} className="text-slate-600 dark:text-slate-300">
                  <strong>{t.alias}:</strong> {String(t.payload?.message || '')} {t.isCorrect ? '✓ ¡Acertó!' : ''}
                </p>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleSaveRoomDrawing}
            className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
          >
            Guardar obra y finalizar partida (+1 estrella)
          </button>
        </div>
      );
    }

    // 12. GROUP VOTE (Most Likely To / This or That)
    if (gameMeta.engineType === 'group_vote') {
      const prompts = GROUP_VOTE_PROMPTS[room.gameKey] || GROUP_VOTE_PROMPTS.group_this_or_that;
      const p = prompts[stepIndex % prompts.length];
      const options =
        room.gameKey === 'group_most_likely'
          ? (teamMembers.length > 0 ? teamMembers.map((m) => m.alias) : [currentUser.alias, 'Todo el equipo']).slice(0, 4)
          : p.replace('¿', '').replace('?', '').split(' o ');

      return (
        <div className="space-y-5">
          <p className="text-xs text-slate-500">Votación {stepIndex + 1} / {prompts.length}</p>
          <h3 className="text-xl font-bold text-[#181528] dark:text-white">{p}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={async () => {
                  const nextScore = score + 80;
                  setScore(nextScore);
                  await apiFetch(`/api/games/rooms/${roomId}/turn`, {
                    method: 'POST',
                    body: JSON.stringify({ roundNumber: stepIndex + 1, payload: { vote: opt }, pointsEarned: 80 }),
                  });
                  if (stepIndex + 1 >= prompts.length) {
                    handleFinalizeParticipation(nextScore);
                  } else {
                    setStepIndex((s) => s + 1);
                  }
                }}
                className="min-h-[54px] p-4 rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] hover:border-violet-500 text-sm font-semibold"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      );
    }

    // 13. ESCAPE ROOM
    if (gameMeta.engineType === 'group_escape') {
      const stage = ESCAPE_ROOM_STAGES[stepIndex % ESCAPE_ROOM_STAGES.length];
      const handleUnlock = async (e: React.FormEvent) => {
        e.preventDefault();
        if (textInput.trim().toUpperCase() === stage.code) {
          const nextScore = score + 150;
          setScore(nextScore);
          setTextInput('');
          setHintShown(false);
          setFeedback(null);
          if (stepIndex + 1 >= ESCAPE_ROOM_STAGES.length) {
            handleFinalizeParticipation(nextScore);
          } else {
            setStepIndex((s) => s + 1);
          }
        } else {
          setFeedback('Código incorrecto. Revisa las pistas o solicita ayuda.');
        }
      };
      return (
        <form onSubmit={handleUnlock} className="space-y-4">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
            Etapa {stepIndex + 1} / {ESCAPE_ROOM_STAGES.length}
          </p>
          <h3 className="text-lg font-bold text-[#181528] dark:text-white">{stage.title}</h3>
          <p className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-4 text-sm text-slate-700 dark:text-slate-200">
            {stage.story}
          </p>
          {hintShown ? (
            <p className="text-xs text-sky-700 dark:text-sky-300">Pista: {stage.hint}</p>
          ) : (
            <button type="button" onClick={() => setHintShown(true)} className="text-xs font-semibold text-sky-600">
              Ver pista del candado
            </button>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Introduce el código..."
              className="flex-1 min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm font-mono-num uppercase"
            />
            <button type="submit" className="min-h-[44px] px-5 rounded-2xl bg-violet-600 text-white text-sm font-semibold">
              Desbloquear
            </button>
          </div>
          {feedback && <p className="text-xs text-rose-600">{feedback}</p>}
        </form>
      );
    }

    // 14. MYSTERY CASE
    if (gameMeta.engineType === 'group_mystery') {
      return (
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-[#181528] dark:text-white">{MYSTERY_CASE.title}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">{MYSTERY_CASE.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {MYSTERY_CASE.suspects.map((s, idx) => (
              <div key={idx} className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] border border-violet-100 dark:border-violet-800 p-4 flex flex-col justify-between space-y-3">
                <div>
                  <p className="text-sm font-bold text-[#181528] dark:text-white">{s.name}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">“{s.alibi}”</p>
                  <p className="mt-2 text-xs text-sky-700 dark:text-sky-300">Evidencia: {s.clue}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleQuizAnswer(idx, MYSTERY_CASE.culpritIndex, MYSTERY_CASE.explanation, 1)}
                  className="w-full min-h-[40px] rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
                >
                  Señalar responsable
                </button>
              </div>
            ))}
          </div>
          {feedback && <p className="text-xs font-medium text-violet-700 dark:text-violet-300">{feedback}</p>}
        </div>
      );
    }

    // 15. MEDIA / PHOTO / COLLAGE CONTEST & TOURNAMENT
    if (gameMeta.engineType === 'group_media_contest') {
      const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const compressed = await compressImageFile(file, 900);
        setContestImage(compressed);
      };

      return (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {room.gameKey === 'group_photo_contest'
              ? 'Sube tu fotografía participante para que el equipo la vote en la sala.'
              : 'Personaliza tu collage creativo con marco y título antes de enviarlo al concurso.'}
          </p>
          <div className="rounded-3xl bg-gradient-to-br from-violet-100 via-white to-sky-100 dark:from-violet-950 dark:via-[#211D35] dark:to-sky-950 p-6 border border-violet-200 dark:border-violet-800 text-center space-y-3">
            {contestImage && (
              <img
                src={contestImage}
                alt="Participación en concurso"
                referrerPolicy="no-referrer"
                className="mx-auto max-h-56 rounded-2xl object-cover shadow-sm"
              />
            )}
            <p className="font-display text-xl font-extrabold text-violet-800 dark:text-violet-200">
              {collageText}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <label className="cursor-pointer min-h-[40px] px-4 rounded-2xl bg-white dark:bg-[#181528] border border-violet-200 dark:border-violet-700 text-xs font-semibold inline-flex items-center">
                <span>Subir imagen</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              <input
                type="text"
                value={collageText}
                onChange={(e) => setCollageText(e.target.value)}
                placeholder="Título o frase del collage"
                className="min-h-[40px] px-3 rounded-2xl border border-violet-200 dark:border-violet-700 bg-white dark:bg-[#181528] text-xs"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await apiFetch(`/api/games/rooms/${roomId}/turn`, {
                method: 'POST',
                body: JSON.stringify({
                  roundNumber: 1,
                  payload: { title: collageText, hasImage: !!contestImage },
                  pointsEarned: 120,
                }),
              });
              await handleFinalizeParticipation(score + 120);
            }}
            className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
          >
            Enviar participación al concurso (+1 estrella)
          </button>
        </div>
      );
    }

    // 16. TOURNAMENT BRACKET
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Completa tu duelo de puntos del torneo para avanzar en la llave eliminatoria del equipo.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {room.participants.map((p, i) => (
            <div key={p.userId} className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar src={p.avatarUrl} alias={p.alias} size="sm" />
                <div>
                  <p className="text-sm font-bold text-[#181528] dark:text-white">{p.alias}</p>
                  <p className="text-xs text-slate-500">Llave #{i + 1}</p>
                </div>
              </div>
              <span className="font-mono-num text-sm font-bold text-violet-700 dark:text-violet-300">
                {p.score} pts
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            const q = QUIZ_BANKS.trivia_general[0];
            setScore((s) => s + 150);
            await handleFinalizeParticipation(score + 150);
          }}
          className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Registrar puntaje de ronda y completar</span>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Room Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a juegos</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="min-h-[40px] px-3 rounded-2xl border border-violet-200 dark:border-violet-800 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Reglas</span>
          </button>

          {!finishedLocal && room.syncMode === 'async' && (
            <button
              type="button"
              onClick={handleSaveProgressAndExit}
              className="min-h-[40px] px-3 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span>Guardar y seguir luego</span>
            </button>
          )}

          {!finishedLocal && (
            <button
              type="button"
              onClick={handleAbandon}
              className="min-h-[40px] px-3 rounded-2xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Abandonar</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Room Card */}
      <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-7 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-violet-100 dark:border-violet-900/50">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sala {room.roomCode} · {room.syncMode === 'realtime' ? 'En tiempo real' : 'A tu propio ritmo'}
              {room.deadlineAt ? ` · Límite ${new Date(room.deadlineAt).toLocaleDateString('es-ES')}` : ''}
            </p>
            <h2 className="mt-1 text-xl md:text-2xl font-extrabold text-[#181528] dark:text-white">
              {room.title}
            </h2>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <Users className="w-4 h-4 text-violet-600 dark:text-violet-300" />
            <span>
              {presence.length > 0 ? `${presence.length} en línea · ` : ''}
              {room.participants.length} participante(s)
            </span>
          </div>
        </div>

        {showRules && (
          <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-4 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
            <p className="font-bold text-[#181528] dark:text-white">{gameMeta.instructions}</p>
            {gameMeta.rules.map((r, i) => (
              <p key={i}>• {r}</p>
            ))}
          </div>
        )}

        {renderGameEngine()}
      </div>
    </div>
  );
};
