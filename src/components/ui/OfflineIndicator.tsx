import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { flushOfflineQueue, getOfflineQueue } from '../../lib/api';

export const OfflineIndicator: React.FC<{ onSynced?: () => void }> = ({ onSynced }) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncingMessage, setSyncingMessage] = useState<string | null>(null);

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      const pending = getOfflineQueue();
      if (pending.length > 0) {
        const syncedCount = await flushOfflineQueue();
        if (syncedCount > 0) {
          setSyncingMessage(`Se sincronizaron ${syncedCount} partida(s) pendiente(s).`);
          onSynced?.();
          setTimeout(() => setSyncingMessage(null), 4000);
        }
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onSynced]);

  if (isOnline && !syncingMessage) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-50 flex justify-center md:justify-end pointer-events-none">
      <div
        className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs font-medium shadow-lg border ${
          isOnline
            ? 'bg-sky-50 dark:bg-sky-950/90 text-sky-900 dark:text-sky-100 border-sky-200 dark:border-sky-800'
            : 'bg-amber-50 dark:bg-amber-950/90 text-amber-900 dark:text-amber-100 border-amber-200 dark:border-amber-800'
        }`}
      >
        {isOnline ? <RefreshCw className="w-4 h-4 text-sky-600" /> : <WifiOff className="w-4 h-4 text-amber-600" />}
        <span>
          {isOnline
            ? syncingMessage
            : 'Sin conexión — Tu progreso se guardará y sincronizará al volver.'}
        </span>
      </div>
    </div>
  );
};
