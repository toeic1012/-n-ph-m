/**
 * Removes solid/near-white background from an uploaded image (PNG/JPG/WebP)
 * using border flood-fill, anti-aliased edge feathering, and tight bounding-box cropping.
 * Preserves enclosed white details (e.g. eyes, shirts, inner highlights) untouched.
 */
export async function removeImageBackgroundToPng(
  fileOrUrl: File | string,
  tolerance = 28
): Promise<string> {
  const img = await loadHtmlImage(fileOrUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    throw new Error('Không thể đọc kích thước ảnh.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Sample corner pixels to estimate background color (usually white/light gray)
  const cornerCoords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let opaqueCorners = 0;
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] > 200) {
      sumR += data[idx];
      sumG += data[idx + 1];
      sumB += data[idx + 2];
      opaqueCorners++;
    }
  }

  // If corners are already transparent, just trim transparent bounds
  if (opaqueCorners === 0) {
    return cropAndExportCanvas(canvas, data, w, h);
  }

  const bgR = Math.round(sumR / opaqueCorners);
  const bgG = Math.round(sumG / opaqueCorners);
  const bgB = Math.round(sumB / opaqueCorners);

  const isBgColor = (pixelIdx: number): boolean => {
    const off = pixelIdx * 4;
    const a = data[off + 3];
    if (a < 15) return true;
    const dr = Math.abs(data[off] - bgR);
    const dg = Math.abs(data[off + 1] - bgG);
    const db = Math.abs(data[off + 2] - bgB);
    return dr <= tolerance && dg <= tolerance && db <= tolerance;
  };

  // Flood-fill from all four borders
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    const idx = y * w + x;
    if (!bgMask[idx] && isBgColor(idx)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx / w) | 0;
    if (x > 0) tryPush(x - 1, y);
    if (x + 1 < w) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y + 1 < h) tryPush(x, y + 1);
  }

  // Apply transparency and 1px soft anti-alias edge un-premultiplication
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const off = idx * 4;
      if (bgMask[idx]) {
        data[off + 3] = 0;
        continue;
      }

      const adjBg =
        (x > 0 && bgMask[idx - 1]) ||
        (x + 1 < w && bgMask[idx + 1]) ||
        (y > 0 && bgMask[idx - w]) ||
        (y + 1 < h && bgMask[idx + w]);

      if (adjBg) {
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const dist = Math.sqrt(
          (r - bgR) * (r - bgR) + (g - bgG) * (g - bgG) + (b - bgB) * (b - bgB)
        );
        const softMax = tolerance * 2.6;
        if (dist < softMax) {
          const alphaFrac = Math.max(0, Math.min(1, dist / softMax));
          data[off + 3] = Math.round(data[off + 3] * alphaFrac);
          if (alphaFrac > 0.08) {
            data[off] = Math.max(
              0,
              Math.min(255, Math.round((r - bgR * (1 - alphaFrac)) / alphaFrac))
            );
            data[off + 1] = Math.max(
              0,
              Math.min(255, Math.round((g - bgG * (1 - alphaFrac)) / alphaFrac))
            );
            data[off + 2] = Math.max(
              0,
              Math.min(255, Math.round((b - bgB * (1 - alphaFrac)) / alphaFrac))
            );
          }
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return cropAndExportCanvas(canvas, data, w, h);
}

function cropAndExportCanvas(
  srcCanvas: HTMLCanvasElement,
  data: Uint8ClampedArray,
  w: number,
  h: number
): string {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return srcCanvas.toDataURL('image/png');
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const outCtx = out.getContext('2d');
  if (!outCtx) return srcCanvas.toDataURL('image/png');
  outCtx.drawImage(srcCanvas, minX, minY, cw, ch, 0, 0, cw, ch);
  return out.toDataURL('image/png');
}

function loadHtmlImage(fileOrUrl: File | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let objectUrl: string | null = null;
    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error('Không thể tải tệp hình ảnh.'));
    };
    if (typeof fileOrUrl === 'string') {
      img.src = fileOrUrl;
    } else {
      objectUrl = URL.createObjectURL(fileOrUrl);
      img.src = objectUrl;
    }
  });
}
