import { MessageCircle, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { type SeoLandingPage } from '../config/site';
import { buildAllSeoLandingPages } from '../services/siteConfigStore';
import { useSiteConfig } from './SiteConfigProvider';

interface WhatsAppWidgetProps {
  currentPath?: string;
  onGoToForm: () => void;
}

function buildContextualWhatsAppMessage(
  brandName: string,
  allSeoPages: SeoLandingPage[],
  path?: string,
): string {
  const defaultMsg = `Hola, he visitado la web de ${brandName} y me gustaría solicitar información para una reforma.`;
  if (!path) return defaultMsg;
  const landing = allSeoPages.find((page) => page.slug === path);
  if (landing) {
    if (landing.kind === 'zona') {
      return `Hola, he visitado la página de reformas en ${landing.shortLabel} en ${brandName} y me gustaría pedir información para mi proyecto.`;
    }
    return `Hola, he visitado la página de ${landing.shortLabel.toLowerCase()} en ${brandName} y me gustaría pedir información.`;
  }
  if (path === '/calculadora') {
    return `Hola, estoy consultando la calculadora orientativa de ${brandName} y me gustaría recibir orientación sobre mi reforma.`;
  }
  if (path === '/colaboradores') {
    return `Hola, tengo una empresa/actividad de reformas y me gustaría obtener información para colaborar con ${brandName}.`;
  }
  if (path === '/estado') {
    return `Hola, estoy consultando el estado de mi solicitud en ${brandName} y me gustaría hacer una pregunta.`;
  }
  if (path.startsWith('/guias')) {
    return `Hola, estaba leyendo una guía de ${brandName} y me gustaría consultar un proyecto de reforma.`;
  }
  return defaultMsg;
}

export function WhatsAppWidget({ currentPath, onGoToForm }: WhatsAppWidgetProps) {
  const { config } = useSiteConfig();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const allSeoPages = useMemo(
    () => buildAllSeoLandingPages(config.serviceZones, config.brandName),
    [config.serviceZones, config.brandName],
  );

  if (!config.showWhatsApp) return null;

  const isContactMobile = currentPath === '/contacto';
  const waDigits = config.whatsappNumber.replace(/\D/g, '');

  if (waDigits.length >= 9) {
    const href = `https://wa.me/${waDigits}?text=${encodeURIComponent(
      buildContextualWhatsAppMessage(config.brandName, allSeoPages, currentPath),
    )}`;
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Contactar con ${config.brandName} por WhatsApp`}
        className={`fixed bottom-4 right-4 z-30 items-center gap-2.5 rounded-full bg-[#15803d] px-4 text-sm font-semibold text-white shadow-lg transition-transform duration-150 hover:scale-[1.03] hover:bg-[#166534] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14263D] focus-visible:ring-offset-2 sm:bottom-6 sm:right-6 sm:h-13 sm:px-5 h-12 ${
          isContactMobile ? 'hidden sm:inline-flex' : 'inline-flex'
        }`}
      >
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2.5 sm:bottom-6 sm:right-6">
      {noticeOpen && (
        <div
          role="dialog"
          aria-label="Configuración de WhatsApp pendiente"
          className="w-[min(320px,calc(100vw-2rem))] border border-[#14263D]/15 bg-white p-4 text-left shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-sm font-bold text-[#14263D]">
              WhatsApp pendiente de configurar
            </h3>
            <button
              type="button"
              onClick={() => setNoticeOpen(false)}
              aria-label="Cerrar aviso de WhatsApp"
              className="cursor-pointer p-1 text-[#5a6470] hover:text-[#14263D]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#333333]">
            Para activar el contacto directo con un número real, define la variable de entorno{' '}
            <code className="bg-[#F5F6F7] px-1 py-0.5 font-mono text-[11px] text-[#14263D]">
              VITE_WHATSAPP_NUMBER
            </code>{' '}
            (sin símbolo + ni espacios). No se ha configurado ningún número ficticio.
          </p>
          <button
            type="button"
            onClick={() => {
              setNoticeOpen(false);
              onGoToForm();
            }}
            className="mt-3 w-full cursor-pointer bg-[#14263D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1e3756]"
          >
            Ir al formulario de presupuesto
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setNoticeOpen((v) => !v)}
        aria-expanded={noticeOpen}
        aria-label={`Hablar por WhatsApp con ${config.brandName}`}
        className="inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-full bg-[#15803d] px-4 text-sm font-semibold text-white shadow-lg transition-transform duration-150 hover:scale-[1.03] hover:bg-[#166534] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14263D] focus-visible:ring-offset-2 sm:h-13 sm:px-5"
      >
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">WhatsApp</span>
      </button>
    </div>
  );
}
