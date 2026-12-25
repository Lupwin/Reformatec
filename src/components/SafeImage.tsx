import { Home } from 'lucide-react';
import { useState } from 'react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  loading?: 'eager' | 'lazy';
  showIllustrativeLabel?: boolean;
  labelPosition?: 'bottom-right' | 'bottom-left';
}

export function SafeImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  containerClassName = '',
  loading = 'lazy',
  showIllustrativeLabel = false,
  labelPosition = 'bottom-right',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`relative overflow-hidden bg-[#14263D] ${containerClassName}`}>
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading={loading}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={className}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#14263D] via-[#1b3352] to-[#0e1b2c] p-6 text-center text-white/80"
        >
          <Home className="mb-3 h-8 w-8 text-[#C69A57]" aria-hidden="true" />
          <p className="max-w-xs text-sm font-medium">{alt}</p>
        </div>
      )}

      {showIllustrativeLabel && !failed && (
        <span
          className={`pointer-events-none absolute bottom-3 ${
            labelPosition === 'bottom-left' ? 'left-3' : 'right-3'
          } bg-[#14263D]/70 px-2.5 py-1 text-[11px] font-medium tracking-wide text-white/90 backdrop-blur-sm`}
        >
          Imagen ilustrativa
        </span>
      )}
    </div>
  );
}
