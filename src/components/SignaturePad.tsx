import { Eraser, PenLine } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';

interface SignaturePadProps {
  onChange: (hasSignature: boolean) => void;
  onSignatureDataUrl?: (dataUrl: string | null) => void;
  height?: number;
  label?: string;
}

/**
 * Lightweight mouse/touch signature canvas for visual confirmation and client-side PDF stamping.
 * Keeps raw image data local to the session unless the parent explicitly embeds it in a PDF download.
 */
export function SignaturePad({
  onChange,
  onSignatureDataUrl,
  height = 120,
  label = 'Traza tu firma en el recuadro (ratón o dedo)',
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  const exportCompactPng = (canvas: HTMLCanvasElement): string | null => {
    try {
      const targetW = Math.min(480, canvas.width);
      const scale = targetW / Math.max(canvas.width, 1);
      const targetH = Math.max(60, Math.round(canvas.height * scale));
      const out = document.createElement('canvas');
      out.width = targetW;
      out.height = targetH;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(canvas, 0, 0, targetW, targetH);
      return out.toDataURL('image/png');
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(240, Math.round(rect.width));
      canvas.width = nextW * dpr;
      canvas.height = height * dpr;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#14263D';
        ctx.lineWidth = 2.2;
      }
      hasInkRef.current = false;
      setHasInk(false);
      onChange(false);
      onSignatureDataUrl?.(null);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  const getPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasInkRef.current) {
      hasInkRef.current = true;
      setHasInk(true);
      onChange(true);
    }
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    if (hasInkRef.current && canvasRef.current && onSignatureDataUrl) {
      onSignatureDataUrl(exportCompactPng(canvasRef.current));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    hasInkRef.current = false;
    setHasInk(false);
    onChange(false);
    onSignatureDataUrl?.(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1 font-semibold text-[#14263D]">
          <PenLine className="h-3.5 w-3.5 text-[#005AA7]" />
          {label}
        </span>
        {hasInk && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#9b1c1c] hover:underline"
          >
            <Eraser className="h-3 w-3" />
            Borrar trazo
          </button>
        )}
      </div>
      <div className="relative border border-dashed border-[#14263D]/35 bg-white">
        <canvas
          ref={canvasRef}
          style={{ height: `${height}px` }}
          className="block w-full touch-none cursor-crosshair"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
        {!hasInk && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-[#5a6470]/65">
            Firma aquí (opcional)
          </span>
        )}
      </div>
    </div>
  );
}
