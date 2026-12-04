import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_API_URL = 'https://ais-pre-gxk34tunywcrlozkeoamme-124887129372.us-east1.run.app';
const NATIVE_SESSION_KEY = 'playclouw_native_session_v1';
const CUSTOM_API_URL_KEY = 'playclouw_custom_api_url_v1';

let inMemoryFirebaseToken: string | null = null;

export function setFirebaseTokenInMemory(token: string | null) {
  inMemoryFirebaseToken = token;
}

export function getFirebaseTokenInMemory(): string | null {
  return inMemoryFirebaseToken;
}

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function setCustomApiBaseUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    localStorage.removeItem(CUSTOM_API_URL_KEY);
    return getApiBaseUrl();
  }
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error('Ingresa una URL válida que empiece con https://');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('La URL del servidor debe usar https:// o http://');
  }
  localStorage.setItem(CUSTOM_API_URL_KEY, parsed.origin);
  return parsed.origin;
}

export function getApiBaseUrl(): string {
  if (isNativeApp()) {
    try {
      const saved = localStorage.getItem(CUSTOM_API_URL_KEY)?.trim();
      if (saved) return saved.replace(/\/+$/, '');
    } catch {
      // ignore storage errors
    }
  }
  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (isNativeApp()) return DEFAULT_NATIVE_API_URL;
  return '';
}

export function getNativeSessionToken(): string | null {
  if (!isNativeApp() && !import.meta.env.VITE_API_BASE_URL) return null;
  try {
    return localStorage.getItem(NATIVE_SESSION_KEY);
  } catch {
    return null;
  }
}

export function clearNativeSessionToken() {
  try {
    localStorage.removeItem(NATIVE_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'PLAYCLOUW');
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryFirebaseToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryFirebaseToken}`);
  }

  const baseUrl = getApiBaseUrl();
  const isCapacitorClient = isNativeApp() || Boolean(baseUrl);
  if (isCapacitorClient) {
    headers.set('X-Client-Platform', 'capacitor');
    const nativeToken = getNativeSessionToken();
    if (nativeToken && !headers.has('X-Session-Token')) {
      headers.set('X-Session-Token', nativeToken);
    }
  }

  const targetUrl = path.startsWith('http') ? path : `${baseUrl}${path}`;
  let res: Response;
  try {
    res = await fetch(targetUrl, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new Error(
      isNativeApp()
        ? 'No se pudo conectar con el servidor de PLAYCLOUW. Verifica que la app esté publicada/en línea o configura la URL del servidor abajo.'
        : 'No se pudo conectar con el servidor. Revisa tu conexión a internet.'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json() : await res.text();

  if (
    path === '/api/auth/logout' ||
    (path === '/api/auth/account/me' && options.method === 'DELETE')
  ) {
    clearNativeSessionToken();
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      path !== '/api/auth/login' &&
      path !== '/api/auth/register' &&
      path !== '/api/auth/device-link/exchange'
    ) {
      clearNativeSessionToken();
    }
    if (!isJson && (res.status === 404 || res.status >= 500)) {
      throw new Error(
        isNativeApp()
          ? `El servidor (${baseUrl || 'sin URL'}) devolvió Error ${res.status}. Asegúrate de publicar/desplegar la app con Deploy y pegar esa URL pública en "Configurar URL del servidor".`
          : `El servidor devolvió Error ${res.status}.`
      );
    }
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: string }).error)
        : `Error ${res.status}`;
    throw new Error(errMsg);
  }

  if (!isJson) {
    throw new Error(
      isNativeApp()
        ? 'La URL configurada devolvió una página web en lugar de la API de PLAYCLOUW (posible URL de desarrollo privada). Usa la URL pública generada al pulsar Deploy.'
        : 'Respuesta inesperada del servidor.'
    );
  }

  if (
    isCapacitorClient &&
    typeof data === 'object' &&
    data !== null &&
    'sessionToken' in data &&
    typeof (data as { sessionToken?: unknown }).sessionToken === 'string'
  ) {
    try {
      localStorage.setItem(NATIVE_SESSION_KEY, (data as { sessionToken: string }).sessionToken);
    } catch {
      // ignore storage errors
    }
  }

  return data as T;
}

// Offline Pending Completion Queue (non-sensitive game completions only, synced once online)
const OFFLINE_QUEUE_KEY = 'playclouw_offline_completions_v1';

export interface OfflineCompletionItem {
  roomId: number;
  finalScore: number;
  queuedAt: number;
}

export function getOfflineQueue(): OfflineCompletionItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function queueOfflineCompletion(item: OfflineCompletionItem) {
  const current = getOfflineQueue();
  if (!current.some((x) => x.roomId === item.roomId)) {
    current.push(item);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(current));
  }
}

export async function flushOfflineQueue(): Promise<number> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return 0;
  try {
    const res = await apiFetch<{ synced: unknown[] }>('/api/games/sync-offline', {
      method: 'POST',
      body: JSON.stringify({ items: queue }),
    });
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    return res.synced?.length || 0;
  } catch {
    return 0;
  }
}

export async function compressImageFile(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No se pudo procesar la imagen'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Archivo de imagen inválido'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}
