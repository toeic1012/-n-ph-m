import { getTypographicScale, PAPER_DIMENSIONS } from '../data/presets';
import {
  BookConfig,
  CalloutBlock,
  ChapterBlock,
  ExampleBlock,
  FigureBlock,
  FootnoteWordsBlock,
  FormulaBlock,
  HeadingBlock,
  ListBlock,
  ManuscriptBlock,
  McqBlock,
  PageBreakBlock,
  PageDimensionsMm,
  PaginatedPage,
  PaginationResult,
  ParagraphBlock,
  ParallelBlock,
  ParsedManuscript,
  Part6HeaderBlock,
  Part6PassageBlock,
  Part6QuestionsBlock,
  Part7ClusterBlock,
  Part7EndBlock,
  Part7HeaderBlock,
  Part7PassageBlock,
  Part7QuestionsBlock,
  QuoteBlock,
  SummaryBlock,
  TableBlock,
  TableLayoutOverride,
} from '../types/typesetting';
import { stripFormattingMarkers } from './inlineFormatting';
import { mergeFootnoteWordsBlocks } from './manuscriptParser';
import { computeSmartTableSizing } from './tableSizing';

const PT_TO_MM = 0.352778;

export function getPageDimensions(config: BookConfig): PageDimensionsMm {
  const spec = PAPER_DIMENSIONS[config.paperSize];
  if (config.internationalTemplate === 'th-comic-green') {
    return {
      widthMm: spec.widthMm,
      heightMm: spec.heightMm,
      topMm: 10,
      bottomMm: 10,
      innerMm: 11,
      outerMm: 11,
    };
  }
  if (config.internationalTemplate === 'toeic-1012') {
    return {
      widthMm: spec.widthMm,
      heightMm: spec.heightMm,
      topMm: 20,
      bottomMm: 20,
      innerMm: 22,
      outerMm: 22,
    };
  }
  const margins =
    config.printMode === 'In 2 mặt đóng gáy' ? spec.marginsDuplex : spec.marginsDigital;
  return {
    widthMm: spec.widthMm,
    heightMm: spec.heightMm,
    topMm: margins.top,
    bottomMm: margins.bottom,
    innerMm: margins.inner,
    outerMm: margins.outer,
  };
}

export function wrapTextToLines(
  text: string,
  maxWidthMm: number,
  fontSizePt: number,
  firstLineIndentMm = 0
): string[] {
  const hardSegments = text.split(/<br\s*\/?>|\[br\]|\r?\n/gi);
  const avgCharWidthMm = fontSizePt * PT_TO_MM * 0.54;
  const lines: string[] = [];
  let lineIndex = 0;

  for (let sIdx = 0; sIdx < hardSegments.length; sIdx++) {
    const words = hardSegments[sIdx].trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (hardSegments.length > 1) {
        lines.push('');
        lineIndex++;
      }
      continue;
    }

    let currentLine = '';
    for (const word of words) {
      const cleanLen = stripFormattingMarkers(word).length;
      const currentCleanLen = stripFormattingMarkers(currentLine).length;
      const usableWidth =
        lineIndex === 0 ? Math.max(20, maxWidthMm - firstLineIndentMm) : maxWidthMm;
      const maxChars = Math.max(10, Math.floor(usableWidth / avgCharWidthMm));

      if (!currentLine) {
        currentLine = word;
      } else if (currentCleanLen + 1 + cleanLen <= maxChars) {
        currentLine += ' ' + word;
      } else {
        lines.push(currentLine);
        lineIndex++;
        currentLine = word;
      }
    }
    if (currentLine) {
      lines.push(currentLine);
      lineIndex++;
    }
  }

  return lines;
}

function estimateOpeningHeaderHeight(
  contentWidthMm: number,
  config: BookConfig
): number {
  const scale = getTypographicScale(config);
  const titleLines = wrapTextToLines(
    config.bookTitle || 'Tên chuyên đề',
    contentWidthMm - 8,
    scale.h1Pt
  );
  const titleH = titleLines.length * (scale.h1Pt * 1.25 * PT_TO_MM);
  const lecturerH = config.author ? 7 : 0;
  const dateH = config.publishDate ? 6 : 0;
  return 10 + titleH + lecturerH + dateH + 10;
}

