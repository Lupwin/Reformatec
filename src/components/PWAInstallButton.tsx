import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
  showManualFallback?: boolean;
}

export function PWAInstallButton({
  className = '',
  label = 'Instalar app',
  showManualFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const canShowFallback = showManualFallback || isIOS || isAndroid;
  if (!isInstallable && !canShowFallback) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await promptInstall();
      if (accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Instalar el panel de gestión en tu móvil o escritorio"
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14263D] transition hover:bg-[#F5F6F7] sm:px-3 ${className}`}
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5 shrink-0 text-[#005AA7]" />
        ) : (
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#005AA7]" />
        )}
        <span className="hidden sm:inline">{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#14263D]/55 p-4 backdrop-blur-[2px] sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#14263D]/15 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/icon-192.png"
                  alt="Reformatec"
                  className="h-10 w-10 rounded-xl border border-[#14263D]/10 object-cover"
                />
                <div>
                  <h2 id="pwa-install-guide-title" className="text-sm font-bold text-[#14263D]">
                    Instalar Reformatec Gestión
                  </h2>
                  <p className="text-xs text-[#5a6470]">Acceso directo desde tu pantalla de inicio</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar instrucciones"
                className="cursor-pointer rounded-lg p-1 text-[#5a6470] hover:bg-[#F5F6F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-xs leading-relaxed text-[#333333]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14263D] text-[10px] font-bold text-white">
                    1
                  </span>
                  <span>
                    En <strong>Safari</strong>, pulsa el icono de{' '}
                    <strong className="inline-flex items-center gap-1">
                      <Share className="h-3.5 w-3.5 text-[#005AA7]" /> Compartir
                    </strong>{' '}
                    en la barra inferior.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14263D] text-[10px] font-bold text-white">
                    2
                  </span>
                  <span>
                    Desliza hacia abajo y elige{' '}
                    <strong className="inline-flex items-center gap-1">
                      <PlusSquare className="h-3.5 w-3.5 text-[#005AA7]" /> Añadir a pantalla de inicio
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14263D] text-[10px] font-bold text-white">
                    3
                  </span>
                  <span>
                    Pulsa <strong>Añadir</strong>. El icono abrirá directamente el panel de gestión.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-xs leading-relaxed text-[#333333]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14263D] text-[10px] font-bold text-white">
                    1
                  </span>
                  <span>
                    Pulsa el menú{' '}
                    <strong className="inline-flex items-center gap-0.5">
                      <MoreVertical className="h-3.5 w-3.5 text-[#005AA7]" /> (tres puntos)
                    </strong>{' '}
                    de Chrome en la esquina superior derecha.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14263D] text-[10px] font-bold text-white">
                    2
                  </span>
                  <span>
                    Selecciona <strong>Instalar aplicación</strong> o{' '}
                    <strong>Añadir a pantalla de inicio</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14263D] text-[10px] font-bold text-white">
                    3
                  </span>
                  <span>
                    Confirma la instalación: se creará un icono que abre directamente{' '}
                    <strong>/admin</strong> sin barras del navegador.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full cursor-pointer rounded-xl bg-[#14263D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1d3452]"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
