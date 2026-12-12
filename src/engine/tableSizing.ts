import { stripFormattingMarkers } from './inlineFormatting';

export type TableColumnRole = 'stt' | 'pos' | 'ipa' | 'vocab' | 'meaning' | 'generic';

export interface SmartTableSizing {
  colWidthsPct: number[];
  roles: TableColumnRole[];
  defaultAligns: ('left' | 'center' | 'right')[];
  noWrapCols: boolean[];
  softWrapCols: boolean[];
}

const POS_TOKEN_RE =
  /^(n|v|adj|adv|prep|conj|pron|det|int|interj|aux|modal|phr|phr\.?\s*v|idiom|n\/v|v\/n|adj\/adv|n\.|v\.|adj\.|adv\.|prep\.|conj\.|phr\.|vp|np|num|art|excl|slang|sb|sth|v-ing|to-v|v1|v2|v3)(\s*[,/]\s*(n|v|adj|adv|prep|conj|pron|det|phr|n\.|v\.|adj\.|adv\.|prep\.|conj\.))*$/i;

function normalizeHeader(h: string): string {
  return stripFormattingMarkers(h)
    .replace(/<br\s*\/?>|\[br\]/gi, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function getCleanCellLines(cell: string): string[] {
  return cell
    .split(/<br\s*\/?>|\[br\]|\r?\n/gi)
    .map((part) => stripFormattingMarkers(part).trim())
    .filter(Boolean);
}

function measureVisualCharLen(text: string): number {
  let len = 0;
  for (const ch of text) {
    if (/[ilI1.,;:'"`|!()[\]/\s]/.test(ch)) {
      len += 0.55;
    } else if (/[MW@%#&]/.test(ch)) {
      len += 1.3;
    } else {
      len += 1.0;
    }
  }
  return len;
}

function classifyColumnRole(header: string, colCells: string[]): TableColumnRole {
  const h = normalizeHeader(header);

  if (
    /^(stt|tt|#|no\.?|số|số tt|st|mục|index)$/.test(h) ||
    h.startsWith('stt ')
  ) {
    return 'stt';
  }

  if (
    /^(pos|p\.o\.s\.?|loại từ|từ loại|part of speech|word class|word form|loại|dạng từ)$/.test(h) ||
    h.includes('loại từ') ||
    h.includes('từ loại') ||
    h.includes('part of speech')
  ) {
    return 'pos';
  }

  if (
    /^(ipa|phiên âm|phát âm|pronunciation|phonetic|cách đọc)$/.test(h) ||
    h.includes('ipa') ||
    h.includes('phiên âm') ||
    h.includes('phát âm')
  ) {
    return 'ipa';
  }

  if (
    /^(từ vựng|từ mới|từ \/ cụm từ|từ\/cụm từ|cụm từ|word|words|vocab|vocabulary|term|expression|phrase|collocation|thuật ngữ|từ khóa|liên từ|giới từ|cấu trúc|english|tiếng anh)$/.test(
      h
    ) ||
    h.includes('từ vựng') ||
    h.includes('cụm từ') ||
    h.includes('vocabulary') ||
    h.includes('liên từ') ||
    h.includes('giới từ')
  ) {
    return 'vocab';
  }

  if (
    /^(nghĩa|ý nghĩa|nghĩa tiếng việt|nghĩa việt|dịch nghĩa|meaning|definition|giải thích|explanation|ví dụ|example|examples|cách dùng|usage|ghi chú|note|notes|mô tả|nội dung|tiếng việt|vietnamese)$/.test(
      h
    ) ||
    h.includes('nghĩa') ||
    h.includes('giải thích') ||
    h.includes('ví dụ') ||
    h.includes('meaning') ||
    h.includes('cách dùng') ||
    h.includes('ghi chú')
  ) {
    return 'meaning';
  }

  // Fallback content-based inference when header is custom or ambiguous
  const nonEmpty = colCells
    .map((c) => getCleanCellLines(c).join(' ').trim())
    .filter(Boolean);
  if (nonEmpty.length === 0) return 'generic';

  const sttHits = nonEmpty.filter((v) => /^\d{1,3}\.?$/.test(v)).length;
  if (sttHits / nonEmpty.length >= 0.85 && h.length <= 6) {
    return 'stt';
  }

  const posHits = nonEmpty.filter((v) => POS_TOKEN_RE.test(v)).length;
  if (posHits / nonEmpty.length >= 0.75) {
    return 'pos';
  }

  const ipaHits = nonEmpty.filter(
    (v) => /^\/[^/]+\/$/.test(v) || /\/[^/\s]{2,}\//.test(v) || /\[IPA:/i.test(v)
  ).length;
  if (ipaHits / nonEmpty.length >= 0.65) {
    return 'ipa';
  }

  return 'generic';
}

function normalizePercentages(raw: number[]): number[] {
  const sum = raw.reduce((a, b) => a + b, 0) || 100;
  const scaled = raw.map((w) => Math.round((w / sum) * 1000) / 10);
  const roundedSum = scaled.reduce((a, b) => a + b, 0);
  const diff = Math.round((100 - roundedSum) * 10) / 10;
  if (Math.abs(diff) > 0 && scaled.length > 0) {
    // Absorb rounding drift into the widest column
    let maxIdx = 0;
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i] > scaled[maxIdx]) maxIdx = i;
    }
    scaled[maxIdx] = Math.round((scaled[maxIdx] + diff) * 10) / 10;
  }
  return scaled;
}

/**
 * Computes balanced, content-aware column widths and formatting hints for any table.
 * - Recognizes 5-column vocabulary tables (STT | Từ vựng | POS | IPA | Nghĩa) and applies
 *   curated textbook proportions (STT 5-7%, POS 8-10%, IPA 18-22%, Vocab 22-26%, Nghĩa remainder).
 * - Dynamically measures actual header & cell lengths for any 2-, 3-, 4-, 5-, or N-column table
 *   (grammar tables, conjunction/preposition tables, comparison matrices, etc.) so short columns
 *   stay compact and long text columns expand comfortably without overflowing A4 margins.
 */
export function computeSmartTableSizing(
  headers: string[],
  rows: string[][]
): SmartTableSizing {
  const colCount = Math.max(1, headers.length);
  if (colCount === 1) {
    return {
      colWidthsPct: [100],
      roles: ['generic'],
      defaultAligns: ['left'],
      noWrapCols: [false],
      softWrapCols: [false],
    };
  }

  const colCellsList: string[][] = Array.from({ length: colCount }, (_, cIdx) =>
    rows.map((r) => r[cIdx] ?? '')
  );

  const roles: TableColumnRole[] = headers.map((h, cIdx) =>
    classifyColumnRole(h, colCellsList[cIdx])
  );

  // Measure visual character lengths per column
  const colStats = headers.map((h, cIdx) => {
    const headerLines = getCleanCellLines(h);
    const headerVisualLen = Math.max(
      1,
      ...headerLines.map((line) => measureVisualCharLen(line))
    );
    const cellLens: number[] = [];
    let maxCellVisualLen = 0;
    let maxSingleTokenLen = 0;

    for (const rawCell of colCellsList[cIdx]) {
      const lines = getCleanCellLines(rawCell);
      for (const line of lines) {
        const vLen = measureVisualCharLen(line);
        cellLens.push(vLen);
        if (vLen > maxCellVisualLen) maxCellVisualLen = vLen;
        for (const tok of line.split(/\s+/)) {
          const tLen = measureVisualCharLen(tok);
          if (tLen > maxSingleTokenLen) maxSingleTokenLen = tLen;
        }
      }
    }

    cellLens.sort((a, b) => a - b);
    const p85Len =
      cellLens.length > 0
        ? cellLens[Math.min(cellLens.length - 1, Math.floor(cellLens.length * 0.85))]
        : headerVisualLen;

    return {
      headerVisualLen,
      maxCellVisualLen,
      p85Len,
      maxSingleTokenLen,
      effectiveLen: Math.max(headerVisualLen, p85Len * 0.72 + maxCellVisualLen * 0.28),
    };
  });

  const defaultAligns: ('left' | 'center' | 'right')[] = roles.map((role) =>
    role === 'stt' || role === 'pos' ? 'center' : 'left'
  );

  const noWrapCols: boolean[] = roles.map((role, cIdx) => {
    if (role === 'stt') return true;
    if (role === 'pos') return colStats[cIdx].maxCellVisualLen <= 10;
    if (role === 'ipa') return colStats[cIdx].maxCellVisualLen <= 18;
    return false;
  });

  const softWrapCols: boolean[] = roles.map((role) => role === 'ipa' || role === 'vocab');

  // Case 1: Classic 5-column vocabulary table (STT + Từ vựng + POS + IPA + Nghĩa in any order)
  if (colCount === 5) {
    const hasStt = roles.includes('stt');
    const hasPos = roles.includes('pos');
    const hasIpa = roles.includes('ipa');
    const hasVocab = roles.includes('vocab');
    const hasMeaning = roles.includes('meaning');

    if (hasStt && hasPos && hasIpa && (hasVocab || hasMeaning)) {
      const widths = new Array<number>(5).fill(0);
      let used = 0;
      let meaningIdx = -1;

      for (let i = 0; i < 5; i++) {
        const r = roles[i];
        const st = colStats[i];
        if (r === 'stt') {
          const w = Math.min(7, Math.max(5.5, 4.6 + st.maxCellVisualLen * 0.65));
          widths[i] = w;
          used += w;
        } else if (r === 'pos') {
          const w = Math.min(10, Math.max(8, 6.2 + st.maxCellVisualLen * 0.55));
          widths[i] = w;
          used += w;
        } else if (r === 'ipa') {
          const w = Math.min(22, Math.max(18, 12.5 + st.maxCellVisualLen * 0.55));
          widths[i] = w;
          used += w;
        } else if (r === 'vocab') {
          const w = Math.min(26, Math.max(22, 15.5 + st.effectiveLen * 0.55));
          widths[i] = w;
          used += w;
        } else if (r === 'meaning') {
          meaningIdx = i;
        }
      }

      // Handle edge case where 1 remaining column wasn't tagged vocab or meaning explicitly
      for (let i = 0; i < 5; i++) {
        if (widths[i] === 0 && i !== meaningIdx) {
          if (meaningIdx === -1) {
            meaningIdx = i;
          } else {
            const st = colStats[i];
            const w = Math.min(26, Math.max(22, 15.5 + st.effectiveLen * 0.55));
            widths[i] = w;
            used += w;
          }
        }
      }

      if (meaningIdx >= 0) {
        widths[meaningIdx] = Math.max(26, 100 - used);
      }

      return {
        colWidthsPct: normalizePercentages(widths),
        roles,
        defaultAligns,
        noWrapCols,
        softWrapCols,
      };
    }
  }

  // Case 2: Any other table (2, 3, 4, 5+, grammar tables, vocab without STT, conjunctions, etc.)
  // Fixed/clamped budgets for compact semantic columns + proportional distribution for text columns
  const fixedWidths: (number | null)[] = roles.map((role, cIdx) => {
    const st = colStats[cIdx];
    if (role === 'stt') {
      return Math.min(8, Math.max(5.5, 4.8 + st.maxCellVisualLen * 0.7));
    }
    if (role === 'pos') {
      return Math.min(11.5, Math.max(8, 6.4 + st.maxCellVisualLen * 0.6));
    }
    if (role === 'ipa') {
      const cap = colCount <= 3 ? 28 : colCount === 4 ? 24 : 22;
      const floor = colCount <= 3 ? 19 : 18;
      return Math.min(cap, Math.max(floor, 12.5 + st.maxCellVisualLen * 0.58));
    }
    return null;
  });

  let fixedSum = 0;
  let flexCount = 0;
  for (const fw of fixedWidths) {
    if (fw !== null) fixedSum += fw;
    else flexCount++;
  }

  // Guard against over-allocation if all columns happened to be classified fixed
  if (flexCount === 0 || fixedSum > 75) {
    const rawWeights = colStats.map((st, cIdx) => {
      const role = roles[cIdx];
      const base = Math.max(3, st.effectiveLen);
      const roleBoost = role === 'meaning' ? 1.25 : role === 'stt' ? 0.55 : role === 'pos' ? 0.7 : 1;
      return Math.pow(base, 0.74) * roleBoost;
    });
    return {
      colWidthsPct: normalizePercentages(rawWeights),
      roles,
      defaultAligns,
      noWrapCols,
      softWrapCols,
    };
  }

  const remainingPct = 100 - fixedSum;
  const flexWeights = colStats.map((st, cIdx) => {
    if (fixedWidths[cIdx] !== null) return 0;
    const role = roles[cIdx];
    const base = Math.max(4, st.effectiveLen);
    // Slightly favor meaning/explanation columns while respecting actual length
    const roleFactor = role === 'meaning' ? 1.18 : role === 'vocab' ? 0.96 : 1.0;
    return Math.pow(base, 0.74) * roleFactor;
  });

  const flexWeightSum = flexWeights.reduce((a, b) => a + b, 0) || 1;
  const minFlexPct = Math.min(14, remainingPct / Math.max(1, flexCount) * 0.55);

  const rawWidths = fixedWidths.map((fw, cIdx) => {
    if (fw !== null) return fw;
    const share = (flexWeights[cIdx] / flexWeightSum) * remainingPct;
    const st = colStats[cIdx];
    // Prevent a very short column from inflating overly when paired with a very long column,
    // while keeping enough room for single words / header label
    const minTokenNeed = Math.min(26, Math.max(minFlexPct, st.headerVisualLen * 0.95 + 3.5));
    return Math.max(minTokenNeed, share);
  });

  // For 2-column tables, prevent extreme imbalance (keep within 18%..82%)
  if (colCount === 2 && fixedWidths[0] === null && fixedWidths[1] === null) {
    const total = rawWidths[0] + rawWidths[1];
    const p0 = Math.min(80, Math.max(20, (rawWidths[0] / total) * 100));
    rawWidths[0] = p0;
    rawWidths[1] = 100 - p0;
  }

  return {
    colWidthsPct: normalizePercentages(rawWidths),
    roles,
    defaultAligns,
    noWrapCols,
    softWrapCols,
  };
}
