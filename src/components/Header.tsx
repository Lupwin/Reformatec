import { Menu, X } from 'lucide-react';
import { type MouseEvent, useEffect, useMemo, useState } from 'react';
import { type SeoLandingPage } from '../config/site';
import { buildAllSeoLandingPages } from '../services/siteConfigStore';
import { useSiteConfig } from './SiteConfigProvider';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onRequestQuote: () => void;
}

const NAV_LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/calculadora', label: 'Calculadora' },
  { href: '/como-funciona', label: 'Cómo funciona' },
  { href: '/zonas', label: 'Zonas' },
  { href: '/colaboradores', label: 'Colaboradores' },
  { href: '/contacto', label: 'Contacto' },
] as const;

function isNavItemActive(
  currentPath: string,
  href: string,
  allSeoPages: SeoLandingPage[],
): boolean {
  if (href === '/') return currentPath === '/';
  if (currentPath === href) return true;
  if (href === '/servicios') {
    return allSeoPages.some((p) => p.kind === 'servicio' && p.slug === currentPath);
  }
  if (href === '/zonas') {
    return allSeoPages.some((p) => p.kind === 'zona' && p.slug === currentPath);
  }
  return false;
}

export function Header({ currentPath, onNavigate, onRequestQuote }: HeaderProps) {
  const { config } = useSiteConfig();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const allSeoPages = useMemo(
    () => buildAllSeoLandingPages(config.serviceZones, config.brandName),
    [config.serviceZones, config.brandName],
  );

  const visibleNavLinks = NAV_LINKS.filter((link) => {
    if (link.href === '/calculadora' && !config.showCalculator) return false;
    if (link.href === '/colaboradores' && !config.showCollaborators) return false;
    return true;
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMenuOpen(false);
    onNavigate(href);
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        scrolled
          ? 'border-b border-[#14263D]/10 bg-white/96 backdrop-blur-md'
          : 'border-b border-[#14263D]/8 bg-white'
      }`}
    >
      <div className="mx-auto flex h-[70px] max-w-[1280px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="flex shrink-0 items-center whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7] focus-visible:ring-offset-2"
          aria-label={`${config.brandName} — Inicio`}
        >
          <img
            src={config.logoUrl}
            alt={config.brandName}
            className="h-10 w-auto object-contain sm:h-[46px]"
          />
        </a>

        <nav aria-label="Navegación principal" className="hidden items-center gap-6 lg:flex">
          {visibleNavLinks.map((link) => {
            const active = isNavItemActive(currentPath, link.href, allSeoPages);
            return (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link.href)}
                aria-current={active ? 'page' : undefined}
                className={`group relative shrink-0 whitespace-nowrap py-1 text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7] focus-visible:ring-offset-2 ${
                  active
                    ? 'font-semibold text-[#14263D]'
                    : 'font-medium text-[#333333] hover:text-[#14263D]'
                }`}
              >
                {link.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#C69A57] transition-transform duration-200 ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onRequestQuote}
            className="hidden shrink-0 cursor-pointer whitespace-nowrap bg-[#14263D] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1e3756] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C69A57] focus-visible:ring-offset-2 sm:inline-flex"
          >
            Solicitar presupuesto
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-[#14263D]/15 text-[#14263D] transition-colors hover:bg-[#F5F6F7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7] lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          id="mobile-menu"
          className="border-t border-[#14263D]/10 bg-white px-5 pb-6 pt-3 lg:hidden"
        >
          <nav aria-label="Menú móvil" className="flex flex-col divide-y divide-[#14263D]/8">
            {visibleNavLinks.map((link) => {
              const active = isNavItemActive(currentPath, link.href, allSeoPages);
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleLinkClick(e, link.href)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center justify-between text-base transition-colors hover:text-[#005AA7] ${
                    active ? 'font-bold text-[#14263D]' : 'font-medium text-[#333333]'
                  }`}
                >
                  <span>{link.label}</span>
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C69A57]" aria-hidden="true" />
                  )}
                </a>
              );
            })}
          </nav>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onRequestQuote();
            }}
            className="mt-4 flex min-h-[48px] w-full cursor-pointer items-center justify-center bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
          >
            Solicitar presupuesto gratis
          </button>
        </div>
      )}
    </header>
  );
}