function estimateBlockBaseHeight(
  block: ManuscriptBlock,
  contentWidthMm: number,
  config: BookConfig
): number {
  const scale = getTypographicScale(config);
  const isThComicGreen = config.internationalTemplate === 'th-comic-green';
  const isToeic1012 = config.internationalTemplate === 'toeic-1012';
  const bodyLineMm = config.fontSizePt * (isToeic1012 ? Math.max(1.65, config.lineHeight) : config.lineHeight) * PT_TO_MM;
  const boxLineMm = scale.boxPt * (isThComicGreen ? 1.32 : isToeic1012 ? 1.65 : 1.35) * PT_TO_MM;

  switch (block.type) {
    case 'summary': {
      const boxWidth = isThComicGreen ? contentWidthMm - 8 : contentWidthMm * 0.88 - 10;
      let totalLines = isThComicGreen ? 1.0 : 1.6;
      for (const l of block.lines) {
        totalLines += wrapTextToLines(l, boxWidth, scale.boxPt).length;
      }
      return (isThComicGreen ? 6 : 14) + totalLines * boxLineMm;
    }
    case 'chapter': {
      if (config.chapterStyle === 'academic-centered') {
        const titleLines = wrapTextToLines(block.title, contentWidthMm - 8, scale.h1Pt);
        const titleH = titleLines.length * (scale.h1Pt * 1.25 * PT_TO_MM);
        const labelH = 5;
        const lecturerH = config.author ? 6.5 : 0;
        const dateH = config.publishDate ? 5.5 : 0;
        return 14 + labelH + titleH + lecturerH + dateH;
      }
      if (config.chapterStyle === 'numbered-outline') {
        const displayTitle = block.outlineNumber
          ? `${block.outlineNumber}. ${block.title}`
          : block.title;
        const titleLines = wrapTextToLines(displayTitle, contentWidthMm, scale.h1Pt);
        return 8 + titleLines.length * (scale.h1Pt * 1.25 * PT_TO_MM) + 6;
      }
      const titleLines = wrapTextToLines(block.title, contentWidthMm, scale.h1Pt);
      return 8 + 5 + titleLines.length * (scale.h1Pt * 1.25 * PT_TO_MM) + 6;
    }
    case 'h2': {
      const displayText =
        block.customNumber !== undefined
          ? block.customNumber
            ? `${block.customNumber} ${block.cleanTitle}`
            : block.cleanTitle
          : config.autoNumberHeadings !== false
          ? `${block.autoNumber} ${block.cleanTitle}`
          : block.text;
      const lines = wrapTextToLines(displayText, contentWidthMm, scale.h2Pt);
      return (
        scale.h2BeforePt * PT_TO_MM +
        lines.length * (scale.h2Pt * 1.3 * PT_TO_MM) +
        scale.h2AfterPt * PT_TO_MM
      );
    }
    case 'h3': {
      const displayText =
        block.customNumber !== undefined
          ? block.customNumber
            ? `${block.customNumber} ${block.cleanTitle}`
            : block.cleanTitle
          : config.autoNumberHeadings !== false
          ? `${block.autoNumber} ${block.cleanTitle}`
          : block.text;
      const lines = wrapTextToLines(displayText, contentWidthMm, scale.h3Pt);
      return (
        scale.h3BeforePt * PT_TO_MM +
        lines.length * (scale.h3Pt * 1.3 * PT_TO_MM) +
        scale.h3AfterPt * PT_TO_MM
      );
    }
    case 'paragraph': {
      const effectiveAlign = block.align ?? config.bodyTextAlign ?? 'justify';
      const indent =
        config.paragraphStyle === 'indented' &&
        (effectiveAlign === 'left' || effectiveAlign === 'justify')
          ? 6
          : 0;
      const lines = wrapTextToLines(block.text, contentWidthMm, config.fontSizePt, indent);
      const spacingAfter = config.paragraphStyle === 'spaced' ? scale.paraAfterPt * PT_TO_MM : 0;
      return lines.length * bodyLineMm + spacingAfter;
    }
    case 'callout': {
      const innerWidth = contentWidthMm - (isThComicGreen ? 8 : 10);
      let totalLines = isThComicGreen ? 1.2 : 1.5;
      for (const l of block.lines) {
        totalLines += wrapTextToLines(l, innerWidth, scale.boxPt).length;
      }
      return (isThComicGreen ? 7.5 : 15) + totalLines * boxLineMm;
    }
    case 'quote': {
      const innerWidth = Math.max(36, contentWidthMm - 18);
      const quotePt =
        block.styleVariant === 'script'
          ? config.fontSizePt * 1.25
          : block.styleVariant === 'minimal'
          ? config.fontSizePt * 1.06
          : config.fontSizePt * 1.15;
      const quoteLineMm = quotePt * 1.62 * PT_TO_MM;
      let totalLines = 0;
      for (const l of block.lines) {
        if (/^-{3,}$/.test(l.trim())) {
          totalLines += 0.5;
        } else {
          totalLines += wrapTextToLines(l, innerWidth, quotePt).length;
        }
      }
      const attrH = block.attribution ? 6.5 : 0;
      return 14 + Math.max(1, totalLines) * quoteLineMm + attrH;
    }
    case 'formula': {
      return (isThComicGreen ? 10.5 : 15) + (block.caption ? 4 : 0);
    }
    case 'example': {
      const innerWidth = contentWidthMm - (isThComicGreen ? 8 : 10);
      let totalLines = isThComicGreen ? 1.2 : 1.5;
      for (const l of block.lines) {
        totalLines += wrapTextToLines(l, innerWidth, scale.boxPt).length;
      }
      return (isThComicGreen ? 7.5 : 15) + totalLines * boxLineMm;
    }
    case 'figure': {
      const capLines = wrapTextToLines(
        `Hình ${block.autoNumber}: ${block.caption}`,
        contentWidthMm,
        scale.metaPt
      );
      const figImg = config.figureImages?.[block.autoNumber];
      const frameH = figImg?.dataUrl ? (figImg.heightMm ?? 52) + 12 : 38;
      return frameH + capLines.length * (scale.metaPt * 1.35 * PT_TO_MM) + 6;
    }
    case 'mcq': {
      const mcqWidth = isThComicGreen ? Math.max(40, (contentWidthMm - 4) / 2 - 4) : contentWidthMm;
      let totalLines = block.question
        ? wrapTextToLines(block.question, mcqWidth, isThComicGreen ? 9.5 : config.fontSizePt).length
        : 0;
      if (block.translation) {
        totalLines += wrapTextToLines(block.translation, mcqWidth - 5, Math.max(8.8, config.fontSizePt - 1)).length * 0.9;
      }
      for (const opt of block.options) {
        totalLines += wrapTextToLines(
          `(${opt.label}) ${opt.text}`,
          mcqWidth - (isToeic1012 ? 11 : 6),
          isThComicGreen ? 9.0 : config.fontSizePt * 0.96
        ).length;
        if (opt.note) {
          totalLines += wrapTextToLines(
            opt.note,
            mcqWidth - 13,
            Math.max(8.5, config.fontSizePt - 1.2)
          ).length * 0.88;
        }
      }
      if (isThComicGreen) {
        // Rendered in 2-column grid, so average vertical contribution per MCQ is halved
        return (5 + totalLines * (9.5 * 1.3 * PT_TO_MM) + block.options.length * 0.5) * 0.55;
      }
      if (isToeic1012) {
        return 6 + totalLines * bodyLineMm + block.options.length * 1.4;
      }
      return 4.5 + totalLines * bodyLineMm + block.options.length * 0.7 + 4.5;
    }
    case 'list': {
      let totalLines = 0;
      for (const item of block.items) {
        totalLines += wrapTextToLines(item, contentWidthMm - 7, config.fontSizePt).length;
      }
      return (isThComicGreen ? 1.5 : 2) + totalLines * bodyLineMm + block.items.length * (isThComicGreen ? 0.45 : 0.9) + (isThComicGreen ? 1.8 : 3);
    }
    case 'table': {
      return isThComicGreen ? 7 + (block.rows.length + 1) * 5.2 : 12 + (block.rows.length + 1) * 7.5;
    }
    case 'parallel': {
      const colW = Math.max(20, (contentWidthMm - 8) / 2);
      let h = block.title ? (isThComicGreen ? 5.5 : 8) : 2.5;
      for (const pair of block.pairs) {
        const lLines = wrapTextToLines(pair.left, colW, config.fontSizePt).length;
        const rLines = pair.right
          ? wrapTextToLines(pair.right, colW, config.fontSizePt).length
          : 0;
        h += Math.max(1, lLines, rLines) * bodyLineMm + (isThComicGreen ? 1.5 : 2.5);
      }
      return h + (isThComicGreen ? 2.5 : 4);
    }
    case 'part6-header': {
      const dirLines = wrapTextToLines(block.directions, contentWidthMm, config.fontSizePt * 0.92).length;
      return 11 + dirLines * (config.fontSizePt * 0.92 * 1.45 * PT_TO_MM) + 5;
    }
    case 'part6-passage': {
      const innerW = Math.max(40, contentWidthMm - 10);
      const p6Lh =
        block.lineHeight ??
        (block.passageMode === 'part7'
          ? (config.part7LineHeight ?? config.part6LineHeight ?? 2.45)
          : (config.part6LineHeight ?? 2.45));
      const passageLineMm = Math.max(9.2, config.fontSizePt * 0.96) * p6Lh * PT_TO_MM;
      let h = 13.5; // Lead-in sentence + frame padding/margins
      if (block.webBreadcrumb) h += 7.5;
      if (block.docTitle) {
        h += wrapTextToLines(block.docTitle, innerW, config.fontSizePt * 1.05).length * (config.fontSizePt * 1.35 * PT_TO_MM) + 3.5;
      }
      if (block.emailHeaders.length > 0) {
        h += block.emailHeaders.length * (config.fontSizePt * 1.55 * PT_TO_MM) + 6;
      }
      for (const para of block.paragraphs) {
        const lines = wrapTextToLines(para, innerW, config.fontSizePt).length;
        h += lines * passageLineMm + 3.8;
      }
      return h + 5;
    }
    case 'part6-questions': {
      if (isToeic1012) {
        const optW = Math.max(40, contentWidthMm - 14);
        const p6QLineMm =
          config.fontSizePt *
          (config.part6QuestionLineHeight ?? Math.max(1.65, config.lineHeight)) *
          PT_TO_MM;
        let h = 4;
        for (const item of block.items) {
          h += p6QLineMm + 1.5;
          for (const opt of item.options) {
            const lines = wrapTextToLines(opt.text, optW, config.fontSizePt).length;
            h += Math.max(1, lines) * p6QLineMm + 1.1;
          }
          h += 4.5;
        }
        return h + 4;
      }
      const splitIdx = Math.ceil(block.items.length / 2);
      const leftItems = block.items.slice(0, splitIdx);
      const rightItems = block.items.slice(splitIdx);
      const colTextW = Math.max(24, (contentWidthMm - 10) / 2 - 16);
      const optFontPt = config.fontSizePt * 0.94;
      const optLineMm = optFontPt * (config.part6QuestionLineHeight ?? 1.5) * PT_TO_MM;
      const calcColH = (colItems: Part6QuestionsBlock['items']) => {
        let ch = 0;
        for (const item of colItems) {
          for (const opt of item.options) {
            const lines = wrapTextToLines(opt.text, colTextW, optFontPt).length;
            ch += Math.max(1, lines) * optLineMm + 1.15;
          }
          ch += 4.2;
        }
        return ch;
      };
      return Math.max(calcColH(leftItems), calcColH(rightItems)) + 6;
    }
    case 'part7-header': {
      const dirLines = wrapTextToLines(block.directions, contentWidthMm, config.fontSizePt * 0.91).length;
      return 12 + dirLines * (config.fontSizePt * 0.91 * 1.5 * PT_TO_MM) + 5;
    }
    case 'part7-cluster': {
      const lead = `Questions ${block.questionRange} refer to the following ${block.textType}.`;
      const lines = wrapTextToLines(lead, contentWidthMm, config.fontSizePt * 0.94).length;
      return lines * (config.fontSizePt * 0.94 * 1.45 * PT_TO_MM) + 5;
    }
    case 'part7-passage': {
      const innerW = Math.max(40, contentWidthMm - 12);
      const bodyFontPt = Math.max(8.5, config.fontSizePt * 0.92);
      const p7Lh = block.lineHeight ?? config.part7LineHeight ?? Math.max(1.42, config.lineHeight * 0.95);
      const lineMm = bodyFontPt * p7Lh * PT_TO_MM;
      let h = 9; // outer padding + margins
      if (block.showLeadIn && block.questionRange) h += 6.5;
      if (block.webUrl) h += 8;
      if (block.menuItems && block.menuItems.length > 0) h += 6.5;
      if (block.badgeLabel) h += 5.5;
      if (block.docTitle) {
        h += wrapTextToLines(block.docTitle, innerW, bodyFontPt * 1.25).length * (bodyFontPt * 1.4 * PT_TO_MM) + 2.5;
      }
      if (block.docSubtitle) h += lineMm + 1.5;
      if (block.authorByline) h += lineMm + 1.2;
      if (block.starRating) h += 5;
      if (block.emailHeaders.length > 0) {
        h += block.emailHeaders.length * (bodyFontPt * 1.42 * PT_TO_MM) + 5.5;
      }
      if (block.messages && block.messages.length > 0) {
        h += 14; // phone/chat chrome top+bottom
        const msgW = Math.max(36, innerW * 0.72);
        for (const msg of block.messages) {
          const lines = wrapTextToLines(msg.text, msgW, bodyFontPt * 0.94).length;
          h += 4.5 + Math.max(1, lines) * (bodyFontPt * 0.94 * p7Lh * PT_TO_MM) + 3.5;
        }
      }
      let bodyH = 0;
      const bodyW = block.twoColumn ? Math.max(30, (innerW - 7) / 2) : innerW;
      for (const node of block.bodyNodes) {
        if (node.kind === 'paragraph') {
          const lines = wrapTextToLines(node.text, bodyW, bodyFontPt).length;
          bodyH += Math.max(1, lines) * lineMm + 2;
        } else if (node.kind === 'list') {
          for (const it of node.items) {
            const lines = wrapTextToLines(it, bodyW - 6, bodyFontPt).length;
            bodyH += Math.max(1, lines) * lineMm + 0.8;
          }
          bodyH += 2;
        } else if (node.kind === 'table') {
          const rowCount = node.table.rows.length + (node.table.hasHeaderRow ? 1 : 0);
          bodyH += rowCount * (bodyFontPt * 1.75 * PT_TO_MM) + 5;
        } else if (node.kind === 'dual-header' || node.kind === 'dual-box') {
          const maxL = Math.max(node.leftLines.length, node.rightLines.length, 1);
          bodyH += maxL * lineMm + 6;
        } else if (node.kind === 'signature') {
          bodyH += 9;
        } else if (node.kind === 'divider') {
          bodyH += 3.5;
        } else if (node.kind === 'footnote') {
          const lines = wrapTextToLines(node.text, bodyW, bodyFontPt * 0.86).length;
          bodyH += Math.max(1, lines) * (bodyFontPt * 0.86 * 1.4 * PT_TO_MM) + 1.5;
        }
      }
      h += block.twoColumn ? Math.ceil(bodyH / 1.85) + 4 : bodyH;
      return h + 4;
    }
    case 'part7-questions': {
      const qFontPt = Math.max(8.5, config.fontSizePt * 0.92);
      const qLineMm = qFontPt * (config.part7QuestionLineHeight ?? 1.46) * PT_TO_MM;
      if (isToeic1012) {
        const w = Math.max(40, contentWidthMm - 14);
        let h = 4;
        for (const item of block.items) {
          h += Math.max(1, wrapTextToLines(item.stem, w, qFontPt).length) * qLineMm + 1.5;
          if (item.quotedSentence) {
            h += Math.max(1, wrapTextToLines(item.quotedSentence, w, qFontPt).length) * qLineMm + 3;
          }
          for (const opt of item.options) {
            h += Math.max(1, wrapTextToLines(opt.text, w - 7, qFontPt).length) * qLineMm + 1;
          }
          h += 4;
        }
        return h + 4;
      }
      const splitIdx = Math.ceil(block.items.length / 2);
      const leftItems = block.items.slice(0, splitIdx);
      const rightItems = block.items.slice(splitIdx);
      const colW = Math.max(26, (contentWidthMm - 8) / 2 - 9);
      const calcColH = (colItems: Part7QuestionsBlock['items']) => {
        let ch = 0;
        for (const item of colItems) {
          ch += Math.max(1, wrapTextToLines(item.stem, colW, qFontPt).length) * qLineMm + 1.4;
          if (item.quotedSentence) {
            ch += Math.max(1, wrapTextToLines(item.quotedSentence, colW, qFontPt).length) * qLineMm + 3;
          }
          for (const opt of item.options) {
            ch += Math.max(1, wrapTextToLines(opt.text, colW - 7, qFontPt).length) * qLineMm + 0.95;
          }
          ch += 3.5;
        }
        return ch;
      };
      return Math.max(calcColH(leftItems), calcColH(rightItems)) + 5;
    }
    case 'part7-end': {
      const lines = wrapTextToLines(block.text, contentWidthMm - 10, config.fontSizePt * 0.94).length;
      return 10 + Math.max(1, lines) * (config.fontSizePt * 0.94 * 1.48 * PT_TO_MM) + 5;
    }
    case 'footnote-words': {
      const layout = block.layout ?? 'inline';
      if (layout === '2col' || layout === '3col') {
        const cols = layout === '3col' ? 3 : 2;
        const fontPt = layout === '3col' ? 7.2 : 7.5;
        const usePerQuestionCells =
          block.groups.some((g) => Boolean(g.questionNumber)) && block.groups.length >= cols;
        const colW = Math.max(
          24,
          (contentWidthMm - (cols - 1) * 4.5 - 2) / cols - (usePerQuestionCells ? 6 : 0)
        );
        const cellTexts: string[] = usePerQuestionCells
          ? block.groups.map((g) =>
              g.entries
                .map((e) => [e.term, e.pos, e.ipa, e.meaning].filter(Boolean).join(' '))
                .join('   ')
            )
          : block.groups.flatMap((g) =>
              g.entries.map((e) => [e.term, e.pos, e.ipa, e.meaning].filter(Boolean).join(' '))
            );
        const rows = Math.ceil(cellTexts.length / cols);
        let gridH = 0;
        for (let r = 0; r < rows; r++) {
          let maxRowLines = 1;
          for (let c = 0; c < cols; c++) {
            const txt = cellTexts[r * cols + c];
            if (!txt) continue;
            const lCount = wrapTextToLines(txt, colW, fontPt).length;
            if (lCount > maxRowLines) maxRowLines = lCount;
          }
          gridH += maxRowLines * (fontPt * 1.46 * PT_TO_MM) + 1.0;
        }
        return 11 + gridH;
      }
      const flowWidthMm = Math.max(40, contentWidthMm - 22);
      const flatText = block.groups
        .map((g) => {
          const prefix = g.questionNumber ? `${g.questionNumber} ` : '';
          const body = g.entries
            .map((e) =>
              [e.term, e.pos, e.ipa, e.meaning].filter(Boolean).join(' ')
            )
            .join('   ');
          return `${prefix}${body}`;
        })
        .join('    ');
      const lines = wrapTextToLines(flatText, flowWidthMm, 7.5).length;
      return 8 + Math.max(1, lines) * (7.5 * 1.48 * PT_TO_MM);
    }
    case 'pagebreak': {
      return 0;
    }
  }
}

