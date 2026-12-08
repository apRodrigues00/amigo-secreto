export interface CompressOptions {
  /** lado do quadrado final em px */
  size: number;
  /** meta de tamanho em bytes (decodificados) */
  targetBytes: number;
  /** limite rígido em bytes — acima disso a foto é recusada */
  hardLimitBytes: number;
}

export const DEFAULT_COMPRESS: CompressOptions = {
  size: 300,
  targetBytes: 40_000,
  hardLimitBytes: 140_000,
};

export class ImageCompressError extends Error {}

/** Bytes reais representados por um data URL Base64. */
export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/** Recorte quadrado central: retorna a área de origem a ser desenhada. */
export function centerSquare(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side };
}

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

/** createImageBitmap com orientação EXIF; se falhar (iPhones/navegadores antigos), usa <img>. */
async function loadImage(file: Blob): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // segue para o fallback
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new ImageCompressError('Não conseguimos abrir essa foto.'));
      img.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImageCompressError('Seu navegador não conseguiu preparar a foto.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [canvas, ctx];
}

function encode(canvas: HTMLCanvasElement, quality: number, preferWebp: boolean): string {
  if (preferWebp) {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Pipeline: abrir (com EXIF) → recorte quadrado central → redução em 2 etapas →
 * WebP (ou JPEG) com qualidade decrescente até caber na meta (~40 KB).
 */
export async function compressToSquare(file: Blob, options: CompressOptions = DEFAULT_COMPRESS): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new ImageCompressError('Esse arquivo não é uma foto.');
  }
  const img = await loadImage(file);
  try {
    if (!img.width || !img.height) throw new ImageCompressError('Não conseguimos abrir essa foto.');
    const { sx, sy, side } = centerSquare(img.width, img.height);

    // Etapa 1: se a foto for muito grande, reduz primeiro para 2x o tamanho final (evita serrilhado).
    let source: CanvasImageSource = img.source;
    let srcX = sx;
    let srcY = sy;
    let srcSide = side;
    if (side > options.size * 2) {
      const [mid, midCtx] = makeCanvas(options.size * 2);
      midCtx.drawImage(img.source, sx, sy, side, side, 0, 0, options.size * 2, options.size * 2);
      source = mid;
      srcX = 0;
      srcY = 0;
      srcSide = options.size * 2;
    }

    let best = '';
    for (const size of [options.size, Math.round(options.size * 0.8)]) {
      const [canvas, ctx] = makeCanvas(size);
      ctx.fillStyle = '#ffffff'; // fundo branco para PNGs com transparência
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(source, srcX, srcY, srcSide, srcSide, 0, 0, size, size);
      for (let q = 0.82; q >= 0.4; q -= 0.1) {
        const url = encode(canvas, q, true);
        if (!best || dataUrlBytes(url) < dataUrlBytes(best)) best = url;
        if (dataUrlBytes(url) <= options.targetBytes) return url;
      }
    }
    if (dataUrlBytes(best) > options.hardLimitBytes) {
      throw new ImageCompressError('Essa foto ficou grande demais. Tente outra.');
    }
    return best;
  } finally {
    img.release();
  }
}
