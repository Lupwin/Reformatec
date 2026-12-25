import { ArrowLeft, ArrowRight } from 'lucide-react';
import { type MouseEvent } from 'react';

interface NotFoundPageProps {
  onNavigate: (path: string) => void;
}

export function NotFoundPage({ onNavigate }: NotFoundPageProps) {
  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <section className="flex flex-1 items-center bg-[#F5F6F7] py-20 lg:py-28">
      <div className="mx-auto max-w-2xl px-5 text-center sm:px-8">
        <p className="font-display text-6xl font-bold tracking-tight text-[#C69A57] tabular-nums sm:text-7xl">
          404
        </p>
        <h1 className="mt-4 text-3xl font-bold text-[#14263D] sm:text-4xl">
          No encontramos esta página
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#5a6470]">
          La dirección que buscas puede haber cambiado o no existir. Puedes volver al inicio,
          explorar nuestros servicios o contarnos tu reforma directamente.
        </p>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al inicio
          </a>
          <a
            href="/contacto"
            onClick={(e) => handleLinkClick(e, '/contacto')}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 border border-[#14263D] bg-white px-6 py-3 text-sm font-semibold text-[#14263D] transition-colors hover:bg-[#14263D] hover:text-white"
          >
            Solicitar presupuesto
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