function estimateTableRowHeightMm(
  row: string[],
  colCount: number,
  contentWidthMm: number,
  fontSizePt: number,
  tableLayout?: TableLayoutOverride,
  overrideHeightMm?: number,
  isCompactComicGreen = false,
  smartColWidthsPct?: number[]
): number {
  const tableWidthRatio = Math.min(1, Math.max(0.45, (tableLayout?.tableWidthPct ?? 100) / 100));
  const effectiveTableWidthMm = contentWidthMm * tableWidthRatio;
  const customCols =
    tableLayout?.colWidthsPct && tableLayout.colWidthsPct.length === colCount
      ? tableLayout.colWidthsPct
      : smartColWidthsPct && smartColWidthsPct.length === colCount
      ? smartColWidthsPct
      : null;

  const tableFontPt = isCompactComicGreen ? 9.0 : Math.max(8.5, fontSizePt - 0.8);
  const lineMm = tableFontPt * (isCompactComicGreen ? 1.25 : 1.38) * PT_TO_MM;
  let maxLines = 1;
  for (let cIdx = 0; cIdx < row.length; cIdx++) {
    const colPct = customCols ? customCols[cIdx] : 100 / Math.max(1, colCount);
    const cellWidth = Math.max(8, effectiveTableWidthMm * (colPct / 100) - (isCompactComicGreen ? 3.2 : 5.2));
    const wrapped = wrapTextToLines(row[cIdx], cellWidth, tableFontPt);
    if (wrapped.length > maxLines) maxLines = wrapped.length;
  }
  return Math.max(maxLines * lineMm + (isCompactComicGreen ? 2.5 : 4.2), overrideHeightMm ?? 0);
}

