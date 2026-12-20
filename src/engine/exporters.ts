import {
  DEFAULT_MONO_CSS,
  IPA_FONT_CSS,
  PAPER_DIMENSIONS,
  getTypographicScale,
  resolveEffectiveColors,
  resolveEffectiveFontPairing,
} from '../data/presets';
import {
  BookConfig,
  PaginatedPage,
  PaginationResult,
  ParsedManuscript,
  RenderedFragment,
  TextAlignment,
} from '../types/typesetting';
import { parseInlineRuns } from './inlineFormatting';
import { consolidateFootnoteWordsByPageBreak } from './manuscriptParser';
import { computeSmartTableSizing } from './tableSizing';

export interface HtmlExportOptions {
  pagination?: PaginationResult;
  selectedPages?: number[];
}

/**
 * Parses human-friendly page range strings like "1, 3-5, 8" into sorted unique 1-based page numbers.
 */
export function parsePageSelectionSpec(spec: string, maxPages: number): number[] {
  if (!spec.trim() || maxPages <= 0) return [];
  const chosen = new Set<number>();
  const tokens = spec
    .replace(/[–—]/g, '-')
    .split(/[,;|\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const tok of tokens) {
    const rangeMatch = tok.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(maxPages, parseInt(rangeMatch[1], 10)));
      const b = Math.max(1, Math.min(maxPages, parseInt(rangeMatch[2], 10)));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let p = start; p <= end; p++) chosen.add(p);
      continue;
    }
    const singleMatch = tok.match(/^(\d+)$/);
    if (singleMatch) {
      const p = parseInt(singleMatch[1], 10);
      if (p >= 1 && p <= maxPages) chosen.add(p);
    }
  }
  return Array.from(chosen).sort((a, b) => a - b);
}

/**
 * Formats a sorted array of page numbers like [1, 2, 3, 5, 7, 8] into "1–3, 5, 7–8".
 */
