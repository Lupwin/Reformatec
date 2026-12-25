import { ArrowRight } from 'lucide-react';
import { IMAGES } from '../config/site';
import { SafeImage } from './SafeImage';
import { useSiteConfig } from './SiteConfigProvider';

interface CtaBannerProps {
  onAction: () => void;
}

export function CtaBanner({ onAction }: CtaBannerProps) {
  const { config } = useSiteConfig();
  return (
    <section className="bg-[#14263D] text-white">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-stretch lg:grid-cols-12">
        <div className="flex flex-col justify-center px-5 py-16 sm:px-8 lg:col-span-6 lg:px-16 lg:py-24">
          <div className="mb-5 h-[2px] w-12 bg-[#C69A57]" aria-hidden="true" />
          <h2 className="text-3xl font-bold leading-tight tracking-[-0.015em] text-white sm:text-4xl">
            {config.ctaTitle}
          </h2>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-white/85 sm:text-lg">
            {config.ctaSubtitle}
          </p>
          <div className="mt-8">
            <button
              type="button"
              onClick={onAction}
              className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap bg-[#C69A57] px-8 py-3.5 text-sm font-semibold text-[#0e1b2c] transition-colors hover:bg-[#d4ab6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#14263D]"
            >
              Solicitar presupuesto gratis
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative min-h-[300px] overflow-hidden bg-[#0e1b2c] lg:col-span-6 lg:min-h-[420px]">
          <SafeImage
            src={IMAGES.ctaLiving}
            alt="Vivienda moderna con ventanales a balcones de Madrid y estantería de roble iluminada"
            containerClassName="h-full w-full"
            className="h-full w-full origin-top scale-[1.52] object-cover object-top"
            showIllustrativeLabel
          />
        </div>
      </div>
    </section>
  );
}
