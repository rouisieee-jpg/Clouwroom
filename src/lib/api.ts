let inMemoryFirebaseToken: string | null = null;

export function setFirebaseTokenInMemory(token: string | null) {
  inMemoryFirebaseToken = token;
}

export function getFirebaseTokenInMemory(): string | null {
  return inMemoryFirebaseToken;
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

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: string }).error)
        : `Error ${res.status}`;
    throw new Error(errMsg);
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
