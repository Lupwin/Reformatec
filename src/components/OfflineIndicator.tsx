import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-[70] flex items-center justify-center gap-2 rounded-xl border border-[#C69A57]/60 bg-[#14263D] px-3.5 py-2.5 text-xs font-semibold text-white shadow-xl sm:right-auto"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#C69A57]" />
      <span>Sin conexión — revisa tu red antes de guardar cambios.</span>
    </div>
  );
}