export function paginateManuscript(
  parsed: ParsedManuscript,
  config: BookConfig
): PaginationResult {
  const dimensions = getPageDimensions(config);
  const scale = getTypographicScale(config);
  const rawContentWidthMm = dimensions.widthMm - dimensions.innerMm - dimensions.outerMm;
  const contentWidthMm =
    config.internationalTemplate === 'usa' || config.internationalTemplate === 'switzerland'
      ? rawContentWidthMm * 0.72
      : config.internationalTemplate === 'swiss-grid'
      ? rawContentWidthMm * 0.75
      : config.internationalTemplate === 'us-academic'
      ? rawContentWidthMm * 0.8
      : config.internationalTemplate === 'denmark'
      ? rawContentWidthMm * 0.68
      : config.internationalTemplate === 'netherlands'
      ? rawContentWidthMm * 0.74
      : config.internationalTemplate === 'italy'
      ? rawContentWidthMm * 0.75
      : config.internationalTemplate === 'brazil'
      ? rawContentWidthMm * 0.78
      : rawContentWidthMm;
  // Reserve bottom safety margin so sub-pixel font wrapping never clips the last line
  const isThComicGreenTpl = config.internationalTemplate === 'th-comic-green';
  const availableHeightMm = Math.max(
    40,
    dimensions.heightMm - dimensions.topMm - dimensions.bottomMm - (isThComicGreenTpl ? 4 : 7)
  );
  const bodyLineMm = config.fontSizePt * config.lineHeight * PT_TO_MM;
  const paraSpacingAfterMm =
    config.paragraphStyle === 'spaced' ? scale.paraAfterPt * PT_TO_MM : 0;

  const pages: PaginatedPage[] = [];
  const auditStats = {
    widowOrphanProtectedParagraphs: 0,
    keepWithNextHeadings: 0,
    keepTogetherBlocks: 0,
    hardChapterBreaks: 0,
    splitTablesWithRepeatedHeaders: 0,
    autoNumberedTables: parsed.counts.tables,
    autoNumberedFigures: parsed.counts.figures,
    autoNumberedExamples: parsed.counts.examples,
    suppressedHeaderPages: 0,
    blankVersoPages: 0,
  };

  const startFolio = Math.max(0, Math.round(config.pageNumberStart ?? 1));
  let folioCounter = startFolio - 1;

  const createPage = (
    kind: PaginatedPage['kind'],
    chapterIndex: number,
    chapterTitle: string
  ): PaginatedPage => {
    const nextPhysical = pages.length + 1;
    const side: 'recto' | 'verso' = nextPhysical % 2 === 1 ? 'recto' : 'verso';

    let folioNumber: number | null = null;
    if (kind !== 'blank-verso' && kind !== 'cover') {
      folioCounter++;
      folioNumber = folioCounter;
    } else if (
      kind === 'cover' &&
      !config.showCoverPage &&
      config.openingStyle === 'academic-header'
    ) {
      folioCounter++;
      folioNumber = folioCounter;
    }

    // Running Header shown on all interior content pages (suppressed on cover, blank-verso, and chapter-opener)
    const showRunningHeader = kind === 'content';
    const showFooterNumber =
      kind === 'content' ||
      (kind === 'chapter-opener' && config.chapterOpenerPageNumber) ||
      (kind === 'cover' &&
        !config.showCoverPage &&
        config.openingStyle === 'academic-header' &&
        config.chapterOpenerPageNumber);

    if (!showRunningHeader) {
      auditStats.suppressedHeaderPages++;
    }

    const page: PaginatedPage = {
      pageNumber: nextPhysical,
      folioNumber,
      side,
      kind,
      chapterIndex,
      chapterTitle,
      showRunningHeader,
      showFooterNumber,
      fragments: [],
      usedHeightMm: 0,
      availableHeightMm,
    };
    pages.push(page);
    return page;
  };

  const isManualBreakOnly = (config.pageBreakMode ?? 'manual') === 'manual';

  let currentChapterIndex = 1;
  let currentChapterTitle = parsed.chapters[0]?.title || config.bookTitle;
  let currentPage: PaginatedPage;

  const ensureChapterStartPage = (chapIdx: number, chapTitle: string): PaginatedPage => {
    const nextPhysical = pages.length + 1;
    const wouldBeSide: 'recto' | 'verso' = nextPhysical % 2 === 1 ? 'recto' : 'verso';
    if (
      !isManualBreakOnly &&
      config.printMode === 'In 2 mặt đóng gáy' &&
      config.startChapterOnRecto &&
      wouldBeSide === 'verso'
    ) {
      createPage('blank-verso', chapIdx, chapTitle);
      auditStats.blankVersoPages++;
    }
    return createPage('chapter-opener', chapIdx, chapTitle);
  };

  const useCenteredChapterHeader =
    config.chapterStyle === 'academic-centered' && parsed.chapters.length > 0;

  if (config.showCoverPage) {
    // Dedicated Cover Page (Page 1)
    const coverPage = createPage('cover', 0, config.bookTitle);
    coverPage.usedHeightMm = availableHeightMm * 0.55;
    currentPage = coverPage;

    if (config.openingStyle === 'academic-header' && !useCenteredChapterHeader) {
      currentPage = ensureChapterStartPage(1, currentChapterTitle);
      const openingH = estimateOpeningHeaderHeight(contentWidthMm, config);
      currentPage.fragments.push({ kind: 'opening-header' });
      currentPage.usedHeightMm += openingH;
    }
  } else if (config.openingStyle === 'academic-header' && !useCenteredChapterHeader) {
    currentPage = createPage('cover', 1, currentChapterTitle);
    const openingH = estimateOpeningHeaderHeight(contentWidthMm, config);
    currentPage.fragments.push({ kind: 'opening-header' });
    currentPage.usedHeightMm += openingH;
  } else {
    const coverPage = createPage('cover', 0, config.bookTitle);
    coverPage.usedHeightMm = availableHeightMm * 0.55;
    currentPage = coverPage;
  }

  const ensureActivePage = (chapIdx: number, chapTitle: string): PaginatedPage => {
    if (currentPage.kind === 'cover' && currentPage.fragments.length === 0) {
      if (!config.showCoverPage && pages.length === 1) {
        currentPage.kind = 'content';
        currentPage.chapterIndex = chapIdx;
        currentPage.chapterTitle = chapTitle;
        currentPage.folioNumber = startFolio;
        folioCounter = startFolio;
        currentPage.showRunningHeader = false;
        currentPage.showFooterNumber = config.chapterOpenerPageNumber;
        currentPage.usedHeightMm = 0;
      } else {
        currentPage = ensureChapterStartPage(chapIdx, chapTitle);
      }
    }
    return currentPage;
  };

  let blocks = parsed.blocks;
  if (
    useCenteredChapterHeader &&
    blocks.length >= 2 &&
    blocks[0].type === 'summary' &&
    blocks[1].type === 'chapter'
  ) {
    blocks = [blocks[1], blocks[0], ...blocks.slice(2)];
  }
  let hasPlacedAnyChapter = false;

  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];

    // Manual Page Break ([Ngắt trang] / [Xuống trang])
    if (block.type === 'pagebreak') {
      if (currentPage.kind === 'cover' && currentPage.fragments.length === 0) {
        currentPage = ensureActivePage(currentChapterIndex, currentChapterTitle);
      }
      if (currentPage.fragments.length > 0) {
        currentPage = createPage('content', currentChapterIndex, currentChapterTitle);
      }
      currentPage.fragments.push({
        kind: 'pagebreak-marker',
        block: block as PageBreakBlock,
      });
      continue;
    }

    // Summary Box (Hộp Tóm tắt)
    if (block.type === 'summary') {
      const sBlock = block as SummaryBlock;
      const page = ensureActivePage(currentChapterIndex, currentChapterTitle);
      const h = estimateBlockBaseHeight(sBlock, contentWidthMm, config);
      auditStats.keepTogetherBlocks++;

      if (!isManualBreakOnly && page.fragments.length > 0 && page.usedHeightMm + h > availableHeightMm) {
        currentPage = createPage('content', currentChapterIndex, currentChapterTitle);
      }
      currentPage.fragments.push({ kind: 'summary', block: sBlock });
      currentPage.usedHeightMm += h;
      continue;
    }

    // Chapter Heading (CHƯƠNG 1, CHƯƠNG 2... hoặc 1., 2.)
    if (block.type === 'chapter') {
      const chapBlock = block as ChapterBlock;
      currentChapterIndex = chapBlock.chapterIndex;
      currentChapterTitle =
        config.chapterStyle === 'numbered-outline'
          ? `${chapBlock.outlineNumber}. ${chapBlock.title}`
          : `${chapBlock.chapterLabel}: ${chapBlock.title}`;
      auditStats.keepWithNextHeadings++;

      const chapH = estimateBlockBaseHeight(chapBlock, contentWidthMm, config);
      const minFollowMm = bodyLineMm * 2.2;

      const hasOpeningHeaderOnCurrent = currentPage.fragments.some(
        (f) => f.kind === 'opening-header'
      );

      const isInlineFirstChapter =
        !hasPlacedAnyChapter &&
        !useCenteredChapterHeader &&
        config.openingStyle === 'academic-header' &&
        hasOpeningHeaderOnCurrent &&
        (isManualBreakOnly || currentPage.usedHeightMm + chapH + minFollowMm <= availableHeightMm);

      hasPlacedAnyChapter = true;

      if (isManualBreakOnly) {
        if (currentPage.kind === 'cover' && currentPage.fragments.length === 0) {
          if (!config.showCoverPage && pages.length === 1) {
            currentPage.kind = 'chapter-opener';
            currentPage.chapterIndex = currentChapterIndex;
            currentPage.chapterTitle = currentChapterTitle;
            currentPage.folioNumber = startFolio;
            folioCounter = startFolio;
            currentPage.showFooterNumber = config.chapterOpenerPageNumber;
            currentPage.usedHeightMm = 0;
          } else {
            currentPage = ensureChapterStartPage(currentChapterIndex, currentChapterTitle);
          }
        }
      } else if (!isInlineFirstChapter) {
        if (!config.showCoverPage && pages.length === 1 && currentPage.kind === 'cover' && currentPage.fragments.length === 0) {
          // Reuse page 1 as chapter 1 opener when cover page is disabled
          currentPage.kind = 'chapter-opener';
          currentPage.chapterIndex = currentChapterIndex;
          currentPage.chapterTitle = currentChapterTitle;
          currentPage.folioNumber = startFolio;
          folioCounter = startFolio;
          currentPage.showFooterNumber = config.chapterOpenerPageNumber;
          currentPage.usedHeightMm = 0;
        } else {
          currentPage = ensureChapterStartPage(currentChapterIndex, currentChapterTitle);
        }
        auditStats.hardChapterBreaks++;
      }

      currentPage.fragments.push({ kind: 'chapter', block: chapBlock });
      currentPage.usedHeightMm += chapH;
      continue;
    }

    let page = ensureActivePage(currentChapterIndex, currentChapterTitle);

    // Headings (h2, h3) with Keep-with-next
    if (block.type === 'h2' || block.type === 'h3') {
      const headingBlock = block as HeadingBlock;
      auditStats.keepWithNextHeadings++;

      const headingHeight = estimateBlockBaseHeight(headingBlock, contentWidthMm, config);
      const headingTopMarginMm =
        (headingBlock.type === 'h2' ? scale.h2BeforePt : scale.h3BeforePt) * PT_TO_MM;
      const effectiveHeadingHeight =
        page.fragments.length === 0 ? headingHeight - headingTopMarginMm : headingHeight;

      let minFollowHeight = bodyLineMm * 2;
      const nextBlock = blocks[idx + 1];
      if (nextBlock && nextBlock.type !== 'chapter') {
        if (nextBlock.type === 'paragraph') {
          const nextAlign = nextBlock.align ?? config.bodyTextAlign ?? 'justify';
          const indent =
            config.paragraphStyle === 'indented' &&
            (nextAlign === 'left' || nextAlign === 'justify')
              ? 6
              : 0;
          const nextLines = wrapTextToLines(
            nextBlock.text,
            contentWidthMm,
            config.fontSizePt,
            indent
          );
          const minLines = nextLines.length <= 5 ? nextLines.length : 3;
          minFollowHeight = minLines * bodyLineMm + paraSpacingAfterMm;
        } else if (nextBlock.type === 'table') {
          const tbl = nextBlock as TableBlock;
          const tblLayout = config.tableLayouts?.[tbl.autoNumber];
          const smartCols = computeSmartTableSizing(tbl.headers, tbl.rows).colWidthsPct;
          const capH = isThComicGreenTpl ? 5.0 : 7.5;
          const headH = estimateTableRowHeightMm(
            tbl.headers,
            tbl.headers.length,
            contentWidthMm,
            config.fontSizePt,
            tblLayout,
            tblLayout?.rowHeightsMm?.[-1],
            isThComicGreenTpl,
            smartCols
          );
          const firstRowH = tbl.rows[0]
            ? estimateTableRowHeightMm(
                tbl.rows[0],
                tbl.headers.length,
                contentWidthMm,
                config.fontSizePt,
                tblLayout,
                tblLayout?.rowHeightsMm?.[0],
                isThComicGreenTpl,
                smartCols
              )
            : 0;
          minFollowHeight = capH + headH + firstRowH;
        } else if (nextBlock.type === 'list') {
          const lBlock = nextBlock as ListBlock;
          const checkCount = Math.min(lBlock.items.length, 2);
          let firstItemsH = 3.5;
          for (let k = 0; k < checkCount; k++) {
            firstItemsH +=
              wrapTextToLines(lBlock.items[k], contentWidthMm - 7, config.fontSizePt).length *
                bodyLineMm +
              0.9;
          }
          minFollowHeight = firstItemsH;
        } else {
          const fullNextH = estimateBlockBaseHeight(nextBlock, contentWidthMm, config);
          minFollowHeight = Math.min(fullNextH, availableHeightMm * 0.45);
        }
      }

      if (
        !isManualBreakOnly &&
        page.fragments.length > 0 &&
        page.usedHeightMm + effectiveHeadingHeight + minFollowHeight > availableHeightMm
      ) {
        page = createPage('content', currentChapterIndex, currentChapterTitle);
        currentPage = page;
      }

      const finalH =
        page.fragments.length === 0
          ? headingHeight - headingTopMarginMm
          : headingHeight;

      page.fragments.push({ kind: headingBlock.type, block: headingBlock });
      page.usedHeightMm += finalH;
      continue;
    }

    // Paragraph with Widow & Orphan >= 3 lines
    if (block.type === 'paragraph') {
      const pBlock = block as ParagraphBlock;
      const effectiveAlign = pBlock.align ?? config.bodyTextAlign ?? 'justify';
      const shouldIndent =
        config.paragraphStyle === 'indented' &&
        (effectiveAlign === 'left' || effectiveAlign === 'justify');
      const indent = shouldIndent ? 6 : 0;
      const lines = wrapTextToLines(pBlock.text, contentWidthMm, config.fontSizePt, indent);
      if (lines.length === 0) continue;

      auditStats.widowOrphanProtectedParagraphs++;

      if (isManualBreakOnly) {
        page.fragments.push({
          kind: 'paragraph-slice',
          block: pBlock,
          lines,
          isContinuation: false,
          continuesNext: false,
          indentFirstLine: shouldIndent,
        });
        page.usedHeightMm += lines.length * bodyLineMm + paraSpacingAfterMm;
        continue;
      }

      let cursor = 0;
      let isCont = false;

      while (cursor < lines.length) {
        const remainingLinesCount = lines.length - cursor;
        const remainingMm = availableHeightMm - page.usedHeightMm;
        const maxFitLines = Math.floor((remainingMm - paraSpacingAfterMm) / bodyLineMm);

        if (remainingLinesCount <= maxFitLines) {
          const sliceLines = lines.slice(cursor);
          page.fragments.push({
            kind: 'paragraph-slice',
            block: pBlock,
            lines: sliceLines,
            isContinuation: isCont,
            continuesNext: false,
            indentFirstLine: !isCont && shouldIndent,
          });
          page.usedHeightMm += sliceLines.length * bodyLineMm + paraSpacingAfterMm;
          break;
        }

        if (remainingLinesCount < 6 || maxFitLines < 3) {
          if (page.fragments.length > 0) {
            page = createPage('content', currentChapterIndex, currentChapterTitle);
            currentPage = page;
            continue;
          } else {
            const take = Math.min(
              remainingLinesCount,
              Math.max(3, Math.floor(availableHeightMm / bodyLineMm))
            );
            const sliceLines = lines.slice(cursor, cursor + take);
            page.fragments.push({
              kind: 'paragraph-slice',
              block: pBlock,
              lines: sliceLines,
              isContinuation: isCont,
              continuesNext: cursor + take < lines.length,
              indentFirstLine: !isCont && shouldIndent,
            });
            page.usedHeightMm += sliceLines.length * bodyLineMm;
            cursor += take;
            isCont = true;
            if (cursor < lines.length) {
              page = createPage('content', currentChapterIndex, currentChapterTitle);
              currentPage = page;
            }
            continue;
          }
        }

        let takeLines = maxFitLines;
        if (remainingLinesCount - takeLines < 3) {
          takeLines = remainingLinesCount - 3;
        }

        if (takeLines < 3) {
          page = createPage('content', currentChapterIndex, currentChapterTitle);
          currentPage = page;
          continue;
        }

        const sliceLines = lines.slice(cursor, cursor + takeLines);
        page.fragments.push({
          kind: 'paragraph-slice',
          block: pBlock,
          lines: sliceLines,
          isContinuation: isCont,
          continuesNext: true,
          indentFirstLine: !isCont && shouldIndent,
        });
        page.usedHeightMm += sliceLines.length * bodyLineMm;
        cursor += takeLines;
        isCont = true;
        page = createPage('content', currentChapterIndex, currentChapterTitle);
        currentPage = page;
      }
      continue;
    }

    // Long Tables with repeated <thead>
    if (block.type === 'table') {
      const tBlock = block as TableBlock;
      const tblLayout = config.tableLayouts?.[tBlock.autoNumber];
      const colCount = tBlock.headers.length;
      const smartCols = computeSmartTableSizing(tBlock.headers, tBlock.rows).colWidthsPct;
      const captionH = isThComicGreenTpl ? 5.0 : 7.5;
      const theadH = estimateTableRowHeightMm(
        tBlock.headers,
        colCount,
        contentWidthMm,
        config.fontSizePt,
        tblLayout,
        tblLayout?.rowHeightsMm?.[-1],
        isThComicGreenTpl,
        smartCols
      );
      const rowHeights = tBlock.rows.map((r, rIdx) =>
        estimateTableRowHeightMm(
          r,
          colCount,
          contentWidthMm,
          config.fontSizePt,
          tblLayout,
          tblLayout?.rowHeightsMm?.[rIdx],
          isThComicGreenTpl,
          smartCols
        )
      );

      if (isManualBreakOnly) {
        const totalTableH =
          captionH + theadH + rowHeights.reduce((a, b) => a + b, 0) + 4;
        page.fragments.push({
          kind: 'table-slice',
          block: tBlock,
          rows: tBlock.rows,
          isContinuation: false,
          continuesNext: false,
        });
        page.usedHeightMm += totalTableH;
        continue;
      }

      let rowCursor = 0;
      let isCont = false;

      while (rowCursor < tBlock.rows.length || (tBlock.rows.length === 0 && !isCont)) {
        const headerBlockH = (isCont ? 6.5 : captionH) + theadH;
        const firstRowH = rowHeights[rowCursor] || 0;
        const remainingMm = availableHeightMm - page.usedHeightMm;

        if (page.fragments.length > 0 && headerBlockH + firstRowH + 4 > remainingMm) {
          page = createPage('content', currentChapterIndex, currentChapterTitle);
          currentPage = page;
          continue;
        }

        let accH = headerBlockH + 4;
        const sliceRows: string[][] = [];
        while (rowCursor < tBlock.rows.length) {
          const rH = rowHeights[rowCursor];
          if (sliceRows.length > 0 && page.usedHeightMm + accH + rH > availableHeightMm) {
            break;
          }
          sliceRows.push(tBlock.rows[rowCursor]);
          accH += rH;
          rowCursor++;
        }

        const continuesNext = rowCursor < tBlock.rows.length;
        if (continuesNext) {
          auditStats.splitTablesWithRepeatedHeaders++;
        }

        page.fragments.push({
          kind: 'table-slice',
          block: tBlock,
          rows: sliceRows,
          isContinuation: isCont,
          continuesNext,
        });
        page.usedHeightMm += accH;

        if (tBlock.rows.length === 0) break;

        if (continuesNext) {
          isCont = true;
          page = createPage('content', currentChapterIndex, currentChapterTitle);
          currentPage = page;
        }
      }
      continue;
    }

    // List blocks: keep short lists (<= 3 items) together, flow longer lists smoothly across pages
    if (block.type === 'list') {
      const lBlock = block as ListBlock;
      const itemHeights = lBlock.items.map(
        (it) =>
          wrapTextToLines(it, contentWidthMm - 7, config.fontSizePt).length * bodyLineMm +
          0.9
      );
      const totalListH = 2 + itemHeights.reduce((a, b) => a + b, 0) + 3;

      if (isManualBreakOnly || page.usedHeightMm + totalListH <= availableHeightMm) {
        page.fragments.push({ kind: 'list', block: lBlock });
        page.usedHeightMm += totalListH;
        continue;
      }

      if (lBlock.items.length <= 3 && totalListH <= availableHeightMm && page.fragments.length > 0) {
        page = createPage('content', currentChapterIndex, currentChapterTitle);
        currentPage = page;
        page.fragments.push({ kind: 'list', block: lBlock });
        page.usedHeightMm += totalListH;
        continue;
      }

      const minKeepItems = Math.min(2, lBlock.items.length);
      const minListStartH = 4.5 + itemHeights.slice(0, minKeepItems).reduce((a, b) => a + b, 0);
      if (page.fragments.length > 0 && page.usedHeightMm + minListStartH > availableHeightMm) {
        page = createPage('content', currentChapterIndex, currentChapterTitle);
        currentPage = page;
      }

      // Slice multi-page list cleanly item-by-item
      let itemCursor = 0;
      while (itemCursor < lBlock.items.length) {
        const remainingMm = availableHeightMm - page.usedHeightMm;
        const firstItemH = 2 + (itemHeights[itemCursor] || bodyLineMm) + 3;
        if (page.fragments.length > 0 && firstItemH > remainingMm) {
          page = createPage('content', currentChapterIndex, currentChapterTitle);
          currentPage = page;
          continue;
        }

        let accH = 4.5;
        const sliceItems: string[] = [];
        const sliceStartOffset = itemCursor;
        while (itemCursor < lBlock.items.length) {
          const iH = itemHeights[itemCursor];
          if (sliceItems.length > 0 && page.usedHeightMm + accH + iH > availableHeightMm) {
            break;
          }
          sliceItems.push(lBlock.items[itemCursor]);
          accH += iH;
          itemCursor++;
        }

        page.fragments.push({
          kind: 'list',
          block: lBlock,
          items: sliceItems,
          startOffset: sliceStartOffset,
        });
        page.usedHeightMm += accH;

        if (itemCursor < lBlock.items.length) {
          page = createPage('content', currentChapterIndex, currentChapterTitle);
          currentPage = page;
        }
      }
      continue;
    }

    // Atomic Keep-Together Blocks
    const isPart6Or7FullWidth =
      block.type === 'part6-header' ||
      block.type === 'part6-passage' ||
      block.type === 'part6-questions' ||
      block.type === 'part7-header' ||
      block.type === 'part7-cluster' ||
      block.type === 'part7-passage' ||
      block.type === 'part7-questions' ||
      block.type === 'part7-end' ||
      block.type === 'footnote-words';
    const blockWidthForEst = isPart6Or7FullWidth ? rawContentWidthMm : contentWidthMm;
    const rawAtomicHeight = estimateBlockBaseHeight(block, blockWidthForEst, config);
    let atomicHeight = rawAtomicHeight;
    if (block.type === 'footnote-words') {
      const existingFw = page.fragments
        .filter((f) => f.kind === 'footnote-words')
        .map((f) => (f as { kind: 'footnote-words'; block: FootnoteWordsBlock }).block);
      if (existingFw.length > 0) {
        const prevMergedH = estimateBlockBaseHeight(
          mergeFootnoteWordsBlocks(existingFw),
          blockWidthForEst,
          config
        );
        const nextMergedH = estimateBlockBaseHeight(
          mergeFootnoteWordsBlocks([...existingFw, block as FootnoteWordsBlock]),
          blockWidthForEst,
          config
        );
        atomicHeight = Math.max(2, nextMergedH - prevMergedH);
      }
    }
    auditStats.keepTogetherBlocks++;

    const extraKeepNextH =
      block.type === 'part6-header' || block.type === 'part7-header'
        ? 42
        : block.type === 'part7-cluster'
        ? 38
        : 0;
    const footnoteUltraThinBonusMm = Math.max(
      0,
      dimensions.bottomMm - (page.showFooterNumber ? 8.0 : 3.5)
    );
    const isFootnoteBeforeBreak =
      block.type === 'footnote-words' &&
      (blocks[idx + 1]?.type === 'pagebreak' ||
        page.usedHeightMm + atomicHeight <= availableHeightMm + footnoteUltraThinBonusMm);
    if (
      !isManualBreakOnly &&
      !isFootnoteBeforeBreak &&
      page.fragments.length > 0 &&
      page.usedHeightMm + atomicHeight + extraKeepNextH > availableHeightMm
    ) {
      page = createPage('content', currentChapterIndex, currentChapterTitle);
      currentPage = page;
      // On a fresh page, a footnote-words block needs its full header/divider height
      if (block.type === 'footnote-words') {
        atomicHeight = rawAtomicHeight;
      }
    }

    switch (block.type) {
      case 'callout':
        page.fragments.push({ kind: 'callout', block: block as CalloutBlock });
        break;
      case 'quote':
        page.fragments.push({ kind: 'quote', block: block as QuoteBlock });
        break;
      case 'formula':
        page.fragments.push({ kind: 'formula', block: block as FormulaBlock });
        break;
      case 'example':
        page.fragments.push({ kind: 'example', block: block as ExampleBlock });
        break;
      case 'figure':
        page.fragments.push({ kind: 'figure', block: block as FigureBlock });
        break;
      case 'mcq':
        page.fragments.push({ kind: 'mcq', block: block as McqBlock });
        break;
      case 'parallel':
        page.fragments.push({ kind: 'parallel', block: block as ParallelBlock });
        break;
      case 'part6-header':
        page.fragments.push({ kind: 'part6-header', block: block as Part6HeaderBlock });
        break;
      case 'part6-passage':
        page.fragments.push({ kind: 'part6-passage', block: block as Part6PassageBlock });
        break;
      case 'part6-questions':
        page.fragments.push({ kind: 'part6-questions', block: block as Part6QuestionsBlock });
        break;
      case 'part7-header':
        page.fragments.push({ kind: 'part7-header', block: block as Part7HeaderBlock });
        break;
      case 'part7-cluster':
        page.fragments.push({ kind: 'part7-cluster', block: block as Part7ClusterBlock });
        break;
      case 'part7-passage':
        page.fragments.push({ kind: 'part7-passage', block: block as Part7PassageBlock });
        break;
      case 'part7-questions':
        page.fragments.push({ kind: 'part7-questions', block: block as Part7QuestionsBlock });
        break;
      case 'part7-end':
        page.fragments.push({ kind: 'part7-end', block: block as Part7EndBlock });
        break;
      case 'footnote-words':
        page.fragments.push({ kind: 'footnote-words', block: block as FootnoteWordsBlock });
        break;
    }
    page.usedHeightMm += atomicHeight;
  }

  const interiorPages = pages.filter(
    (p) =>
      p.kind === 'content' ||
      p.kind === 'chapter-opener' ||
      (p.kind === 'cover' && config.openingStyle === 'academic-header')
  );
  const totalPageArea = dimensions.widthMm * dimensions.heightMm;
  let sumWhitespaceRatio = 0;

  for (const p of interiorPages) {
    const filledBoxArea = contentWidthMm * Math.min(p.usedHeightMm, availableHeightMm) * 0.86;
    const whitespaceArea = Math.max(0, totalPageArea - filledBoxArea);
    sumWhitespaceRatio += (whitespaceArea / totalPageArea) * 100;
  }

  const whitespaceRatioPct =
    interiorPages.length > 0
      ? Math.round((sumWhitespaceRatio / interiorPages.length) * 10) / 10
      : 38.0;

  return {
    pages,
    dimensions,
    whitespaceRatioPct,
    auditStats,
  };
}
