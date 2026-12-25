import { ChevronRight } from 'lucide-react';
import { type MouseEvent } from 'react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  breadcrumbs: BreadcrumbItem[];
  eyebrow: string;
  title: string;
  subtitle: string;
  onNavigate: (path: string) => void;
}

export function PageHeader({
  breadcrumbs,
  eyebrow,
  title,
  subtitle,
  onNavigate,
}: PageHeaderProps) {
  const handleCrumb = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <section className="bg-[#14263D] text-white">
      <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8 sm:py-16 lg:px-10 lg:py-20">
        <nav aria-label="Ruta de navegación" className="mb-6">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs text-white/75">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5">
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#C69A57]" aria-hidden="true" />}
                  {crumb.href && !isLast ? (
                    <a
                      href={crumb.href}
                      onClick={(e) => handleCrumb(e, crumb.href!)}
                      className="transition-colors hover:text-white"
                    >
                      {crumb.label}
                    </a>
                  ) : (
                    <span className="font-medium text-white" aria-current={isLast ? 'page' : undefined}>
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="max-w-3xl">
          <div className="mb-4 h-[2px] w-10 bg-[#C69A57]" aria-hidden="true" />
          <p className="text-xs font-semibold uppercase tracking-wide text-[#C69A57]">{eyebrow}</p>
          <h1 className="mt-2.5 text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.12] tracking-[-0.02em] text-white">
            {title}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/88 sm:text-lg">
            {subtitle}
          </p>
        </div>
      </div>
    </section>
  );
}
