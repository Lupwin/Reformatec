import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ className = '' }: { className?: string }) {
  const { isInstallable, promptInstall } = usePWAInstall();
  if (!isInstallable) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      className={`inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] ${className}`}
    >
      <Download className="h-3.5 w-3.5 text-[#005AA7]" />
      Instalar app
    </button>
  );
}
