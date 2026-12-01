import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brush,
  Clock,
  Download,
  Eraser,
  Heart,
  Palette,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { realtimeClient } from '../../lib/realtime';
import { DrawingItem, User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface CreativeStudioViewProps {
  currentUser: User;
  onBack: () => void;
  onStarEarned: (activityName: string, newStars?: number, unlocked?: any[]) => void;
}

const PALETTE_COLORS = [
  '#181528',
  '#7C3AED',
  '#A78BFA',
  '#0EA5E9',
  '#38BDF8',
  '#EC4899',
  '#F59E0B',
  '#10B981',
  '#FFFFFF',
];

const COLORING_TEMPLATES = [
  { id: 'star_mandala', label: 'Estrella Mandala' },
  { id: 'lavender_vase', label: 'Jarrón Lavanda' },
  { id: 'vinyl_cloud', label: 'Vinilo y Nubes' },
];

export const CreativeStudioView: React.FC<CreativeStudioViewProps> = ({
  currentUser,
  onBack,
  onStarEarned,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [tab, setTab] = useState<'studio' | 'gallery'>('studio');
  const [drawMode, setDrawMode] = useState<'free' | 'coloring' | 'collab' | 'timed'>('free');
  const [brushType, setBrushType] = useState<'round' | 'marker' | 'spray' | 'calligraphy'>('round');
  const [color, setColor] = useState('#7C3AED');
  const [brushSize, setBrushSize] = useState(6);
  const [isEraser, setIsEraser] = useState(false);
  const [title, setTitle] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState(COLORING_TEMPLATES[0].id);

  // Undo / Redo snapshot stacks
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Timed challenge
  const [timedActive, setTimedActive] = useState(false);
  const [timedLeft, setTimedLeft] = useState(90);

  // Gallery
  const [gallery, setGallery] = useState<DrawingItem[]>([]);
  const [collabUsers, setCollabUsers] = useState<{ userId: number; alias: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadGallery = async () => {
    try {
      const res = await apiFetch<{ drawings: DrawingItem[] }>('/api/drawings');
      setGallery(res.drawings || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadGallery();
  }, []);

  // Initialize crisp white canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setUndoStack([canvas.toDataURL('image/png')]);
  }, []);

  // Realtime collaborative canvas subscription
  useEffect(() => {
    if (drawMode !== 'collab') return;
    const ch = 'collab:team_mural';
    realtimeClient.subscribe(ch);
    const unsub = realtimeClient.onMessage((msg) => {
      if (msg.channel !== ch) return;
      if (msg.event === 'presence:update') {
        setCollabUsers(msg.payload?.presence || []);
      } else if (msg.event === 'draw:stroke' && msg.payload) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const p = msg.payload;
        ctx.strokeStyle = p.color || '#7C3AED';
        ctx.lineWidth = p.size || 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x0, p.y0);
        ctx.lineTo(p.x1, p.y1);
        ctx.stroke();
      }
    });
    return () => {
      realtimeClient.unsubscribe(ch);
      unsub();
    };
  }, [drawMode]);

  // Timed challenge countdown
  useEffect(() => {
    if (!timedActive) return;
    const id = window.setInterval(() => {
      setTimedLeft((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          setTimedActive(false);
          setStatusMsg('¡Tiempo terminado! Guarda tu obra para registrar el reto.');
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timedActive]);

  const drawColoringTemplate = (tplId: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#312E81';
    ctx.lineWidth = 3;

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    if (tplId === 'star_mandala') {
      [150, 110, 60].forEach((r) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 150, cy + Math.sin(a) * 150);
        ctx.stroke();
      }
    } else if (tplId === 'lavender_vase') {
      ctx.beginPath();
      ctx.roundRect(cx - 55, cy + 20, 110, 120, 24);
      ctx.stroke();
      [-45, 0, 45].forEach((dx) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * 0.4, cy + 20);
        ctx.lineTo(cx + dx, cy - 110);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.arc(cx + dx * (0.6 + k * 0.1), cy - 30 - k * 22, 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      });
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 120, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 140, cy + 80, 45, 0, Math.PI * 2);
      ctx.arc(cx - 100, cy + 75, 55, 0, Math.PI * 2);
      ctx.stroke();
    }

    pushSnapshot();
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const snap = canvas.toDataURL('image/png');
    setUndoStack((prev) => [...prev.slice(-24), snap]);
    setRedoStack([]);
  };

  const restoreSnapshot = (snap: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = snap;
  };

  const handleUndo = () => {
    if (undoStack.length <= 1) return;
    const current = undoStack[undoStack.length - 1];
    const previous = undoStack[undoStack.length - 2];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, current]);
    restoreSnapshot(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, next]);
    restoreSnapshot(next);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    pushSnapshot();
  };

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = true;
    lastPtRef.current = getPt(e);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current || !canvasRef.current) return;
    const pt = getPt(e);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const strokeColor = isEraser ? '#FFFFFF' : color;
    const size = isEraser ? brushSize * 2.4 : brushSize;

    if (brushType === 'spray' && !isEraser) {
      ctx.fillStyle = strokeColor;
      for (let i = 0; i < 16; i++) {
        const ox = (Math.random() - 0.5) * size * 3;
        const oy = (Math.random() - 0.5) * size * 3;
        ctx.fillRect(pt.x + ox, pt.y + oy, 1.8, 1.8);
      }
    } else {
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = brushType === 'calligraphy' ? size * 1.4 : size;
      ctx.lineCap = brushType === 'marker' ? 'square' : 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = brushType === 'marker' && !isEraser ? 0.55 : 1;
      ctx.beginPath();
      ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
    }

    if (drawMode === 'collab') {
      realtimeClient.send('draw:stroke', 'collab:team_mural', {
        x0: lastPtRef.current.x,
        y0: lastPtRef.current.y,
        x1: pt.x,
        y1: pt.y,
        color: strokeColor,
        size,
      });
    }

    lastPtRef.current = pt;
  };

  const handleUp = () => {
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      lastPtRef.current = null;
      pushSnapshot();
    }
  };

  const handleSaveDrawing = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const res = await apiFetch<{ drawing: DrawingItem; starResult: any }>('/api/drawings', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || `Obra de ${currentUser.alias}`,
          mode: drawMode,
          imageDataUrl: dataUrl,
          awardChallengeStar: drawMode === 'timed' || drawMode === 'collab',
        }),
      });
      setTitle('');
      setStatusMsg('Dibujo guardado en la galería del equipo.');
      await loadGallery();
      if (res.starResult?.awarded) {
        onStarEarned(res.starResult.starEntry?.activityName || 'Reto Creativo', res.starResult.newStars, res.starResult.newlyUnlocked);
      }
    } catch (err: any) {
      setStatusMsg(err.message || 'No se pudo guardar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${(title || 'playclouw_obra').replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleLike = async (id: number) => {
    try {
      await apiFetch(`/api/drawings/${id}/like`, { method: 'POST' });
      await loadGallery();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold text-[#181528] dark:text-white">
              Estudio de Pintura y Dibujo
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Crea libremente, colorea plantillas o pinta en vivo con el equipo.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35]">
          <button
            type="button"
            onClick={() => setTab('studio')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold ${
              tab === 'studio' ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Lienzo
          </button>
          <button
            type="button"
            onClick={() => setTab('gallery')}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold ${
              tab === 'gallery' ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Galería ({gallery.length})
          </button>
        </div>
      </div>

      {tab === 'studio' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Controls Column */}
          <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-5 shadow-sm">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Modalidad
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'free', label: 'Dibujo libre' },
                  { id: 'coloring', label: 'Para colorear' },
                  { id: 'collab', label: 'Colaborativo' },
                  { id: 'timed', label: 'Reto 90s' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setDrawMode(m.id as any);
                      if (m.id === 'coloring') drawColoringTemplate(selectedTemplate);
                      if (m.id === 'timed') {
                        setTimedLeft(90);
                        setTimedActive(true);
                      } else {
                        setTimedActive(false);
                      }
                    }}
                    className={`min-h-[40px] rounded-2xl text-xs font-semibold border transition-colors ${
                      drawMode === m.id
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-[#FAF9FE] dark:bg-[#211D35] border-violet-100 dark:border-violet-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {drawMode === 'coloring' && (
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1.5">Plantilla para colorear</p>
                <div className="flex flex-wrap gap-1.5">
                  {COLORING_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplate(tpl.id);
                        drawColoringTemplate(tpl.id);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                        selectedTemplate === tpl.id
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200'
                          : 'border-violet-100 dark:border-violet-800'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {drawMode === 'collab' && (
              <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 p-3 text-xs text-sky-800 dark:text-sky-200 flex items-center gap-2">
                <Users className="w-4 h-4 shrink-0" />
                <span>Mural en tiempo real ({collabUsers.length || 1} conectados)</span>
              </div>
            )}

            {drawMode === 'timed' && (
              <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-3 flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                  <Clock className="w-4 h-4" />
                  Temporizador del reto
                </span>
                <span className="font-mono-num text-base text-rose-600 dark:text-rose-300">{timedLeft}s</span>
              </div>
            )}

            {/* Brushes & Eraser */}
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Pinceles y herramienta
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'round', label: 'Fino' },
                  { id: 'marker', label: 'Marcador' },
                  { id: 'spray', label: 'Spray' },
                  { id: 'calligraphy', label: 'Caligrafía' },
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setIsEraser(false);
                      setBrushType(b.id as any);
                    }}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border ${
                      !isEraser && brushType === b.id
                        ? 'bg-[#F3F0FF] dark:bg-violet-950 border-violet-500 text-violet-800 dark:text-violet-200'
                        : 'border-violet-100 dark:border-violet-800'
                    }`}
                  >
                    <Brush className="w-3.5 h-3.5 inline mr-1" />
                    {b.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsEraser((v) => !v)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border ${
                    isEraser
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'border-violet-100 dark:border-violet-800'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5 inline mr-1" />
                  Borrador
                </button>
              </div>
            </div>

            {/* Colors & Size */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Colores</span>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => {
                    setIsEraser(false);
                    setColor(e.target.value);
                  }}
                  aria-label="Selector de color personalizado"
                  className="w-7 h-7 rounded-lg cursor-pointer border-0 bg-transparent"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {PALETTE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setIsEraser(false);
                      setColor(c);
                    }}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      color === c && !isEraser ? 'border-violet-600 scale-110' : 'border-slate-200 dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-500 mb-1">
                <span>Grosor del pincel</span>
                <span className="font-mono-num font-semibold">{brushSize}px</span>
              </div>
              <input
                type="range"
                min={2}
                max={28}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full accent-violet-600"
              />
            </div>

            {/* Save Box */}
            <div className="pt-3 border-t border-violet-100 dark:border-violet-900/50 space-y-2.5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título de tu creación..."
                className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDrawing}
                className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Guardando...' : 'Guardar en galería'}</span>
              </button>
              {statusMsg && <p className="text-xs text-sky-700 dark:text-sky-300">{statusMsg}</p>}
            </div>
          </div>

          {/* Canvas Column */}
          <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4 md:p-5 shadow-sm flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length <= 1}
                  className="min-h-[38px] px-3 rounded-xl border border-violet-200 dark:border-violet-800 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <Undo2 className="w-4 h-4" />
                  <span>Deshacer</span>
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="min-h-[38px] px-3 rounded-xl border border-violet-200 dark:border-violet-800 text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <Redo2 className="w-4 h-4" />
                  <span>Rehacer</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Limpiar</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="min-h-[38px] px-3 rounded-xl border border-violet-200 dark:border-violet-800 text-xs font-medium inline-flex items-center gap-1"
                >
                  <Download className="w-4 h-4" />
                  <span>PNG</span>
                </button>
              </div>
            </div>

            <div className="flex-1 rounded-2xl border border-violet-200 dark:border-violet-800 overflow-hidden bg-white touch-none">
              <canvas
                ref={canvasRef}
                width={900}
                height={560}
                onPointerDown={handleDown}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerLeave={handleUp}
                className="w-full h-[340px] sm:h-[460px] cursor-crosshair bg-white block"
              />
            </div>
          </div>
        </div>
      ) : (
        /* Community Drawings Gallery */
        <div className="space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden flex flex-col md:flex-row items-stretch shadow-sm">
            <img
              src="/src/assets/images/playclouw_creative_canvas_1796159384175.jpg"
              alt="Galería creativa del equipo"
              referrerPolicy="no-referrer"
              className="md:w-72 h-44 md:h-auto object-cover"
            />
            <div className="p-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                Archivo artístico PLAYCLOUW
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#181528] dark:text-white">
                Galería de creaciones del equipo
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Todas las ilustraciones, láminas coloreadas y murales colaborativos guardados permanecen aquí.
              </p>
            </div>
          </div>

          {gallery.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-10 text-center">
              <Palette className="w-10 h-10 text-violet-400 mx-auto mb-3" />
              <p className="text-base font-bold text-[#181528] dark:text-white">
                Aún no hay dibujos guardados
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Estrena la galería creando el primer trazo en la pestaña Lienzo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gallery.map((d) => (
                <div
                  key={d.id}
                  className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden shadow-sm"
                >
                  <img
                    src={d.imageDataUrl}
                    alt={d.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-52 object-cover bg-white border-b border-violet-100 dark:border-violet-900/40"
                  />
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={d.creatorAvatar} alias={d.creatorAlias} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#181528] dark:text-white truncate">
                          {d.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {d.creatorAlias} · {d.mode}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLike(d.id)}
                      className={`min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                        d.likedByMe
                          ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
                          : 'bg-[#FAF9FE] dark:bg-[#211D35] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${d.likedByMe ? 'fill-current' : ''}`} />
                      <span className="font-mono-num">{d.likesCount}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
