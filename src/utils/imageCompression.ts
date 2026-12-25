export interface EncodedAttachmentResult {
  filename: string;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  contentBase64: string;
  sizeBytes: number;
  compressed: boolean;
}

const MAX_DIMENSION = 1600;
const TARGET_QUALITY = 0.82;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error(`No se pudo leer el archivo ${file.name}.`));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error(`No se pudo leer el archivo ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo procesar la imagen.'));
    };
    img.src = url;
  });
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/**
 * Compresses raster images client-side (max 1600px JPEG ~0.82 quality) so up to 3 photos
 * stay comfortably under serverless request payload limits. PDFs are passed through as-is.
 */
export async function prepareLeadAttachment(file: File): Promise<EncodedAttachmentResult> {
  if (file.type === 'application/pdf') {
    const contentBase64 = await readFileAsBase64(file);
    return {
      filename: file.name,
      contentType: 'application/pdf',
      contentBase64,
      sizeBytes: file.size,
      compressed: false,
    };
  }

  try {
    const img = await loadImageFromFile(file);
    const largest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const scale = largest > MAX_DIMENSION ? MAX_DIMENSION / largest : 1;
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const contentBase64 = await readFileAsBase64(file);
      return {
        filename: file.name,
        contentType: file.type as EncodedAttachmentResult['contentType'],
        contentBase64,
        sizeBytes: file.size,
        compressed: false,
      };
    }

    // White background prevents transparent PNGs turning black in JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', TARGET_QUALITY);
    const commaIdx = dataUrl.indexOf(',');
    const compressedBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
    const compressedBytes = estimateBase64Bytes(compressedBase64);

    if (compressedBase64 && compressedBytes > 0 && compressedBytes < file.size) {
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto';
      return {
        filename: `${baseName}.jpg`,
        contentType: 'image/jpeg',
        contentBase64: compressedBase64,
        sizeBytes: compressedBytes,
        compressed: true,
      };
    }
  } catch {
    // Fallback to raw read if browser canvas fails
  }

  const contentBase64 = await readFileAsBase64(file);
  return {
    filename: file.name,
    contentType: file.type as EncodedAttachmentResult['contentType'],
    contentBase64,
    sizeBytes: file.size,
    compressed: false,
  };
}