export function formatPageSelectionLabel(pages: number[]): string {
  if (pages.length === 0) return '';
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
  return ranges.join(', ');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHtmlInline(
  str: string,
  ipaEnabled = true,
  monoCss = DEFAULT_MONO_CSS
): string {
  return parseInlineRuns(str, ipaEnabled)
    .map((r) => {
      if (r.isLineBreak) {
        return '<br />';
      }
      if (r.blankNumber) {
        return `<span class="p6-blank"><span class="p6-blank-num">${escapeHtml(r.blankNumber)}.</span></span>`;
      }
      if (r.insertMarker) {
        return `<span class="p7-ins-marker">— [${escapeHtml(r.insertMarker)}] —</span>`;
      }
      if (r.checkbox) {
        return `<span class="p7-checkbox">${r.checkbox === 'checked' ? '&#9745;' : '&#9744;'}</span>`;
      }
      let content = escapeHtml(r.text);
      if (r.isIpa) {
        content = `<span class="ipa-span">${content}</span>`;
      } else if (r.isCode) {
        content = `<code class="inline-code" style="font-family: ${monoCss};">${content}</code>`;
      }
      if (r.italic) {
        content = `<em>${content}</em>`;
      }
      if (r.bold && r.color) {
        return `<strong style="color: ${r.color};">${content}</strong>`;
      }
      if (r.color) {
        return `<span style="color: ${r.color};">${content}</span>`;
      }
      if (r.bold) {
        return `<strong>${content}</strong>`;
      }
      return content;
    })
    .join('');
}

function escapeLatex(str: string): string {
  return str
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function renderLatexInline(str: string, ipaEnabled = true): string {
  return parseInlineRuns(str, ipaEnabled)
    .map((r) => {
      if (r.isLineBreak) {
        return ' \\newline ';
      }
      if (r.blankNumber) {
        return `\\,\\underset{\\textbf{${escapeLatex(r.blankNumber)}.}}{\\underline{\\hspace{1.8cm}}}\\,`;
      }
      if (r.insertMarker) {
        return `\\mbox{\\textbf{--- [${escapeLatex(r.insertMarker)}] ---}}`;
      }
      if (r.checkbox) {
        return r.checkbox === 'checked' ? '$\\boxtimes$\\,' : '$\\square$\\,';
      }
      let safe = escapeLatex(r.text);
      if (r.isCode) {
        safe = `\\texttt{${safe}}`;
      } else if (r.isIpa) {
        safe = `{\\ipafont ${safe}}`;
      }
      if (r.italic) {
        safe = `\\textit{${safe}}`;
      }
      const hex = r.color ? r.color.replace('#', '').toUpperCase() : null;
      if (r.bold && hex) {
        return `\\textcolor[HTML]{${hex}}{\\textbf{${safe}}}`;
      }
      if (hex) {
        return `\\textcolor[HTML]{${hex}}{${safe}}`;
      }
      if (r.bold) {
        return `\\textbf{${safe}}`;
      }
      return safe;
    })
    .join('');
}

export function generateHtmlCssExport(
  parsed: ParsedManuscript,
  config: BookConfig,
  options?: HtmlExportOptions
): string {
  const dim = PAPER_DIMENSIONS[config.paperSize];
  const isDuplex = config.printMode === 'In 2 mặt đóng gáy';

  const isThComicGreen = config.internationalTemplate === 'th-comic-green';
  const isToeic1012 = config.internationalTemplate === 'toeic-1012';
  const topMm = isThComicGreen
    ? 10
    : isToeic1012
    ? 20
    : config.paperSize === 'A4' && !isDuplex
    ? 20
    : isDuplex
    ? dim.marginsDuplex.top
    : dim.marginsDigital.top;
  const rightMm = isThComicGreen
    ? 11
    : isToeic1012
    ? 22
    : config.paperSize === 'A4' && !isDuplex
    ? 18
    : isDuplex
    ? dim.marginsDuplex.outer
    : dim.marginsDigital.outer;
  const bottomMm = isThComicGreen
    ? 10
    : isToeic1012
    ? 20
    : config.paperSize === 'A4' && !isDuplex
    ? 22
    : isDuplex
    ? dim.marginsDuplex.bottom
    : dim.marginsDigital.bottom;
  const leftMm = isThComicGreen
    ? 11
    : isToeic1012
    ? 22
    : config.paperSize === 'A4' && !isDuplex
    ? 22
    : isDuplex
    ? dim.marginsDuplex.inner
    : dim.marginsDigital.inner;

  const innerMm = isThComicGreen
    ? 11
    : isToeic1012
    ? 22
    : isDuplex
    ? dim.marginsDuplex.inner
    : leftMm;
  const outerMm = isThComicGreen
    ? 11
    : isToeic1012
    ? 22
    : isDuplex
    ? dim.marginsDuplex.outer
    : rightMm;

  const pairing = resolveEffectiveFontPairing(config);
  const typo = getTypographicScale(config);
  const colors = resolveEffectiveColors(config);
  const ipaEnabled = config.ipaFontEnabled ?? true;
  const tabularNums = config.tabularNums ?? true;
  const isManualBreakOnly = (config.pageBreakMode ?? 'manual') === 'manual';
  const defaultBodyAlign: TextAlignment = config.bodyTextAlign ?? 'justify';
  const defaultHeadingAlign: 'left' | 'center' | 'right' =
    config.headingTextAlign ?? 'left';
  const allowIndentedPara =
    config.paragraphStyle === 'indented' &&
    defaultBodyAlign !== 'center' &&
    defaultBodyAlign !== 'right';
  const monoCss = pairing.monoCss || DEFAULT_MONO_CSS;
  const pageSizeKeyword =
    config.paperSize === 'A4' ? 'A4' : `${dim.widthMm}mm ${dim.heightMm}mm`;

  const textCol = colors.textCol;
  const primaryCol = colors.primaryCol;
  const secondaryCol = colors.secondaryCol;
  const accentCol = colors.accentCol;
  const boxBgCol = colors.boxBgCol;
  const warningBgCol = colors.warningBgCol;
  const borderCol = colors.borderCol;
  const chapTitleCol = colors.chapterTitleCol;
  const h2Col = colors.h2Col;
  const h3Col = colors.h3Col;

  const resolveAssetUrl = (src?: string): string => {
    if (!src) return '';
    if (src.startsWith('/') && typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}${src}`;
    }
    return src;
  };

  const logoSrc = resolveAssetUrl(config.logoDataUrl);
  const wmImageSrc = resolveAssetUrl(config.watermarkImageUrl || config.logoDataUrl);
  const showLogoCover =
    Boolean(config.logoEnabled && logoSrc) &&
    (config.logoPlacement ?? 'cover-and-header') !== 'header-right';
  const showLogoHeader =
    Boolean(config.logoEnabled && logoSrc) &&
    (config.logoPlacement ?? 'cover-and-header') !== 'cover-only';
  const logoHeaderHeightMm = config.logoHeightMm ?? 7.5;
  const logoCoverHeightMm = Math.min(28, logoHeaderHeightMm * 2.3);
  const intlTpl = config.internationalTemplate ?? 'default';

  const getTemplateHtmlCss = (): string => {
    const bw = colors.isBwPhotocopy;
    switch (intlTpl) {
      case 'us-academic':
        return `
.book-sheet.tpl-us-academic { background: #ffffff; }
.tpl-us-academic .chapter-start {
  text-align: left;
  border-top: none;
  border-bottom: 1.5px solid ${bw ? '#333333' : '#1E3A8A'};
  padding: 0 0 10pt;
  margin-bottom: 16pt;
}
.tpl-us-academic .chapter-label {
  display: block;
  background: ${bw ? '#383838' : '#1E3A8A'};
  color: #ffffff;
  padding: 4pt 10pt;
  border-radius: 4px;
  font-size: 8.5pt;
  font-weight: 800;
  letter-spacing: 0.1em;
  margin-bottom: 8pt;
}
.tpl-us-academic .chapter-title { color: ${bw ? '#000000' : '#0F172A'}; border-bottom: none; text-transform: uppercase; font-weight: 800; padding-bottom: 0; }
.tpl-us-academic .callout-box {
  background: ${bw ? '#F5F5F5' : '#F1F5F9'};
  border: ${bw ? '1px solid #333333' : 'none'};
  border-left: 4px solid ${bw ? '#383838' : '#1E3A8A'};
  border-radius: 4px;
}
.tpl-us-academic .callout-box.callout-warning {
  border-left: 4px ${bw ? 'double #000000' : 'solid #DC2626'};
}
.tpl-us-academic .example-block {
  background: #ffffff;
  border: 1px solid ${bw ? '#333333' : '#94A3B8'};
  border-radius: 4px;
  padding: 10pt 12pt;
}
.tpl-us-academic table th {
  background: ${bw ? '#383838' : '#1E3A8A'};
  color: #ffffff;
  border: none;
  border-bottom: 1.2px solid ${bw ? '#222222' : '#1E3A8A'};
}
.tpl-us-academic table td {
  border-left: none;
  border-right: none;
  border-bottom: ${bw ? '0.75px solid #333333' : '0.65px solid #94A3B8'};
}
.tpl-us-academic table tbody tr:nth-child(even) { background: ${bw ? '#F3F3F3' : '#F1F5F9'}; }`;
      case 'swiss-grid':
        return `
.book-sheet.tpl-swiss-grid { background: #ffffff; }
.tpl-swiss-grid .chapter-start {
  display: grid;
  grid-template-columns: 25% 1fr;
  gap: 12pt;
  text-align: left;
  border-top: 2px solid #18181B;
  border-bottom: 1px solid #18181B;
  padding: 10pt 0;
  margin-bottom: 16pt;
}
.tpl-swiss-grid .chapter-label { color: ${bw ? '#18181B' : '#E11D48'}; font-weight: 800; font-size: 20pt; line-height: 1; }
.tpl-swiss-grid .chapter-title { color: #18181B; font-weight: 800; border-bottom: none; padding-bottom: 0; }
.tpl-swiss-grid .callout-box {
  background: #FAFAFA;
  border: none;
  border-top: 1px solid #18181B;
  border-bottom: 1px solid #18181B;
  border-radius: 0;
}
.tpl-swiss-grid .example-block {
  background: ${bw ? '#F2F2F2' : '#FAFAFA'};
  border: none;
  border-left: 2px solid ${bw ? '#18181B' : '#E11D48'};
  border-radius: 0;
}
.tpl-swiss-grid table { border-top: 1px solid #18181B; border-bottom: 1px solid #18181B; }
.tpl-swiss-grid table th {
  background: transparent;
  color: #18181B;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  border: none;
  border-bottom: 2px solid #18181B;
}
.tpl-swiss-grid table td { border-left: none; border-right: none; border-bottom: 1px solid #18181B; }`;
      case 'uk-editorial':
        return `
.book-sheet.tpl-uk-editorial { background: #ffffff; }
.tpl-uk-editorial .chapter-start {
  text-align: center;
  border-top: none;
  border-bottom: 3px double ${bw ? '#111111' : '#B45309'};
  padding: 10pt 0 12pt;
  margin-bottom: 18pt;
}
.tpl-uk-editorial .chapter-label { color: ${bw ? '#111111' : '#B45309'}; font-style: italic; font-weight: 700; }
.tpl-uk-editorial .chapter-title { color: ${bw ? '#000000' : '#163A32'}; border-bottom: none; padding-bottom: 0; }
.tpl-uk-editorial .callout-box {
  background: ${bw ? '#FFFFFF' : '#F8FAFC'};
  border: 1px solid ${bw ? '#222222' : '#334155'};
  border-top: 3px solid ${bw ? '#111111' : '#163A32'};
  border-radius: 2px;
}
.tpl-uk-editorial .callout-box.callout-warning {
  border-top: 3px ${bw ? 'double #111111' : 'solid #B45309'};
}
.tpl-uk-editorial .example-block {
  background: ${bw ? '#F7F7F7' : '#F8FAFC'};
  border: 1px solid ${bw ? '#333333' : '#CBD5E1'};
  border-left: 3px double ${bw ? '#111111' : '#163A32'};
  border-radius: 2px;
}
.tpl-uk-editorial table { border: 1px solid ${bw ? '#222222' : '#334155'}; }
.tpl-uk-editorial table th {
  background: ${bw ? '#222222' : '#163A32'};
  color: #ffffff;
  border-bottom: 3px double ${bw ? '#111111' : '#B45309'};
}
.tpl-uk-editorial table td { border: 0.85px solid ${bw ? '#222222' : '#334155'}; }`;
      case 'korea':
        return `
.book-sheet.tpl-korea { background: #ffffff; }
.tpl-korea .chapter-start {
  background: #EFF6FF;
  border-radius: 16px;
  padding: 14pt 16pt;
  margin-bottom: 16pt;
  text-align: left;
  border: none;
}
.tpl-korea .chapter-label {
  display: inline-block;
  background: ${primaryCol};
  color: #ffffff;
  padding: 2pt 8pt;
  border-radius: 999px;
  font-size: 8pt;
  margin-bottom: 5pt;
}
.tpl-korea .chapter-title { border-bottom: none; padding-bottom: 0; }
.tpl-korea .callout-box {
  border-radius: 12px;
  border: none;
  background: #EFF6FF;
  padding: 11pt 13pt;
  margin-bottom: 14pt;
}
.tpl-korea .callout-box.callout-warning { background: #FEF2F2; border-left: none; }
.tpl-korea .example-block {
  border-radius: 10px;
  border: none;
  background: #F8FAFC;
  padding: 10pt 12pt;
}
.tpl-korea table th, .tpl-korea table td {
  border-left: none;
  border-right: none;
  border-bottom: 1px solid #E2E8F0;
}
.tpl-korea table th {
  border-top: none;
  background: #F1F5F9;
}
.tpl-korea table tbody tr:nth-child(even) { background: rgba(241, 245, 249, 0.55); }`;
      case 'usa':
        return `
.tpl-usa .chapter-start {
  background: #0F2942;
  color: #ffffff;
  padding: 14pt 16pt;
  border-bottom: 3px solid ${accentCol};
  text-align: left;
  margin-bottom: 16pt;
}
.tpl-usa .chapter-label { color: #CBD5E1; }
.tpl-usa .chapter-title { color: #ffffff; border-bottom: none; text-transform: uppercase; letter-spacing: 0.02em; padding-bottom: 0; }
.tpl-usa .callout-box {
  border-radius: 0;
  border: none;
  border-left: 4px solid ${primaryCol};
  background: #F1F5F9;
}
.tpl-usa .callout-box.callout-warning { border-left: 4px solid ${accentCol}; }
.tpl-usa .example-block {
  border: none;
  border-left: 2px solid ${primaryCol};
  padding-left: 12pt;
  background: transparent;
}
.tpl-usa table th {
  background: #0F2942;
  color: #ffffff;
  border-color: #0F2942;
}
.tpl-usa table td { border: 0.6pt solid #CBD5E1; }`;
      case 'china-a':
        return `
.book-sheet.tpl-china-a { background: #FCFBF7; }
.tpl-china-a .chapter-start {
  text-align: left;
  border-top: none;
  border-bottom: 0.75pt solid #C5B49A;
  padding: 10pt 0 12pt;
}
.tpl-china-a .chapter-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #B83227;
  color: #FCFBF7;
  padding: 3pt 7pt;
  margin-bottom: 6pt;
}
.tpl-china-a .chapter-title { border-bottom: none; padding-bottom: 0; }
.tpl-china-a .callout-box {
  background: #FAF7F0;
  border: 1px solid #C5B49A;
  border-left: 1px solid #C5B49A;
  padding: 11pt 14pt;
}
.tpl-china-a .example-block {
  background: transparent;
  border: none;
  border-left: 1.5pt solid #B83227;
  line-height: 1.65;
}
.tpl-china-a table th {
  background: transparent;
  border-top: 1.5pt solid #1C252C;
  border-bottom: 0.75pt solid #1C252C;
  color: #1C252C;
}
.tpl-china-a table td { border-bottom: none; }
.tpl-china-a table tbody tr:last-child td { border-bottom: 1.5pt solid #1C252C; }`;
      case 'china-b':
        return `
.tpl-china-b .chapter-start {
  background: #EFF6FF;
  border-bottom: 2px solid ${primaryCol};
  padding: 8pt 12pt;
  text-align: left;
}
.tpl-china-b .chapter-label {
  display: inline-block;
  background: ${primaryCol};
  color: #ffffff;
  padding: 2pt 8pt;
  transform: skewX(-10deg);
  margin-bottom: 4pt;
}
.tpl-china-b .chapter-title { border-bottom: none; padding-bottom: 0; }
.tpl-china-b .callout-box {
  padding: 0;
  border: 1px solid ${primaryCol};
  background: #EFF6FF;
}
.tpl-china-b .callout-title {
  background: ${primaryCol};
  color: #ffffff;
  padding: 4pt 10pt;
  margin-bottom: 0;
  text-transform: uppercase;
}
.tpl-china-b .callout-box > div:not(.callout-title) { padding: 4pt 10pt; }
.tpl-china-b .callout-box.callout-warning { border-color: ${accentCol}; background: #FEF2F2; }
.tpl-china-b .callout-box.callout-warning .callout-title { background: ${accentCol}; color: #ffffff; }
.tpl-china-b table { font-size: 9.5pt; }
.tpl-china-b table th, .tpl-china-b table td { border: 0.6pt solid #94A3B8; padding: 3.5pt 5pt; }`;
      case 'canada':
        return `
.tpl-canada .chapter-start {
  text-align: left;
  border-top: none;
  border-bottom: 0.75pt solid #D6D0C4;
  padding: 8pt 0 10pt;
}
.tpl-canada .chapter-label { color: #C83E37; }
.tpl-canada .chapter-title { color: #1E4D3B; border-bottom: none; padding-bottom: 0; }
.tpl-canada .callout-box {
  background: #F4F0EA;
  border: none;
  border-radius: 8px;
  padding: 13pt 15pt;
}
.tpl-canada table th {
  background: transparent;
  border-top: none;
  border-bottom: 2px solid #1E4D3B;
  color: #1E4D3B;
  padding: 6pt 8pt;
}
.tpl-canada table td { padding: 6pt 8pt; border-bottom: 0.6pt solid #D6D0C4; }`;
      case 'russia':
        return `
.tpl-russia .chapter-start {
  text-align: center;
  border-top: 2px solid #1A2634;
  border-bottom: 0.75pt solid #1A2634;
  padding: 12pt 10pt;
}
.tpl-russia .chapter-title { border-bottom: none; padding-bottom: 0; }
.tpl-russia p { text-align: justify; text-indent: 1.5em; margin-bottom: 3pt; }
.tpl-russia .callout-box {
  background: #F6F4EF;
  border: 2px double #1A2634;
  border-left: 2px double #1A2634;
}
.tpl-russia table th, .tpl-russia table td { border: 0.6pt solid #1A2634; }
.tpl-russia table th { text-align: center; font-variant: small-caps; background: #F6F4EF; }`;
      case 'thailand':
        return `
.book-sheet.tpl-thailand {
  background-color: #FFFDF5;
  ${
    (config.thailandGridPattern ?? 'dot-grid') === 'dot-grid'
      ? 'background-image: radial-gradient(rgba(30, 41, 59, 0.14) 0.9px, transparent 0.9px);\n  background-size: 5mm 5mm;'
      : config.thailandGridPattern === 'grid'
      ? 'background-image: linear-gradient(to right, rgba(30, 41, 59, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 41, 59, 0.06) 1px, transparent 1px);\n  background-size: 5mm 5mm;'
      : ''
  }
}
.tpl-thailand .chapter-start {
  text-align: left;
  border: none;
  padding-top: 6pt;
}
.tpl-thailand .chapter-title {
  border-bottom: none;
  display: inline-block;
  background: linear-gradient(180deg, transparent 58%, #FFD166 58%, #FFD166 94%, transparent 94%);
  padding: 0 4pt 2pt;
}
.tpl-thailand .callout-box {
  background: #FFF8E1;
  border: 1.5px solid #1E293B;
  border-radius: 6px;
  box-shadow: 3px 3px 0 #1E293B;
}
.tpl-thailand .example-block {
  background: #ffffff;
  border: 1.5px solid #1E293B;
  border-radius: 12px;
  box-shadow: 2px 2px 0 #1E293B;
}
.tpl-thailand table {
  border: 1.5px solid #1E293B;
  border-radius: 10px;
  border-collapse: separate;
  border-spacing: 0;
}
.tpl-thailand table th {
  background: #FFD166;
  color: #1E293B;
  border-bottom: 1.5px solid #1E293B;
  border-top: none;
}
.tpl-thailand table thead th:first-child { border-top-left-radius: 8.5px; }
.tpl-thailand table thead th:last-child { border-top-right-radius: 8.5px; }
.tpl-thailand table td { border-bottom: 1px solid #E2E8F0; }
.tpl-thailand table tbody tr:last-child td { border-bottom: none; }
.tpl-thailand table tbody tr:last-child td:first-child { border-bottom-left-radius: 8.5px; }
.tpl-thailand table tbody tr:last-child td:last-child { border-bottom-right-radius: 8.5px; }`;
      case 'th-shortnote':
        return `
.book-sheet.tpl-th-shortnote {
  background-color: #FFFFFF;
  ${
    !bw && (config.thailandGridPattern ?? 'dot-grid') === 'dot-grid'
      ? 'background-image: radial-gradient(rgba(139, 92, 246, 0.16) 1px, transparent 1px);\n  background-size: 4.2mm 4.2mm;'
      : !bw && config.thailandGridPattern === 'grid'
      ? 'background-image: linear-gradient(to right, rgba(30, 41, 59, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 41, 59, 0.06) 1px, transparent 1px);\n  background-size: 4.2mm 4.2mm;'
      : ''
  }
}
.tpl-th-shortnote .chapter-start {
  background: ${bw ? '#FFFFFF' : '#FAF5FF'};
  border: 1.5px solid ${bw ? '#111111' : '#8B5CF6'};
  border-radius: 12px;
  padding: 10pt 14pt;
  text-align: left;
}
.tpl-th-shortnote .chapter-label {
  display: inline-block;
  background: ${bw ? '#FFFFFF' : '#EC4899'};
  color: ${bw ? '#111111' : '#FFFFFF'};
  border: ${bw ? '1.5px solid #111111' : 'none'};
  border-radius: 999px;
  padding: 2pt 8pt;
}
.tpl-th-shortnote .chapter-title { border-bottom: none; padding-bottom: 0; color: ${bw ? '#111111' : '#6D28D9'}; }
.tpl-th-shortnote .callout-box {
  background: ${bw ? '#FFFFFF' : '#FAF5FF'};
  border: 1.5px dashed ${bw ? '#111111' : '#8B5CF6'};
  border-radius: 12px;
}
.tpl-th-shortnote .example-block {
  background: #FFFFFF;
  border: 1.5px solid ${bw ? '#111111' : '#8B5CF6'};
  border-radius: 10px;
}
.tpl-th-shortnote table {
  border: 1.5px solid ${bw ? '#111111' : '#8B5CF6'};
  border-radius: 10px;
  overflow: hidden;
}
.tpl-th-shortnote table th {
  background: ${bw ? '#262626' : '#6D28D9'};
  color: #FFFFFF;
  border-top: none;
  border-bottom: 1.2pt solid ${bw ? '#111111' : '#8B5CF6'};
}
.tpl-th-shortnote table td { border-bottom: 1px dashed ${bw ? '#444444' : '#8B5CF6'}; }
.tpl-th-shortnote table td:first-child { font-weight: 700; color: ${bw ? '#000000' : '#6D28D9'}; }`;
      case 'th-comic':
        return `
.book-sheet.tpl-th-comic { background: #ffffff; }
.tpl-th-comic .chapter-start {
  background: #ffffff;
  border: 2px solid #0F172A;
  box-shadow: 4px 4px 0 #0F172A;
  padding: 10pt 14pt;
  text-align: left;
}
.tpl-th-comic .chapter-label {
  display: inline-block;
  background: #EF4444;
  color: #ffffff;
  border: 1.4px solid #0F172A;
  padding: 2pt 7pt;
  margin-bottom: 4pt;
}
.tpl-th-comic .chapter-title { border-bottom: none; padding-bottom: 0; }
.tpl-th-comic .callout-box {
  background: #FEF9C3;
  border: 2px solid #0F172A;
  border-radius: 10px;
  box-shadow: 3px 3px 0 #0F172A;
}
.tpl-th-comic .callout-box.callout-warning { background: #FEE2E2; }
.tpl-th-comic .example-block {
  background: #ffffff;
  border: 2px solid #0F172A;
  border-radius: 8px;
}
.tpl-th-comic table {
  border: 2px solid #0F172A;
  box-shadow: 3px 3px 0 #0F172A;
  border-collapse: separate;
  border-spacing: 0;
  background: #ffffff;
}
.tpl-th-comic table th {
  background: #FACC15;
  color: #0F172A;
  text-transform: uppercase;
  border-top: none;
  border-bottom: 1.5px solid #0F172A;
  border-right: 0.8pt solid #0F172A;
}
.tpl-th-comic table th:last-child { border-right: none; }
.tpl-th-comic table td { border-bottom: 1px solid #0F172A; border-right: 0.8pt solid #0F172A; }
.tpl-th-comic table td:last-child { border-right: none; }
.tpl-th-comic table tbody tr:last-child td { border-bottom: none; }
.tpl-th-comic .figure-frame {
  background: #ffffff;
  border: 2px solid #0F172A;
  border-radius: 6px;
  box-shadow: 3px 3px 0px #0F172A;
}`;
      case 'th-kawaii':
        return `
.book-sheet.tpl-th-kawaii { background: #FFF9FB; }
.tpl-th-kawaii .chapter-start {
  background: linear-gradient(135deg, #FCE7F3 0%, #FFF9FB 55%, #E0F2FE 100%);
  border: 2px solid #FBCFE8;
  border-radius: 20px;
  padding: 13pt 16pt;
  text-align: left;
}
.tpl-th-kawaii .chapter-label {
  display: inline-block;
  background: #ffffff;
  color: #EC4899;
  border: 1.5px solid #F9A8D4;
  border-radius: 999px;
  padding: 2pt 9pt;
  margin-bottom: 5pt;
}
.tpl-th-kawaii .chapter-title { border-bottom: none; color: #BE185D; padding-bottom: 0; }
.tpl-th-kawaii .callout-box {
  background: #FCE7F3;
  border: none;
  border-radius: 18px;
  padding: 12pt 14pt;
}
.tpl-th-kawaii .callout-box.callout-warning { background: #E0F2FE; }
.tpl-th-kawaii .example-block {
  background: #ffffff;
  border: 2px solid #BAE6FD;
  border-radius: 18px;
}
.tpl-th-kawaii table { border-radius: 16px; border-collapse: separate; border-spacing: 0; }
.tpl-th-kawaii table th {
  background: #FCE7F3;
  color: #BE185D;
  border-top: none;
  border-bottom: 3px solid #ffffff;
}
.tpl-th-kawaii table thead th:first-child { border-top-left-radius: 16px; }
.tpl-th-kawaii table thead th:last-child { border-top-right-radius: 16px; }
.tpl-th-kawaii table td { border-bottom: 3px solid #ffffff; background: #FDF2F8; }
.tpl-th-kawaii table tbody tr:nth-child(even) td { background: #F0F9FF; }
.tpl-th-kawaii table tbody tr:last-child td { border-bottom: none; }
.tpl-th-kawaii table tbody tr:last-child td:first-child { border-bottom-left-radius: 16px; }
.tpl-th-kawaii table tbody tr:last-child td:last-child { border-bottom-right-radius: 16px; }`;
      case 'th-cheatsheet':
        return `
.book-sheet.tpl-th-cheatsheet { background: #ffffff; }
.tpl-th-cheatsheet .chapter-start {
  background: #ffffff;
  border: 2px solid #0F172A;
  border-radius: 4px;
  box-shadow: 3px 3px 0px ${bw ? '#111111' : '#EA580C'};
  padding: 10pt 14pt;
  text-align: left;
}
.tpl-th-cheatsheet .chapter-label {
  display: inline-block;
  background: #0F172A;
  color: #ffffff;
  border-radius: 2px;
  padding: 2pt 8pt;
  margin-bottom: 4pt;
  font-weight: 800;
}
.tpl-th-cheatsheet .chapter-title { border-bottom: none; color: #0F172A; font-weight: 800; text-transform: uppercase; padding-bottom: 0; }
.tpl-th-cheatsheet .callout-box {
  background: ${bw ? '#FFFFFF' : '#FFF7ED'};
  border: 1.5px solid #0F172A;
  border-radius: 4px;
}
.tpl-th-cheatsheet .callout-box.callout-warning { background: ${bw ? '#FFFFFF' : '#FFF7ED'}; border: 1.5px solid #0F172A; }
.tpl-th-cheatsheet .example-block {
  background: #ffffff;
  border: 1.5px solid #0F172A;
  border-left: 4px solid ${bw ? '#333333' : '#EA580C'};
  border-radius: 4px;
}
.tpl-th-cheatsheet table { border: 1.5px solid #0F172A; }
.tpl-th-cheatsheet table th {
  background: #0F172A;
  color: #ffffff;
  text-transform: uppercase;
  border-bottom: 3px solid ${bw ? '#4D4D4D' : '#EA580C'};
}
.tpl-th-cheatsheet table td { border: 1px solid #0F172A; }
.tpl-th-cheatsheet table td:first-child { font-weight: 700; color: #0F172A; }`;
      case 'th-comic-green': {
        const greenBg =
          !bw && (config.thailandGridPattern ?? 'dot-grid') === 'dot-grid'
            ? `background-color: #FFFFFF; background-image: radial-gradient(#CBD5E1 0.8px, transparent 0.8px); background-size: 14px 14px;`
            : !bw && config.thailandGridPattern === 'grid'
            ? `background-color: #FFFFFF; background-image: linear-gradient(to right, rgba(203, 213, 225, 0.45) 0.7px, transparent 0.7px), linear-gradient(to bottom, rgba(203, 213, 225, 0.45) 0.7px, transparent 0.7px); background-size: 14px 14px;`
            : `background-color: #FFFFFF;`;
        return `
.book-sheet.tpl-th-comic-green {
  ${greenBg}
  font-size: 9.8pt;
  line-height: 1.32;
  color: ${bw ? '#000000' : '#14532D'};
}
.tpl-th-comic-green p { margin-bottom: 6px; line-height: 1.32; }
.tpl-th-comic-green ul, .tpl-th-comic-green ol { margin-bottom: 7px; line-height: 1.32; }
.tpl-th-comic-green .running-header {
  border-bottom: 1.5px dashed ${bw ? '#444444' : '#86EFAC'};
  padding-bottom: 4px;
  margin-bottom: 8px;
}
.tpl-th-comic-green .opening-header,
.tpl-th-comic-green .chapter-start {
  background: ${bw ? '#1F1F1F' : '#15803D'};
  color: #FFFFFF;
  border: 2px solid ${bw ? '#000000' : '#14532D'};
  border-radius: 12px;
  box-shadow: 4px 4px 0px ${bw ? '#999999' : '#86EFAC'};
  padding: 9px 14px;
  margin-bottom: 9px;
  text-align: left;
}
.tpl-th-comic-green .chapter-label {
  display: inline-block;
  background: ${bw ? '#FFFFFF' : '#BBF7D0'};
  color: ${bw ? '#000000' : '#14532D'};
  border: 1.5px solid ${bw ? '#000000' : '#14532D'};
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 8pt;
  font-weight: 800;
  margin-bottom: 4px;
}
.tpl-th-comic-green .chapter-title,
.tpl-th-comic-green .opening-title {
  color: #FFFFFF;
  border-bottom: none;
  padding-bottom: 0;
  margin: 0;
  font-weight: 800;
}
.tpl-th-comic-green .opening-lecturer,
.tpl-th-comic-green .opening-date { color: ${bw ? '#E5E5E5' : '#DCFCE7'}; margin-top: 2px; }
.tpl-th-comic-green .summary-box {
  width: 100%;
  max-width: 100%;
  background: ${bw ? '#F7F7F7' : '#F0FDF4'};
  border: 2px dashed ${bw ? '#222222' : '#16A34A'};
  border-radius: 12px;
  padding: 10px 12px 8px;
  margin: 8px 0 9px;
  position: relative;
}
.tpl-th-comic-green .summary-title {
  display: inline-block;
  background: ${bw ? '#222222' : '#16A34A'};
  color: #FFFFFF;
  border: 1.5px solid ${bw ? '#000000' : '#14532D'};
  border-radius: 999px;
  padding: 1px 9px;
  font-size: 8.5pt;
  font-weight: 800;
  margin-bottom: 5px;
}
.tpl-th-comic-green h2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
  margin-bottom: 6px;
  color: ${bw ? '#000000' : '#14532D'};
  font-weight: 800;
  border: none;
  padding: 0;
}
.tpl-th-comic-green .h2-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: ${bw ? '#222222' : '#16A34A'};
  color: #FFFFFF;
  border: 1.6px solid ${bw ? '#000000' : '#14532D'};
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 8.5pt;
  font-weight: 800;
  line-height: 1.25;
}
.tpl-th-comic-green .h2-hl {
  background: ${bw ? 'linear-gradient(180deg, transparent 62%, #D4D4D4 62%)' : 'linear-gradient(180deg, transparent 58%, #BBF7D0 58%)'};
  padding: 0 4px;
  border-radius: 3px;
}
.tpl-th-comic-green .comic-green-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-items: stretch;
  margin-bottom: 8px;
}
.tpl-th-comic-green .comic-green-grid-2 > * {
  margin-top: 0 !important;
  margin-bottom: 0 !important;
  break-inside: avoid;
}
.tpl-th-comic-green .callout-box,
.tpl-th-comic-green .example-block {
  background: ${bw ? '#F7F7F7' : '#F0FDF4'};
  border: 1.8px solid ${bw ? '#1A1A1A' : '#14532D'};
  border-left: 5px solid ${bw ? '#333333' : '#16A34A'};
  border-radius: 10px;
  box-shadow: 3px 3px 0px ${bw ? '#CCCCCC' : '#86EFAC'};
  padding: 7px 10px;
  margin: 0 0 8px;
  font-size: 9.5pt;
  line-height: 1.32;
}
.tpl-th-comic-green .callout-title,
.tpl-th-comic-green .example-title {
  color: ${bw ? '#000000' : '#15803D'};
  font-weight: 800;
  margin-bottom: 3px;
}
.tpl-th-comic-green .callout-box.callout-warning {
  background: ${bw ? '#FAFAFA' : '#FFFBEB'};
  border: 1.8px solid ${bw ? '#111111' : '#B45309'};
  border-left: 5px solid ${bw ? '#111111' : '#B45309'};
  box-shadow: 3px 3px 0px ${bw ? '#BDBDBD' : '#FDE68A'};
}
.tpl-th-comic-green .callout-box.callout-warning .callout-title {
  color: ${bw ? '#000000' : '#B45309'};
}
.tpl-th-comic-green .table-wrap { margin: 0 0 9px; }
.tpl-th-comic-green .table-caption {
  color: ${bw ? '#000000' : '#14532D'};
  font-weight: 800;
  font-size: 9.2pt;
  margin-bottom: 4px;
}
.tpl-th-comic-green table {
  border-collapse: separate;
  border-spacing: 0;
  border: 2px solid ${bw ? '#111111' : '#14532D'};
  border-radius: 10px;
  box-shadow: 3px 3px 0px ${bw ? '#CCCCCC' : '#BBF7D0'};
  font-size: 9pt;
  line-height: 1.25;
  background: #FFFFFF;
}
.tpl-th-comic-green table th {
  background: ${bw ? '#222222' : '#15803D'};
  color: #FFFFFF;
  font-weight: 800;
  padding: 4px 6px;
  border: none;
  border-right: 1px dashed ${bw ? '#888888' : '#86EFAC'};
  border-bottom: 1.5px solid ${bw ? '#111111' : '#14532D'};
}
.tpl-th-comic-green table th:last-child { border-right: none; }
.tpl-th-comic-green table thead tr:first-child th:first-child { border-top-left-radius: 8px; }
.tpl-th-comic-green table thead tr:first-child th:last-child { border-top-right-radius: 8px; }
.tpl-th-comic-green table td {
  padding: 4px 6px;
  border: none;
  border-right: 1px dashed ${bw ? '#999999' : '#86EFAC'};
  border-bottom: 1px dashed ${bw ? '#999999' : '#86EFAC'};
  vertical-align: top;
}
.tpl-th-comic-green table td:last-child { border-right: none; }
.tpl-th-comic-green table tbody tr:nth-child(even) td { background: ${bw ? '#F4F4F4' : '#F7FEE7'}; }
.tpl-th-comic-green table tbody tr:last-child td { border-bottom: none; }
.tpl-th-comic-green table tbody tr:last-child td:first-child { border-bottom-left-radius: 8px; }
.tpl-th-comic-green table tbody tr:last-child td:last-child { border-bottom-right-radius: 8px; }
.tpl-th-comic-green .parallel-block {
  border: 1.5px solid ${bw ? '#222222' : '#15803D'};
  border-radius: 10px;
  background: ${bw ? '#FFFFFF' : '#F0FDF4'};
  padding: 6px 8px;
  margin: 0 0 8px;
}
.tpl-th-comic-green .parallel-title {
  color: ${bw ? '#000000' : '#15803D'};
  font-weight: 800;
  margin-bottom: 4px;
}
.tpl-th-comic-green .parallel-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
}
.tpl-th-comic-green .parallel-left {
  padding: 3px 8px 3px 2px;
  border-right: 1.5px dashed ${bw ? '#666666' : '#4ADE80'};
}
.tpl-th-comic-green .parallel-right { padding: 3px 2px 3px 8px; }
.tpl-th-comic-green .quiz-item {
  background: #FFFFFF;
  border: 1.6px solid ${bw ? '#222222' : '#14532D'};
  border-radius: 10px;
  box-shadow: 2.5px 2.5px 0px ${bw ? '#CCCCCC' : '#BBF7D0'};
  padding: 6px 8px;
  margin: 0 0 7px;
  break-inside: avoid;
  font-size: 9.2pt;
  line-height: 1.3;
}
.tpl-th-comic-green .quiz-question { font-weight: 700; color: ${bw ? '#000000' : '#14532D'}; margin-bottom: 3px; }
.tpl-th-comic-green .quiz-options { margin: 0; padding-left: 0; list-style: none; }
.tpl-th-comic-green .quiz-options li { margin-bottom: 1.5px; }`;
      }
      case 'toeic-1012':
        return `
.book-sheet.tpl-toeic-1012 {
  background: #FFFFFF;
  color: #111111;
  line-height: 1.65;
}
.tpl-toeic-1012 .running-header {
  border-bottom: none;
  color: #555555;
  font-size: 8.5pt;
  margin-bottom: 8mm;
}
.tpl-toeic-1012 .running-footer {
  border-top: none;
  color: #555555;
  font-size: 8.5pt;
}
.tpl-toeic-1012 .opening-header,
.tpl-toeic-1012 .chapter-start {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
  margin: 0 0 18px;
  text-align: left;
  break-after: avoid;
  page-break-after: avoid;
}
.tpl-toeic-1012 .opening-series,
.tpl-toeic-1012 .chapter-label {
  color: #444444;
  font-size: 9pt;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin-bottom: 4px;
}
.tpl-toeic-1012 .opening-title,
.tpl-toeic-1012 .chapter-title,
.tpl-toeic-1012 h1,
.tpl-toeic-1012 h2,
.tpl-toeic-1012 h3 {
  color: #111111;
  border-bottom: none !important;
  text-decoration: none;
  background: transparent;
  box-shadow: none;
  padding-bottom: 0;
  break-after: avoid;
  page-break-after: avoid;
}
.tpl-toeic-1012 h2 {
  font-size: 13pt;
  font-weight: 700;
  margin: 20px 0 10px;
}
.tpl-toeic-1012 h3 {
  font-size: 11.2pt;
  font-weight: 600;
  margin: 16px 0 8px;
}
.tpl-toeic-1012 p {
  color: #111111;
  line-height: 1.65;
  text-indent: 0;
  text-align: left;
  margin: 0 0 10px;
}
.tpl-toeic-1012 p.dialogue-turn {
  margin: 0 0 8px;
}
.tpl-toeic-1012 .dialogue-speaker {
  color: #111111;
  font-weight: 700;
}
.tpl-toeic-1012 .summary-box,
.tpl-toeic-1012 .callout-box,
.tpl-toeic-1012 .callout-box.callout-warning,
.tpl-toeic-1012 .example-block,
.tpl-toeic-1012 .parallel-block {
  background: #FFFFFF;
  border: none;
  border-left: 1.5px solid #111111;
  border-radius: 0;
  box-shadow: none;
  padding: 2px 0 2px 12px;
  margin: 16px 0;
  color: #111111;
  line-height: 1.65;
}
.tpl-toeic-1012 .callout-title,
.tpl-toeic-1012 .example-title,
.tpl-toeic-1012 .parallel-title {
  color: #111111;
  font-weight: 700;
  margin-bottom: 4px;
}
.tpl-toeic-1012 figure {
  background: #FFFFFF;
  border: none;
  box-shadow: none;
  margin: 16px 0 14px;
  padding: 0;
  break-inside: avoid;
  page-break-inside: avoid;
}
.tpl-toeic-1012 .figure-frame {
  background: #FFFFFF;
  border: 0.75px solid #D4D4D4;
  border-radius: 0;
  padding: 6px;
}
.tpl-toeic-1012 figcaption {
  color: #444444;
  font-size: 9pt;
  margin-top: 6px;
  text-align: left;
}
.tpl-toeic-1012 table {
  width: 100%;
  border-collapse: collapse;
  background: #FFFFFF;
  margin: 16px 0;
}
.tpl-toeic-1012 table th {
  background: #FFFFFF;
  color: #111111;
  font-weight: 700;
  border-top: 1.25px solid #111111;
  border-bottom: 1px solid #111111;
  border-left: none;
  border-right: none;
  padding: 6px 8px;
}
.tpl-toeic-1012 table td {
  background: #FFFFFF !important;
  color: #111111;
  border-top: none;
  border-bottom: 0.6px solid #E5E5E5;
  border-left: none;
  border-right: none;
  padding: 6px 8px;
  line-height: 1.55;
}
.tpl-toeic-1012 .quiz-item {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
  margin: 16px 0 18px;
  break-inside: avoid;
  page-break-inside: avoid;
  line-height: 1.65;
}
.tpl-toeic-1012 .quiz-question {
  color: #111111;
  font-weight: 700;
  margin-bottom: 6px;
}
.tpl-toeic-1012 .quiz-translation {
  color: #444444;
  font-size: 0.92em;
  margin: -2px 0 8px;
  line-height: 1.55;
}
.tpl-toeic-1012 .quiz-options {
  display: flex;
  flex-direction: column;
  gap: 5px;
  list-style: none;
  margin: 0;
  padding-left: 16px;
}
.tpl-toeic-1012 .quiz-options li {
  display: block;
  margin: 0;
  color: #111111;
}
.tpl-toeic-1012 .quiz-opt-note {
  color: #444444;
  font-size: 0.88em;
  padding-left: 22px;
  margin-top: 2px;
  line-height: 1.5;
}
.tpl-toeic-1012 .p6-header {
  background: transparent;
  border: none;
  padding: 0;
  margin: 0 0 16px;
  break-after: avoid;
  page-break-after: avoid;
}
.tpl-toeic-1012 .p6-header-top {
  border-bottom: none;
  padding-bottom: 0;
  margin-bottom: 6px;
}
.tpl-toeic-1012 .p6-title {
  color: #111111;
  font-weight: 800;
}
.tpl-toeic-1012 .p6-test-badge {
  background: transparent;
  color: #111111;
  border: none;
  font-weight: 700;
  padding: 0;
}
.tpl-toeic-1012 .p6-directions {
  color: #111111;
  line-height: 1.65;
}
.tpl-toeic-1012 .p6-passage-wrap {
  margin: 20px 0 16px;
}
.tpl-toeic-1012 .p6-leadin,
.tpl-toeic-1012 .p7-passage-heading {
  color: #111111;
  font-weight: 700;
  margin-bottom: 8px;
  break-after: avoid;
  page-break-after: avoid;
}
.tpl-toeic-1012 .p7-passage-heading {
  font-size: 11pt;
}
.tpl-toeic-1012 .p6-frame {
  background: #FFFFFF;
  border: 0.75px solid #D4D4D4;
  border-radius: 0;
  box-shadow: none;
}
.tpl-toeic-1012 .p6-web-bar {
  background: #FFFFFF;
  color: #444444;
  border-bottom: 0.75px solid #E5E5E5;
  padding: 6px 14px;
}
.tpl-toeic-1012 .p6-frame-body {
  padding: 14px 16px;
}
.tpl-toeic-1012 .p6-doc-title {
  color: #111111;
  font-weight: 700;
  margin-bottom: 10px;
}
.tpl-toeic-1012 .p6-email-headers {
  border-bottom: 0.75px solid #E5E5E5;
  padding-bottom: 8px;
  margin-bottom: 12px;
  color: #111111;
}
.tpl-toeic-1012 .p6-passage-body p {
  line-height: 1.65;
  margin-bottom: 10px;
}
.tpl-toeic-1012 .p6-questions,
.tpl-toeic-1012 .p6-questions-vertical {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 16px 0 20px;
}
.tpl-toeic-1012 .p6-q-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  break-inside: avoid;
  page-break-inside: avoid;
}
.tpl-toeic-1012 .p6-q-num {
  color: #111111;
  font-weight: 700;
}
.tpl-toeic-1012 .p6-q-opts {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-left: 16px;
}
.tpl-toeic-1012 .p6-opt-row {
  display: flex;
  gap: 6px;
  align-items: baseline;
  line-height: 1.6;
}
@media print {
  .book-sheet.tpl-toeic-1012 {
    background: #FFFFFF !important;
    color: #111111 !important;
  }
  .tpl-toeic-1012 .quiz-item,
  .tpl-toeic-1012 .p6-q-item,
  .tpl-toeic-1012 figure {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  .tpl-toeic-1012 h1,
  .tpl-toeic-1012 h2,
  .tpl-toeic-1012 h3,
  .tpl-toeic-1012 .chapter-start,
  .tpl-toeic-1012 .p6-leadin,
  .tpl-toeic-1012 .p7-passage-heading {
    break-after: avoid !important;
    page-break-after: avoid !important;
  }
}`;
      case 'vn-textbook': {
        const bw = config.printPurpose === 'bw-photocopy';
        const pCol = bw ? '#1F1F1F' : '#0B5ED7';
        const aCol = bw ? '#333333' : '#D9480F';
        const sBg = bw ? '#F6F6F6' : '#F0F7FF';
        const wBg = bw ? '#F4F4F4' : '#FFF7ED';
        const bCol = bw ? '#444444' : '#BFDBFE';
        return `
.book-sheet.tpl-vn-textbook { background: #FFFFFF; color: ${bw ? '#000000' : '#1E293B'}; }
.tpl-vn-textbook .chapter-start {
  border-top: 2.8px solid ${pCol};
  border-bottom: 1px solid ${bCol};
  padding: 9pt 0;
  margin-bottom: 14pt;
  text-align: left;
  break-after: avoid;
}
.tpl-vn-textbook .chapter-label { color: ${aCol}; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
.tpl-vn-textbook .chapter-title { color: ${pCol}; border-bottom: none; padding-bottom: 0; font-weight: 800; }
.tpl-vn-textbook .callout-box {
  background: ${sBg};
  border: 1px solid ${bCol};
  border-radius: 5px;
  padding: 0;
  overflow: hidden;
  break-inside: avoid;
}
.tpl-vn-textbook .callout-box .callout-title {
  background: ${pCol};
  color: #FFFFFF;
  padding: 4pt 10pt;
  margin: 0;
  font-weight: 700;
}
.tpl-vn-textbook .callout-box > div:not(.callout-title) { padding: 3pt 10pt; }
.tpl-vn-textbook .callout-box > div:last-child { padding-bottom: 7pt; }
.tpl-vn-textbook .callout-box.callout-warning {
  background: ${wBg};
  border: 1px dashed ${aCol};
}
.tpl-vn-textbook .callout-box.callout-warning .callout-title {
  background: ${aCol};
}
.tpl-vn-textbook .example-block {
  background: #FFFFFF;
  border: 1px solid ${bw ? '#555555' : '#CBD5E1'};
  border-radius: 4px;
  padding: 7pt 10pt;
  break-inside: avoid;
}
.tpl-vn-textbook .example-title {
  color: ${pCol};
  font-weight: 700;
  border-bottom: 0.75px solid ${bw ? '#777777' : '#CBD5E1'};
  padding-bottom: 3pt;
  margin-bottom: 5pt;
}
.tpl-vn-textbook table th { background: ${pCol}; color: #FFFFFF; border: 0.6pt solid ${pCol}; }
.tpl-vn-textbook table td { border: 0.6pt solid ${bw ? '#777777' : '#CBD5E1'}; }
.tpl-vn-textbook table tbody tr:nth-child(even) td { background: ${bw ? '#F7F7F7' : '#F8FAFC'}; }
.tpl-vn-textbook .quiz-item { break-inside: avoid; margin: 10pt 0; }
.tpl-vn-textbook .quiz-question { font-weight: 700; color: ${bw ? '#000000' : '#1E293B'}; }
.tpl-vn-textbook .quiz-options li strong { color: ${pCol}; }`;
      }
      case 'vn-university': {
        const bw = config.printPurpose === 'bw-photocopy';
        const pCol = bw ? '#111111' : '#8C1D18';
        const aCol = bw ? '#222222' : '#1B4965';
        const sBg = bw ? '#F7F7F7' : '#FAF8F5';
        const bCol = bw ? '#444444' : '#D6CEC2';
        return `
.book-sheet.tpl-vn-university { background: #FFFFFF; color: ${bw ? '#000000' : '#1C1917'}; }
.tpl-vn-university .chapter-start {
  border-top: 0.9px solid ${pCol};
  border-bottom: 2.8px double ${pCol};
  padding: 10pt 0;
  margin-bottom: 16pt;
  text-align: center;
  break-after: avoid;
}
.tpl-vn-university .chapter-label { color: ${pCol}; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
.tpl-vn-university .chapter-title { color: ${bw ? '#000000' : '#1C1917'}; border-bottom: none; padding-bottom: 0; font-weight: 900; }
.tpl-vn-university .callout-box {
  background: ${sBg};
  border: 0.9px solid ${bCol};
  border-top: 2.2px solid ${pCol};
  border-radius: 0;
  padding: 8pt 11pt;
  break-inside: avoid;
}
.tpl-vn-university .callout-box.callout-warning {
  background: ${bw ? '#F4F4F4' : '#FEF2F2'};
  border-style: dashed;
  border-color: ${pCol};
}
.tpl-vn-university .callout-title { color: ${pCol}; font-weight: 700; margin-bottom: 4pt; }
.tpl-vn-university .example-block {
  background: #FFFFFF;
  border: none;
  border-top: 0.85px solid ${bCol};
  border-bottom: 0.85px solid ${bCol};
  border-radius: 0;
  padding: 7pt 0 7pt 8pt;
  break-inside: avoid;
}
.tpl-vn-university .example-title { color: ${aCol}; font-weight: 700; font-style: italic; margin-bottom: 4pt; }
.tpl-vn-university table { border-collapse: collapse; }
.tpl-vn-university table th {
  background: transparent;
  color: ${pCol};
  border-top: 1.5pt solid ${pCol};
  border-bottom: 0.8pt solid ${pCol};
  border-left: none;
  border-right: none;
}
.tpl-vn-university table td {
  background: transparent;
  border-left: none;
  border-right: none;
  border-bottom: 0.5pt solid ${bCol};
}
.tpl-vn-university table tbody tr:last-child td { border-bottom: 1.5pt solid ${pCol}; }
.tpl-vn-university .quiz-item { break-inside: avoid; margin: 11pt 0; }
.tpl-vn-university .quiz-options li strong { color: ${pCol}; }`;
      }
      case 'vn-exam': {
        const bw = config.printPurpose === 'bw-photocopy';
        const pCol = bw ? '#1A1A1A' : '#0F5132';
        const aCol = bw ? '#333333' : '#B91C1C';
        const sBg = bw ? '#F5F5F5' : '#F2FAF6';
        const wBg = bw ? '#F4F4F4' : '#FEF2F2';
        const bCol = bw ? '#444444' : '#99D5B8';
        return `
.book-sheet.tpl-vn-exam { background: #FFFFFF; color: ${bw ? '#000000' : '#111827'}; }
.tpl-vn-exam .chapter-start {
  background: ${pCol};
  border-bottom: 2.5px solid ${aCol};
  border-radius: 3px;
  padding: 9pt 12pt;
  margin-bottom: 14pt;
  text-align: left;
  break-after: avoid;
}
.tpl-vn-exam .chapter-label { color: ${bw ? '#E5E5E5' : '#D1FAE5'}; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; }
.tpl-vn-exam .chapter-title { color: #FFFFFF; border-bottom: none; padding-bottom: 0; font-weight: 800; }
.tpl-vn-exam .callout-box {
  background: ${sBg};
  border: 1.2px solid ${pCol};
  border-radius: 3.5px;
  padding: 7pt 10pt;
  break-inside: avoid;
}
.tpl-vn-exam .callout-title { color: ${pCol}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4pt; }
.tpl-vn-exam .callout-box.callout-warning {
  background: ${wBg};
  border: 1.2px dashed ${aCol};
}
.tpl-vn-exam .callout-box.callout-warning .callout-title { color: ${aCol}; }
.tpl-vn-exam .example-block {
  background: #FFFFFF;
  border: 1px solid ${bCol};
  border-radius: 3.5px;
  padding: 0;
  overflow: hidden;
  break-inside: avoid;
}
.tpl-vn-exam .example-title {
  background: ${sBg};
  color: ${pCol};
  font-weight: 700;
  padding: 4pt 9pt;
  border-bottom: 0.75px solid ${bCol};
}
.tpl-vn-exam .example-block > div:not(.example-title) { padding: 3pt 9pt; }
.tpl-vn-exam .example-block > div:last-child { padding-bottom: 6pt; }
.tpl-vn-exam table th { background: ${pCol}; color: #FFFFFF; border: 0.6pt solid ${pCol}; }
.tpl-vn-exam table td { border: 0.6pt solid ${bw ? '#777777' : '#CBD5E1'}; }
.tpl-vn-exam .quiz-item { break-inside: avoid; margin: 10pt 0; }
.tpl-vn-exam .quiz-options li strong { color: ${pCol}; }`;
      }
      case 'th-classroom':
        return `
.book-sheet.tpl-th-classroom { background: #ffffff; }
.tpl-th-classroom .chapter-start {
  background: #1E463A;
  border: 4px solid #B45309;
  border-radius: 8px;
  padding: 11pt 15pt;
  text-align: left;
}
.tpl-th-classroom .chapter-label { color: #FDE047; }
.tpl-th-classroom .chapter-title {
  color: #ffffff;
  border-bottom: 1.5px dashed rgba(253, 224, 71, 0.65);
}
.tpl-th-classroom .callout-box {
  background: #FEF9C3;
  border: 1.2px solid #D97706;
  border-radius: 6px;
}
.tpl-th-classroom .callout-box.callout-warning { background: #FEE2E2; border-color: #DC2626; }
.tpl-th-classroom .formula-block {
  background: #1E463A;
  color: #FDE047;
  border: 2px solid #B45309;
  border-radius: 8px;
}
.tpl-th-classroom .formula-expr { color: #FDE047; }
.tpl-th-classroom table th {
  background: #1E463A;
  color: #FDE047;
  border-color: #B45309;
}
.tpl-th-classroom table td { border: 0.6pt solid #CBD5E1; }`;
      case 'finland':
        return `
.book-sheet.tpl-finland { background: #FAFBFD; }
.tpl-finland .chapter-start {
  background: #F0F7F8;
  border: 1px solid #C5E0E5;
  border-radius: 10px;
  padding: 12pt 14pt;
  margin-bottom: 16pt;
  text-align: left;
}
.tpl-finland .chapter-label { color: #2A6F7B; font-weight: 700; }
.tpl-finland .chapter-title { color: #1F2A37; border-bottom: none; padding-bottom: 0; }
.tpl-finland .callout-box {
  background: #F0F7F8;
  border: 1px solid #C5E0E5;
  border-radius: 10px;
  padding: 10pt 13pt;
}
.tpl-finland .callout-box.callout-warning { background: #FFF7ED; border-color: #FDBA74; }
.tpl-finland .example-block {
  background: #FFFFFF;
  border: 1px solid #C5E0E5;
  border-radius: 8px;
}
.tpl-finland table th {
  background: #E6F2F4;
  color: #1F5660;
  border-top: none;
  border-bottom: 1px solid #99C4CC;
}
.tpl-finland table td { border-left: none; border-right: none; border-bottom: 0.6pt solid #DCEBED; }`;
      case 'denmark':
        return `
.book-sheet.tpl-denmark { background: #F9F8F4; }
.tpl-denmark .chapter-start {
  text-align: left;
  border-top: none;
  border-bottom: 0.75pt solid #D6D1C4;
  padding: 8pt 0 12pt;
  margin-bottom: 16pt;
}
.tpl-denmark .chapter-label { color: #A4644B; letter-spacing: 0.14em; }
.tpl-denmark .chapter-title { color: #3E5641; border-bottom: none; padding-bottom: 0; }
.tpl-denmark .callout-box {
  background: #F3F1EA;
  border: none;
  border-top: 1px solid #3E5641;
  border-bottom: 1px solid #3E5641;
  padding: 10pt 12pt;
}
.tpl-denmark .callout-box.callout-warning { background: #F8EFEA; border-color: #A4644B; }
.tpl-denmark .example-block {
  background: #F3F1EA;
  border: none;
  border-top: 0.75pt solid #3E5641;
}
.tpl-denmark table th {
  background: transparent;
  color: #3E5641;
  border-top: 1.5pt solid #3E5641;
  border-bottom: 0.75pt solid #3E5641;
}
.tpl-denmark table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #D6D1C4; }`;
      case 'belgium':
        return `
.book-sheet.tpl-belgium { background: #FBF9F5; }
.tpl-belgium .chapter-start {
  background: #FFFFFF;
  border: 1.25pt solid #18181B;
  border-radius: 4px;
  padding: 12pt 14pt;
  margin-bottom: 16pt;
  text-align: left;
}
.tpl-belgium .chapter-label {
  display: inline-block;
  background: #E09F3E;
  color: #18181B;
  border: 1.25pt solid #18181B;
  padding: 1pt 7pt;
  margin-bottom: 6pt;
}
.tpl-belgium .chapter-title { color: #18181B; border-bottom: none; padding-bottom: 0; }
.tpl-belgium .callout-box {
  background: #EEF4F9;
  border: 1.25pt solid #18181B;
  border-radius: 4px;
  padding: 0;
}
.tpl-belgium .callout-title {
  background: #2B5B84;
  color: #FFFFFF;
  padding: 4pt 10pt;
  border-bottom: 1.25pt solid #18181B;
  border-top-left-radius: 2.5px;
  border-top-right-radius: 2.5px;
  margin-bottom: 0;
}
.tpl-belgium .callout-box > div:not(.callout-title) { padding: 5pt 10pt; }
.tpl-belgium .callout-box.callout-warning { background: #FDF3DC; }
.tpl-belgium .callout-box.callout-warning .callout-title { background: #E09F3E; color: #18181B; }
.tpl-belgium .example-block {
  background: #FFFFFF;
  border: 1.25pt solid #18181B;
  border-radius: 4px;
}
.tpl-belgium table {
  border: 1.25pt solid #18181B;
  border-radius: 4px;
  border-collapse: separate;
  border-spacing: 0;
  background: #FFFFFF;
}
.tpl-belgium table th {
  background: #E09F3E;
  color: #18181B;
  border-top: none;
  border-bottom: 1.25pt solid #18181B;
  border-right: 0.9pt solid #18181B;
  text-transform: uppercase;
}
.tpl-belgium table th:last-child { border-right: none; }
.tpl-belgium table thead th:first-child { border-top-left-radius: 2.5px; }
.tpl-belgium table thead th:last-child { border-top-right-radius: 2.5px; }
.tpl-belgium table td {
  border-bottom: 0.85pt solid #18181B;
  border-right: 0.85pt solid #18181B;
}
.tpl-belgium table td:last-child { border-right: none; }
.tpl-belgium table tbody tr:nth-child(even) td { background: #FBF9F5; }
.tpl-belgium table tbody tr:last-child td { border-bottom: none; }
.tpl-belgium table tbody tr:last-child td:first-child { border-bottom-left-radius: 2.5px; }
.tpl-belgium table tbody tr:last-child td:last-child { border-bottom-right-radius: 2.5px; }`;
      case 'brazil':
        return `
.book-sheet.tpl-brazil { background: #FFFFFF; }
.tpl-brazil .chapter-start {
  background: #0E5A46;
  color: #FFFFFF;
  border-radius: 0 0 28px 0;
  padding: 14pt 18pt;
  margin-bottom: 16pt;
  text-align: left;
  border: none;
}
.tpl-brazil .chapter-label { color: #FBBF24; letter-spacing: 0.12em; }
.tpl-brazil .chapter-title { color: #FFFFFF; border-bottom: none; padding-bottom: 0; }
.tpl-brazil .callout-box {
  background: #ECFDF5;
  border: none;
  border-top: 1px solid #A7F3D0;
  border-bottom: 1px solid #A7F3D0;
  padding: 10pt 14pt;
}
.tpl-brazil .callout-box.callout-warning { background: #FFFBEB; border-color: #FDE68A; }
.tpl-brazil .example-block {
  background: #ECFDF5;
  border: none;
  border-top: 1px solid #0E5A46;
  padding: 10pt 14pt;
}
.tpl-brazil table th {
  background: #0E5A46;
  color: #FFFFFF;
  border-top: none;
  border-bottom: 2px solid #D97706;
}
.tpl-brazil table tbody tr:nth-child(even) { background: #F0FDF9; }
.tpl-brazil table td { border-left: none; border-right: none; border-bottom: 0.6pt solid #A7F3D0; }`;
      case 'uk':
        return `
.book-sheet.tpl-uk { background: #FDFCF9; }
.tpl-uk .chapter-start {
  text-align: center;
  border-top: 2pt solid #002147;
  border-bottom: 0.75pt solid #002147;
  padding: 12pt 10pt;
  margin-bottom: 16pt;
}
.tpl-uk .chapter-label { color: #8C2D19; letter-spacing: 0.16em; }
.tpl-uk .chapter-title { color: #002147; border-bottom: none; padding-bottom: 0; }
.tpl-uk .callout-box {
  background: #F4F1EA;
  border: none;
  border-top: 1.5pt solid #002147;
  border-bottom: 0.75pt solid #002147;
  padding: 10pt 14pt;
}
.tpl-uk .callout-box.callout-warning { background: #FAF0EC; border-color: #8C2D19; }
.tpl-uk .example-block { background: transparent; border: none; border-top: 0.6pt solid #C8C2B4; border-bottom: 0.6pt solid #C8C2B4; }
.tpl-uk table th { background: transparent; color: #002147; border-top: 1.5pt solid #002147; border-bottom: 0.75pt solid #002147; }
.tpl-uk table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #D8D2C5; }`;
      case 'france':
        return `
.book-sheet.tpl-france { background: #FAF6EE; }
.tpl-france .chapter-start {
  text-align: center;
  border: 1pt solid #1E1B18;
  outline: 0.75pt solid #B91C1C;
  outline-offset: -4px;
  padding: 14pt 14pt;
  margin-bottom: 18pt;
}
.tpl-france .chapter-label { color: #B91C1C; letter-spacing: 0.18em; }
.tpl-france .chapter-title { color: #1E1B18; border-bottom: none; padding-bottom: 0; }
.tpl-france .callout-box {
  background: #F5EFE4;
  border: 0.75pt solid #1E1B18;
  border-top: 1.5pt solid #B91C1C;
  padding: 11pt 14pt;
}
.tpl-france .example-block { background: transparent; border: none; font-style: italic; padding: 8pt 14pt; }
.tpl-france table th { background: transparent; color: #B91C1C; border-top: 1pt solid #1E1B18; border-bottom: 0.75pt solid #1E1B18; }
.tpl-france table td { border-left: none; border-right: none; border-bottom: 0.45pt solid #E5DCCB; }`;
      case 'germany':
        return `
.book-sheet.tpl-germany { background: #FFFFFF; }
.tpl-germany .chapter-start {
  text-align: left;
  border-top: 4px solid #111111;
  border-bottom: 1.5px solid #111111;
  padding: 10pt 0 12pt;
  margin-bottom: 16pt;
}
.tpl-germany .chapter-label { color: #D92B2B; font-weight: 800; letter-spacing: 0.12em; }
.tpl-germany .chapter-title { color: #111111; border-bottom: none; text-transform: uppercase; padding-bottom: 0; }
.tpl-germany .callout-box { background: #F5F5F4; border: 1.5px solid #111111; border-radius: 0; padding: 0; }
.tpl-germany .callout-title { background: #111111; color: #FACC15; padding: 4pt 10pt; margin-bottom: 0; text-transform: uppercase; }
.tpl-germany .callout-box > div:not(.callout-title) { padding: 5pt 10pt; }
.tpl-germany .callout-box.callout-warning { background: #FEF9C3; }
.tpl-germany .callout-box.callout-warning .callout-title { background: #D92B2B; color: #FFFFFF; }
.tpl-germany .example-block { background: #F5F5F4; border: 1.5px solid #111111; border-radius: 0; }
.tpl-germany table th { background: #111111; color: #FFFFFF; border: 1px solid #111111; border-bottom: 2.5px solid #D92B2B; text-transform: uppercase; }
.tpl-germany table td { border: 0.8pt solid #111111; }`;
      case 'switzerland':
        return `
.book-sheet.tpl-switzerland { background: #FFFFFF; }
.tpl-switzerland .chapter-start {
  text-align: left;
  border-top: 2px solid #09090B;
  border-bottom: 0.75pt solid #D4D4D8;
  padding: 10pt 0 12pt;
  margin-bottom: 16pt;
}
.tpl-switzerland .chapter-label { color: #E11D2E; font-weight: 800; letter-spacing: 0.12em; }
.tpl-switzerland .chapter-title { color: #09090B; border-bottom: none; padding-bottom: 0; }
.tpl-switzerland .callout-box { background: #F4F4F5; border: none; border-top: 2px solid #E11D2E; border-radius: 0; padding: 10pt 12pt; }
.tpl-switzerland .callout-box.callout-warning { background: #FEF2F2; }
.tpl-switzerland .example-block { background: #FFFFFF; border: none; border-top: 1px solid #09090B; border-radius: 0; }
.tpl-switzerland table th { background: transparent; color: #09090B; border-top: none; border-bottom: 1.5px solid #09090B; text-transform: uppercase; }
.tpl-switzerland table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #D4D4D8; }`;
      case 'singapore':
        return `
.book-sheet.tpl-singapore { background: #FFFFFF; }
.tpl-singapore .chapter-start {
  text-align: left;
  background: #F0FDFA;
  border: 1px solid #99F6E4;
  border-top: 4px solid #0F766E;
  border-radius: 6px;
  padding: 11pt 14pt;
  margin-bottom: 16pt;
}
.tpl-singapore .chapter-label { display: inline-block; background: #0F766E; color: #FFFFFF; padding: 2pt 7pt; border-radius: 4px; margin-bottom: 5pt; }
.tpl-singapore .chapter-title { color: #0F172A; border-bottom: none; padding-bottom: 0; }
.tpl-singapore .callout-box { background: #F0FDFA; border: 1px solid #0F766E; border-radius: 6px; padding: 0; overflow: hidden; }
.tpl-singapore .callout-title { background: #CCFBF1; color: #0F766E; padding: 4pt 10pt; margin-bottom: 0; border-bottom: 1px solid #99F6E4; text-transform: uppercase; }
.tpl-singapore .callout-box > div:not(.callout-title) { padding: 5pt 10pt; }
.tpl-singapore .callout-box.callout-warning { background: #FFF7ED; border-color: #EA580C; }
.tpl-singapore .callout-box.callout-warning .callout-title { background: #FFEDD5; color: #C2410C; border-bottom-color: #FDBA74; }
.tpl-singapore .example-block { background: #FFFFFF; border: 1px solid #0369A1; border-radius: 6px; padding: 10pt 12pt; }
.tpl-singapore table th { background: #0F766E; color: #FFFFFF; border-color: #0F766E; }
.tpl-singapore table td { border: 0.6pt solid #CBD5E1; }
.tpl-singapore table tbody tr:nth-child(even) { background: #F0FDFA; }`;
      case 'sweden':
        return `
.book-sheet.tpl-sweden { background: #FBF9F5; }
.tpl-sweden .chapter-start {
  text-align: left;
  background: #F2EFE9;
  border: 1px solid #DDD6CA;
  border-radius: 12px;
  padding: 13pt 16pt;
  margin-bottom: 16pt;
}
.tpl-sweden .chapter-label { color: #C07A5B; letter-spacing: 0.12em; }
.tpl-sweden .chapter-title { color: #4A665A; border-bottom: none; padding-bottom: 0; }
.tpl-sweden .callout-box { background: #F2EFE9; border: 1px solid #DDD6CA; border-radius: 10px; padding: 11pt 14pt; }
.tpl-sweden .callout-box.callout-warning { background: #F7EDE8; border-color: #DFC3B5; }
.tpl-sweden .example-block { background: #FFFFFF; border: 1px solid #DDD6CA; border-radius: 10px; }
.tpl-sweden table th { background: #F2EFE9; color: #4A665A; border-top: none; border-bottom: 1pt solid #DDD6CA; }
.tpl-sweden table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #E5DFD5; }`;
      case 'italy':
        return `
.book-sheet.tpl-italy { background: #FAF8F5; }
.tpl-italy .chapter-start {
  text-align: left;
  border-top: 1pt solid #1C1917;
  border-bottom: 0.75pt solid #D6CEC2;
  padding: 11pt 0 13pt;
  margin-bottom: 16pt;
}
.tpl-italy .chapter-label { color: #B45338; letter-spacing: 0.16em; }
.tpl-italy .chapter-title { color: #1C1917; border-bottom: none; padding-bottom: 0; }
.tpl-italy .callout-box { background: #F2EDE6; border: none; border-top: 1pt solid #B45338; border-radius: 0; padding: 10pt 12pt; }
.tpl-italy .callout-box.callout-warning { background: #F9EBE6; }
.tpl-italy .example-block { background: #FFFFFF; border: 0.75pt solid #D6CEC2; border-radius: 0; }
.tpl-italy table th { background: transparent; color: #B45338; border-top: 1.25pt solid #1C1917; border-bottom: 0.75pt solid #1C1917; text-transform: uppercase; }
.tpl-italy table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #D6CEC2; }`;
      case 'spain':
        return `
.book-sheet.tpl-spain { background: #FFFDFA; }
.tpl-spain .chapter-start {
  text-align: left;
  background: #1E4E8C;
  color: #FFFFFF;
  border-bottom: 3px solid #C85A32;
  padding: 13pt 16pt;
  margin-bottom: 16pt;
}
.tpl-spain .chapter-label { color: #FDE68A; letter-spacing: 0.14em; }
.tpl-spain .chapter-title { color: #FFFFFF; border-bottom: none; padding-bottom: 0; }
.tpl-spain .callout-box { background: #EEF4FB; border: 1px solid #CBD8E8; border-radius: 4px; padding: 10pt 14pt; }
.tpl-spain .callout-box.callout-warning { background: #FDF1EC; border-color: #F0C2B0; }
.tpl-spain .example-block { background: #FFFFFF; border: 1px solid #E5D4B3; border-radius: 4px; }
.tpl-spain table th { background: #1E4E8C; color: #FFFFFF; border-top: none; border-bottom: 2px solid #D99B26; }
.tpl-spain table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #CBD8E8; }
.tpl-spain table tbody tr:nth-child(even) { background: #F5F8FC; }`;
      case 'australia':
        return `
.book-sheet.tpl-australia { background: #FFFFFF; }
.tpl-australia .chapter-start {
  text-align: left;
  background: linear-gradient(90deg, #EFF8F8, #F9F5EE);
  border-bottom: 3px solid #0B6E75;
  border-radius: 8px 8px 0 0;
  padding: 13pt 16pt;
  margin-bottom: 16pt;
}
.tpl-australia .chapter-label { color: #E07A5F; font-weight: 700; letter-spacing: 0.12em; }
.tpl-australia .chapter-title { color: #0B6E75; border-bottom: none; padding-bottom: 0; }
.tpl-australia .callout-box { background: #EFF8F8; border: 1px solid #BFE0E2; border-radius: 10px; padding: 10pt 14pt; }
.tpl-australia .callout-box.callout-warning { background: #FDF3F0; border-color: #F3C4B8; }
.tpl-australia .example-block { background: #F9F5EE; border: 1px solid #E8DFD1; border-radius: 8px; }
.tpl-australia table th { background: #0B6E75; color: #FFFFFF; border-top: none; }
.tpl-australia table td { border-left: none; border-right: none; border-bottom: 0.5pt solid #D4EAEA; }
.tpl-australia table tbody tr:nth-child(even) { background: #F4FAFA; }`;
      case 'netherlands':
        return `
.book-sheet.tpl-netherlands { background: #FFFFFF; }
.tpl-netherlands .chapter-start {
  text-align: left;
  border: 1px solid #18181B;
  padding: 11pt 14pt;
  margin-bottom: 16pt;
}
.tpl-netherlands .chapter-label { display: inline-block; background: #EA580C; color: #FFFFFF; padding: 2pt 7pt; font-family: 'JetBrains Mono', monospace; margin-bottom: 5pt; }
.tpl-netherlands .chapter-title { color: #18181B; border-bottom: none; padding-bottom: 0; }
.tpl-netherlands .callout-box { background: #F4F4F5; border: 1px solid #18181B; border-radius: 0; padding: 10pt 12pt; }
.tpl-netherlands .callout-box.callout-warning { background: #FFF7ED; border-color: #EA580C; }
.tpl-netherlands .example-block { background: #FFFFFF; border: 1px dashed #71717A; border-radius: 0; }
.tpl-netherlands table th { background: #F4F4F5; color: #18181B; border: 0.6pt solid #D4D4D8; border-bottom: 1.5px solid #EA580C; text-transform: uppercase; }
.tpl-netherlands table td { border: 0.5pt solid #D4D4D8; }`;
      case 'taiwan':
        return `
.book-sheet.tpl-taiwan { background: #FBF9F4; }
.tpl-taiwan .chapter-start {
  text-align: left;
  border-top: none;
  border-bottom: 0.75pt solid #DCD4C6;
  padding: 8pt 0 12pt;
  margin-bottom: 18pt;
}
.tpl-taiwan .chapter-label { color: #9B5B44; letter-spacing: 0.14em; }
.tpl-taiwan .chapter-title { color: #2F4858; border-bottom: none; padding-bottom: 0; }
.tpl-taiwan .callout-box { background: #F4F0E8; border: 0.75pt solid #DCD4C6; border-radius: 2px; padding: 11pt 14pt; }
.tpl-taiwan .callout-box.callout-warning { background: #F8EEEA; border-color: #DFC3B8; }
.tpl-taiwan .example-block { background: #FFFFFF; border: 0.75pt solid #DCD4C6; }
.tpl-taiwan table th { background: transparent; color: #2F4858; border-top: 1pt solid #2F4858; border-bottom: 0.75pt solid #2F4858; }
.tpl-taiwan table td { border-left: none; border-right: none; border-bottom: 0.45pt solid #E8E1D5; }`;
      case 'india':
        return `
.book-sheet.tpl-india { background: #FFFFFF; }
.tpl-india .chapter-start {
  text-align: left;
  background: #EEF2FF;
  border: 1px solid #C7D2FE;
  border-top: 3.5px solid #1E3A8A;
  padding: 12pt 15pt;
  margin-bottom: 16pt;
}
.tpl-india .chapter-label { color: #D97706; font-weight: 800; letter-spacing: 0.12em; }
.tpl-india .chapter-title { color: #1E3A8A; border-bottom: none; padding-bottom: 0; }
.tpl-india .callout-box { background: #EEF2FF; border: 1px solid #C7D2FE; padding: 0; overflow: hidden; }
.tpl-india .callout-title { background: #1E3A8A; color: #FFFFFF; padding: 4pt 10pt; margin-bottom: 0; text-transform: uppercase; }
.tpl-india .callout-box > div:not(.callout-title) { padding: 5pt 10pt; }
.tpl-india .callout-box.callout-warning { background: #FFFBEB; border-color: #FCD34D; }
.tpl-india .callout-box.callout-warning .callout-title { background: #D97706; color: #FFFFFF; }
.tpl-india .example-block { background: #FFFFFF; border: 1px solid #99F6E4; padding: 10pt 12pt; }
.tpl-india table th { background: #1E3A8A; color: #FFFFFF; border: 0.6pt solid #1E3A8A; border-bottom: 2px solid #D97706; }
.tpl-india table td { border: 0.5pt solid #CBD5E1; }
.tpl-india table tbody tr:nth-child(even) { background: #F8FAFC; }`;
      default:
        return '';
    }
  };

  const css = `/* === QUY CHUẨN ĐỊNH DẠNG GIÁO TRÌNH HỌC THUẬT (${config.publicationType} · ${config.paperSize}) === */
@page {
  size: ${pageSizeKeyword};
  margin: ${topMm}mm ${rightMm}mm ${bottomMm}mm ${leftMm}mm;
}

${
  isDuplex
    ? `@page :left {
  margin: ${topMm}mm ${innerMm}mm ${bottomMm}mm ${outerMm}mm;
}

@page :right {
  margin: ${topMm}mm ${outerMm}mm ${bottomMm}mm ${innerMm}mm;
}`
    : ''
}

@page :first {
  @top-left { content: none; }
  @top-center { content: none; }
  @top-right { content: none; }
}

* {
  box-sizing: border-box;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

body {
  ${
    config.pageNumberStart && config.pageNumberStart !== 1
      ? `counter-reset: page ${Math.max(0, Math.round(config.pageNumberStart) - 1)};\n  `
      : ''
  }font-family: ${pairing.bodyCss};
  font-size: ${typo.bodyPt}pt;
  line-height: ${config.lineHeight};
  color: ${textCol};
  background: #f1f5f9;
  margin: 0;
  padding: 0;
  text-rendering: optimizeLegibility;
  ${tabularNums ? 'font-variant-numeric: tabular-nums;' : ''}
  ${colors.isBwPhotocopy ? 'filter: grayscale(100%);' : ''}
}

.ipa-span {
  font-family: ${IPA_FONT_CSS};
  letter-spacing: 0.01em;
}

.inline-code {
  font-size: 0.92em;
  background: ${boxBgCol};
  padding: 0 2pt;
  border-radius: 2pt;
}

.print-toolbar {
  position: sticky;
  top: 0;
  z-index: 50;
  background: #ffffff;
  border-bottom: 1px solid #cbd5e1;
  padding: 10px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-family: ${pairing.labelSansCss};
}

.print-toolbar-meta {
  font-size: 13px;
  color: #475569;
}

.print-btn {
  background: ${primaryCol};
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.print-btn:hover {
  background: ${secondaryCol};
}

.book-sheet {
  position: relative;
  max-width: ${dim.widthMm}mm;
  margin: 24px auto;
  background: #ffffff;
  padding: ${topMm}mm ${rightMm}mm ${bottomMm}mm ${leftMm}mm;
  box-shadow: 0 4px 24px rgba(17, 24, 39, 0.08);
  z-index: 1;
}

.watermark-fixed {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.watermark-fixed-inner {
  transform: rotate(${config.watermarkRotationDeg ?? -26}deg);
  opacity: ${config.watermarkOpacity ?? 0.08};
  display: flex;
  align-items: center;
  justify-content: center;
  width: ${config.watermarkScalePct ?? 58}%;
}

.watermark-fixed-inner img {
  width: 100%;
  height: auto;
  object-fit: contain;
}

.watermark-fixed-text {
  font-family: ${pairing.labelSansCss};
  font-size: ${Math.max(22, Math.round((config.watermarkScalePct ?? 58) * 0.85))}pt;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${primaryCol};
  white-space: nowrap;
}

/* Trang bìa riêng */
.book-cover {
  position: relative;
  z-index: 2;
  background: ${config.watermarkOnCover ? 'transparent' : '#ffffff'};
  page-break-after: always;
  break-after: page;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: ${dim.heightMm - topMm - bottomMm}mm;
  padding-top: 24mm;
  padding-bottom: 12mm;
}

.book-cover-logo {
  height: ${logoCoverHeightMm}mm;
  width: auto;
  object-fit: contain;
  margin-bottom: 6mm;
  display: block;
}

.book-cover-series {
  font-family: ${pairing.labelSansCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${secondaryCol};
}

.book-cover-title {
  font-family: ${pairing.headingCss};
  font-size: ${typo.coverTitlePt}pt;
  line-height: 1.2;
  font-weight: 700;
  color: ${chapTitleCol};
  margin: 14pt 0 10pt;
}

.book-cover-subtitle {
  font-family: ${pairing.bodyCss};
  font-size: 12.5pt;
  color: ${colors.subTextCol};
  margin: 0;
}

.book-cover-meta-wrap {
  border-top: 1.2pt solid ${primaryCol};
  padding-top: 12pt;
  font-size: 10.5pt;
  color: ${textCol};
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14pt;
}

.book-cover-meta {
  flex: 1;
  min-width: 0;
}

.book-cover-social {
  margin-top: 8pt;
  padding-top: 6pt;
  border-top: 0.5pt dashed ${borderCol};
  font-family: ${pairing.labelSansCss};
  font-size: 8.5pt;
  line-height: 1.45;
  color: ${colors.subTextCol};
}

.book-cover-social-label {
  font-weight: 700;
  color: ${primaryCol};
  margin-right: 4pt;
}

.book-cover-qr-card {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 4.5pt;
  background: #ffffff;
  border: 0.7pt solid ${borderCol};
  border-radius: 6pt;
}

.book-cover-qr-img {
  width: ${config.coverQrWidthMm ?? 44}mm;
  height: auto;
  max-height: ${Math.round((config.coverQrWidthMm ?? 44) * 1.35)}mm;
  object-fit: contain;
  border-radius: 4pt;
  display: block;
}

.book-cover-qr-cap {
  font-family: ${pairing.labelSansCss};
  font-size: 8.4pt;
  font-weight: 700;
  color: ${primaryCol};
  margin-top: 3pt;
  text-align: center;
}

/* Running Header cho mọi trang nội dung */
.running-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 4pt;
  margin-bottom: 14pt;
  border-bottom: 0.6pt solid #cbd5e1;
}

.rh-left {
  display: flex;
  flex-direction: column;
}

.rh-series {
  font-family: ${pairing.labelSansCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${primaryCol};
}

.rh-subline {
  font-family: ${pairing.bodyCss};
  font-size: ${typo.metaPt}pt;
  font-style: italic;
  color: ${colors.subTextCol};
}

.rh-brand {
  display: flex;
  align-items: center;
  gap: 6pt;
  font-family: ${pairing.labelSansCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: ${primaryCol};
}

.rh-logo {
  height: ${logoHeaderHeightMm}mm;
  width: auto;
  object-fit: contain;
}

@media print {
  body {
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    ${colors.isBwPhotocopy ? 'filter: grayscale(100%);' : ''}
  }

  .print-toolbar,
  .print-btn {
    display: none !important;
  }

  .book-sheet {
    max-width: none;
    margin: 0;
    padding: 0;
    box-shadow: none;
    background: #ffffff !important;
    ${colors.isBwPhotocopy ? 'background-image: none !important;' : ''}
  }

  ${
    colors.isBwPhotocopy
      ? `.book-sheet img, .book-sheet svg { filter: grayscale(100%) contrast(1.12); }`
      : ''
  }
}

/* Khối mở đầu chuyên đề */
.opening-header {
  text-align: center;
  border-top: 1.2pt solid ${primaryCol};
  border-bottom: 1.2pt solid ${primaryCol};
  padding: 14pt 10pt;
  margin-bottom: 16pt;
  break-inside: avoid;
  page-break-inside: avoid;
}

.opening-title {
  font-family: ${pairing.headingCss};
  font-size: ${typo.coverTitlePt}pt;
  line-height: 1.2;
  font-weight: 700;
  color: ${chapTitleCol};
  margin: 0 0 6pt;
}

.opening-lecturer {
  font-family: ${pairing.bodyCss};
  font-size: 11pt;
  font-style: italic;
  color: ${primaryCol};
  margin: 0 0 3pt;
}

.opening-date {
  font-family: ${pairing.bodyCss};
  font-size: ${typo.metaPt}pt;
  color: ${colors.subTextCol};
  margin: 0;
}

/* Hộp Tóm tắt */
.summary-box {
  width: 88%;
  margin: 0 auto 16pt;
  background-color: ${boxBgCol};
  border: 0.75pt solid ${borderCol};
  border-left: 3pt solid ${primaryCol};
  border-radius: 0;
  padding: 10pt 14pt;
  ${isManualBreakOnly ? '' : 'break-inside: avoid;\n  page-break-inside: avoid;'}
}

.summary-title {
  font-family: ${pairing.headingCss};
  font-size: ${typo.boxPt}pt;
  font-weight: 700;
  text-align: center;
  color: ${primaryCol};
  margin: 0 0 6pt;
}

.summary-body {
  font-family: ${pairing.bodyCss};
  font-size: ${typo.boxPt}pt;
  line-height: 1.35;
  color: ${textCol};
  text-align: justify;
}

/* Tiêu đề từng chương (.chapter-start) */
.chapter-start {
  ${
    isManualBreakOnly
      ? ''
      : `break-before: ${isDuplex && config.startChapterOnRecto ? 'right' : 'page'};\n  page-break-before: always;`
  }
  padding-top: 8mm;
  margin-bottom: 10pt;
  text-align: left;
  ${isManualBreakOnly ? '' : 'break-after: avoid;\n  page-break-after: avoid;'}
}

.chapter-start.academic-centered {
  text-align: center;
  border-top: 1.2pt solid ${primaryCol};
  border-bottom: 1.2pt solid ${primaryCol};
  padding: 13pt 10pt;
  margin-bottom: 16pt;
}

.chapter-start.first-inline {
  break-before: auto;
  page-break-before: auto;
  padding-top: 4pt;
}

.chapter-label {
  font-family: ${pairing.labelSansCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${secondaryCol};
  margin-bottom: 2pt;
}

.chapter-title {
  font-family: ${pairing.headingCss};
  font-size: ${typo.h1Pt}pt;
  line-height: 1.25;
  font-weight: 700;
  color: ${chapTitleCol};
  margin: 0;
  padding-bottom: 6pt;
  border-bottom: 1pt solid ${primaryCol};
}

.chapter-start.academic-centered .chapter-title {
  font-size: ${typo.h1Pt}pt;
  line-height: 1.25;
  padding-bottom: 0;
  border-bottom: none;
  margin-bottom: 6pt;
}

.chapter-start.numbered-outline .chapter-num {
  color: ${primaryCol};
  margin-right: 4pt;
}

h1, h2, h3, h4 {
  font-family: ${pairing.headingCss};
  color: ${chapTitleCol};
  ${isManualBreakOnly ? '' : 'break-after: avoid;\n  page-break-after: avoid;'}
}

h2 {
  font-size: ${typo.h2Pt}pt;
  line-height: 1.28;
  font-weight: 700;
  color: ${h2Col};
  text-align: ${defaultHeadingAlign};
  margin-top: ${typo.h2BeforePt}pt;
  margin-bottom: ${typo.h2AfterPt}pt;
}

h3 {
  font-size: ${typo.h3Pt}pt;
  line-height: 1.3;
  font-weight: 600;
  color: ${h3Col};
  text-align: ${defaultHeadingAlign};
  margin-top: ${typo.h3BeforePt}pt;
  margin-bottom: ${typo.h3AfterPt}pt;
}

p, li {
  orphans: 3;
  widows: 3;
}

p {
  text-align: ${defaultBodyAlign};
  hyphens: auto;
  ${
    allowIndentedPara
      ? 'text-indent: 6mm; margin-top: 0; margin-bottom: 0;'
      : `text-indent: 0; margin-top: 0; margin-bottom: ${typo.paraAfterPt}pt;`
  }
}

ul, ol {
  text-align: left;
  padding-left: 16pt;
  margin: 6pt 0 8pt;
}

${
  (config.listBulletStyle ?? 'dash') === 'dash'
    ? `ul {
  list-style: none;
  padding-left: 14pt;
}
ul li {
  position: relative;
}
ul li::before {
  content: "–";
  position: absolute;
  left: -11pt;
  color: ${secondaryCol};
  font-weight: 600;
}`
    : (config.listBulletStyle ?? 'dash') === 'none'
    ? `ul {
  list-style: none;
  padding-left: 0;
}`
    : ''
}

.manual-page-break {
  break-before: page;
  page-break-before: always;
  height: 0;
  margin: 0;
  padding: 0;
}

${
  isManualBreakOnly
    ? ''
    : `.callout-box,
.example-block,
.quiz-item,
.formula-block,
figure,
tr {
  break-inside: avoid;
  page-break-inside: avoid;
}`
}

.callout-box,
.example-block,
.quiz-item,
.formula-block,
figure {
  margin-top: 10pt;
  margin-bottom: 10pt;
}

.callout-box {
  background-color: ${boxBgCol};
  border: 0.75pt solid ${borderCol};
  border-left: 3pt solid ${primaryCol};
  border-radius: 0;
  padding: 9pt 11pt;
  font-size: ${typo.boxPt}pt;
  line-height: 1.35;
  text-align: left;
}

.callout-box.callout-warning {
  background-color: ${warningBgCol};
  border-color: ${borderCol};
  border-left: 3pt ${colors.isBwPhotocopy ? 'dashed' : 'solid'} ${accentCol};
}

.callout-title {
  font-family: ${pairing.headingCss};
  font-weight: 700;
  color: ${primaryCol};
  font-size: ${typo.boxPt}pt;
  margin-bottom: 4pt;
}

.callout-box.callout-warning .callout-title {
  color: ${accentCol};
}

.quote-box {
  position: relative;
  margin: 11pt 0;
  background-color: ${boxBgCol};
  border-top: 1.25pt solid ${primaryCol};
  border-bottom: 1.25pt solid ${primaryCol};
  border-left: 0.6pt solid ${borderCol};
  border-right: 0.6pt solid ${borderCol};
  border-radius: 3px;
  padding: 12pt 20pt;
  overflow: hidden;
  break-inside: avoid;
  page-break-inside: avoid;
}

.quote-box--minimal {
  border-top: 0.5pt solid ${borderCol};
  border-bottom: 0.5pt solid ${borderCol};
  border-left: 2.8pt solid ${primaryCol};
  border-right: 0.5pt solid ${borderCol};
  border-radius: 2px;
  padding: 10pt 15pt 10pt 16pt;
}

.quote-box:not(.quote-box--minimal)::before {
  content: "“";
  position: absolute;
  top: -2pt;
  left: 7pt;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-style: italic;
  font-weight: 700;
  font-size: ${Math.round(typo.bodyPt * 3.1)}pt;
  line-height: 1;
  color: ${primaryCol};
  opacity: 0.14;
}

.quote-box:not(.quote-box--minimal)::after {
  content: "”";
  position: absolute;
  bottom: -10pt;
  right: 8pt;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-style: italic;
  font-weight: 700;
  font-size: ${Math.round(typo.bodyPt * 3.1)}pt;
  line-height: 1;
  color: ${primaryCol};
  opacity: 0.14;
}

.quote-lines {
  position: relative;
  z-index: 1;
  font-family: 'Cormorant Garamond', 'Playfair Display', 'Lora', Georgia, serif;
  font-style: italic;
  font-weight: 600;
  font-size: ${(typo.bodyPt * 1.22).toFixed(2)}pt;
  line-height: 1.62;
  letter-spacing: 0.01em;
  color: ${textCol};
  text-align: center;
}

.quote-box--script .quote-lines {
  font-family: 'Dancing Script', 'Cormorant Garamond', Georgia, cursive;
  font-style: normal;
  font-weight: 600;
  font-size: ${(typo.bodyPt * 1.32).toFixed(2)}pt;
  line-height: 1.56;
  letter-spacing: 0.015em;
}

.quote-box--minimal .quote-lines {
  font-family: 'Playfair Display', 'Lora', Georgia, serif;
  font-style: italic;
  font-weight: 500;
  font-size: ${(typo.bodyPt * 1.08).toFixed(2)}pt;
  text-align: left;
}

.quote-line {
  margin-bottom: 2.8pt;
}

.quote-line:last-child {
  margin-bottom: 0;
}

.quote-sep {
  width: 38pt;
  height: 0.7pt;
  background-color: ${primaryCol};
  opacity: 0.35;
  margin: 5.5pt auto;
}

.quote-box--minimal .quote-sep {
  margin: 5.5pt 0;
}

.quote-attr {
  position: relative;
  z-index: 1;
  margin-top: 7pt;
  padding-top: 4.5pt;
  border-top: 0.5pt solid ${borderCol};
  font-family: ${pairing.labelSansCss};
  font-style: italic;
  font-weight: 600;
  font-size: ${Math.max(8, typo.metaPt)}pt;
  letter-spacing: 0.03em;
  color: ${primaryCol};
  opacity: 0.86;
  text-align: right;
}

.quote-box--minimal .quote-attr {
  border-top: none;
  padding-top: 2pt;
}

.formula-block {
  background-color: ${boxBgCol};
  border: 0.6pt solid ${borderCol};
  padding: 9pt 12pt;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8pt;
}

.formula-expr {
  font-family: ${pairing.monoCss ? pairing.monoCss : "'Cambria Math', 'Times New Roman', serif"};
  font-size: ${typo.bodyPt}pt;
  text-align: center;
  flex: 1;
}

.example-block {
  background-color: #ffffff;
  border: 0.75pt solid ${borderCol};
  padding: 9pt 11pt;
  font-size: ${typo.boxPt}pt;
  line-height: 1.35;
  text-align: left;
}

.example-title {
  font-family: ${pairing.headingCss};
  font-weight: 700;
  color: ${secondaryCol};
  margin-bottom: 4pt;
}

figure {
  margin-left: 0;
  margin-right: 0;
  text-align: left;
}

.figure-frame {
  border: 0.75pt solid ${borderCol};
  background: ${boxBgCol};
  padding: 12pt;
  text-align: left;
  font-size: ${typo.boxPt}pt;
  line-height: 1.35;
  color: #334155;
}

figcaption {
  margin-top: 5pt;
  font-size: ${typo.metaPt}pt;
  font-style: italic;
  color: ${colors.subTextCol};
}

.table-wrap {
  margin-top: 10pt;
  margin-bottom: 12pt;
}

.table-caption {
  font-family: ${pairing.headingCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 700;
  color: ${primaryCol};
  margin-bottom: 5pt;
  ${isManualBreakOnly ? '' : 'break-after: avoid;\n  page-break-after: avoid;'}
}

table {
  width: 100%;
  table-layout: auto;
  border-collapse: collapse;
  font-size: ${typo.boxPt}pt;
  line-height: 1.35;
  text-align: left;
  ${tabularNums ? 'font-variant-numeric: tabular-nums;' : ''}
}

thead {
  display: table-header-group;
}

th, td {
  border-bottom: 0.5pt solid ${borderCol};
  padding: 6px 10px;
  text-align: left;
  vertical-align: middle;
  overflow-wrap: break-word;
  word-break: normal;
}

th.col-nowrap, td.col-nowrap {
  white-space: nowrap;
  overflow-wrap: normal;
}

th {
  border-top: 1pt solid ${primaryCol};
  border-bottom: 1pt solid ${primaryCol};
  font-weight: 700;
  color: ${primaryCol};
  background-color: ${boxBgCol};
}

.quiz-item {
  text-align: left;
  padding: 6pt 0;
}

.quiz-question {
  font-weight: 700;
  color: ${textCol};
  margin-bottom: 4pt;
}

.quiz-options {
  list-style: none;
  margin: 0;
  padding-left: 14pt;
}

.parallel-block {
  margin: 10pt 0;
  background: ${intlTpl === 'canada' ? '#F4F0EA' : boxBgCol};
  border: ${intlTpl === 'canada' ? 'none' : `0.75pt solid ${borderCol}`};
  border-radius: ${intlTpl === 'korea' ? '12px' : intlTpl === 'canada' ? '8px' : '2px'};
  padding: 9pt 12pt;
  ${isManualBreakOnly ? '' : 'break-inside: avoid;\n  page-break-inside: avoid;'}
}

.parallel-title {
  font-family: ${pairing.headingCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${primaryCol};
  margin-bottom: 6pt;
}

.parallel-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8pt 14pt;
  font-size: ${typo.boxPt}pt;
  line-height: 1.42;
}

.parallel-left {
  font-weight: 600;
  color: ${textCol};
  padding-right: 8pt;
  border-right: 0.75pt solid ${borderCol};
}

/* ETS 2026 TOEIC Part 6 */
.p6-blank {
  display: inline-block;
  position: relative;
  width: 66px;
  height: 0.88em;
  vertical-align: baseline;
  border-bottom: 1.15px solid currentColor;
  margin: 0 3px;
  line-height: 1;
}

.p6-blank-num {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  margin-top: 1.2px;
  text-align: center;
  font-size: 0.76em;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p6-header {
  margin: 10pt 0 12pt;
  padding-bottom: 7pt;
  border-bottom: 1pt solid ${primaryCol};
  ${isManualBreakOnly ? '' : 'break-after: avoid;\n  page-break-after: avoid;'}
}

.p6-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8pt;
  margin-bottom: 5pt;
}

.p6-title {
  font-family: ${pairing.headingCss};
  font-size: ${typo.h2Pt + 2}pt;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${primaryCol};
}

.p6-test-badge {
  font-family: ${pairing.labelSansCss};
  font-size: ${typo.metaPt}pt;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${primaryCol};
  background: ${boxBgCol};
  border: 1px solid ${primaryCol};
  padding: 2pt 7pt;
}

.p6-directions {
  font-size: ${Math.max(8.8, config.fontSizePt * 0.91)}pt;
  line-height: 1.46;
  color: ${textCol};
}

.p6-passage-wrap {
  margin: 8pt 0 10pt;
  ${isManualBreakOnly ? '' : 'break-inside: avoid;\n  page-break-inside: avoid;'}
}

.p6-leadin {
  font-weight: 700;
  font-size: ${Math.max(9.2, config.fontSizePt * 0.95)}pt;
  color: ${textCol};
  margin-bottom: 5pt;
  font-variant-numeric: tabular-nums;
}

.p6-frame {
  background: #ffffff;
  border: 0.95pt solid ${colors.isBwPhotocopy ? '#111111' : '#27272A'};
  overflow: hidden;
}

.p6-web-bar {
  background: ${colors.isBwPhotocopy ? '#F3F4F6' : boxBgCol};
  border-bottom: 0.75pt solid ${borderCol};
  padding: 4pt 11pt;
  font-family: ${pairing.labelSansCss};
  font-size: ${Math.max(8, config.fontSizePt * 0.82)}pt;
  font-weight: 600;
  color: ${primaryCol};
}

.p6-frame-body {
  padding: 9pt 12pt;
}

.p6-doc-title {
  font-family: ${pairing.headingCss};
  font-size: ${Math.max(10.5, config.fontSizePt * 1.08)}pt;
  font-weight: 800;
  text-align: center;
  color: ${primaryCol};
  margin-bottom: 7pt;
}

.p6-email-headers {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 10pt;
  row-gap: 3pt;
  padding-bottom: 8pt;
  margin-bottom: 9pt;
  border-bottom: 0.75pt solid ${borderCol};
  font-size: ${Math.max(9, config.fontSizePt * 0.93)}pt;
  line-height: 1.55;
}

.p6-email-label {
  font-weight: 700;
  color: ${primaryCol};
  white-space: nowrap;
}

.p6-passage-body {
  font-size: ${Math.max(9.2, config.fontSizePt * 0.96)}pt;
  line-height: ${config.part6LineHeight ?? 2.45};
  padding: 3pt 0;
  color: ${textCol};
}

.p6-passage-body p {
  margin: 0 0 11pt 0;
  text-indent: 0 !important;
  text-align: left;
}

.p6-passage-body p:last-child {
  margin-bottom: 4pt;
}

.p6-questions {
  margin: 3pt 0 13pt;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  column-gap: 20pt;
  align-items: start;
  ${isManualBreakOnly ? '' : 'break-inside: avoid;\n  page-break-inside: avoid;'}
}

.p6-col {
  display: flex;
  flex-direction: column;
  gap: 10pt;
  min-width: 0;
}

.p6-q-item {
  display: grid;
  grid-template-columns: 24pt minmax(0, 1fr);
  align-items: baseline;
  font-size: ${Math.max(8.8, config.fontSizePt * 0.93)}pt;
  line-height: ${config.part6QuestionLineHeight ?? 1.5};
}

.p6-q-num {
  font-weight: 700;
  color: ${primaryCol};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p6-q-opts {
  display: flex;
  flex-direction: column;
  gap: 2.2pt;
  min-width: 0;
}

.p6-opt-row {
  display: grid;
  grid-template-columns: 19pt minmax(0, 1fr);
  align-items: baseline;
}

/* ===== TOEIC PART 7 ETS 2026 ===== */
.p7-ins-marker { display: inline-block; white-space: nowrap; font-weight: 700; margin: 0 2pt; }
.p7-checkbox { display: inline-block; font-size: 1.08em; margin-right: 2.5pt; }
.p7-cluster { font-weight: 700; font-size: ${Math.max(8.8, config.fontSizePt * 0.94)}pt; margin: 9pt 0 5pt; break-after: avoid; page-break-after: avoid; color: ${textCol}; }
.p7-cluster .p7-range { color: ${primaryCol}; }
.p7-passage-wrap { margin: 6pt 0 9pt; }
.p7-frame { border: 1.1pt solid #334155; background: #FFFFFF; padding: 8.5pt 11pt; font-size: ${Math.max(8.5, config.fontSizePt * 0.92)}pt; line-height: ${config.part7LineHeight ?? Math.max(1.42, config.lineHeight * 0.95)}; }
.p7-frame.p7-coupon { border: 2pt dashed #1E293B; text-align: center; }
.p7-frame.p7-invitation { border: 1.4pt solid #1E293B; outline: 0.75pt solid #1E293B; outline-offset: -4pt; padding: 13pt 18pt; text-align: center; }
.p7-frame.p7-receipt { width: 70%; margin: 0 auto; border-top: 2pt dashed #1E293B; border-bottom: 2pt dashed #1E293B; font-family: ${monoCss}; font-size: ${Math.max(8, config.fontSizePt * 0.88)}pt; }
.p7-browser { border: 1.2pt solid #334155; border-radius: 3pt; overflow: hidden; background: #FFFFFF; }
.p7-browser-bar { display: flex; align-items: center; gap: 6pt; background: ${boxBgCol}; border-bottom: 0.9pt solid #334155; padding: 4pt 7pt; font-family: ${monoCss}; font-size: 7.8pt; }
.p7-browser-url { flex: 1; background: #FFFFFF; border: 0.75pt solid #334155; border-radius: 2pt; padding: 1.5pt 5pt; }
.p7-menu-bar { display: flex; flex-wrap: wrap; justify-content: center; gap: 12pt; border-bottom: 0.75pt solid #CBD5E1; padding: 3.5pt 8pt; font-size: 8.2pt; }
.p7-menu-active { font-weight: 800; color: ${primaryCol}; border-bottom: 1.4pt solid ${primaryCol}; }
.p7-sms-bezel { width: 84%; margin: 0 auto; border: 2pt solid #1E293B; border-radius: 12pt; padding: 7pt 8pt; background: #FFFFFF; }
.p7-sms-screen { background: #F1F5F9; border: 0.9pt solid #1E293B; border-radius: 4pt; padding: 7pt 8pt; display: flex; flex-direction: column; gap: 5pt; }
.p7-sms-row { display: flex; }
.p7-sms-row.right { justify-content: flex-end; }
.p7-sms-card { max-width: 84%; background: #FFFFFF; border: 0.9pt solid #1E293B; border-radius: 6pt; padding: 4.5pt 7pt; font-size: ${Math.max(8.2, config.fontSizePt * 0.9)}pt; line-height: ${config.part7LineHeight ?? Math.max(1.42, config.lineHeight * 0.95)}; }
.p7-sms-row.third .p7-sms-card { border-style: dashed; border-left: 2.5pt solid #1E293B; }
.p7-sms-sender { font-weight: 700; color: ${primaryCol}; font-size: 8pt; margin-bottom: 1.5pt; }
.p7-chat-win { border: 1.2pt solid #334155; border-radius: 3pt; overflow: hidden; background: #FFFFFF; }
.p7-chat-bar { background: ${boxBgCol}; border-bottom: 0.9pt solid #334155; padding: 4pt 8pt; font-weight: 700; color: ${primaryCol}; font-size: 8.5pt; }
.p7-chat-body { padding: 7pt 10pt; }
.p7-chat-msg { padding-bottom: 4pt; margin-bottom: 4pt; border-bottom: 0.6pt dotted #CBD5E1; }
.p7-chat-msg:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
.p7-doc-title { font-family: ${pairing.headingCss}; font-size: ${Math.max(10.5, config.fontSizePt * 1.16)}pt; font-weight: 800; color: ${primaryCol}; margin-bottom: 2.5pt; }
.p7-doc-subtitle { font-style: italic; color: ${colors.subTextCol}; margin-bottom: 2pt; }
.p7-doc-byline { font-weight: 600; font-size: 8.2pt; color: ${colors.subTextCol}; margin-bottom: 5pt; }
.p7-stars { color: ${accentCol}; font-size: 11pt; margin-bottom: 3pt; }
.p7-two-col { column-count: 2; column-gap: 16pt; column-rule: 0.6pt solid #CBD5E1; text-align: justify; }
.p7-dual-header { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; border-bottom: 0.8pt solid #CBD5E1; padding-bottom: 5pt; margin-bottom: 6pt; }
.p7-dual-header > div:last-child { text-align: right; }
.p7-dual-box { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; margin: 5pt 0; }
.p7-dual-box > div { border: 0.8pt solid #334155; padding: 5pt 7pt; }
.p7-signature { font-family: 'Dancing Script', cursive; font-size: 16pt; font-weight: 700; color: ${primaryCol}; margin: 4pt 0 2pt; }
.p7-table { width: 100%; border-collapse: collapse; margin: 5pt 0 6pt; font-size: ${Math.max(7.8, config.fontSizePt * 0.86)}pt; border: 0.9pt solid #334155; }
.p7-table th, .p7-table td { border: 0.6pt solid #CBD5E1; padding: 2.8pt 5pt; text-align: left; vertical-align: top; }
.p7-table th { background: ${boxBgCol}; font-weight: 700; color: ${primaryCol}; border-bottom: 1pt solid #334155; }
.p7-table td.p7-grp { background: ${boxBgCol}; font-weight: 700; color: ${primaryCol}; }
.p7-footnote { font-size: 7.8pt; font-style: italic; color: ${colors.subTextCol}; margin-top: 3pt; }
.p7-questions { margin: 5pt 0 11pt; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 18pt; align-items: start; }
.p7-questions.p7-questions-vertical { grid-template-columns: 1fr; row-gap: 10pt; }
.p7-q-col { display: flex; flex-direction: column; gap: 8.5pt; min-width: 0; }
.p7-q-item { display: grid; grid-template-columns: 24pt minmax(0, 1fr); align-items: baseline; font-size: ${Math.max(8.5, config.fontSizePt * 0.92)}pt; line-height: ${config.part7QuestionLineHeight ?? 1.46}; break-inside: avoid; page-break-inside: avoid; }
.p7-q-stem { font-weight: 500; margin-bottom: 3pt; }
.p7-q-quote { font-style: italic; margin: 4pt 0 5pt; }
.p7-end-banner { margin: 12pt 0 8pt; border-top: 1.5pt solid ${primaryCol}; border-bottom: 1.5pt solid ${primaryCol}; background: ${boxBgCol}; padding: 8pt 12pt; text-align: center; font-weight: 700; font-size: ${Math.max(8.8, config.fontSizePt * 0.94)}pt; break-inside: avoid; }

/* ETS Footnote Glossary / WORDS bar */
.footnote-words-bar {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  margin-top: 8pt;
  margin-bottom: 0;
  padding-left: 1px;
  padding-right: 4px;
  padding-bottom: 2px;
  ${
    config.footnoteWordsDivider !== false
      ? `border-top: 0.75px solid ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#64748B' : '#CBD5E1'}; padding-top: 7px;`
      : ''
  }
  display: flex;
  align-items: flex-start;
  gap: 10px;
  break-inside: avoid;
  page-break-inside: avoid;
}
.footnote-words-bar.fw-grid-mode {
  display: block;
}
.footnote-words-header {
  margin-bottom: 5px;
  display: flex;
  align-items: center;
}
.footnote-words-pill {
  flex-shrink: 0;
  align-self: flex-start;
  margin-top: 1px;
  border-radius: 999px;
  background: transparent;
  border: 0.9px solid ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#1E293B' : primaryCol};
  color: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#111827' : primaryCol};
  font-family: ${pairing.labelSansCss};
  font-size: 6.8pt;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 1.5px 8px;
  line-height: 1.2;
  white-space: nowrap;
}
.footnote-words-flow {
  flex: 1;
  min-width: 0;
  font-size: 7.5pt;
  line-height: 1.48;
  text-align: left;
  word-spacing: normal;
  color: #334155;
}
.footnote-words-grid {
  display: grid;
  row-gap: 3.5px;
  align-items: start;
  text-align: left;
  word-spacing: normal;
  color: #334155;
}
.footnote-words-grid.fw-cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 16px;
  font-size: 7.5pt;
  line-height: 1.46;
}
.footnote-words-grid.fw-cols-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 11px;
  font-size: 7.2pt;
  line-height: 1.46;
}
.fw-qcell {
  display: grid;
  grid-template-columns: 19px minmax(0, 1fr);
  column-gap: 3.5px;
  align-items: baseline;
  min-width: 0;
}
.fw-qcell-body { min-width: 0; overflow-wrap: break-word; }
.fw-entry { margin-right: 10px; }
.fw-entry.fw-group-end { margin-right: 14px; }
.fw-entry.fw-last { margin-right: 0; }
.fw-nowrap { white-space: nowrap; }
.fw-qnum {
  display: inline-block;
  background: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#E2E8F0' : `color-mix(in srgb, ${primaryCol} 8%, transparent)`};
  color: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#000000' : primaryCol};
  border-radius: 2.5px;
  padding: 0 3.5px;
  margin-right: 3.5px;
  font-weight: 700;
  font-size: 7pt;
  line-height: 1.3;
  vertical-align: baseline;
  white-space: nowrap;
}
.fw-qcell .fw-qnum { margin-right: 0; }
.fw-term { font-weight: 700; color: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#111827' : '#0F172A'}; }
.fw-eq { font-weight: 400; color: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#475569' : '#64748B'}; }
.fw-pos { font-weight: 400; font-style: italic; font-size: 0.92em; color: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#374151' : '#64748B'}; margin-left: 2.5px; }
.fw-ipa { font-weight: 400; font-size: 0.92em; color: ${colors.isBwPhotocopy || intlTpl === 'toeic-1012' ? '#374151' : '#64748B'}; margin-left: 2.5px; }
.fw-meaning { font-weight: 400; color: #334155; margin-left: 1.5px; }

.p6-opt-lbl {
  font-weight: 600;
  white-space: nowrap;
}

.p6-opt-txt {
  min-width: 0;
  word-break: break-word;
}

.parallel-right {
  color: ${colors.subTextCol};
}
${getTemplateHtmlCss()}`;

  const totalPaginatedPages = options?.pagination?.pages.length ?? 0;
  const selectedPageNums =
    options?.pagination && options.selectedPages && options.selectedPages.length > 0
      ? Array.from(
          new Set(
            options.selectedPages.filter(
              (n) => Number.isInteger(n) && n >= 1 && n <= totalPaginatedPages
            )
          )
        ).sort((a, b) => a - b)
      : null;
  const isPartialPageExport = Boolean(
    selectedPageNums &&
      options?.pagination &&
      selectedPageNums.length > 0 &&
      selectedPageNums.length < totalPaginatedPages
  );
  const selectedPaginatedPages: PaginatedPage[] =
    isPartialPageExport && options?.pagination && selectedPageNums
      ? options.pagination.pages.filter((p) => selectedPageNums.includes(p.pageNumber))
      : [];

  const bodyParts: string[] = [];

  const buildCoverSectionHtml = (): string => {
    const showSocial = config.coverSocialVisible !== false;
    const fbVal = config.coverFacebook ?? '';
    const ttVal = config.coverTiktok ?? '';
    const qrSrc = showSocial ? resolveAssetUrl(config.coverQrImageUrl) : '';
    const qrCap = config.coverQrCaption ?? '';
    const fbLabel = config.formatLabels?.coverFacebookLabel ?? 'Facebook:';
    const ttLabel = config.formatLabels?.coverTiktokLabel ?? 'TikTok:';

    const socialHtml =
      showSocial && (fbVal || ttVal)
        ? `<div class="book-cover-social">
        ${fbVal ? `<div style="word-break: break-all;">${fbLabel ? `<span class="book-cover-social-label">${escapeHtml(fbLabel)}</span>` : ''}<a href="${escapeHtml(fbVal)}" target="_blank" rel="noopener noreferrer" style="color: inherit; text-decoration: none;">${escapeHtml(fbVal)}</a></div>` : ''}
        ${ttVal ? `<div style="margin-top: 2pt;">${ttLabel ? `<span class="book-cover-social-label">${escapeHtml(ttLabel)}</span>` : ''}<strong style="color: ${textCol};">${escapeHtml(ttVal)}</strong></div>` : ''}
      </div>`
        : '';

    const qrHtml = qrSrc
      ? `<div class="book-cover-qr-card">
        <img class="book-cover-qr-img" src="${escapeHtml(qrSrc)}" alt="Danh thiếp Zalo QR" />
        ${qrCap ? `<div class="book-cover-qr-cap">${escapeHtml(qrCap)}</div>` : ''}
      </div>`
      : '';

    return `  <section class="book-cover">
    <div>
      ${showLogoCover ? `<img class="book-cover-logo" src="${escapeHtml(logoSrc)}" alt="Logo" />` : ''}
      <div class="book-cover-series">${escapeHtml(config.formatLabels?.coverPubType ?? config.publicationType)}${(config.formatLabels?.coverPubType ?? config.publicationType) && config.seriesTitle ? ' · ' : ''}${escapeHtml(config.seriesTitle)}</div>
      <h1 class="book-cover-title">${escapeHtml(config.bookTitle)}</h1>
      ${config.subtitle ? `<p class="book-cover-subtitle">${escapeHtml(config.subtitle)}</p>` : ''}
    </div>
    <div class="book-cover-meta-wrap">
      <div class="book-cover-meta">
        ${config.author ? `<div><strong>${escapeHtml(config.author)}</strong></div>` : ''}
        ${config.publisher ? `<div>${escapeHtml(config.publisher)}</div>` : ''}
        ${config.publishDate ? `<div>${escapeHtml(config.publishDate)}</div>` : ''}
        ${socialHtml}
      </div>
      ${qrHtml}
    </div>
  </section>`;
  };

  const buildRunningHeaderHtml = (): string => `  <div class="running-header">
    <div class="rh-left">
      <span class="rh-series">${escapeHtml(config.seriesTitle)}</span>
      <span class="rh-subline">${escapeHtml(config.seriesSubline)}</span>
    </div>
    <div class="rh-brand">${
      showLogoHeader
        ? `<img class="rh-logo" src="${escapeHtml(logoSrc)}" alt="Logo" />`
        : ''
    }${config.brandName ? `<span>${escapeHtml(config.brandName)}</span>` : ''}</div>
  </div>`;

  const buildOpeningHeaderHtml = (): string => `  <section class="opening-header">
    <h1 class="opening-title">${escapeHtml(config.bookTitle)}</h1>
    ${config.author ? `<p class="opening-lecturer">${escapeHtml(config.author)}</p>` : ''}
    ${config.publishDate ? `<p class="opening-date">${escapeHtml(config.publishDate)}</p>` : ''}
  </section>`;

  const useCenteredChapterHeader =
    config.chapterStyle === 'academic-centered' && parsed.chapters.length > 0;

  if (!isPartialPageExport) {
    if (config.showCoverPage) {
      bodyParts.push(buildCoverSectionHtml());
    }
    bodyParts.push(buildRunningHeaderHtml());
    if (config.openingStyle === 'academic-header' && !useCenteredChapterHeader) {
      bodyParts.push(buildOpeningHeaderHtml());
    }
  }

  let firstChapterSeen = false;
  const autoNumEnabled = config.autoNumberHeadings !== false;

  const renderBlockToHtml = (block: (typeof parsed.blocks)[number]): string => {
    const alignStyle = (a?: TextAlignment) => (a ? ` style="text-align: ${a};"` : '');
    switch (block.type) {
      case 'summary':
        return `  <aside class="summary-box"${alignStyle(block.align)}>
    <div class="summary-title"${alignStyle(block.align)}>${escapeHtml(block.title)}</div>
    <div class="summary-body"${alignStyle(block.align)}>
      ${block.lines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('\n      ')}
    </div>
  </aside>`;
      case 'chapter': {
        const inlineClass =
          !firstChapterSeen &&
          !useCenteredChapterHeader &&
          config.openingStyle === 'academic-header'
            ? ' first-inline'
            : '';
        firstChapterSeen = true;
        if (config.chapterStyle === 'academic-centered') {
          const chLabel =
            block.customLabel !== undefined
              ? block.customLabel
              : block.chapterLabel.toUpperCase();
          return `  <header class="chapter-start academic-centered${inlineClass}"${alignStyle(block.align)}>
    ${chLabel ? `<div class="chapter-label">${escapeHtml(chLabel)}</div>\n    ` : ''}<h1 class="chapter-title">${renderHtmlInline(block.title, ipaEnabled, monoCss)}</h1>
    ${config.author ? `<p class="opening-lecturer">${escapeHtml(config.author)}</p>` : ''}
    ${config.publishDate ? `<p class="opening-date">${escapeHtml(config.publishDate)}</p>` : ''}
  </header>`;
        } else if (config.chapterStyle === 'numbered-outline') {
          const chNum =
            block.customLabel !== undefined
              ? block.customLabel
              : block.outlineNumber
              ? `${block.outlineNumber}.`
              : '';
          return `  <header class="chapter-start numbered-outline${inlineClass}"${alignStyle(block.align)}>
    <h1 class="chapter-title">${chNum ? `<span class="chapter-num">${escapeHtml(chNum)}</span>` : ''}${renderHtmlInline(block.title, ipaEnabled, monoCss)}</h1>
  </header>`;
        } else {
          const chLabel =
            block.customLabel !== undefined
              ? block.customLabel
              : block.chapterLabel.toUpperCase();
          return `  <header class="chapter-start${inlineClass}"${alignStyle(block.align)}>
    ${chLabel ? `<div class="chapter-label">${escapeHtml(chLabel)}</div>\n    ` : ''}<h1 class="chapter-title">${renderHtmlInline(block.title, ipaEnabled, monoCss)}</h1>
  </header>`;
        }
      }
      case 'h2': {
        if (intlTpl === 'th-comic-green') {
          const numPart =
            block.customNumber !== undefined
              ? block.customNumber
              : autoNumEnabled && block.autoNumber
              ? block.autoNumber
              : '';
          const titlePart =
            block.customNumber !== undefined || (autoNumEnabled && block.autoNumber)
              ? block.cleanTitle
              : block.text;
          return `  <h2${alignStyle(block.align)}>${
            numPart ? `<span class="h2-pill">${escapeHtml(numPart)}</span>` : ''
          }<span class="h2-hl">${renderHtmlInline(titlePart, ipaEnabled, monoCss)}</span></h2>`;
        }
        const displayH2 =
          block.customNumber !== undefined
            ? block.customNumber
              ? `${block.customNumber} ${block.cleanTitle}`
              : block.cleanTitle
            : autoNumEnabled && block.autoNumber
            ? `${block.autoNumber} ${block.cleanTitle}`
            : block.text;
        return `  <h2${alignStyle(block.align)}>${renderHtmlInline(displayH2, ipaEnabled, monoCss)}</h2>`;
      }
      case 'h3': {
        const displayH3 =
          block.customNumber !== undefined
            ? block.customNumber
              ? `${block.customNumber} ${block.cleanTitle}`
              : block.cleanTitle
            : autoNumEnabled && block.autoNumber
            ? `${block.autoNumber} ${block.cleanTitle}`
            : block.text;
        return `  <h3${alignStyle(block.align)}>${renderHtmlInline(displayH3, ipaEnabled, monoCss)}</h3>`;
      }
      case 'paragraph': {
        const pStyle = block.align
          ? ` style="text-align: ${block.align};${
              block.align === 'center' || block.align === 'right' ? ' text-indent: 0;' : ''
            }"`
          : '';
        if (block.dialogueSpeaker) {
          const restText = block.text.slice(block.dialogueSpeaker.length).replace(/^\s*:\s*/, '');
          return `  <p class="dialogue-turn"${pStyle}><strong class="dialogue-speaker">${escapeHtml(block.dialogueSpeaker)}:</strong> ${renderHtmlInline(restText, ipaEnabled, monoCss)}</p>`;
        }
        return `  <p${pStyle}>${renderHtmlInline(block.text, ipaEnabled, monoCss)}</p>`;
      }
      case 'callout': {
        const warnCls = block.semanticTone === 'warning' ? ' callout-warning' : '';
        const calloutHeading =
          block.kind && block.title
            ? `${block.kind}: ${block.title}`
            : block.kind || block.title;
        return `  <aside class="callout-box${warnCls}"${alignStyle(block.align)}>
    ${calloutHeading ? `<div class="callout-title">${escapeHtml(calloutHeading)}</div>\n    ` : ''}${block.lines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('\n    ')}
  </aside>`;
      }
      case 'quote': {
        const variantCls =
          block.styleVariant === 'script'
            ? ' quote-box--script'
            : block.styleVariant === 'minimal'
            ? ' quote-box--minimal'
            : ' quote-box--classic';
        const linesHtml = block.lines
          .map((l) =>
            /^-{3,}$/.test(l.trim())
              ? `<div class="quote-sep"></div>`
              : `<div class="quote-line">${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`
          )
          .join('\n      ');
        const attrHtml = block.attribution
          ? `\n    <figcaption class="quote-attr">— ${renderHtmlInline(block.attribution, ipaEnabled, monoCss)}</figcaption>`
          : '';
        return `  <figure class="quote-box${variantCls}">
    <div class="quote-lines"${alignStyle(block.align)}>
      ${linesHtml}
    </div>${attrHtml}
  </figure>`;
      }
      case 'formula':
        return `  <div class="formula-block">
    <div class="formula-expr"${alignStyle(block.align)}>${escapeHtml(block.expression)}</div>
    ${block.labelNumber ? `<div>${escapeHtml(block.labelNumber)}</div>` : ''}
  </div>`;
      case 'example': {
        const exLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Ví dụ ${block.autoNumber}`;
        const exHeader =
          exLabel && block.title
            ? `${exLabel}: ${block.title}`
            : exLabel || block.title;
        return `  <div class="example-block"${alignStyle(block.align)}>
    ${exHeader ? `<div class="example-title">${escapeHtml(exHeader)}</div>\n    ` : ''}${block.lines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('\n    ')}
  </div>`;
      }
      case 'figure': {
        const figLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Hình ${block.autoNumber}`;
        const figImg = config.figureImages?.[block.autoNumber];
        const imgHtml = figImg?.dataUrl
          ? `<img src="${figImg.dataUrl}" alt="${escapeHtml(block.caption || block.description)}" style="max-height: ${figImg.heightMm ?? 52}mm; max-width: 100%; display: block; margin: 0 auto; object-fit: contain;" />${
              block.description
                ? `<div style="margin-top: 2mm; font-size: 8.5pt; opacity: 0.85;">${escapeHtml(block.description)}</div>`
                : ''
            }`
          : escapeHtml(block.description);
        return `  <figure${alignStyle(block.align)}>
    <div class="figure-frame"${alignStyle(block.align)}>${imgHtml}</div>
    <figcaption>${figLabel ? `<strong>${escapeHtml(figLabel)}${block.caption ? ':' : ''}</strong> ` : ''}${escapeHtml(block.caption)}</figcaption>
  </figure>`;
      }
      case 'table': {
        const tblLayout = config.tableLayouts?.[block.autoNumber];
        const tblLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Bảng ${block.autoNumber}`;
        const fullCaption =
          tblLabel && block.caption
            ? `${tblLabel}: ${block.caption}`
            : tblLabel || block.caption;
        const widthPct = tblLayout?.tableWidthPct ?? 100;
        const smart = computeSmartTableSizing(block.headers, block.rows);
        const hasCustomCols = Boolean(
          tblLayout?.colWidthsPct &&
            tblLayout.colWidthsPct.length === block.headers.length
        );
        const effectiveCols = hasCustomCols
          ? tblLayout!.colWidthsPct!
          : smart.colWidthsPct;
        const tableStyleAttr = ` style="width: ${widthPct}%; table-layout: ${
          hasCustomCols ? 'fixed' : 'auto'
        };"`;
        const colgroup = `\n      <colgroup>\n        ${effectiveCols
          .map((w) => `<col style="width: ${w.toFixed(1)}%;" />`)
          .join('')}\n      </colgroup>`;
        const headH = tblLayout?.rowHeightsMm?.[-1];
        const buildCellAttrs = (
          colIdx: number,
          hMm?: number,
          isHeader = false
        ) => {
          const cAlign =
            tblLayout?.colAligns?.[colIdx] ??
            (isHeader && intlTpl === 'russia'
              ? 'center'
              : smart.defaultAligns[colIdx]);
          const parts: string[] = [];
          if (hMm) parts.push(`height: ${hMm}mm;`);
          if (cAlign && cAlign !== 'left') parts.push(`text-align: ${cAlign};`);
          const styleAttr = parts.length > 0 ? ` style="${parts.join(' ')}"` : '';
          const isNoWrap = !hasCustomCols && smart.noWrapCols[colIdx];
          const clsAttr = isNoWrap ? ' class="col-nowrap"' : '';
          return `${clsAttr}${styleAttr}`;
        };
        return `  <div class="table-wrap">
    <div class="table-caption">${escapeHtml(fullCaption)}</div>
    <table${tableStyleAttr}>${colgroup}
      <thead>
        <tr>${block.headers
          .map((h, hIdx) => `<th${buildCellAttrs(hIdx, headH, true)}>${escapeHtml(h)}</th>`)
          .join('')}</tr>
      </thead>
      <tbody>
        ${block.rows
          .map((r, rIdx) => {
            const rowH = tblLayout?.rowHeightsMm?.[rIdx];
            return `<tr>${r
              .map((c, cIdx) => `<td${buildCellAttrs(cIdx, rowH, false)}>${renderHtmlInline(c, ipaEnabled, monoCss)}</td>`)
              .join('')}</tr>`;
          })
          .join('\n        ')}
      </tbody>
    </table>
  </div>`;
      }
      case 'mcq': {
        const qDisplay =
          block.customLabel !== undefined
            ? block.customLabel
              ? `${block.customLabel} ${block.questionBody ?? ''}`.trim()
              : block.questionBody ?? block.question
            : block.question;
        const transHtml = block.translation
          ? `\n    <div class="quiz-translation">${renderHtmlInline(block.translation, ipaEnabled, monoCss)}</div>`
          : '';
        return `  <div class="quiz-item"${alignStyle(block.align)}>
    <div class="quiz-question">${renderHtmlInline(qDisplay, ipaEnabled, monoCss)}</div>${transHtml}
    <ul class="quiz-options">
      ${block.options
        .map((o) => {
          const lbl = intlTpl === 'toeic-1012' ? `(${escapeHtml(o.label)})` : `${escapeHtml(o.label)}.`;
          const noteHtml = o.note
            ? `<div class="quiz-opt-note">${renderHtmlInline(o.note, ipaEnabled, monoCss)}</div>`
            : '';
          return `<li><strong>${lbl}</strong> ${renderHtmlInline(o.text, ipaEnabled, monoCss)}${noteHtml}</li>`;
        })
        .join('\n      ')}
    </ul>
  </div>`;
      }
      case 'list': {
        if (block.customMarkers && block.customMarkers.length > 0) {
          const listAlignStyle = ` style="list-style: none; padding-left: 0;${block.align ? ` text-align: ${block.align};` : ''}"`;
          return `  <ul${listAlignStyle}>
    ${block.items
      .map((it, idx) => {
        const mk = block.customMarkers?.[idx] ?? '';
        return `<li>${mk ? `<strong>${escapeHtml(mk)}</strong> ` : ''}${renderHtmlInline(it, ipaEnabled, monoCss)}</li>`;
      })
      .join('\n    ')}
  </ul>`;
        }
        const tag = block.ordered ? 'ol' : 'ul';
        const startAttr =
          block.ordered && block.startNumber && block.startNumber !== 1
            ? ` start="${block.startNumber}"`
            : '';
        const listAlignAttr = block.align
          ? ` style="text-align: ${block.align};${
              block.align === 'center' || block.align === 'right'
                ? ' padding-left: 0; list-style-position: inside;'
                : ''
            }"`
          : '';
        return `  <${tag}${startAttr}${listAlignAttr}>
    ${block.items.map((it) => `<li>${renderHtmlInline(it, ipaEnabled, monoCss)}</li>`).join('\n    ')}
  </${tag}>`;
      }
      case 'parallel':
        return `  <section class="parallel-block"${alignStyle(block.align)}>
    <div class="parallel-title">${escapeHtml(block.title || 'Song ngữ EN – VI')}</div>
    <div class="parallel-grid">
      ${block.pairs
        .map(
          (pair) =>
            `<div class="parallel-left">${renderHtmlInline(pair.left, ipaEnabled, monoCss)}</div>\n      <div class="parallel-right">${renderHtmlInline(pair.right, ipaEnabled, monoCss)}</div>`
        )
        .join('\n      ')}
    </div>
  </section>`;
      case 'part6-header': {
        const dirM = block.directions.match(/^(Directions\s*:)\s*([\s\S]*)$/i);
        const dirHtml = dirM
          ? `<strong>${escapeHtml(dirM[1])}</strong> ${renderHtmlInline(dirM[2], ipaEnabled, monoCss)}`
          : renderHtmlInline(block.directions, ipaEnabled, monoCss);
        return `  <section class="p6-header">
    <div class="p6-header-top">
      <div class="p6-title">PART 6</div>
      ${block.testLabel ? `<div class="p6-test-badge">${escapeHtml(block.testLabel)}</div>` : ''}
    </div>
    <div class="p6-directions">${dirHtml}</div>
  </section>`;
      }
      case 'part6-passage': {
        const fmtRange = block.questionRange.replace(/\s*[-–—]\s*/g, '–');
        const isPart7 = block.passageMode === 'part7';
        const webHtml = block.webBreadcrumb
          ? `\n      <div class="p6-web-bar">${renderHtmlInline(block.webBreadcrumb, ipaEnabled, monoCss)}</div>`
          : '';
        const titleHtml = block.docTitle
          ? `\n        <div class="p6-doc-title">${renderHtmlInline(block.docTitle, ipaEnabled, monoCss)}</div>`
          : '';
        const hdrHtml =
          block.emailHeaders.length > 0
            ? `\n        <div class="p6-email-headers">\n          ${block.emailHeaders
                .map(
                  (h) =>
                    `<div class="p6-email-label">${escapeHtml(h.label)}</div><div>${renderHtmlInline(h.value, ipaEnabled, monoCss)}</div>`
                )
                .join('\n          ')}\n        </div>`
            : '';
        const parasHtml = block.paragraphs
          .map((p) => `<p>${renderHtmlInline(p, ipaEnabled, monoCss)}</p>`)
          .join('\n          ');
        const headingHtml = isPart7
          ? `    <div class="p7-passage-heading">${escapeHtml(block.passageHeading || block.textType)}${fmtRange ? ` (Questions ${escapeHtml(fmtRange)})` : ''}</div>`
          : `    <div class="p6-leadin">Questions ${escapeHtml(fmtRange)} refer to the following ${escapeHtml(block.textType)}.</div>`;
        const passageLhStyle =
          block.lineHeight !== undefined
            ? ` style="line-height: ${block.lineHeight};"`
            : isPart7 && config.part7LineHeight !== undefined
            ? ` style="line-height: ${config.part7LineHeight};"`
            : '';
        return `  <section class="p6-passage-wrap">
${headingHtml}
    <div class="p6-frame">${webHtml}
      <div class="p6-frame-body">${titleHtml}${hdrHtml}
        <div class="p6-passage-body"${passageLhStyle}>
          ${parasHtml}
        </div>
      </div>
    </div>
  </section>`;
      }
      case 'part6-questions': {
        const renderColHtml = (colItems: typeof block.items) =>
          colItems
            .map(
              (item) => `      <div class="p6-q-item">
        <div class="p6-q-num">${escapeHtml(item.number)}.</div>
        <div class="p6-q-opts">
          ${item.options
            .map(
              (o) =>
                `<div class="p6-opt-row"><div class="p6-opt-lbl">(${escapeHtml(o.label)})</div><div class="p6-opt-txt">${renderHtmlInline(o.text, ipaEnabled, monoCss)}</div></div>`
            )
            .join('\n          ')}
        </div>
      </div>`
            )
            .join('\n');
        if (intlTpl === 'toeic-1012') {
          return `  <section class="p6-questions p6-questions-vertical">
${renderColHtml(block.items)}
  </section>`;
        }
        const splitIdx = Math.ceil(block.items.length / 2);
        return `  <section class="p6-questions">
    <div class="p6-col">
${renderColHtml(block.items.slice(0, splitIdx))}
    </div>
    <div class="p6-col">
${renderColHtml(block.items.slice(splitIdx))}
    </div>
  </section>`;
      }
      case 'part7-header': {
        const dirM = block.directions.match(/^(Directions\s*:)\s*([\s\S]*)$/i);
        const dirHtml = dirM
          ? `<strong>${escapeHtml(dirM[1])}</strong> ${renderHtmlInline(dirM[2], ipaEnabled, monoCss)}`
          : renderHtmlInline(block.directions, ipaEnabled, monoCss);
        return `  <section class="p6-header">
    <div class="p6-header-top">
      <div class="p6-title">PART 7</div>
      ${block.testLabel ? `<div class="p6-test-badge">${escapeHtml(block.testLabel)}</div>` : ''}
    </div>
    <div class="p6-directions">${dirHtml}</div>
  </section>`;
      }
      case 'part7-cluster': {
        const fmtRange = block.questionRange.replace(/\s*[-–—]\s*/g, '–');
        return `  <div class="p7-cluster"><span class="p7-range">Questions ${escapeHtml(fmtRange)}</span> refer to the following ${escapeHtml(block.textType)}.</div>`;
      }
      case 'part7-passage': {
        const tLow = block.textType.toLowerCase();
        const isSms = /(text[\s-]*message|sms|mobile\s*message)/i.test(tLow);
        const isChat = /(online\s*chat|chat\s*discussion|\bchat\b|instant\s*message)/i.test(tLow);
        const isWeb = /(web\s*page|website|policy|homepage)/i.test(tLow) || Boolean(block.webUrl);
        const isCoupon = /\bcoupon\b|\bvoucher\b/i.test(tLow);
        const isInvite = /\binvitation\b/i.test(tLow);
        const isReceipt = /\breceipt\b/i.test(tLow);
        const leadInHtml =
          block.showLeadIn && block.questionRange
            ? `    <div class="p7-cluster"><span class="p7-range">Questions ${escapeHtml(block.questionRange.replace(/\s*[-–—]\s*/g, '–'))}</span> refer to the following ${escapeHtml(block.textType)}.</div>\n`
            : '';

        const renderNodesHtml = () =>
          block.bodyNodes
            .map((node) => {
              if (node.kind === 'dual-header') {
                return `<div class="p7-dual-header"><div>${node.leftLines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('')}</div><div>${node.rightLines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('')}</div></div>`;
              }
              if (node.kind === 'dual-box') {
                return `<div class="p7-dual-box"><div>${node.leftLines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('')}</div><div>${node.rightLines.map((l) => `<div>${renderHtmlInline(l, ipaEnabled, monoCss)}</div>`).join('')}</div></div>`;
              }
              if (node.kind === 'signature') {
                return `<div class="p7-signature">${escapeHtml(node.name)}</div>`;
              }
              if (node.kind === 'divider') return '<hr />';
              if (node.kind === 'list') {
                return `<ul>${node.items.map((it) => `<li>${renderHtmlInline(it, ipaEnabled, monoCss)}</li>`).join('')}</ul>`;
              }
              if (node.kind === 'footnote') {
                return `<div class="p7-footnote">${renderHtmlInline(node.text, ipaEnabled, monoCss)}</div>`;
              }
              if (node.kind === 'table') {
                const thead =
                  node.table.hasHeaderRow && node.table.headers.length > 0
                    ? `<thead><tr>${node.table.headers.map((h) => `<th>${renderHtmlInline(h, ipaEnabled, monoCss)}</th>`).join('')}</tr></thead>`
                    : '';
                const tbody = node.table.rows
                  .map(
                    (row) =>
                      `<tr>${row
                        .filter((c) => !c.isMergedPlaceholder)
                        .map((c) => {
                          const attrs = `${c.rowSpan && c.rowSpan > 1 ? ` rowspan="${c.rowSpan}"` : ''}${c.colSpan && c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''}${c.isGroupHeader ? ' class="p7-grp"' : ''}`;
                          return `<td${attrs}>${renderHtmlInline(c.text, ipaEnabled, monoCss)}</td>`;
                        })
                        .join('')}</tr>`
                  )
                  .join('');
                return `<table class="p7-table">${thead}<tbody>${tbody}</tbody></table>`;
              }
              return `<p>${node.text.split('\n').map((l) => renderHtmlInline(l, ipaEnabled, monoCss)).join('<br />')}</p>`;
            })
            .join('\n');

        const p7FrameLhStyle =
          block.lineHeight !== undefined ? ` style="line-height: ${block.lineHeight};"` : '';
        let frameHtml = '';
        if (isSms && block.messages && block.messages.length > 0) {
          const cards = block.messages
            .map((m) => {
              const cls = m.speakerIndex === 1 ? 'right' : m.speakerIndex >= 2 ? 'third' : 'left';
              return `<div class="p7-sms-row ${cls}"><div class="p7-sms-card"${p7FrameLhStyle}><div class="p7-sms-sender">${escapeHtml(m.sender)}${m.time ? ` (${escapeHtml(m.time)})` : ''}</div><div>${renderHtmlInline(m.text, ipaEnabled, monoCss)}</div></div></div>`;
            })
            .join('\n');
          frameHtml = `<div class="p7-sms-bezel"><div class="p7-sms-screen">${block.docTitle ? `<div style="text-align:center;font-weight:700;">${renderHtmlInline(block.docTitle, ipaEnabled, monoCss)}</div>` : ''}${cards}</div></div>`;
        } else if (isChat && block.messages && block.messages.length > 0) {
          const items = block.messages
            .map(
              (m) =>
                `<div class="p7-chat-msg"><strong>${escapeHtml(m.sender)}</strong>${m.time ? ` [${escapeHtml(m.time)}]` : ''}<div style="padding-left:6pt;">${renderHtmlInline(m.text, ipaEnabled, monoCss)}</div></div>`
            )
            .join('\n');
          frameHtml = `<div class="p7-chat-win"><div class="p7-chat-bar">${escapeHtml(block.docTitle || 'Online Chat Discussion')}</div><div class="p7-chat-body"${p7FrameLhStyle}>${items}</div></div>`;
        } else {
          const starsHtml = block.starRating
            ? `<div class="p7-stars">${'★'.repeat(Math.floor(block.starRating.rating))}${'☆'.repeat(Math.max(0, block.starRating.max - Math.floor(block.starRating.rating)))}</div>`
            : '';
          const hdrHtml =
            block.emailHeaders.length > 0
              ? `<div class="p6-email-headers">${block.emailHeaders.map((h) => `<div class="p6-email-label">${escapeHtml(h.label)}</div><div>${renderHtmlInline(h.value, ipaEnabled, monoCss)}</div>`).join('')}</div>`
              : '';
          const headingParts = [
            starsHtml,
            block.docTitle ? `<div class="p7-doc-title">${renderHtmlInline(block.docTitle, ipaEnabled, monoCss)}</div>` : '',
            block.docSubtitle ? `<div class="p7-doc-subtitle">${renderHtmlInline(block.docSubtitle, ipaEnabled, monoCss)}</div>` : '',
            block.authorByline ? `<div class="p7-doc-byline">${renderHtmlInline(block.authorByline, ipaEnabled, monoCss)}</div>` : '',
          ].join('');
          const innerBody = `${hdrHtml}${headingParts}<div class="${block.twoColumn ? 'p7-two-col' : ''}">${renderNodesHtml()}</div>`;
          if (isWeb) {
            const menuHtml =
              block.menuItems && block.menuItems.length > 0
                ? `<div class="p7-menu-bar">${block.menuItems.map((m) => `<span class="${m.active ? 'p7-menu-active' : ''}">${escapeHtml(m.label)}</span>`).join('')}</div>`
                : '';
            const webBodyStyle =
              block.lineHeight !== undefined
                ? `padding:8.5pt 11pt;line-height:${block.lineHeight};`
                : config.part7LineHeight !== undefined
                ? `padding:8.5pt 11pt;line-height:${config.part7LineHeight};`
                : 'padding:8.5pt 11pt;';
            frameHtml = `<div class="p7-browser"><div class="p7-browser-bar"><span>&#9664; &#9654; &#8635;</span><div class="p7-browser-url">${escapeHtml(block.webUrl || 'https://www.example.com')}</div></div>${menuHtml}<div style="${webBodyStyle}">${innerBody}</div></div>`;
          } else {
            const extraCls = isCoupon ? ' p7-coupon' : isInvite ? ' p7-invitation' : isReceipt ? ' p7-receipt' : '';
            frameHtml = `<div class="p7-frame${extraCls}"${p7FrameLhStyle}>${innerBody}</div>`;
          }
        }
        return `  <section class="p7-passage-wrap">\n${leadInHtml}    ${frameHtml}\n  </section>`;
      }
      case 'part7-questions': {
        const renderQCol = (colItems: typeof block.items) =>
          colItems
            .map(
              (item) => `      <div class="p7-q-item">
        <div class="p6-q-num">${escapeHtml(item.number)}.</div>
        <div class="p6-q-opts">
          <div class="p7-q-stem">${renderHtmlInline(item.stem, ipaEnabled, monoCss)}</div>
          ${item.quotedSentence ? `<div class="p7-q-quote">${renderHtmlInline(item.quotedSentence, ipaEnabled, monoCss)}</div>` : ''}
          ${item.options
            .map(
              (o) =>
                `<div class="p6-opt-row"><div class="p6-opt-lbl">(${escapeHtml(o.label)})</div><div class="p6-opt-txt">${renderHtmlInline(o.text, ipaEnabled, monoCss)}</div></div>`
            )
            .join('\n          ')}
        </div>
      </div>`
            )
            .join('\n');
        if (intlTpl === 'toeic-1012') {
          return `  <section class="p7-questions p7-questions-vertical">\n${renderQCol(block.items)}\n  </section>`;
        }
        const splitIdx = Math.ceil(block.items.length / 2);
        return `  <section class="p7-questions">
    <div class="p7-q-col">
${renderQCol(block.items.slice(0, splitIdx))}
    </div>
    <div class="p7-q-col">
${renderQCol(block.items.slice(splitIdx))}
    </div>
  </section>`;
      }
      case 'part7-end':
        return `  <section class="p7-end-banner">${escapeHtml(block.text)}</section>`;
      case 'footnote-words': {
        const renderEntryHtml = (
          e: (typeof block.groups)[number]['entries'][number],
          qNum?: string
        ): string => {
          const syns: string[] = [];
          let cur = '';
          let d = 0;
          for (let c = 0; c < e.term.length; c++) {
            const ch = e.term[c];
            if (ch === '[') d++;
            else if (ch === ']' && d > 0) d--;
            if (d === 0 && ch === '=') {
              if (cur.trim()) syns.push(cur.trim());
              cur = '';
            } else {
              cur += ch;
            }
          }
          if (cur.trim()) syns.push(cur.trim());

          const qHtml = qNum ? `<span class="fw-qnum">${escapeHtml(qNum)}</span>` : '';
          const posHtml = e.pos ? `<span class="fw-pos">${escapeHtml(e.pos)}</span>` : '';
          const ipaHtml = e.ipa ? `<span class="fw-ipa">${escapeHtml(e.ipa)}</span>` : '';
          const meanHtml = e.meaning
            ? ` <span class="fw-meaning">${renderHtmlInline(e.meaning, ipaEnabled, monoCss)}</span>`
            : '';

          let termHtml = '';
          if (syns.length === 0) {
            termHtml = `${qHtml}${posHtml}${ipaHtml}`;
          } else if (syns.length === 1) {
            const single = syns[0];
            if (single.length <= 42) {
              termHtml = `<span class="fw-nowrap">${qHtml}<span class="fw-term">${renderHtmlInline(single, ipaEnabled, monoCss)}</span>${posHtml}${ipaHtml}</span>`;
            } else {
              termHtml = `${qHtml}<span class="fw-term">${renderHtmlInline(single, ipaEnabled, monoCss)}</span>${posHtml}${ipaHtml}`;
            }
          } else {
            termHtml = syns
              .map((s, sIdx) => {
                const isFirst = sIdx === 0;
                const isLast = sIdx === syns.length - 1;
                const inner = `${isFirst ? qHtml : ''}<span class="fw-term">${renderHtmlInline(s, ipaEnabled, monoCss)}</span>${isLast ? `${posHtml}${ipaHtml}` : ''}`;
                const wrapped = s.length <= 34 ? `<span class="fw-nowrap">${inner}</span>` : inner;
                return isFirst ? wrapped : ` <span class="fw-eq">=</span> ${wrapped}`;
              })
              .join('');
          }

          return `${termHtml}${meanHtml}`;
        };

        const fwLayout = block.layout ?? 'inline';
        if (fwLayout === '2col' || fwLayout === '3col') {
          const fwColCount = fwLayout === '3col' ? 3 : 2;
          const usePerQuestionCells =
            block.groups.some((g) => Boolean(g.questionNumber)) &&
            block.groups.length >= fwColCount;
          const cells: string[] = [];
          if (usePerQuestionCells) {
            block.groups.forEach((g) => {
              const qBadge = g.questionNumber
                ? `<span class="fw-qnum">${escapeHtml(g.questionNumber)}</span>`
                : '';
              const itemsHtml = g.entries
                .map((e, eIdx) => {
                  const isLast = eIdx === g.entries.length - 1;
                  return `<span class="${isLast ? 'fw-entry fw-last' : 'fw-entry'}">${renderEntryHtml(e)}</span>`;
                })
                .join(' ');
              cells.push(
                `      <div class="fw-qcell"><div>${qBadge}</div><div class="fw-qcell-body">${itemsHtml}</div></div>`
              );
            });
          } else {
            block.groups.forEach((g) => {
              g.entries.forEach((e, eIdx) => {
                cells.push(
                  `      <div class="fw-qcell-body">${renderEntryHtml(e, eIdx === 0 ? g.questionNumber : undefined)}</div>`
                );
              });
            });
          }
          return `  <section class="footnote-words-bar fw-grid-mode">
    <div class="footnote-words-header"><span class="footnote-words-pill">${escapeHtml(block.label || 'WORDS')}</span></div>
    <div class="footnote-words-grid ${fwLayout === '3col' ? 'fw-cols-3' : 'fw-cols-2'}">
${cells.join('\n')}
    </div>
  </section>`;
        }

        const parts: string[] = [];
        const totalG = block.groups.length;
        block.groups.forEach((g, gIdx) => {
          const isLastG = gIdx === totalG - 1;
          if (g.entries.length === 0 && g.questionNumber) {
            parts.push(
              `<span class="${isLastG ? 'fw-entry fw-last' : 'fw-entry fw-group-end'}"><span class="fw-qnum">${escapeHtml(g.questionNumber)}</span></span>`
            );
            return;
          }
          g.entries.forEach((e, eIdx) => {
            const isFirstInG = eIdx === 0;
            const isLastInG = eIdx === g.entries.length - 1;
            const isVeryLast = isLastG && isLastInG;
            const cls = isVeryLast
              ? 'fw-entry fw-last'
              : isLastInG
              ? 'fw-entry fw-group-end'
              : 'fw-entry';
            parts.push(
              `<span class="${cls}">${renderEntryHtml(e, isFirstInG ? g.questionNumber : undefined)}</span>`
            );
          });
        });
        return `  <section class="footnote-words-bar">
    <span class="footnote-words-pill">${escapeHtml(block.label || 'WORDS')}</span>
    <div class="footnote-words-flow">${parts.join(' ')}</div>
  </section>`;
      }
      case 'pagebreak':
        return '  <div class="manual-page-break"></div>';
    }
  };

  const renderFragmentToHtml = (frag: RenderedFragment): string => {
    switch (frag.kind) {
      case 'opening-header':
        return buildOpeningHeaderHtml();
      case 'paragraph-slice':
        return renderBlockToHtml({
          ...frag.block,
          text: frag.lines.join(' '),
        });
      case 'table-slice':
        return renderBlockToHtml({
          ...frag.block,
          rows: frag.rows,
        });
      case 'list':
        return renderBlockToHtml({
          ...frag.block,
          items: frag.items ?? frag.block.items,
          startNumber:
            frag.block.ordered && frag.startOffset
              ? (frag.block.startNumber ?? 1) + frag.startOffset
              : frag.block.startNumber,
        });
      case 'pagebreak-marker':
        return '';
      default:
        return renderBlockToHtml(frag.block);
    }
  };

  if (isPartialPageExport) {
    const hasNonCoverSelected = selectedPaginatedPages.some((p) => p.kind !== 'cover');
    let runningHeaderAdded = false;

    selectedPaginatedPages.forEach((page, pIdx) => {
      if (page.kind === 'cover') {
        bodyParts.push(buildCoverSectionHtml());
        return;
      }

      if (hasNonCoverSelected && !runningHeaderAdded) {
        bodyParts.push(buildRunningHeaderHtml());
        runningHeaderAdded = true;
      } else if (pIdx > 0 && selectedPaginatedPages[pIdx - 1].kind !== 'cover') {
        bodyParts.push('  <div class="manual-page-break"></div>');
      }

      if (page.kind === 'blank-verso') {
        return;
      }

      for (const frag of page.fragments) {
        const html = renderFragmentToHtml(frag);
        if (html) bodyParts.push(html);
      }
    });
  } else {
    const consolidatedHtmlBlocks = consolidateFootnoteWordsByPageBreak(
      parsed.blocks,
      !isManualBreakOnly
    );
    if (intlTpl === 'th-comic-green') {
      const blocks = consolidatedHtmlBlocks;
      let bi = 0;
      while (bi < blocks.length) {
        const b = blocks[bi];
        if (b.type === 'mcq') {
          const mcqRun: string[] = [];
          while (bi < blocks.length && blocks[bi].type === 'mcq') {
            mcqRun.push(renderBlockToHtml(blocks[bi]));
            bi++;
          }
          if (mcqRun.length >= 2) {
            bodyParts.push(`  <div class="comic-green-grid-2">\n${mcqRun.join('\n')}\n  </div>`);
          } else {
            bodyParts.push(mcqRun[0]);
          }
          continue;
        }
        const isPairable = (x?: (typeof blocks)[number]) =>
          x !== undefined && (x.type === 'callout' || x.type === 'example');
        if (isPairable(b) && isPairable(blocks[bi + 1])) {
          bodyParts.push(
            `  <div class="comic-green-grid-2">\n${renderBlockToHtml(b)}\n${renderBlockToHtml(blocks[bi + 1])}\n  </div>`
          );
          bi += 2;
          continue;
        }
        const html = renderBlockToHtml(b);
        if (html) bodyParts.push(html);
        bi++;
      }
    } else {
      for (const block of consolidatedHtmlBlocks) {
        const html = renderBlockToHtml(block);
        if (html) bodyParts.push(html);
      }
    }
  }

  const watermarkHtml = config.watermarkEnabled
    ? `  <div class="watermark-fixed" aria-hidden="true">
    <div class="watermark-fixed-inner">
      ${
        (config.watermarkMode ?? 'image') === 'image' && wmImageSrc
          ? `<img src="${escapeHtml(wmImageSrc)}" alt="" />`
          : `<span class="watermark-fixed-text">${escapeHtml(config.watermarkText || config.brandName || 'TOEIC 1012')}</span>`
      }
    </div>
  </div>\n`
    : '';

  const pageRangeBadge =
    isPartialPageExport && selectedPageNums
      ? ` · Trang xuất: ${formatPageSelectionLabel(selectedPageNums)} (${selectedPageNums.length}/${totalPaginatedPages} trang)`
      : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(config.bookTitle)}${pageRangeBadge ? ` (${escapeHtml(formatPageSelectionLabel(selectedPageNums || []))})` : ''}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,400;1,600&family=Dancing+Script:wght@600;700&family=Fredoka:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Inter:wght@400;500;600;700;800&family=Itim&family=JetBrains+Mono:wght@400;500;600&family=Lexend:wght@400;500;600;700;800&family=Lora:ital,wght@0,400;0,600;0,700;1,400;1,600&family=Mali:wght@400;500;600;700&family=Merriweather:ital,wght@0,400;0,700;0,900;1,400;1,700&family=Montserrat:wght@600;700;800&family=Noto+Sans:ital,wght@0,400;0,600;0,700;1,400&family=Noto+Serif:ital,wght@0,400;0,600;0,700;1,400&family=Nunito:wght@400;500;600;700&family=Patrick+Hand&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Quicksand:wght@400;500;600;700&family=Source+Serif+4:ital,wght@0,400;0,600;0,700;1,400&family=Tinos:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet" />
  <style>
${css}
  </style>
</head>
<body>
${watermarkHtml}  <div class="print-toolbar">
    <div class="print-toolbar-meta">${escapeHtml(config.seriesTitle)} · Khổ ${config.paperSize} · ${escapeHtml(config.printMode)}${escapeHtml(pageRangeBadge)}</div>
    <button type="button" class="print-btn" onclick="window.print()">In / Lưu PDF</button>
  </div>

  <main class="book-sheet tpl-${intlTpl}">
${bodyParts.join('\n\n')}
  </main>
</body>
</html>`;
}

export function generateLatexExport(
  parsed: ParsedManuscript,
  config: BookConfig
): string {
  const dim = PAPER_DIMENSIONS[config.paperSize];
  const isDuplex = config.printMode === 'In 2 mặt đóng gáy';
  const margins = isDuplex ? dim.marginsDuplex : dim.marginsDigital;
  const pairing = resolveEffectiveFontPairing(config);
  const typo = getTypographicScale(config);
  const colors = resolveEffectiveColors(config);
  const ipaEnabled = config.ipaFontEnabled ?? true;

  const textHex = colors.textCol.replace('#', '').toUpperCase();
  const primaryHex = colors.primaryCol.replace('#', '').toUpperCase();
  const secondaryHex = colors.secondaryCol.replace('#', '').toUpperCase();
  const accentHex = colors.accentCol.replace('#', '').toUpperCase();
  const boxBgHex = colors.boxBgCol.replace('#', '').toUpperCase();
  const warnBgHex = colors.warningBgCol.replace('#', '').toUpperCase();
  const borderHex = colors.borderCol.replace('#', '').toUpperCase();
  const chapTitleHex = colors.chapterTitleCol.replace('#', '').toUpperCase();
  const h2Hex = colors.h2Col.replace('#', '').toUpperCase();
  const h3Hex = colors.h3Col.replace('#', '').toUpperCase();

  const bodyLeadPt = Math.round(typo.bodyPt * config.lineHeight * 10) / 10;
  const h1LeadPt = Math.round(typo.h1Pt * 1.25 * 10) / 10;
  const h2LeadPt = Math.round(typo.h2Pt * 1.28 * 10) / 10;
  const h3LeadPt = Math.round(typo.h3Pt * 1.3 * 10) / 10;

  const geometryOptions = isDuplex
    ? `  paperwidth=${dim.widthMm}mm,
  paperheight=${dim.heightMm}mm,
  twoside,
  top=${margins.top}mm,
  bottom=${margins.bottom}mm,
  inner=${margins.inner}mm,
  outer=${margins.outer}mm,
  bindingoffset=6mm`
    : `  paperwidth=${dim.widthMm}mm,
  paperheight=${dim.heightMm}mm,
  oneside,
  top=${config.paperSize === 'A4' ? 20 : margins.top}mm,
  right=${config.paperSize === 'A4' ? 18 : margins.outer}mm,
  bottom=${config.paperSize === 'A4' ? 22 : margins.bottom}mm,
  left=${config.paperSize === 'A4' ? 22 : margins.inner}mm`;

  const coverTex = config.showCoverPage
    ? `\\begin{titlepage}
  \\thispagestyle{empty}
  \\vspace*{20mm}
  {\\sffamily\\bfseries\\small\\color{BlueSub}\\MakeUppercase{${escapeLatex(config.publicationType)} · ${escapeLatex(config.seriesTitle)}}}\\\\[8mm]
  {\\headingfont\\bfseries\\fontsize{${typo.coverTitlePt}pt}{${Math.round(typo.coverTitlePt * 1.2 * 10) / 10}pt}\\selectfont\\color{ChapTitleCol} ${escapeLatex(config.bookTitle)}\\par}
  \\vspace{6mm}
  ${config.subtitle ? `{\\large\\color{InkDark} ${escapeLatex(config.subtitle)}\\par}` : ''}
  \\vfill
  {\\color{NavyMain}\\rule{\\textwidth}{1.2pt}}\\\\[5mm]
  ${config.author ? `{\\normalsize\\textbf{${escapeLatex(config.author)}}\\\\}\n` : ''}${config.publisher ? `{\\normalsize ${escapeLatex(config.publisher)}\\\\}\n` : ''}${config.publishDate ? `{\\small ${escapeLatex(config.publishDate)}}` : ''}
\\end{titlepage}
${isDuplex && config.startChapterOnRecto ? '\\cleardoublepage' : '\\clearpage'}`
    : '';

  const useCenteredChapterLatex =
    config.chapterStyle === 'academic-centered' && parsed.chapters.length > 0;

  const openingTex =
    config.openingStyle === 'academic-header' && !useCenteredChapterLatex
      ? `\\thispagestyle{empty}
\\begin{center}
  {\\color{NavyMain}\\rule{\\textwidth}{1.2pt}}\\\\[8pt]
  {\\headingfont\\bfseries\\fontsize{${typo.coverTitlePt}pt}{${Math.round(typo.coverTitlePt * 1.2 * 10) / 10}pt}\\selectfont\\color{ChapTitleCol} ${escapeLatex(config.bookTitle)}\\par}
  \\vspace{5pt}
  ${config.author ? `{\\rmfamily\\itshape\\normalsize\\color{NavyMain} ${escapeLatex(config.author)}\\par}` : ''}
  ${config.publishDate ? `\\vspace{2pt}{\\rmfamily\\small\\color{BlueSub} ${escapeLatex(config.publishDate)}\\par}` : ''}
  \\vspace{6pt}
  {\\color{NavyMain}\\rule{\\textwidth}{1.2pt}}
\\end{center}
\\vspace{10pt}`
      : '';

  const chapterTitleFormatTex =
    config.chapterStyle === 'academic-centered'
      ? `% Định dạng đầu chương Giáo trình: Canh giữa, kẹp 2 đường kẻ navy 1.2pt + Giảng viên + Ngày tháng
\\titleformat{\\chapter}[display]
  {\\centering\\color{NavyMain}\\rule{\\textwidth}{1.2pt}\\\\[6pt]}
  {\\sffamily\\bfseries\\fontsize{${typo.metaPt}pt}{11pt}\\selectfont\\color{BlueSub}\\MakeUppercase{\\chaptertitlename\\ \\thechapter}}
  {3pt}
  {\\headingfont\\bfseries\\fontsize{${typo.h1Pt}pt}{${h1LeadPt}pt}\\selectfont\\color{ChapTitleCol}}
  [\\vspace{4pt}${config.author ? `{\\rmfamily\\itshape\\normalsize\\color{NavyMain} ${escapeLatex(config.author)}\\par}` : ''}${config.publishDate ? `\\vspace{2pt}{\\rmfamily\\small\\color{BlueSub} ${escapeLatex(config.publishDate)}\\par}` : ''}\\vspace{6pt}{\\color{NavyMain}\\rule{\\textwidth}{1.2pt}}]`
      : config.chapterStyle === 'numbered-outline'
      ? `% Định dạng đề mục cấp 1 dạng số thứ tự (1., 2., ...) + đường kẻ ngang 1pt
\\titleformat{\\chapter}[hang]
  {\\raggedright\\headingfont\\bfseries\\fontsize{${typo.h1Pt}pt}{${h1LeadPt}pt}\\selectfont\\color{ChapTitleCol}}
  {\\color{NavyMain}\\thechapter.}
  {0.5em}
  {}
  [\\vspace{4pt}{\\color{NavyMain}\\hrule height 1pt}]`
      : `% Định dạng tiêu đề chương 2 dòng xếp chồng + đường kẻ ngang 1pt
\\titleformat{\\chapter}[display]
  {\\raggedright}
  {\\sffamily\\bfseries\\fontsize{${typo.metaPt}pt}{11pt}\\selectfont\\color{BlueSub}\\MakeUppercase{\\chaptertitlename\\ \\thechapter}}
  {2pt}
  {\\headingfont\\bfseries\\fontsize{${typo.h1Pt}pt}{${h1LeadPt}pt}\\selectfont\\color{ChapTitleCol}}
  [\\vspace{4pt}{\\color{NavyMain}\\hrule height 1pt}]`;

  const defaultBodyAlignLatex: TextAlignment = config.bodyTextAlign ?? 'justify';
  const defaultHeadingAlignLatex: 'left' | 'center' | 'right' =
    config.headingTextAlign ?? 'left';
  const latexAlignCmd = (a?: 'left' | 'center' | 'right'): string =>
    a === 'center' ? '\\centering' : a === 'right' ? '\\raggedleft' : '\\raggedright';
  const bodyAlignCmdLatex =
    defaultBodyAlignLatex === 'center'
      ? '\\Centering'
      : defaultBodyAlignLatex === 'right'
      ? '\\RaggedLeft'
      : defaultBodyAlignLatex === 'left'
      ? '\\RaggedRight'
      : '';
  const allowIndentLatex =
    config.paragraphStyle === 'indented' &&
    defaultBodyAlignLatex !== 'center' &&
    defaultBodyAlignLatex !== 'right';

  const preamble = `% Biên dịch bằng XeLaTeX hoặc LuaLaTeX để hỗ trợ Unicode Tiếng Việt & IPA hoàn hảo
\\documentclass[${typo.bodyPt >= 12 ? '12pt' : typo.bodyPt >= 11 ? '11pt' : '10pt'},${isDuplex ? 'twoside,openright' : 'oneside'}]{book}

\\usepackage{fontspec}
\\usepackage[vietnamese]{babel}
\\usepackage${colors.isCmyk ? '[cmyk]' : ''}{xcolor}
\\setmainfont{${pairing.bodyFont}}${pairing.id === 'times-new-roman' ? ' % Hoặc thay bằng Tinos trên Linux' : ''}
\\setsansfont{${pairing.labelSansFont}}
\\newfontfamily\\headingfont{${pairing.headingFont}}
\\newfontfamily\\ipafont{Noto Sans} % Hỗ trợ ký tự IPA đầy đủ (hoặc Charis SIL / Doulos SIL)
${pairing.monoFont ? `\\setmonofont{${pairing.monoFont}}` : ''}

% Bảng màu chuẩn xuất bản (${config.printPurpose ?? 'screen-color'})
\\definecolor{InkDark}{HTML}{${textHex}}
\\definecolor{NavyMain}{HTML}{${primaryHex}}
\\definecolor{BlueSub}{HTML}{${secondaryHex}}
\\definecolor{AccentWarn}{HTML}{${accentHex}}
\\definecolor{ChapTitleCol}{HTML}{${chapTitleHex}}
\\definecolor{H2Col}{HTML}{${h2Hex}}
\\definecolor{H3Col}{HTML}{${h3Hex}}
\\definecolor{BoxBg}{HTML}{${boxBgHex}}
\\definecolor{WarnBg}{HTML}{${warnBgHex}}
\\definecolor{BorderGray}{HTML}{${borderHex}}

\\usepackage[
${geometryOptions}
]{geometry}

\\usepackage{setspace}
\\usepackage{ragged2e}
\\setstretch{${config.lineHeight}}

% Quy tắc 1: Chống dòng lẻ tuyệt đối ở preamble
\\clubpenalty=10000
\\widowpenalty=10000
\\displaywidowpenalty=10000
\\raggedbottom

% Quy tắc 2: Gắn kết tiêu đề bằng needspace (\\Needspace{5\\baselineskip})
\\usepackage{needspace}
\\usepackage{titlesec}

${chapterTitleFormatTex}
\\titleformat*{\\section}{${latexAlignCmd(defaultHeadingAlignLatex)}\\headingfont\\bfseries\\fontsize{${typo.h2Pt}pt}{${h2LeadPt}pt}\\selectfont\\color{H2Col}}
\\titleformat*{\\subsection}{${latexAlignCmd(defaultHeadingAlignLatex)}\\headingfont\\bfseries\\fontsize{${typo.h3Pt}pt}{${h3LeadPt}pt}\\selectfont\\color{H3Col}}

\\titlespacing*{\\chapter}{0pt}{4mm}{10pt}
${
  (config.listBulletStyle ?? 'dash') === 'dash'
    ? '\\renewcommand{\\labelitemi}{\\textendash}'
    : (config.listBulletStyle ?? 'dash') === 'none'
    ? '\\renewcommand{\\labelitemi}{}'
    : ''
}
\\titlespacing*{\\section}{0pt}{${typo.h2BeforePt}pt}{${typo.h2AfterPt}pt}
\\titlespacing*{\\subsection}{0pt}{${typo.h3BeforePt}pt}{${typo.h3AfterPt}pt}

% Quy tắc phân đoạn
${
  !allowIndentLatex
    ? `\\setlength{\\parindent}{0pt}\n\\setlength{\\parskip}{${typo.paraAfterPt}pt}`
    : '\\setlength{\\parindent}{6mm}\n\\setlength{\\parskip}{0pt}'
}

\\usepackage[most]{tcolorbox}
\\usepackage{longtable}
\\usepackage{caption}
\\usepackage{booktabs}
\\usepackage{array}
\\usepackage{fancyhdr}

\\pagestyle{fancy}
\\fancyhf{}
\\fancyhead[L]{\\parbox[b]{0.68\\textwidth}{\\sffamily\\bfseries\\scriptsize\\color{NavyMain}${escapeLatex(config.seriesTitle.toUpperCase())}\\\\\\rmfamily\\itshape\\scriptsize\\color{BlueSub}${escapeLatex(config.seriesSubline)}}}
\\fancyhead[R]{\\sffamily\\bfseries\\scriptsize\\color{NavyMain}${escapeLatex(config.brandName)}}
\\fancyfoot[C]{\\small\\thepage}
\\renewcommand{\\headrulewidth}{0.5pt}
\\renewcommand{\\headrule}{\\hbox to\\headwidth{\\color{BorderGray}\\leaders\\hrule height \\headrulewidth\\hfill}}

\\fancypagestyle{plain}{
  \\fancyhf{}
  ${config.chapterOpenerPageNumber ? '\\fancyfoot[C]{\\small\\thepage}' : ''}
  \\renewcommand{\\headrulewidth}{0pt}
}

\\setcounter{secnumdepth}{3}
\\setcounter{tocdepth}{3}

\\begin{document}
\\fontsize{${config.fontSizePt}pt}{${bodyLeadPt}pt}\\selectfont
\\color{InkDark}
${bodyAlignCmdLatex ? `${bodyAlignCmdLatex}\n` : ''}${config.pageNumberStart && config.pageNumberStart !== 1 ? `\\setcounter{page}{${Math.max(1, Math.round(config.pageNumberStart))}}\n` : ''}
${coverTex}

${openingTex}
`;

  const body: string[] = [];
  let firstChapter = true;
  const autoNumEnabled = config.autoNumberHeadings !== false;
  const isManualBreakOnlyLatex = (config.pageBreakMode ?? 'manual') === 'manual';

  const wrapLatexAlign = (tex: string, align?: TextAlignment): string => {
    if (!align) return tex;
    if (align === 'center') return `\\begin{center}\n${tex}\n\\end{center}`;
    if (align === 'right') return `\\begin{flushright}\n${tex}\n\\end{flushright}`;
    if (align === 'left') return `\\begin{flushleft}\n${tex}\n\\end{flushleft}`;
    return `{\\justifying\n${tex}\n\\par}`;
  };

  const consolidatedLatexBlocks = consolidateFootnoteWordsByPageBreak(
    parsed.blocks,
    !isManualBreakOnlyLatex
  );
  for (const block of consolidatedLatexBlocks) {
    switch (block.type) {
      case 'summary': {
        const sumAlign =
          block.align === 'center'
            ? '\\centering '
            : block.align === 'right'
            ? '\\raggedleft '
            : block.align === 'left'
            ? '\\raggedright '
            : '';
        body.push(`\\begin{center}
\\begin{tcolorbox}[width=0.88\\textwidth,arc=0pt,outer arc=0pt,colback=BoxBg,colframe=BorderGray,boxrule=0.75pt,breakable=false]
  \\begin{center}\\textbf{\\color{NavyMain}${escapeLatex(block.title)}}\\end{center}
  ${sumAlign}${block.lines.map((l) => renderLatexInline(l, ipaEnabled)).join('\\\\\n  ')}
\\end{tcolorbox}
\\end{center}`);
        break;
      }
      case 'chapter': {
        const isFirstChap = firstChapter;
        firstChapter = false;
        const openerStyle = config.chapterOpenerPageNumber
          ? '\\thispagestyle{plain}'
          : '\\thispagestyle{empty}';
        const chapCmd =
          block.customLabel !== undefined
            ? `\\chapter*{${escapeLatex(
                block.customLabel ? `${block.customLabel}: ${block.title}` : block.title
              )}}\\addcontentsline{toc}{chapter}{${escapeLatex(block.title)}}`
            : `\\chapter{${escapeLatex(block.title)}}`;
        if (isManualBreakOnlyLatex) {
          body.push(
            `\\begingroup\\let\\clearpage\\relax\\let\\cleardoublepage\\relax${chapCmd}\\endgroup\n${openerStyle}`
          );
        } else {
          const chapBreak =
            isFirstChap && config.openingStyle === 'academic-header'
              ? '\\Needspace{8\\baselineskip}'
              : isDuplex && config.startChapterOnRecto
              ? '\\cleardoublepage'
              : '\\clearpage';
          body.push(`${chapBreak}\n${chapCmd}\n${openerStyle}`);
        }
        break;
      }
      case 'h2': {
        const needPrefix = isManualBreakOnlyLatex ? '' : '\\Needspace{5\\baselineskip}\n';
        const secCmd =
          block.customNumber !== undefined
            ? `${needPrefix}\\section*{${renderLatexInline(
                block.customNumber
                  ? `${block.customNumber} ${block.cleanTitle}`
                  : block.cleanTitle,
                ipaEnabled
              )}}`
            : autoNumEnabled
            ? `${needPrefix}\\section{${renderLatexInline(block.cleanTitle, ipaEnabled)}}`
            : `${needPrefix}\\section*{${renderLatexInline(block.text, ipaEnabled)}}`;
        if (block.align && block.align !== 'justify') {
          body.push(
            `{\\titleformat*{\\section}{${latexAlignCmd(block.align)}\\headingfont\\bfseries\\fontsize{${typo.h2Pt}pt}{${h2LeadPt}pt}\\selectfont\\color{H2Col}}\n${secCmd}}`
          );
        } else {
          body.push(secCmd);
        }
        break;
      }
      case 'h3': {
        const needPrefix = isManualBreakOnlyLatex ? '' : '\\Needspace{5\\baselineskip}\n';
        const subCmd =
          block.customNumber !== undefined
            ? `${needPrefix}\\subsection*{${renderLatexInline(
                block.customNumber
                  ? `${block.customNumber} ${block.cleanTitle}`
                  : block.cleanTitle,
                ipaEnabled
              )}}`
            : autoNumEnabled
            ? `${needPrefix}\\subsection{${renderLatexInline(block.cleanTitle, ipaEnabled)}}`
            : `${needPrefix}\\subsection*{${renderLatexInline(block.text, ipaEnabled)}}`;
        if (block.align && block.align !== 'justify') {
          body.push(
            `{\\titleformat*{\\subsection}{${latexAlignCmd(block.align)}\\headingfont\\bfseries\\fontsize{${typo.h3Pt}pt}{${h3LeadPt}pt}\\selectfont\\color{H3Col}}\n${subCmd}}`
          );
        } else {
          body.push(subCmd);
        }
        break;
      }
      case 'paragraph':
        body.push(wrapLatexAlign(renderLatexInline(block.text, ipaEnabled), block.align));
        break;
      case 'callout': {
        const charLen = block.lines.join(' ').length;
        const breakable = isManualBreakOnlyLatex || charLen > 1100 ? 'true' : 'false';
        const isWarn = block.semanticTone === 'warning';
        const bg = isWarn ? 'WarnBg' : 'BoxBg';
        const colTitle = isWarn ? 'AccentWarn' : 'NavyMain';
        const cAlign =
          block.align === 'center'
            ? '\\centering\n'
            : block.align === 'right'
            ? '\\raggedleft\n'
            : block.align === 'justify'
            ? '\\justifying\n'
            : '';
        const calloutHeading =
          block.kind && block.title
            ? `${block.kind}: ${block.title}`
            : block.kind || block.title;
        body.push(`\\begin{tcolorbox}[arc=0pt,breakable=${breakable},colback=${bg},colframe=${colTitle},leftrule=2.5pt,toprule=0.6pt,rightrule=0.6pt,bottomrule=0.6pt,coltitle=white,colbacktitle=${colTitle}${calloutHeading ? `,title={${escapeLatex(calloutHeading)}}` : ''}]
${cAlign}${block.lines.map((l) => renderLatexInline(l, ipaEnabled)).join('\\\\\n')}
\\end{tcolorbox}`);
        break;
      }
      case 'quote': {
        const qAlign =
          block.align === 'left' || block.styleVariant === 'minimal'
            ? ''
            : block.align === 'right'
            ? '\\raggedleft\n'
            : '\\centering\n';
        const qLines = block.lines
          .map((l) => (/^-{3,}$/.test(l.trim()) ? '\\vspace{4pt}' : renderLatexInline(l, ipaEnabled)))
          .join('\\\\\n');
        const qAttr = block.attribution
          ? `\n\\par\\vspace{4pt}\\raggedleft\\small\\textit{— ${renderLatexInline(block.attribution, ipaEnabled)}}`
          : '';
        body.push(`\\begin{tcolorbox}[arc=2pt,colback=BoxBg,colframe=NavyMain,toprule=1.2pt,bottomrule=1.2pt,leftrule=0.5pt,rightrule=0.5pt]
${qAlign}{\\itshape\\large ${qLines}}${qAttr}
\\end{tcolorbox}`);
        break;
      }
      case 'formula':
        body.push(
          isManualBreakOnlyLatex
            ? `\\begin{equation}
${block.expression}
\\end{equation}`
            : `\\Needspace{4\\baselineskip}
\\begin{samepage}
\\begin{equation}
${block.expression}
\\end{equation}
\\end{samepage}`
        );
        break;
      case 'example': {
        const charLen = block.lines.join(' ').length;
        const breakable = isManualBreakOnlyLatex || charLen > 1100 ? 'true' : 'false';
        const exAlign =
          block.align === 'center'
            ? '\\centering\n'
            : block.align === 'right'
            ? '\\raggedleft\n'
            : block.align === 'justify'
            ? '\\justifying\n'
            : '';
        const exLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Ví dụ ${block.autoNumber}`;
        const exHeader =
          exLabel && block.title
            ? `${exLabel}: ${block.title}`
            : exLabel || block.title;
        body.push(`\\begin{tcolorbox}[arc=0pt,breakable=${breakable},colback=white,colframe=BorderGray${exHeader ? `,title={${escapeLatex(exHeader)}}` : ''}]
${exAlign}${block.lines.map((l) => renderLatexInline(l, ipaEnabled)).join('\\\\\n')}
\\end{tcolorbox}`);
        break;
      }
      case 'figure': {
        const figCaptionTex =
          block.customLabel !== undefined
            ? `\\caption*{${escapeLatex(
                block.customLabel
                  ? `${block.customLabel}${block.caption ? `: ${block.caption}` : ''}`
                  : block.caption
              )}}`
            : `\\caption{${escapeLatex(block.caption)}}`;
        body.push(`\\begin{figure}[htbp]
  \\centering
  \\fbox{\\parbox{0.92\\textwidth}{\\raggedright\\small ${escapeLatex(block.description)}}}
  ${figCaptionTex}
\\end{figure}`);
        break;
      }
      case 'table': {
        const tblLayout = config.tableLayouts?.[block.autoNumber];
        const tblLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Bảng ${block.autoNumber}`;
        const fullCaption =
          tblLabel && block.caption
            ? `${tblLabel}: ${block.caption}`
            : tblLabel || block.caption;
        const contentW =
          dim.widthMm -
          (isDuplex ? margins.inner + margins.outer : 40);
        const tblWidthRatio = (tblLayout?.tableWidthPct ?? 100) / 100;
        const smart = computeSmartTableSizing(block.headers, block.rows);
        const hasCustomCols = Boolean(
          tblLayout?.colWidthsPct &&
            tblLayout.colWidthsPct.length === block.headers.length
        );
        const effectiveCols = hasCustomCols
          ? tblLayout!.colWidthsPct!
          : smart.colWidthsPct;
        const colSpec = effectiveCols
          .map((w, cIdx) => {
            const colMm = Math.max(
              9,
              Math.round((contentW * tblWidthRatio * (w / 100) - 3.5) * 10) / 10
            );
            const ca = tblLayout?.colAligns?.[cIdx] ?? smart.defaultAligns[cIdx];
            if (ca === 'center') return `>{\\centering\\arraybackslash}p{${colMm}mm}`;
            if (ca === 'right') return `>{\\raggedleft\\arraybackslash}p{${colMm}mm}`;
            return `p{${colMm}mm}`;
          })
          .join(' ');
        const headerRow = block.headers.map((h) => renderLatexInline(h, ipaEnabled)).join(' & ') + ' \\\\';
        const dataRows = block.rows
          .map((r, rIdx) => {
            const rowH = tblLayout?.rowHeightsMm?.[rIdx];
            const rowEnd = rowH ? ` \\\\[${Math.max(0, Math.round((rowH - 6) * 10) / 10)}mm]` : ' \\\\';
            return r.map((c) => renderLatexInline(c, ipaEnabled)).join(' & ') + rowEnd;
          })
          .join('\n');
        const captionLine =
          block.customLabel !== undefined
            ? `\\caption*{${escapeLatex(fullCaption)}} \\\\`
            : `\\caption{${escapeLatex(block.caption)}} \\\\`;
        const contLabel = tblLabel || `Bảng ${block.autoNumber}`;
        body.push(`\\begin{longtable}{${colSpec}}
${captionLine}
\\toprule
${headerRow}
\\midrule
\\endfirsthead
\\multicolumn{${block.headers.length}}{l}{\\small\\textit{(Tiếp theo ${escapeLatex(contLabel)})}} \\\\
\\toprule
${headerRow}
\\midrule
\\endhead
\\bottomrule
\\endfoot
${dataRows}
\\end{longtable}`);
        break;
      }
      case 'mcq': {
        const qDisplay =
          block.customLabel !== undefined
            ? block.customLabel
              ? `${block.customLabel} ${block.questionBody ?? ''}`.trim()
              : block.questionBody ?? block.question
            : block.question;
        body.push(
          wrapLatexAlign(
            isManualBreakOnlyLatex
              ? `\\noindent\\textbf{${renderLatexInline(qDisplay, ipaEnabled)}}
\\begin{itemize}
${block.options.map((o) => `  \\item[${escapeLatex(o.label)}.] ${renderLatexInline(o.text, ipaEnabled)}`).join('\n')}
\\end{itemize}`
              : `\\Needspace{5\\baselineskip}
\\begin{samepage}
\\noindent\\textbf{${renderLatexInline(qDisplay, ipaEnabled)}}
\\begin{itemize}
${block.options.map((o) => `  \\item[${escapeLatex(o.label)}.] ${renderLatexInline(o.text, ipaEnabled)}`).join('\n')}
\\end{itemize}
\\end{samepage}`,
            block.align
          )
        );
        break;
      }
      case 'list': {
        if (block.customMarkers && block.customMarkers.length > 0) {
          body.push(
            wrapLatexAlign(
              `\\begin{itemize}
${block.items
  .map((it, idx) => {
    const mk = block.customMarkers?.[idx] ?? '';
    return `  \\item[${escapeLatex(mk)}] ${renderLatexInline(it, ipaEnabled)}`;
  })
  .join('\n')}
\\end{itemize}`,
              block.align
            )
          );
          break;
        }
        const env = block.ordered ? 'enumerate' : 'itemize';
        const startCmd =
          block.ordered && block.startNumber && block.startNumber !== 1
            ? `\n  \\setcounter{enumi}{${block.startNumber - 1}}`
            : '';
        body.push(
          wrapLatexAlign(
            `\\begin{${env}}${startCmd}
${block.items.map((it) => `  \\item ${renderLatexInline(it, ipaEnabled)}`).join('\n')}
\\end{${env}}`,
            block.align
          )
        );
        break;
      }
      case 'parallel':
        body.push(`\\begin{tcolorbox}[arc=2pt,colback=BoxBg,colframe=BorderGray,title={${escapeLatex(block.title || 'Song ngữ EN – VI')}}]
\\begin{tabular}{p{0.46\\textwidth}|p{0.46\\textwidth}}
${block.pairs
  .map((p) => `${renderLatexInline(p.left, ipaEnabled)} & ${renderLatexInline(p.right, ipaEnabled)} \\\\`)
  .join('\n')}
\\end{tabular}
\\end{tcolorbox}`);
        break;
      case 'part6-header':
        body.push(`\\noindent{\\Large\\bfseries\\color{PrimaryColor} PART 6}${
          block.testLabel ? ` \\hfill \\textbf{${escapeLatex(block.testLabel)}}` : ''
        }\\\\[4pt]
\\noindent ${renderLatexInline(block.directions, ipaEnabled)}\\\\[4pt]
\\hrule\\vspace{6pt}`);
        break;
      case 'part6-passage': {
        const fmtRange = block.questionRange.replace(/\s*[-–—]\s*/g, '--');
        const innerLines: string[] = [];
        if (block.webBreadcrumb) {
          innerLines.push(`\\noindent{\\small\\textbf{${renderLatexInline(block.webBreadcrumb, ipaEnabled)}}}\\\\[4pt]\\hrule\\vspace{4pt}`);
        }
        if (block.docTitle) {
          innerLines.push(`\\begin{center}\\textbf{${renderLatexInline(block.docTitle, ipaEnabled)}}\\end{center}`);
        }
        if (block.emailHeaders.length > 0) {
          innerLines.push(
            `\\begin{tabular}{@{}l p{0.78\\textwidth}@{}}\n${block.emailHeaders
              .map((h) => `\\textbf{${escapeLatex(h.label)}} & ${renderLatexInline(h.value, ipaEnabled)} \\\\`)
              .join('\n')}\n\\end{tabular}\\\\[4pt]\\hrule\\vspace{6pt}`
          );
        }
        const p6EffectiveLh = block.lineHeight ?? config.part6LineHeight ?? 2.45;
        const p6LatexStretch = Math.max(1.0, p6EffectiveLh / 1.2).toFixed(2);
        innerLines.push(
          `{\\linespread{${p6LatexStretch}}\\selectfont\n${block.paragraphs.map((p) => renderLatexInline(p, ipaEnabled)).join('\n\n\\vspace{6pt}\n')}\n\\par}`
        );
        body.push(`\\noindent\\textbf{Questions ${escapeLatex(fmtRange)} refer to the following ${escapeLatex(block.textType)}.}
\\begin{tcolorbox}[arc=0pt,colback=white,colframe=black,boxrule=0.8pt]
${innerLines.join('\n')}
\\end{tcolorbox}`);
        break;
      }
      case 'part6-questions': {
        const splitIdx = Math.ceil(block.items.length / 2);
        const renderLatexCol = (colItems: typeof block.items) =>
          colItems
            .map(
              (item) => `\\noindent\\begin{tabular}{@{}p{0.9cm}@{}p{0.75cm}@{}p{\\dimexpr\\linewidth-1.65cm\\relax}@{}}
${item.options
  .map(
    (o, oIdx) =>
      `${oIdx === 0 ? `\\textbf{${escapeLatex(item.number)}.}` : ''} & (${escapeLatex(o.label)}) & ${renderLatexInline(o.text, ipaEnabled)} \\\\`
  )
  .join('\n')}
\\end{tabular}\\\\[6pt]`
            )
            .join('\n');
        body.push(`\\noindent\\begin{minipage}[t]{0.48\\textwidth}
${renderLatexCol(block.items.slice(0, splitIdx))}
\\end{minipage}\\hfill
\\begin{minipage}[t]{0.48\\textwidth}
${renderLatexCol(block.items.slice(splitIdx))}
\\end{minipage}`);
        break;
      }
      case 'part7-header':
        body.push(`\\noindent{\\Large\\bfseries\\color{PrimaryColor} PART 7}${
          block.testLabel ? ` \\hfill \\textbf{${escapeLatex(block.testLabel)}}` : ''
        }\\\\[4pt]
\\noindent ${renderLatexInline(block.directions, ipaEnabled)}\\\\[4pt]
\\hrule\\vspace{6pt}`);
        break;
      case 'part7-cluster':
        body.push(
          `\\noindent\\textbf{Questions ${escapeLatex(block.questionRange.replace(/\s*[-–—]\s*/g, '--'))} refer to the following ${escapeLatex(block.textType)}.}\\vspace{4pt}`
        );
        break;
      case 'part7-passage': {
        const innerLines: string[] = [];
        if (block.webUrl) {
          innerLines.push(`\\noindent{\\small\\texttt{${escapeLatex(block.webUrl)}}}\\\\[3pt]\\hrule\\vspace{4pt}`);
        }
        if (block.docTitle) {
          innerLines.push(`\\begin{center}\\textbf{${renderLatexInline(block.docTitle, ipaEnabled)}}\\end{center}`);
        }
        if (block.emailHeaders.length > 0) {
          innerLines.push(
            `\\begin{tabular}{@{}l p{0.78\\textwidth}@{}}\n${block.emailHeaders
              .map((h) => `\\textbf{${escapeLatex(h.label)}} & ${renderLatexInline(h.value, ipaEnabled)} \\\\`)
              .join('\n')}\n\\end{tabular}\\\\[4pt]\\hrule\\vspace{5pt}`
          );
        }
        if (block.messages && block.messages.length > 0) {
          for (const m of block.messages) {
            innerLines.push(
              `\\noindent\\textbf{${escapeLatex(m.sender)}${m.time ? ` (${escapeLatex(m.time)})` : ''}:} ${renderLatexInline(m.text, ipaEnabled)}\\\\[4pt]`
            );
          }
        }
        for (const node of block.bodyNodes) {
          if (node.kind === 'paragraph') {
            innerLines.push(renderLatexInline(node.text, ipaEnabled) + '\n');
          } else if (node.kind === 'list') {
            innerLines.push(
              `\\begin{itemize}\n${node.items.map((it) => `  \\item ${renderLatexInline(it, ipaEnabled)}`).join('\n')}\n\\end{itemize}`
            );
          } else if (node.kind === 'signature') {
            innerLines.push(`\\textit{${escapeLatex(node.name)}}\\\\[4pt]`);
          } else if (node.kind === 'footnote') {
            innerLines.push(`{\\footnotesize\\textit{${renderLatexInline(node.text, ipaEnabled)}}}\\\\`);
          } else if (node.kind === 'table') {
            const cols = Math.max(1, node.table.headers.length || node.table.rows[0]?.length || 1);
            const colSpec = Array(cols).fill('l').join(' | ');
            const tRows: string[] = [];
            if (node.table.hasHeaderRow && node.table.headers.length > 0) {
              tRows.push(node.table.headers.map((h) => `\\textbf{${renderLatexInline(h, ipaEnabled)}}`).join(' & ') + ' \\\\ \\hline');
            }
            for (const r of node.table.rows) {
              const vis = r.filter((c) => !c.isMergedPlaceholder);
              if (vis.length === 1 && vis[0].isGroupHeader) {
                tRows.push(`\\multicolumn{${cols}}{|l|}{\\textbf{${renderLatexInline(vis[0].text, ipaEnabled)}}} \\\\ \\hline`);
              } else {
                tRows.push(r.map((c) => (c.isMergedPlaceholder ? '' : renderLatexInline(c.text, ipaEnabled))).join(' & ') + ' \\\\ \\hline');
              }
            }
            innerLines.push(`\\begin{tabular}{|${colSpec}|}\\hline\n${tRows.join('\n')}\n\\end{tabular}\\\\[4pt]`);
          }
        }
        const leadInTex =
          block.showLeadIn && block.questionRange
            ? `\\noindent\\textbf{Questions ${escapeLatex(block.questionRange.replace(/\s*[-–—]\s*/g, '--'))} refer to the following ${escapeLatex(block.textType)}.}\n`
            : '';
        const p7CustomLh = block.lineHeight ?? config.part7LineHeight;
        const p7BodyTex =
          p7CustomLh !== undefined
            ? `{\\linespread{${Math.max(1.0, p7CustomLh / 1.2).toFixed(2)}}\\selectfont\n${innerLines.join('\n')}\n\\par}`
            : innerLines.join('\n');
        body.push(`${leadInTex}\\begin{tcolorbox}[arc=0pt,colback=white,colframe=black,boxrule=0.8pt]
${p7BodyTex}
\\end{tcolorbox}`);
        break;
      }
      case 'part7-questions': {
        const splitIdx = Math.ceil(block.items.length / 2);
        const renderLatexP7Col = (colItems: typeof block.items) =>
          colItems
            .map(
              (item) => `\\noindent\\textbf{${escapeLatex(item.number)}.} ${renderLatexInline(item.stem, ipaEnabled)}\\\\[2pt]
${item.quotedSentence ? `\\textit{${renderLatexInline(item.quotedSentence, ipaEnabled)}}\\\\[3pt]\n` : ''}${item.options
                .map((o) => `(${escapeLatex(o.label)}) ${renderLatexInline(o.text, ipaEnabled)} \\\\`)
                .join('\n')}\\\\[4pt]`
            )
            .join('\n');
        body.push(`\\noindent\\begin{minipage}[t]{0.48\\textwidth}
${renderLatexP7Col(block.items.slice(0, splitIdx))}
\\end{minipage}\\hfill
\\begin{minipage}[t]{0.48\\textwidth}
${renderLatexP7Col(block.items.slice(splitIdx))}
\\end{minipage}`);
        break;
      }
      case 'part7-end':
        body.push(`\\begin{center}\\textbf{${escapeLatex(block.text)}}\\end{center}`);
        break;
      case 'footnote-words': {
        const flow = block.groups
          .map((g) => {
            const qPrefix = g.questionNumber
              ? `\\textbf{\\textcolor{primary}{${escapeLatex(g.questionNumber)}}}~`
              : '';
            const items = g.entries
              .map((e) => {
                const pos = e.pos ? ` \\textit{\\scriptsize ${escapeLatex(e.pos)}}` : '';
                const ipa = e.ipa ? ` {\\scriptsize ${escapeLatex(e.ipa)}}` : '';
                const mean = e.meaning ? ` ${renderLatexInline(e.meaning, ipaEnabled)}` : '';
                const termTex = e.term
                  .split('=')
                  .map((p) => `\\textbf{${renderLatexInline(p.trim(), ipaEnabled)}}`)
                  .join(' = ');
                return `${termTex}${pos}${ipa}${mean}`;
              })
              .join('\\hspace{9pt}');
            return `${qPrefix}${items}`;
          })
          .join('\\hspace{13pt}');
        const ruleLine =
          config.footnoteWordsDivider !== false
            ? '\\noindent\\rule{\\textwidth}{0.4pt}\\\\[4pt]\n'
            : '';
        body.push(
          `\\vspace{10pt}\n${ruleLine}\\begin{raggedright}\\noindent\\fbox{\\scriptsize\\bfseries\\textcolor{primary}{${escapeLatex(
            (block.label || 'WORDS').toUpperCase()
          )}}}\\hspace{6pt}{\\scriptsize ${flow}}\\end{raggedright}`
        );
        break;
      }
      case 'pagebreak':
        body.push('\\clearpage');
        break;
    }
  }

  return `${preamble}\n${body.join('\n\n')}\n\n\\end{document}\n`;
}

export function generateStyledMarkdownExport(
  parsed: ParsedManuscript,
  config: BookConfig
): string {
  const pairing = resolveEffectiveFontPairing(config);
  const dim = PAPER_DIMENSIONS[config.paperSize];
  const out: string[] = [];

  if (config.showCoverPage) {
    out.push(`[COVER-SERIES] ${config.publicationType} · ${config.seriesTitle}`);
    out.push(`[COVER-TITLE] ${config.bookTitle}`);
    if (config.subtitle) out.push(`[COVER-SUBTITLE] ${config.subtitle}`);
    if (config.author) out.push(`[COVER-AUTHOR] ${config.author}`);
    if (config.publisher) out.push(`[COVER-PUBLISHER] ${config.publisher}`);
    if (config.coverSocialVisible !== false) {
      if (config.coverFacebook) out.push(`[COVER-FACEBOOK] ${config.coverFacebook}`);
      if (config.coverTiktok) out.push(`[COVER-TIKTOK] ${config.coverTiktok}`);
      if (config.coverQrImageUrl) out.push(`[COVER-QR] ${config.coverQrCaption || 'Zalo QR'}`);
    }
    out.push('[PAGE-BREAK]');
  }

  out.push(`[RUNNING-HEADER-SERIES] ${config.seriesTitle.toUpperCase()}`);
  out.push(`[RUNNING-HEADER-SUBLINE] ${config.seriesSubline}`);
  out.push(`[RUNNING-HEADER-BRAND] ${config.brandName}`);
  out.push(`[OPENING-TITLE] ${config.bookTitle}`);
  if (config.author) out.push(`[OPENING-LECTURER] ${config.author}`);
  if (config.publishDate) out.push(`[OPENING-DATE] ${config.publishDate}`);

  let firstChapter = true;
  const autoNumEnabled = config.autoNumberHeadings !== false;
  const isManualBreakOnlyMd = (config.pageBreakMode ?? 'manual') === 'manual';

  const consolidatedMdBlocks = consolidateFootnoteWordsByPageBreak(
    parsed.blocks,
    !isManualBreakOnlyMd
  );
  for (const block of consolidatedMdBlocks) {
    if ('align' in block && block.align) {
      out.push(`[ALIGN:${block.align.toUpperCase()}]`);
    }
    switch (block.type) {
      case 'summary':
        out.push('[KEEP-TOGETHER-START]');
        out.push(`[BOX-TITLE] ${block.title}`);
        for (const l of block.lines) {
          out.push(`[BOX-BODY] ${l}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'chapter':
        if (!isManualBreakOnlyMd && (!firstChapter || config.openingStyle !== 'academic-header')) {
          out.push('[PAGE-BREAK]');
        }
        firstChapter = false;
        if (block.customLabel !== undefined) {
          out.push(
            `[CHAPTER] ${block.customLabel ? `${block.customLabel} | ` : ''}${block.title}`
          );
        } else {
          out.push(
            config.chapterStyle === 'numbered-outline'
              ? `[CHAPTER] ${block.outlineNumber}. ${block.title}`
              : `[CHAPTER] ${block.chapterLabel.toUpperCase()} | ${block.title}`
          );
        }
        break;
      case 'h2': {
        const h2Out =
          block.customNumber !== undefined
            ? block.customNumber
              ? `${block.customNumber} ${block.cleanTitle}`
              : block.cleanTitle
            : autoNumEnabled && block.autoNumber
            ? `${block.autoNumber} ${block.cleanTitle}`
            : block.text;
        out.push(`[H1] ${h2Out}`);
        break;
      }
      case 'h3': {
        const h3Out =
          block.customNumber !== undefined
            ? block.customNumber
              ? `${block.customNumber} ${block.cleanTitle}`
              : block.cleanTitle
            : autoNumEnabled && block.autoNumber
            ? `${block.autoNumber} ${block.cleanTitle}`
            : block.text;
        out.push(`[H2] ${h3Out}`);
        break;
      }
      case 'paragraph':
        out.push(`[BODY] ${block.text}`);
        break;
      case 'callout': {
        const chHead =
          block.kind && block.title
            ? `${block.kind}: ${block.title}`
            : block.kind || block.title;
        out.push('[KEEP-TOGETHER-START]');
        out.push(
          `[${block.semanticTone === 'warning' ? 'BOX-WARNING-TITLE' : 'BOX-TITLE'}] ${chHead}`
        );
        for (const l of block.lines) {
          out.push(
            `[${block.semanticTone === 'warning' ? 'BOX-WARNING-BODY' : 'BOX-BODY'}] ${l}`
          );
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      }
      case 'quote':
        out.push('[KEEP-TOGETHER-START]');
        for (const l of block.lines) {
          out.push(`[QUOTE-LINE] ${l}`);
        }
        if (block.attribution) {
          out.push(`[QUOTE-ATTR] — ${block.attribution}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'formula':
        out.push('[KEEP-TOGETHER-START]');
        out.push(
          `[BOX-BODY] ${block.expression}${block.labelNumber ? ` ${block.labelNumber}` : ''}`
        );
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'example': {
        const exLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Ví dụ ${block.autoNumber}`;
        const exHead =
          exLabel && block.title
            ? `${exLabel}: ${block.title}`
            : exLabel || block.title;
        out.push('[KEEP-TOGETHER-START]');
        out.push(`[BOX-TITLE] ${exHead}`);
        for (const l of block.lines) {
          out.push(`[BOX-BODY] ${l}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      }
      case 'figure': {
        const figLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Hình ${block.autoNumber}`;
        out.push('[KEEP-TOGETHER-START]');
        out.push(`[BOX-BODY] [${figLabel || 'Hình'}: ${block.description}]`);
        out.push(
          `[CAPTION] ${figLabel ? `${figLabel}${block.caption ? ': ' : ''}` : ''}${block.caption}`
        );
        out.push('[KEEP-TOGETHER-END]');
        break;
      }
      case 'table': {
        const isShortTable = block.rows.length <= 8;
        const tblLabel =
          block.customLabel !== undefined
            ? block.customLabel
            : `Bảng ${block.autoNumber}`;
        const fullCaption =
          tblLabel && block.caption
            ? `${tblLabel}: ${block.caption}`
            : tblLabel || block.caption;
        if (isShortTable) out.push('[KEEP-TOGETHER-START]');
        out.push(`[CAPTION] ${fullCaption}`);
        out.push(`[TABLE-HEADER] | ${block.headers.join(' | ')} |`);
        for (const row of block.rows) {
          out.push(`[TABLE-ROW] | ${row.join(' | ')} |`);
        }
        if (isShortTable) out.push('[KEEP-TOGETHER-END]');
        break;
      }
      case 'mcq': {
        const qDisplay =
          block.customLabel !== undefined
            ? block.customLabel
              ? `${block.customLabel} ${block.questionBody ?? ''}`.trim()
              : block.questionBody ?? block.question
            : block.question;
        out.push('[KEEP-TOGETHER-START]');
        out.push(`[BODY] ${qDisplay}`);
        for (const opt of block.options) {
          out.push(`[LIST] ${opt.label}. ${opt.text}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      }
      case 'list': {
        const bulletStyle = config.listBulletStyle ?? 'dash';
        const baseStart = block.startNumber ?? 1;
        block.items.forEach((it, idx) => {
          if (block.customMarkers) {
            const mk = block.customMarkers[idx] ?? '';
            out.push(mk ? `[LIST] ${mk} ${it}` : `[BODY] ${it}`);
          } else if (block.ordered) {
            out.push(`[LIST] ${baseStart + idx}. ${it}`);
          } else if (bulletStyle === 'none') {
            out.push(`[BODY] ${it}`);
          } else if (bulletStyle === 'dash') {
            out.push(`[LIST] – ${it}`);
          } else {
            out.push(`[LIST] • ${it}`);
          }
        });
        break;
      }
      case 'parallel':
        out.push('[KEEP-TOGETHER-START]');
        out.push(`[PARALLEL-TITLE] ${block.title || 'Song ngữ EN – VI'}`);
        for (const pair of block.pairs) {
          out.push(`[PARALLEL-ROW] ${pair.left} | ${pair.right}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'part6-header':
        out.push(`[PART6-HEADER] PART 6${block.testLabel ? ` — ${block.testLabel}` : ''}`);
        out.push(`[PART6-DIRECTIONS] ${block.directions}`);
        break;
      case 'part6-passage':
        out.push('[KEEP-TOGETHER-START]');
        out.push(
          `[PART6-LEADIN] Questions ${block.questionRange.replace(/\s*[-–—]\s*/g, '–')} refer to the following ${block.textType}.`
        );
        if (block.webBreadcrumb) out.push(`[PART6-WEB] ${block.webBreadcrumb}`);
        if (block.docTitle) out.push(`[PART6-TITLE] ${block.docTitle}`);
        for (const h of block.emailHeaders) {
          out.push(`[PART6-META] ${h.label} ${h.value}`);
        }
        for (const p of block.paragraphs) {
          out.push(`[PART6-BODY] ${p}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'part6-questions':
        out.push('[KEEP-TOGETHER-START]');
        for (const item of block.items) {
          item.options.forEach((o, oIdx) => {
            out.push(
              oIdx === 0
                ? `[PART6-Q] ${item.number}. (${o.label}) ${o.text}`
                : `[PART6-OPT] (${o.label}) ${o.text}`
            );
          });
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'part7-header':
        out.push(`[PART7-HEADER] PART 7${block.testLabel ? ` — ${block.testLabel}` : ''}`);
        out.push(`[PART7-DIRECTIONS] ${block.directions}`);
        break;
      case 'part7-cluster':
        out.push(
          `[PART7-CLUSTER] Questions ${block.questionRange.replace(/\s*[-–—]\s*/g, '–')} refer to the following ${block.textType}.`
        );
        break;
      case 'part7-passage':
        out.push('[KEEP-TOGETHER-START]');
        if (block.showLeadIn && block.questionRange) {
          out.push(
            `[PART7-LEADIN] Questions ${block.questionRange.replace(/\s*[-–—]\s*/g, '–')} refer to the following ${block.textType}.`
          );
        }
        out.push(`[PART7-PASSAGE-TYPE] ${block.textType}${block.twoColumn ? ' (2 columns)' : ''}`);
        if (block.webUrl) out.push(`[PART7-WEB] ${block.webUrl}`);
        if (block.docTitle) out.push(`[PART7-TITLE] ${block.docTitle}`);
        for (const rawLine of block.rawBodyLines) {
          if (rawLine.trim()) out.push(`[PART7-BODY] ${rawLine}`);
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'part7-questions':
        out.push('[KEEP-TOGETHER-START]');
        for (const item of block.items) {
          out.push(`[PART7-Q] ${item.number}. ${item.stem}`);
          if (item.quotedSentence) out.push(`[PART7-QUOTE] ${item.quotedSentence}`);
          for (const o of item.options) {
            out.push(`[PART7-OPT] (${o.label}) ${o.text}`);
          }
        }
        out.push('[KEEP-TOGETHER-END]');
        break;
      case 'part7-end':
        out.push(`[PART7-END] ${block.text}`);
        break;
      case 'footnote-words': {
        const summary = block.groups
          .map((g) => {
            const pfx = g.questionNumber ? `${g.questionNumber} ` : '';
            const items = g.entries
              .map((e) =>
                [e.term, e.pos, e.ipa, e.meaning].filter(Boolean).join(' ')
              )
              .join('  ·  ');
            return `${pfx}${items}`;
          })
          .join('   |   ');
        out.push(`[FOOTNOTE-WORDS: ${block.label || 'WORDS'}] ${summary}`);
        break;
      }
      case 'pagebreak':
        out.push('[PAGE-BREAK]');
        break;
    }
  }

  const typo = getTypographicScale(config);
  const colors = resolveEffectiveColors(config);
  const bodyAlignLabel = config.bodyTextAlign ?? 'justify';
  const headingAlignLabel = config.headingTextAlign ?? 'left';
  const bodySpacing =
    config.paragraphStyle === 'spaced' ||
    bodyAlignLabel === 'center' ||
    bodyAlignLabel === 'right'
      ? `Align: ${bodyAlignLabel} · First-line: 0mm · Space After: ${typo.paraAfterPt}pt`
      : `Align: ${bodyAlignLabel} · First-line Indent: 6mm · Space After: 0pt`;

  out.push('---');
  out.push(
    `BẢNG THÔNG SỐ STYLE ĐỀ XUẤT CHO WORD / INDESIGN (${config.publicationType} · ${config.paperSize} ${dim.widthMm}×${dim.heightMm}mm · ${config.printPurpose ?? 'screen-color'})`
  );
  out.push(
    '| Thẻ Style | Font đề xuất | Cỡ chữ | Line Spacing | Màu sắc & Space Before / After | Keep Options (Word / InDesign) |'
  );
  out.push('| --- | --- | --- | --- | --- | --- |');
  out.push(
    `| [COVER-TITLE] | ${pairing.headingFont} (Bold) | ${typo.coverTitlePt}pt | 1.20 | Màu ${colors.chapterTitleCol} · Canh giữa/Bìa | Keep lines together |`
  );
  out.push(
    `| [CHAPTER] | Nhãn: ${pairing.labelSansFont} / Tên: ${pairing.headingFont} | Nhãn ${typo.metaPt}pt / Tên ${typo.h1Pt}pt | 1.25 | Nhãn ${colors.secondaryCol} / Tên ${colors.chapterTitleCol} · Before: 8mm · After: 10pt | Keep with next (tối thiểu 2 dòng sau) |`
  );
  out.push(
    `| [H1] | ${pairing.headingFont} (Bold) | ${typo.h2Pt}pt | 1.28 | Màu ${colors.h2Col} · Align: ${headingAlignLabel} · Before: ${typo.h2BeforePt}pt · After: ${typo.h2AfterPt}pt | Keep with next · Keep lines together |`
  );
  out.push(
    `| [H2] | ${pairing.headingFont} (SemiBold) | ${typo.h3Pt}pt | 1.30 | Màu ${colors.h3Col} · Align: ${headingAlignLabel} · Before: ${typo.h3BeforePt}pt · After: ${typo.h3AfterPt}pt | Keep with next · Keep lines together |`
  );
  out.push(
    `| [BODY] | ${pairing.bodyFont} (Regular) | ${typo.bodyPt}pt | ${config.lineHeight} | Màu ${colors.textCol} · ${bodySpacing} | Widow/Orphan control (min 3 lines) |`
  );
  out.push(
    `| [LIST] | ${pairing.bodyFont} (Regular) | ${typo.bodyPt}pt | ${config.lineHeight} | Màu ${colors.textCol} · Before: 0pt · After: 3pt | Widow/Orphan control (min 3 lines) |`
  );
  out.push(
    `| [BOX-TITLE] / [BOX-BODY] | ${pairing.headingFont} / ${pairing.bodyFont} | ${typo.boxPt}pt | 1.35 | Nhấn chính ${colors.primaryCol} · Nền ${colors.boxBgCol} · Viền ${colors.borderCol} | Keep with next + Keep together |`
  );
  out.push(
    `| [BOX-WARNING-TITLE] / [BOX-WARNING-BODY] | ${pairing.headingFont} / ${pairing.bodyFont} | ${typo.boxPt}pt | 1.35 | Nhấn phụ ${colors.accentCol} · Nền ${colors.warningBgCol} · Viền trái 3pt | Keep with next + Keep together |`
  );
  out.push(
    `| [CAPTION] | ${pairing.bodyFont} (Italic) | ${typo.metaPt}pt | 1.35 | Màu ${colors.subTextCol} · Before: 5pt · After: 6pt | Keep with next (bảng) / Keep with prev (hình) |`
  );
  out.push(
    `| [IPA] (Phiên âm quốc tế) | Noto Sans / Charis SIL | ${typo.bodyPt}pt | ${config.lineHeight} | Màu ${colors.textCol} · Hỗ trợ ký tự IPA không lỗi ô vuông | Inline Character Style |`
  );

  return out.join('\n');
}

export function generateInputGuideFile(config: BookConfig): string {
  return `# HƯỚNG DẪN NHẬP LIỆU BẢN THẢO CHUẨN XUẤT BẢN
Áp dụng cho hệ thống Ấn Bản Studio (${config.publicationType} · Khổ ${config.paperSize})

---

## 1. NGUYÊN TẮC CHUNG KHI SOẠN BẢN THẢO
1. **Giữ nguyên 100% nội dung gốc**: Hệ thống chỉ tự động phân loại cấu trúc và áp dụng Style đồng nhất, không tự ý thêm, bớt hay tóm tắt chữ.
2. **Chủ động ngắt trang bằng lệnh \`[Ngắt trang]\`**: Ở chế độ mặc định **Chỉ lệnh \`[Ngắt trang]\`**, tài liệu sẽ không tự động xuống trang giữa chừng (kể cả khi sang \`Chương\` mới); trang mới chỉ được tạo tại đúng vị trí có \`[Ngắt trang]\`, \`[Xuống trang]\` hoặc \`===\`. Có thể bật lại chế độ tự động ngắt trang theo khổ giấy ở thanh cấu hình bên trái nếu cần.
3. **Ngăn cách các khối bằng đúng 1 dòng trống** để trình phân tích nhận diện chính xác từng khối nội dung.

---

## 2. CÚ PHÁP NHẬN DIỆN TỪNG THÀNH PHẦN

### 2.1. Hộp Tóm tắt đầu chuyên đề (Rộng 88%, canh giữa, nền #F8FAFC)
\`\`\`text
[Tóm tắt]
Chuyên đề phân tích **mô hình hồi quy tuyến tính** với **120 hộ gia đình** và mức ý nghĩa **p < 0,001**.
\`\`\`
*(Có thể đổi tiêu đề mặc định bằng cú pháp \`[Tóm tắt: Tóm tắt nội dung]\`)*

### 2.2. Tiêu đề Chương / Đề mục cấp 1 (\`1.\`, \`2.\` hoặc \`Chương 1:\`)
\`\`\`text
Chương 1: Mô hình hồi quy tuyến tính cổ điển
1. Mô hình hồi quy tuyến tính cổ điển
\`\`\`
*(Hỗ trợ cả \`CHƯƠNG 1:\`, \`Unit 1:\`, \`Bài 1:\`, \`Phần 1:\`, \`# Chương 1: ...\` hoặc đánh số đề mục \`1. ...\`, \`2. ...\`. Chọn kiểu **1 · 1.1 · 1.1.1** ở thanh cấu hình bên trái để hiển thị đề mục cấp 1 dạng \`1.\`, \`2.\`).*

### 2.3. Đánh số đề mục phân cấp tự động (\`1 → 1.1 → 1.1.1 → 1.2 → 2 → 2.1 → 2.1.1\`)
\`\`\`text
1. Tên chương / đề mục cấp 1
1.1 Tiêu đề mục lớn (H2)
1.1.1 Tiêu đề tiểu mục (H3)
1.2 Tiêu đề mục lớn tiếp theo (H2)

2. Tên chương / đề mục cấp 1 tiếp theo
2.1 Tiêu đề mục lớn của phần 2 (H2)
2.1.1 Tiêu đề tiểu mục của phần 2 (H3)
\`\`\`
*(Cũng hỗ trợ cú pháp Markdown \`## Tiêu đề mục\` và \`### Tiêu đề tiểu mục\` — hệ thống tự động đánh số \`1.1\`, \`1.1.1\`, \`1.2\`, \`2.1\`, \`2.1.1\`... hoặc bấm nút **Đánh số 1 · 1.1 · 1.1.1** trên thanh công cụ bản thảo để đánh lại số hàng loạt).*

### 2.4. Khung lý thuyết / Ghi chú & Khung Cảnh báo / Mẹo (Mã hóa màu ngữ nghĩa)
\`\`\`text
[Khung lý thuyết: Giả thiết Gauss-Markov]
Nội dung định lý hoặc ghi chú quan trọng dùng Màu nhấn chính (viền & tiêu đề xanh).

[Lỗi sai thường gặp: Nhầm lẫn tương quan và nhân quả]
Nội dung cảnh báo, bẫy đề hoặc mẹo làm nhanh dùng Màu nhấn phụ (viền & tiêu đề đỏ gạch / hổ phách).
\`\`\`
*(Nhãn nhấn chính: \`[Khung lý thuyết: ...]\`, \`[Định nghĩa: ...]\`, \`[Ghi chú: ...]\` · Nhãn nhấn phụ: \`[Lỗi sai thường gặp: ...]\`, \`[Cảnh báo: ...]\`, \`[Bẫy đề: ...]\`, \`[Mẹo làm nhanh: ...]\`, \`[Lưu ý: ...]\`)*.

### 2.5. Công thức toán / kinh tế
\`\`\`text
[Công thức: Ước lượng hệ số góc OLS | (1.1)]
β̂₂ = Σ(Xᵢ - X̄)(Yᵢ - Ȳ) / Σ(Xᵢ - X̄)²
\`\`\`

### 2.6. Ví dụ minh họa (Tự động đánh số \`Ví dụ [Chương].[Thứ tự]\`)
\`\`\`text
[Ví dụ: Ước lượng hàm tiêu dùng hộ gia đình]
Khảo sát ngẫu nhiên **120 hộ gia đình** cho thấy thu nhập bình quân đạt **24,5 triệu đồng/tháng**.
\`\`\`

### 2.7. Hình ảnh & Chú thích (Tự động đánh số \`Hình [Chương].[Thứ tự]\`)
\`\`\`text
[Hình: Phân bố điểm quan sát OLS | Mô tả chi tiết nội dung biểu đồ hoặc hình minh họa đi kèm chú thích]
\`\`\`

### 2.8. Bảng số liệu dài (Tự động đánh số \`Bảng [Chương].[Thứ tự]\` hoặc đặt tên tùy ý như \`Bảng 22\`)
\`\`\`text
[Bảng: Kết quả ước lượng theo phân vị thu nhập]
| Nhóm phân vị | Số quan sát | Thu nhập TB | Chi tiêu TB |
| Nhóm 01 | 45 | 8,20 | 7,15 |
| Nhóm 02 | 48 | 10,50 | 8,62 |
\`\`\`
*(Để đặt tên bảng tùy ý thay cho số tự động, viết \`[Bảng: Bảng 22 | Tiêu đề bảng]\` hoặc \`[Bảng 22: Tiêu đề bảng]\`, hoặc nhấp trực tiếp vào tên bảng / nút **Đổi tên bảng** trên trang xem trước. Để xuống dòng trong cùng một ô bảng, chèn \`<br>\` hoặc \`[br]\` giữa các dòng, ví dụ: \`Dòng 1<br>• Dòng 2\`.)*

### 2.9. Câu hỏi trắc nghiệm A/B/C/D (Luôn giữ liền khối câu hỏi với 4 đáp án)
\`\`\`text
Câu 1: Theo định lý Gauss-Markov, tính chất BLUE của ước lượng OLS là gì?
A. Phương án thứ nhất.
B. Phương án thứ hai.
C. Phương án thứ ba.
D. Phương án thứ tư.
\`\`\`

### 2.10. Danh sách gạch đầu dòng hoặc đánh số
\`\`\`text
- Ý thứ nhất không đánh số.
- Ý thứ hai không đánh số.

1) Bước thứ nhất có đánh số.
2) Bước thứ hai có đánh số.
\`\`\`

### 2.11. Lệnh ngắt / xuống trang thủ công (\`[Ngắt trang]\` hoặc \`[Xuống trang]\`)
\`\`\`text
[Ngắt trang]
\`\`\`
*(Hoặc viết \`[Xuống trang]\`, \`===\`, hay bấm nút **+ Xuống trang** trên thanh công cụ bản thảo để chủ động đẩy nội dung phía sau sang trang mới tại đúng vị trí mong muốn).*

### 2.12. Canh lề câu, đoạn văn, đề mục và cột bảng (\`[Canh giữa]\`, \`[Canh phải]\`, \`[Canh trái]\`, \`[Canh đều]\`)
\`\`\`text
[Canh giữa] Câu trích dẫn hoặc câu chốt trọng tâm cần canh giữa trang.

[Canh phải]
Hà Nội, ngày 29 tháng 11 năm 2026

[Canh giữa] 1.1 Tiêu đề mục lớn được canh giữa riêng
\`\`\`
*(Có thể viết dạng tiền tố đầu dòng \`[Canh giữa] ...\`, đặt riêng 1 dòng trước khối nội dung, bọc \`[Canh giữa]...[/Canh giữa]\`, bấm nút canh lề trên thanh công cụ bản thảo, hoặc nhấp trực tiếp vào đoạn văn / tiêu đề / tiêu đề cột bảng trên trang xem trước để chọn canh lề tại chỗ).*

### 2.13. Khối Song ngữ đối chiếu 2 cột (\`[Song ngữ]\`)
\`\`\`text
[Song ngữ: Hội thoại đối chiếu EN – VI]
Good morning! How can I help you today? | Chào buổi sáng! Tôi có thể giúp gì cho bạn?
I would like to confirm my schedule. | Tôi muốn xác nhận lịch trình của mình.
\`\`\`

### 2.14. Đề thi TOEIC Part 6 chuẩn ETS 2026

#### 2.14.1. Khối mở đầu Part 6 (\`[Part 6]\`)
\`\`\`text
[Part 6: TEST 01]
\`\`\`
*(Tự động hiển thị tiêu đề **PART 6** kèm đoạn hướng dẫn chuẩn ETS — có thể bỏ \`: TEST 01\` nếu chỉ cần \`[Part 6]\`.)*

#### 2.14.2. Khung đoạn văn Part 6 & Chỗ trống đánh số (\`[Đoạn Part 6]\` và \`[blank:xxx]\`)
\`\`\`text
[Đoạn Part 6: 139-142 | e-mail]
To: Kay Berman <kberman@xmail.com>
From: Ali Chaleby <achaleby@ralenciadesign.com>
Date: August 21
Subject: Plans for living room
Attachment: Samples

Dear Ms. Berman,

My design team is in the process of [blank:139] the plans for your living room. Based on our last conversation, I have chosen different paints for the walls and borders. Please review the attached file and decide whether you like those new [blank:140]. [blank:141] If not, it is not too late to make a change.
\`\`\`
- Hỗ trợ các loại văn bản sau dấu \`|\`: \`e-mail\`, \`memo\`, \`letter\`, \`article\`, \`notice\`, \`advertisement\`, \`flyer\`, \`brochure\`, \`blog post\`, \`product description\`, \`instructions\`, \`directions\`, \`information\`, \`product review\`, \`booklet\`, \`announcement\`.
- Tự động căn 2 cột thẳng hàng cho header \`To:\`, \`From:\`, \`Date:\`, \`Subject:\`, \`Re:\`, \`Attachment:\` kèm đường kẻ phân tách.
- Hỗ trợ \`[Tiêu đề: ...]\` căn giữa in đậm đầu khung và \`[Web: ...]\` thanh đường dẫn trang web.
- Chỗ trống đánh số: gõ \`[blank:139]\` hoặc \`[___139___]\` ngay trong câu.

#### 2.14.3. Khối 4 câu hỏi Part 6 chuẩn ETS (\`[Câu hỏi Part 6]\`)
\`\`\`text
[Câu hỏi Part 6]
139. (A) finalizing
(B) finalize
(C) finalized
(D) finalizes

140. (A) organizations
(B) schedules
(C) colors
(D) times

141. (A) I have already begun drawing up plans for your kitchen.
(B) We are not planning to begin work for another two weeks.
(C) Your living room is particularly spacious and airy.
(D) We have not yet received your current payment.

142. (A) them
(B) ours
(C) his
(D) me
\`\`\`
- Chia **2 cột dọc độc lập** (cột trái: 139–140, cột phải: 141–142), căn thẳng **3 trục chuẩn ETS** (số câu ngang hàng \`(A)\`, cột \`(A)-(D)\` thẳng dọc, dòng xuống hàng thụt lề treo thẳng mép chữ dòng 1).

---

### 2.15. Đề thi TOEIC Part 7 chuẩn ETS 2026

#### 2.15.1. Khối mở đầu & Cụm bài đọc (\`[Part 7]\`, \`[Cụm Part 7]\`)
\`\`\`text
[Part 7: TEST 01]

[Cụm Part 7: 176-180 | Web page and e-mail]
\`\`\`
- \`[Part 7]\` hoặc \`[Part 7: TEST 01]\` tự sinh tiêu đề **PART 7** kèm đoạn hướng dẫn chuẩn ETS 2026.
- \`[Cụm Part 7: 176-180 | Web page and e-mail]\` dùng cho cụm **Double / Triple Passage** để in dòng dẫn in đậm: \`Questions 176–180 refer to the following Web page and e-mail.\`

#### 2.15.2. Khung văn bản thực tế (\`[Đoạn Part 7]\` — hỗ trợ 20+ loại văn bản)
- **Single Passage (gộp sẵn phạm vi câu)**: \`[Đoạn Part 7: 147-148 | coupon]\` hoặc \`[Đoạn Part 7: 155-157 | article | 2cot]\` (thêm \`| 2cot\` để chia 2 cột báo chí).
- **Secondary Passage (trong cụm Double/Triple)**: \`[Đoạn Part 7: e-mail]\`, \`[Đoạn Part 7: order form]\`, \`[Đoạn Part 7: online review]\`.
- **20+ loại văn bản mô phỏng chuẩn ETS**: \`e-mail\`, \`memo\`, \`letter\`, \`text-message chain\` / \`text message\` (khung điện thoại SMS, hỗ trợ \`Tên (Giờ) | Nội dung\` hoặc 2 dòng), \`online chat discussion\` / \`chat\` (khung chat máy tính), \`article\` (hỗ trợ \`| 2cot\`), \`Web page\` / \`company Web page\` / \`policy\` (khung trình duyệt + \`[Web: ...]\` + \`[Menu: A | B* | C]\`), \`review\` / \`online review\` (hỗ trợ \`[Sao: 4/5]\`), \`coupon\` (viền nét đứt), \`invitation\` (khung đôi họa tiết góc), \`receipt\` (hóa đơn thu hẹp), \`invoice\` / \`order form\` / \`form\` / \`work order\` / \`report\`, \`calendar\` (gộp ô dọc bằng ký hiệu \`^\`), \`chart\` / \`price list\` / \`schedule\` (dòng tiêu đề nhóm \`| ==Tên nhóm== |\`), \`press release\`, \`contract\`, \`advertisement\`, \`notice\`.
- **Thẻ phụ trợ bên trong đoạn**: \`[Tiêu đề: ...]\`, \`[Phụ đề: ...]\`, \`[Tác giả: By ...]\`, \`[Nhãn: *E-mail*]\`, \`[Web: https://...]\`, \`[Menu: Home | Courses* | Contact]\`, \`[Sao: 4/5]\`, \`[Chữ ký: Tên người ký]\`, \`[Đầu 2 cột] ... || ... [/Đầu 2 cột]\`, \`[Hộp đôi] ... || ... [/Hộp đôi]\`, ô tick \`[x]\` / \`[ ]\`, vị trí chèn câu \`[ins:1]\`–\`[ins:4]\` (hoặc \`— [1] —\`).

#### 2.15.3. Khối câu hỏi Part 7 & Khung kết thúc (\`[Câu hỏi Part 7]\`, \`[Kết thúc Part 7]\`)
- \`[Câu hỏi Part 7]\` hỗ trợ từ 2–5 câu hỏi, tự cân đối 2 cột (2→1+1, 3→2+1, 4→2+2, 5→3+2), căn chuẩn 3 trục ETS và tự nhận diện câu trích dẫn nằm riêng dòng trước \`(A)\` cho dạng chèn câu \`[1]–[4]\`.
- \`[Kết thúc Part 7]\` (hoặc \`[Kết thúc đề]\`) in khung kết thúc chuẩn ETS: *"Stop! This is the end of the test..."*

### 2.16. Khối Từ vựng lưu ý cuối trang (\`[Từ vựng cuối trang]\` / \`[Words]\` chuẩn ETS)
\`\`\`text
[Từ vựng cuối trang: TỪ VỰNG]
4 | occupy (v): chiếm chỗ, ngồi vào (unoccupied: còn trống)
10 | stack = pile (v): xếp chồng lên nhau | surround = encircle = enclose (v): bao quanh, vây quanh
\`\`\`
- **Tự động neo sát đáy trang A4 (Bottom-Anchored)**: Khối luôn được đẩy xuống chân trang hiện tại (ngay phía trên số trang) kèm đường kẻ ngang mảnh tách biệt và khoảng đệm an toàn không chạm lề A4, hoàn toàn tương thích khi đặt ngay trước \`[Ngắt trang]\`.
- **Tùy biến nhãn & 3 chế độ bố cục (Dàn ngang / 2 cột / 3 cột)**:
  - Dàn ngang liên tục (mặc định): \`[Từ vựng cuối trang]\` (nhãn \`WORDS\`) hoặc \`[Từ vựng cuối trang: TỪ VỰNG]\`.
  - Chia 2 cột dọc cho trang nhiều từ: \`[Từ vựng cuối trang: TỪ VỰNG | 2cot]\` hoặc \`[Words | 2cot]\`.
  - Chia 3 cột siêu gọn: \`[Từ vựng cuối trang: TỪ VỰNG | 3cot]\` hoặc \`[Words | 3cot]\`.
  - Có thể chuyển nhanh giữa 3 bố cục ngay khi nhấp trực tiếp vào khối trên trang xem trước.
- **Quy tắc phân tích dấu \`:\` và dấu đồng nghĩa \`=\`**:
  - Hệ thống **chỉ tách từ tiếng Anh và nghĩa tiếng Việt tại dấu hai chấm \`:\` đầu tiên**, giữ nguyên mọi dấu \`:\` phụ nằm trong phần nghĩa tiếng Việt (ví dụ \`(unoccupied: còn trống)\`).
  - Dấu \`=\` **luôn được giữ nguyên là ký hiệu từ đồng nghĩa** bên trong cụm từ tiếng Anh (ví dụ \`stack = pile (v)\`, \`(re)pave = surface (v)\`).
  - Tự động nhận diện từ loại ở cuối cụm tiếng Anh như \`(n)\`, \`(v)\`, \`(adj)\`, \`(adv)\`, \`(prep)\`, \`(conj)\`, \`(phr)\`, \`(idm)\`, \`(n/v)\` và phiên âm \`/.../\` để hiển thị in nghiêng mảnh tách biệt.
- **Tùy chọn hiển thị**: Bật/tắt đường kẻ ngang mảnh ngay trên thanh Cấu hình bên trái hoặc khi nhấp vào khối (toàn bộ danh sách tự canh trái tự nhiên chuẩn sách ETS, không kéo giãn chữ).

---

## 3. CÚ PHÁP ĐỊNH DẠNG CHỮ NỘI TUYẾN (IN ĐẬM, IN NGHIÊNG, IPA, MÃ LỆNH & ĐỔI MÀU)
- **In đậm & In nghiêng**: Bọc bằng \`**từ khóa**\` để in đậm, \`*chữ nghiêng*\` để in nghiêng.
- **Chỗ trống đánh số TOEIC Part 6 & Vị trí chèn câu Part 7**: Dùng \`[blank:139]\` cho Part 6; dùng \`[ins:1]\`–\`[ins:4]\` hoặc \`— [1] —\` cho Part 7; dùng \`[x]\` / \`[ ]\` để hiển thị ô tick \`☑\` / \`☐\`.
- **Phiên âm quốc tế (IPA)**: Tự động nhận diện phiên âm dạng \`/ˈeks.ə.saɪz/\` hoặc dùng \`[IPA: /ˈeks.ə.saɪz/]\` để render bằng font Noto Sans / Charis SIL không lỗi ô vuông.
- **Mã lệnh / Công thức nội tuyến**: Bọc bằng dấu huyền \`\\\`code\\\`\` để hiển thị font JetBrains Mono.
- **Đổi màu một cụm từ cụ thể**: Dùng thẻ \`[color:#1E3A5F]nội dung cần đổi màu[/color]\` (ví dụ: \`[color:#B91C1C]**cảnh báo quan trọng**[/color]\`).
- **Đổi màu toàn bộ hệ thống & Chỉnh sửa trực tiếp**:
  1. Tại thanh cấu hình bên trái, chọn nhanh 1 trong 3 **Bộ màu chủ đạo** (Xanh Navy / Xanh Cổ Vịt / Xanh Rêu), **Phong cách font** (Học thuật / Hiện đại / Kỹ thuật) và **Mục đích sử dụng** (Màn hình / CMYK / Photocopy trắng đen).
  2. Trên trang xem trước, nhấp trực tiếp vào bất kỳ chữ nào (Trang bìa, Running Header, Khối mở đầu, Hộp Tóm tắt, Chương, Đoạn văn, Ô bảng, Khung Part 6 & Part 7...) để sửa chữ và chọn màu ngay tại chỗ.

---

## 4. MẪU BẢN THẢO KHỞI TẠO NHANH (SAO CHÉP & DÁN)

### 4.1. Mẫu giáo trình học thuật tổng quát
\`\`\`text
[Tóm tắt]
Tóm tắt ngắn gọn mục tiêu chuyên đề và các **số liệu trọng tâm**.

Chương 1: Tên chương thứ nhất

1.1 Tên mục đầu tiên
Đoạn văn mở đầu trình bày khái niệm nền tảng. Có thể nhấn mạnh **thuật ngữ chính** hoặc [color:#1E3A5F]cụm từ màu nhấn[/color].

[Khung lý thuyết: Nguyên lý cốt lõi]
Nội dung khung lý thuyết được bảo toàn trọn vẹn trên một trang.

[Bảng: Bảng số liệu tổng hợp]
| Chỉ tiêu | Giá trị | Ghi chú |
| Mục A | 100 | Đạt chuẩn |
| Mục B | 250 | Vượt kế hoạch |
\`\`\`

### 4.2. Mẫu đề thi TOEIC Part 6 chuẩn ETS 2026
\`\`\`text
[Part 6: TEST 01]

[Đoạn Part 6: 139-142 | e-mail]
To: Kay Berman <kberman@xmail.com>
From: Ali Chaleby <achaleby@ralenciadesign.com>
Date: August 21
Subject: Plans for living room
Attachment: Samples

Dear Ms. Berman,

My design team is in the process of [blank:139] the plans for your living room. Based on our last conversation, I have chosen different paints for the walls and borders. Please review the attached file and decide whether you like those new [blank:140]. [blank:141] If not, it is not too late to make a change. Please let [blank:142] know as soon as possible.

Kind regards,
Ali Chaleby

[Câu hỏi Part 6]
139. (A) finalizing
(B) finalize
(C) finalized
(D) finalizes

140. (A) organizations
(B) schedules
(C) colors
(D) times

141. (A) I have already begun drawing up plans for your kitchen.
(B) We are not planning to begin work for another two weeks.
(C) Your living room is particularly spacious and airy.
(D) We have not yet received your current payment.

142. (A) them
(B) ours
(C) his
(D) me
\`\`\`

### 4.3. Mẫu đề thi TOEIC Part 7 chuẩn ETS 2026
\`\`\`text
[Part 7: TEST 01]

[Đoạn Part 7: 147-148 | text-message chain]
[Tiêu đề: Tuesday, March 18]
Kenji Sato (9:12 A.M.) | Hi Priya, have the brochures arrived at reception yet?
Priya Nair (9:15 A.M.) | Yes—two boxes came in ten minutes ago.

[Câu hỏi Part 7]
147. Where are the brochures currently located?
(A) In the main warehouse
(B) At the reception area
(C) Inside a delivery van
(D) In the accounting office

148. When did the boxes arrive?
(A) At 9:05 A.M.
(B) At 9:12 A.M.
(C) At 9:15 A.M.
(D) At 9:30 A.M.

[Cụm Part 7: 176-180 | Web page and e-mail]

[Đoạn Part 7: Web page]
[Web: https://www.verdanthostels.com/groups]
[Menu: Rooms | Group Bookings* | Contact]
[Tiêu đề: Verdant Group Packages]

| Package | Capacity | Nightly Rate |
|---|---|---|
| Team Twelve | Up to 12 guests | $390 |

[Đoạn Part 7: e-mail]
[Nhãn: *E-mail*]
To: Group Desk <groups@verdanthostels.com>
From: Kenji Takahashi <ktakahashi@pacificdesign.edu>
Date: August 19
Subject: Reservation Inquiry

Dear Verdant Group Desk,
We would like to book one **Team Twelve** package for three nights.
[Chữ ký: Kenji Takahashi]

[Câu hỏi Part 7]
176. What package does Mr. Takahashi request?
(A) Academic Six
(B) Team Twelve
(C) Faculty Suite
(D) Solo Studio

[Kết thúc Part 7]
\`\`\`

### 4.4. Mẫu khối Từ vựng lưu ý cuối trang chuẩn ETS
\`\`\`text
[Từ vựng cuối trang: TỪ VỰNG]
4 | occupy (v): chiếm chỗ, ngồi vào (unoccupied: còn trống)
10 | stack = pile (v): xếp chồng lên nhau | surround = encircle = enclose (v): bao quanh, vây quanh

[Từ vựng cuối trang: TỪ VỰNG | 2cot]
1 | commission (n): ủy ban | conclude (v): kết luận
3 | (re)pave = surface (v): lát lại mặt đường | release /rɪˈliːs/ (v): phát hành, công bố
\`\`\`
`;
}
