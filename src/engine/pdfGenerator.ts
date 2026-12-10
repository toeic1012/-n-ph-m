import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { PageDimensionsMm } from '../types/typesetting';

export interface PdfProgress {
  current: number;
  total: number;
}

/**
 * Renders every physical book page element from the off-screen render container
 * into a multi-page PDF at exact millimeter paper dimensions.
 */
export async function exportBookToPdf(
  containerEl: HTMLElement,
  dimensions: PageDimensionsMm,
  bookTitle: string,
  onProgress?: (progress: PdfProgress) => void
): Promise<void> {
  const pageNodes = Array.from(
    containerEl.querySelectorAll<HTMLElement>('.print-book-page')
  );
  if (pageNodes.length === 0) {
    throw new Error('Không tìm thấy trang sách để xuất PDF.');
  }

  // Wait for fonts and images (logo/watermark) to settle
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  const imgs = Array.from(containerEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    })
  );

  const measurePageMm = (node: HTMLElement): { heightMm: number; orientation: 'portrait' | 'landscape' } => {
    const rect = node.getBoundingClientRect();
    const rawH =
      rect.width > 0 ? (rect.height / rect.width) * dimensions.widthMm : dimensions.heightMm;
    const heightMm = Math.max(dimensions.heightMm, Math.round(rawH * 10) / 10);
    const orientation = dimensions.widthMm > heightMm ? 'landscape' : 'portrait';
    return { heightMm, orientation };
  };

  const firstMetrics = measurePageMm(pageNodes[0]);
  const doc = new jsPDF({
    orientation: firstMetrics.orientation,
    unit: 'mm',
    format: [dimensions.widthMm, firstMetrics.heightMm],
    compress: true,
  });

  for (let i = 0; i < pageNodes.length; i++) {
    onProgress?.({ current: i + 1, total: pageNodes.length });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const node = pageNodes[i];
    const metrics = i === 0 ? firstMetrics : measurePageMm(node);

    let dataUrl: string;
    try {
      dataUrl = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: false,
      });
    } catch {
      // Fallback if external stylesheet prevents font rule reading
      dataUrl = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        skipFonts: true,
      });
    }

    if (i > 0) {
      doc.addPage([dimensions.widthMm, metrics.heightMm], metrics.orientation);
    }
    doc.addImage(
      dataUrl,
      'PNG',
      0,
      0,
      dimensions.widthMm,
      metrics.heightMm,
      undefined,
      'FAST'
    );
  }

  const slug = (bookTitle || 'an-ban')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  doc.save(`${slug || 'an-ban'}.pdf`);
}
