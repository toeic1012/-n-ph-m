import {
  CalloutBlock,
  ChapterBlock,
  ExampleBlock,
  FigureBlock,
  FootnoteWordEntry,
  FootnoteWordGroup,
  FootnoteWordsBlock,
  FootnoteWordsLayout,
  FormulaBlock,
  HeadingBlock,
  ListBlock,
  ManuscriptBlock,
  McqBlock,
  ParagraphBlock,
  ParallelBlock,
  ParsedManuscript,
  Part6HeaderBlock,
  Part6PassageBlock,
  Part6QuestionItem,
  Part6QuestionsBlock,
  Part7BodyNode,
  Part7ClusterBlock,
  Part7EndBlock,
  Part7HeaderBlock,
  Part7MessageItem,
  Part7PassageBlock,
  Part7QuestionItem,
  Part7QuestionsBlock,
  Part7TableCell,
  Part7TableData,
  QuoteBlock,
  QuoteStyle,
  SummaryBlock,
  TableBlock,
  TextAlignment,
} from '../types/typesetting';

export const ETS_PART6_DIRECTIONS =
  'Directions: Read the texts that follow. A word, phrase, or sentence is missing in parts of each text. Four answer choices for each question are given below the text. Select the best answer to complete the text. Then mark the letter (A), (B), (C), or (D) on your answer sheet.';

export const ETS_PART7_DIRECTIONS =
  'Directions: In this part you will read a selection of texts, such as magazine and newspaper articles, e-mails, and instant messages. Each text or set of texts is followed by several questions. Select the best answer for each question and mark the letter (A), (B), (C), or (D) on your answer sheet.';

export const ETS_PART7_END_TEXT =
  'Stop! This is the end of the test. If you finish before time is called, you may go back to Parts 5, 6, and 7 and check your work.';

const ALIGN_KEYWORDS =
  'canh trái|căn trái|left|canh giữa|căn giữa|center|canh phải|căn phải|right|canh đều|căn đều|justify';

const ALIGN_LOOKUP: Record<string, TextAlignment> = {
  'canh trái': 'left',
  'căn trái': 'left',
  left: 'left',
  'canh giữa': 'center',
  'căn giữa': 'center',
  center: 'center',
  'canh phải': 'right',
  'căn phải': 'right',
  right: 'right',
  'canh đều': 'justify',
  'căn đều': 'justify',
  justify: 'justify',
};

export function alignmentToTag(align?: TextAlignment): string {
  switch (align) {
    case 'left':
      return '[Canh trái]';
    case 'center':
      return '[Canh giữa]';
    case 'right':
      return '[Canh phải]';
    case 'justify':
      return '[Canh đều]';
    default:
      return '';
  }
}

export function extractAlignDirective(line: string): {
  align?: TextAlignment;
  content: string;
  isStandalone: boolean;
  isWrapped: boolean;
} {
  const t = line.trim();
  const standaloneRe = new RegExp(`^\\[(${ALIGN_KEYWORDS})\\]$`, 'i');
  const sm = t.match(standaloneRe);
  if (sm) {
    return {
      align: ALIGN_LOOKUP[sm[1].toLowerCase()],
      content: '',
      isStandalone: true,
      isWrapped: false,
    };
  }
  const wrappedRe = new RegExp(
    `^\\[(${ALIGN_KEYWORDS})\\]([\\s\\S]*?)\\[\\/(?:${ALIGN_KEYWORDS})\\]$`,
    'i'
  );
  const wm = t.match(wrappedRe);
  if (wm) {
    return {
      align: ALIGN_LOOKUP[wm[1].toLowerCase()],
      content: wm[2].trim(),
      isStandalone: false,
      isWrapped: true,
    };
  }
  const prefixRe = new RegExp(`^\\[(${ALIGN_KEYWORDS})\\]\\s+(.+)$`, 'i');
  const pm = t.match(prefixRe);
  if (pm) {
    return {
      align: ALIGN_LOOKUP[pm[1].toLowerCase()],
      content: pm[2].trim(),
      isStandalone: false,
      isWrapped: false,
    };
  }
  return { content: t, isStandalone: false, isWrapped: false };
}

function createId(prefix: string, idx: number): string {
  return `${prefix}-${idx}`;
}

export function replaceManuscriptLines(
  manuscript: string,
  lineStart: number,
  lineEnd: number,
  replacementLines: string[]
): string {
  const lines = manuscript.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const safeStart = Math.max(0, Math.min(lineStart, lines.length));
  const safeEnd = Math.max(safeStart, Math.min(lineEnd, lines.length - 1));
  const before = lines.slice(0, safeStart);
  const after = lines.slice(safeEnd + 1);
  return [...before, ...replacementLines, ...after].join('\n');
}

export function parseManuscript(rawText: string): ParsedManuscript {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  const blocks: ManuscriptBlock[] = [];
  const chapters: { index: number; label: string; title: string; blockId: string }[] = [];

  let currentChapter = 1;
  let hasExplicitChapter = false;
  let h2Counter = 0;
  let h3Counter = 0;
  let tableCounter = 0;
  let figureCounter = 0;
  let exampleCounter = 0;
  let blockSeq = 0;
  let lastWasHeading = false;

  const counts = {
    summaries: 0,
    chapters: 0,
    headings: 0,
    paragraphs: 0,
    callouts: 0,
    quotes: 0,
    formulas: 0,
    examples: 0,
    figures: 0,
    tables: 0,
    mcqs: 0,
    lists: 0,
    parallels: 0,
    part6Sets: 0,
    part7Sets: 0,
    footnoteWords: 0,
    words: 0,
  };

  let i = 0;
  const n = rawLines.length;

  const isBlank = (s: string) => s.trim().length === 0;

  const findNextNonBlankLine = (fromIdx: number): string | null => {
    for (let k = fromIdx; k < n; k++) {
      if (!isBlank(rawLines[k])) return rawLines[k].trim();
    }
    return null;
  };

  const hasExplicitKeywordOrMdChapter =
    /^(?:#\s+|\[Nhãn\s*:|(?:Chương|Unit|Bài|Phần)\s+[0-9IVXLC]+(?:\s*[:.\-–]\s*|\s*$))/im.test(
      normalized
    );

  const isChapterLine = (
    line: string,
    lineIdx?: number
  ): { label: string; customLabel?: string; title: string; explicitNum?: number } | null => {
    const t = line.trim();
    const labelTagMatch = t.match(/^\[Nhãn:\s*([^\]]*)\]\s*(.*)$/i);
    if (labelTagMatch) {
      const customLabel = labelTagMatch[1].trim();
      const restTitle = labelTagMatch[2].trim();
      const numMatch = customLabel.match(/(\d+)/);
      const explicitNum = numMatch ? parseInt(numMatch[1], 10) : undefined;
      return {
        label: customLabel,
        customLabel,
        title: restTitle || customLabel,
        explicitNum,
      };
    }
    const m1 = t.match(
      /^(Chương|CHƯƠNG|Unit|UNIT|Bài|BÀI|Phần|PHẦN)\s+([0-9IVXLC]+)\s*([:.\-–])?\s*(.*)$/
    );
    if (m1) {
      const kw = m1[1];
      const numToken = m1[2];
      const sep = m1[3];
      const rest = m1[4].trim();

      // Reject prose sentences that merely mention "Unit 1 ..." or "Chương 1 ..."
      if (rest) {
        if (!sep) {
          if (
            /^[a-zà-ỹ]/.test(rest) ||
            rest.length > 100 ||
            /[.!?]\s+\S/.test(rest)
          ) {
            return null;
          }
        } else if (
          rest.length > 160 ||
          (rest.length > 110 && /[.!?]\s+[A-ZÀ-Ỹ]/.test(rest))
        ) {
          return null;
        }
      }

      const label = `${kw.toUpperCase().startsWith('CHƯƠNG') ? 'CHƯƠNG' : kw} ${numToken}`;
      const title = rest || label;
      const numVal = /^\d+$/.test(numToken) ? parseInt(numToken, 10) : undefined;
      return { label, title, explicitNum: numVal };
    }
    const mMd = t.match(/^#\s+(.+)$/);
    if (mMd) {
      const inner = mMd[1].trim();
      const innerMatch = inner.match(
        /^(Chương|Unit|Bài|Phần)\s+([0-9IVXLC]+)\s*[:.\-–]?\s*(.*)$/i
      );
      if (innerMatch) {
        const numVal = /^\d+$/.test(innerMatch[2]) ? parseInt(innerMatch[2], 10) : undefined;
        return {
          label: `${innerMatch[1].toUpperCase()} ${innerMatch[2]}`,
          title: innerMatch[3].trim() || inner,
          explicitNum: numVal,
        };
      }
      const numHeading = inner.match(/^(\d+)\.\s+(.+)$/);
      if (numHeading) {
        const numVal = parseInt(numHeading[1], 10);
        return {
          label: `CHƯƠNG ${numVal}`,
          title: numHeading[2].trim(),
          explicitNum: numVal,
        };
      }
      const nextNum = hasExplicitChapter ? currentChapter + 1 : 1;
      return {
        label: `CHƯƠNG ${nextNum}`,
        title: inner,
        explicitNum: nextNum,
      };
    }
    // Top-level outline heading: "1. Tên phần" / "2. Tên phần"
    // Only applies when the manuscript does NOT use explicit Chương/Unit/Bài/Phần/# headings.
    const mNum = t.match(/^(\d+)\.\s+(.+)$/);
    if (mNum && lineIdx !== undefined && !hasExplicitKeywordOrMdChapter) {
      const numVal = parseInt(mNum[1], 10);
      const titleCandidate = mNum[2].trim();
      // Reject lines ending with ':' (sub-item intro), sentence punctuation ('.', '?', '!'), or long prose sentences
      if (
        !titleCandidate ||
        titleCandidate.endsWith(':') ||
        /[.?!]["')»”’]?$/.test(titleCandidate) ||
        titleCandidate.length > 100
      ) {
        return null;
      }
      const isSequentialTop =
        (!hasExplicitChapter && numVal === 1) ||
        (hasExplicitChapter && numVal === currentChapter + 1);
      if (isSequentialTop) {
        const nextLine = findNextNonBlankLine(lineIdx + 1);
        const nextIsImmediateNextItem =
          nextLine !== null &&
          new RegExp(`^${numVal + 1}\\.\\s+`).test(nextLine);
        const nextIsBullet =
          nextLine !== null && /^[-•*+▪◦▫‣⁃]\s+/.test(nextLine);
        const nextIsFillInBlank =
          nextLine !== null && /^(?:\.{4,}|_{4,}|…{2,})$/.test(nextLine);
        const nextIsFootnoteOrBreak =
          nextLine !== null &&
          /^\[(?:Từ\s*vựng\s*cuối\s*trang|Tu\s*vung\s*cuoi\s*trang|Words|Ngắt\s*trang|Ngat\s*trang|Xuống\s*trang)\b/i.test(
            nextLine
          );

        if (nextIsFillInBlank || nextIsFootnoteOrBreak) {
          return null;
        }

        // Scan ahead until next top-level item (numVal + 1) to verify outline structure
        let hasSubForThisNum = false;
        let hasEarlierChapterSub = false;
        const nextTopRe = new RegExp(`^${numVal + 1}\\.\\s+`);
        const ownSubRe = new RegExp(`^${numVal}\\.\\d+(?:\\.\\d+)?\\.?\\s+\\S+`);
        for (let k = lineIdx + 1; k < n; k++) {
          const lt = rawLines[k].trim();
          if (!lt) continue;
          if (nextTopRe.test(lt)) break;
          if (ownSubRe.test(lt)) {
            hasSubForThisNum = true;
          } else {
            const otherSub = lt.match(/^(\d+)\.\d+(?:\.\d+)?\.?\s+\S+/);
            if (otherSub && parseInt(otherSub[1], 10) < numVal) {
              hasEarlierChapterSub = true;
              break;
            }
          }
        }

        if (
          !hasEarlierChapterSub &&
          !nextIsImmediateNextItem &&
          (hasSubForThisNum || (hasExplicitChapter && !nextIsBullet))
        ) {
          return {
            label: `CHƯƠNG ${numVal}`,
            title: titleCandidate,
            explicitNum: numVal,
          };
        }
      }
    }
    return null;
  };

  const isH3Line = (
    line: string
  ): { text: string; cleanTitle: string; customNumber?: string } | null => {
    const t = line.trim();
    if (/^###\s+(.+)$/.test(t)) {
      const inner = t.replace(/^###\s+/, '').trim();
      const sttMatch = inner.match(/^\[STT:\s*([^\]]*)\]\s*(.*)$/i);
      if (sttMatch) {
        const customNumber = sttMatch[1].trim();
        const cleanTitle = sttMatch[2].trim();
        const text = customNumber ? `${customNumber} ${cleanTitle}` : cleanTitle;
        return { text, cleanTitle, customNumber };
      }
      const cleanTitle = inner.replace(/^\d+\.\d+\.\d+\.?\s+/, '').trim() || inner;
      return { text: inner, cleanTitle };
    }
    const mNum = t.match(/^(\d+\.\d+\.\d+\.?)\s+(.+)$/);
    if (mNum) {
      return { text: t, cleanTitle: mNum[2].trim() };
    }
    return null;
  };

  const isH2Line = (
    line: string
  ): { text: string; cleanTitle: string; customNumber?: string } | null => {
    const t = line.trim();
    if (/^##\s+(.+)$/.test(t)) {
      const inner = t.replace(/^##\s+/, '').trim();
      const sttMatch = inner.match(/^\[STT:\s*([^\]]*)\]\s*(.*)$/i);
      if (sttMatch) {
        const customNumber = sttMatch[1].trim();
        const cleanTitle = sttMatch[2].trim();
        const text = customNumber ? `${customNumber} ${cleanTitle}` : cleanTitle;
        return { text, cleanTitle, customNumber };
      }
      const cleanTitle = inner.replace(/^\d+\.\d+\.?\s+/, '').trim() || inner;
      return { text: inner, cleanTitle };
    }
    if (/^\d+\.\d+\.?\s+\S+/.test(t) && !/^\d+\.\d+\.\d+/.test(t)) {
      const mNum = t.match(/^(\d+\.\d+\.?)\s+(.+)$/);
      return { text: t, cleanTitle: mNum ? mNum[2].trim() : t };
    }
    return null;
  };

  const isMcqOption = (line: string): { label: string; text: string } | null => {
    const t = line.trim();
    const paren = t.match(/^\(([A-Za-z])\)\s+(.+)$/);
    if (paren) return { label: paren[1].toUpperCase(), text: paren[2].trim() };
    const m = t.match(/^([A-Za-z]|\d{1,2})[.)]\s+(.+)$/);
    if (m) return { label: m[1], text: m[2].trim() };
    return null;
  };

  const isMcqSubNote = (line: string): string | null => {
    const t = line.trim();
    if (!t || isMcqOption(t)) return null;
    if (
      /^(?:→|->|=>|✓|✗|✔|✘|Giải thích\s*:|Giai thich\s*:|Dịch\s*:|Dich\s*:|Đúng\b|Sai\b|Ghi chú\s*:)/i.test(
        t
      )
    ) {
      return t;
    }
    return null;
  };

  const isMcqTranslationLine = (line: string): string | null => {
    const t = line.trim();
    if (!t || isMcqOption(t)) return null;
    if (/^(?:Dịch\s*:|Dich\s*:|→\s*Dịch\s*:|Nghĩa\s*:)/i.test(t)) {
      return t;
    }
    return null;
  };

  const hasUpcomingMcqOption = (lineIdx?: number): boolean => {
    if (lineIdx === undefined) return false;
    let k = lineIdx + 1;
    let skippedNonBlank = 0;
    while (k < n && k <= lineIdx + 4) {
      const nextRaw = rawLines[k].trim();
      if (!nextRaw) {
        k++;
        continue;
      }
      if (isMcqOption(nextRaw)) return true;
      if (skippedNonBlank === 0 && isMcqTranslationLine(nextRaw)) {
        skippedNonBlank++;
        k++;
        continue;
      }
      return false;
    }
    return false;
  };

  const parseMcqStartTag = (
    line: string,
    lineIdx?: number
  ): { question: string; customLabel?: string; questionBody?: string } | null => {
    const t = line.trim();
    const customTag = t.match(/^\[Câu hỏi:\s*([^|\]]*?)\|\s*(.+)\]$/i);
    if (customTag) {
      const customLabel = customTag[1].trim();
      const questionBody = customTag[2].trim();
      return {
        question: customLabel ? `${customLabel} ${questionBody}` : questionBody,
        customLabel,
        questionBody,
      };
    }
    const stdMatch = t.match(/^(Câu|Câu hỏi)\s+(\d+[A-Za-z.]*)\s*[:.]\s*(.*)$/i);
    if (stdMatch) {
      const body = stdMatch[3].trim();
      if (body || hasUpcomingMcqOption(lineIdx)) {
        return {
          question: t,
          questionBody: body,
        };
      }
    }
    // Numbered TOEIC question stem (e.g. "1. Where will...?", "101. The manager...", or Part 1 "1.")
    // ONLY treat as MCQ if immediately followed by (A) / A. / A) options so normal numbered lists stay lists.
    const numMatch = t.match(/^(\d{1,3})\.\s*(.*)$/);
    if (numMatch && !isChapterLine(t, lineIdx) && hasUpcomingMcqOption(lineIdx)) {
      const numLabel = `${numMatch[1]}.`;
      const body = numMatch[2].trim();
      return {
        question: body ? `${numLabel} ${body}` : numLabel,
        customLabel: numLabel,
        questionBody: body,
      };
    }
    return null;
  };

  const isMcqStart = (line: string, lineIdx?: number): boolean => {
    return parseMcqStartTag(line, lineIdx) !== null;
  };

  const matchDialogueTurn = (line: string): { speaker: string; text: string } | null => {
    const m = line
      .trim()
      .match(/^(Man|Woman|Male|Female|Speaker\s*\d+|M|W)\s*:\s*(.+)$/);
    if (!m) return null;
    return { speaker: `${m[1]}:`, text: m[2].trim() };
  };

  const isPipeRow = (line: string): boolean => {
    const t = line.trim();
    return t.startsWith('|') && t.endsWith('|') && t.length > 2;
  };

  const isSeparatorPipeRow = (line: string): boolean => {
    const t = line.trim();
    if (!isPipeRow(t)) return false;
    const cells = t.slice(1, -1).split('|').map((c) => c.trim());
    return cells.every((c) => /^:?-{2,}:?$/.test(c));
  };

  const parsePipeCells = (line: string): string[] => {
    return line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim());
  };

  const isSpecialBracketTag = (line: string): boolean => {
    const t = line.trim();
    return (
      /^\[(Tóm tắt|Nhãn|Hộp!?|Khung lý thuyết|Ghi chú|Lưu ý|Định nghĩa|Lỗi sai thường gặp|Cảnh báo|Bẫy đề|Mẹo làm nhanh|Ca\s*dao|Tục\s*ngữ|Tuc\s*ngu|Châm\s*ngôn|Cham\s*ngon|Danh\s*ngôn|Danh\s*ngon|Trích\s*dẫn|Trich\s*dan|Quote|Công thức|Từ\s*vựng\s*cuối\s*trang|Tu\s*vung\s*cuoi\s*trang|Words|Câu hỏi\s*Part\s*[67]|Cau\s*hoi\s*Part\s*[67]|Đoạn\s*Part\s*[67]|Doan\s*Part\s*[67]|Cụm\s*Part\s*7|Cum\s*Part\s*7|Kết\s*thúc\s*Part\s*7|Ket\s*thuc\s*Part\s*7|Kết\s*thúc\s*đề|Ket\s*thuc\s*de|Văn\s*bản|Van\s*ban|Part\s*[67]|Câu hỏi|Mục|Song ngữ|Parallel|Ngắt trang|Xuống trang|Page\s*break|Canh trái|Căn trái|Canh giữa|Căn giữa|Canh phải|Căn phải|Canh đều|Căn đều|left|center|right|justify)(\s*[:|\]])|^\[(?:Ví dụ|Hình|Bảng)(?:\s+[^:\]]+)?\s*[:\]]/i.test(
        t
      ) || /^={3,}\s*$/.test(t)
    );
  };

  // Bracket-aware splitter for [Từ vựng cuối trang] / [Words] segments (splits on | or ; outside [...])
  const splitGlossarySegments = (line: string): string[] => {
    const parts: string[] = [];
    let cur = '';
    let depth = 0;
    for (let k = 0; k < line.length; k++) {
      const ch = line[k];
      if (ch === '[') depth++;
      else if (ch === ']' && depth > 0) depth--;
      if (depth === 0 && (ch === '|' || ch === ';')) {
        if (cur.trim()) parts.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  };

  // Bracket-aware splitter for a single term: meaning pair.
  // CRITICAL: ONLY split on the FIRST ':' outside [...]. '=' is ALWAYS a synonym connector inside the English term.
  const parseGlossaryEntry = (rawToken: string): FootnoteWordEntry => {
    let depth = 0;
    let sepIdx = -1;
    for (let k = 0; k < rawToken.length; k++) {
      const ch = rawToken[k];
      if (ch === '[') depth++;
      else if (ch === ']' && depth > 0) depth--;
      if (depth === 0 && ch === ':') {
        sepIdx = k;
        break;
      }
    }

    let rawTerm = sepIdx >= 0 ? rawToken.slice(0, sepIdx).trim() : rawToken.trim();
    const meaning = sepIdx >= 0 ? rawToken.slice(sepIdx + 1).trim() : '';

    // Extract optional IPA ([IPA: ...] or /.../) and trailing POS ((n), (v), (adj), (adv), (prep), (conj), (phr), (idm), (n/v), ...) cleanly
    let ipa: string | undefined;
    let pos: string | undefined;

    const ipaTagM = rawTerm.match(/(\[IPA:\s*[^\]]+\]|(?:^|\s)(\/[^/\s)][^/\n]{0,38}\/)(?=\s|$))/);
    if (ipaTagM) {
      ipa = (ipaTagM[2] || ipaTagM[1]).trim();
      rawTerm = rawTerm.replace(ipaTagM[0], ' ').replace(/\s{2,}/g, ' ').trim();
    }

    const posM = rawTerm.match(
      /\s*(\((?:n|v|adj|adv|phr|prep|conj|pron|interj|det|aux|idm|v\.|n\.|adj\.|adv\.|phr\.|prep\.|conj\.|idm\.|n\/v|v\/n|n\/adj|adj\/n|v\/adj|adj\/v|adj\/adv|n,\s*v|v,\s*n)\))\s*$/i
    );
    if (posM) {
      pos = posM[1].trim();
      rawTerm = rawTerm.slice(0, posM.index).trim();
    }

    // Re-check IPA in case IPA appeared right before POS (already extracted above) or right after POS
    if (!ipa) {
      const trailingIpaM = rawTerm.match(/(\[IPA:\s*[^\]]+\]|(?:^|\s)(\/[^/\s)][^/\n]{0,38}\/)(?=\s|$))/);
      if (trailingIpaM) {
        ipa = (trailingIpaM[2] || trailingIpaM[1]).trim();
        rawTerm = rawTerm.replace(trailingIpaM[0], ' ').replace(/\s{2,}/g, ' ').trim();
      }
    }

    return {
      term: rawTerm,
      ...(pos ? { pos } : {}),
      ...(ipa ? { ipa } : {}),
      meaning,
      rawToken: rawToken.trim(),
    };
  };

  const parseFootnoteWordsLines = (lines: string[]): FootnoteWordGroup[] => {
    const groups: FootnoteWordGroup[] = [];
    let currentGroup: FootnoteWordGroup | null = null;

    const ensureGroup = (qNum?: string): FootnoteWordGroup => {
      if (qNum !== undefined) {
        const g: FootnoteWordGroup = { questionNumber: qNum, entries: [] };
        groups.push(g);
        currentGroup = g;
        return g;
      }
      if (!currentGroup) {
        const g: FootnoteWordGroup = { entries: [] };
        groups.push(g);
        currentGroup = g;
      }
      return currentGroup;
    };

    const pureNumRe = /^(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)[.)]?$/;
    const leadNumWithEntryRe = /^(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)[.)]?\s+(.+)$/;

    for (const rawLine of lines) {
      const lt = rawLine.trim();
      if (!lt) continue;
      const segs = splitGlossarySegments(lt);
      for (const seg of segs) {
        const pureM = seg.match(pureNumRe);
        if (pureM) {
          ensureGroup(pureM[1].replace(/\s*[-–—]\s*/g, '–'));
          continue;
        }
        const leadM = seg.match(leadNumWithEntryRe);
        if (leadM && /:/.test(leadM[2])) {
          const g = ensureGroup(leadM[1].replace(/\s*[-–—]\s*/g, '–'));
          g.entries.push(parseGlossaryEntry(leadM[2]));
          continue;
        }
        const g = ensureGroup();
        g.entries.push(parseGlossaryEntry(seg));
      }
    }

    return groups.filter((g) => g.entries.length > 0);
  };

  // Inside [Đoạn Part 7], allow internal helper tags like [Nhãn: ...], [Tiêu đề: ...], [Web: ...], [Menu: ...], [Sao: ...], [Chữ ký: ...], [Đầu 2 cột], [Hộp đôi]
  const isPart7PassageStopTag = (line: string): boolean => {
    const t = line.trim();
    if (/^\[Nhãn\s*:/i.test(t)) return false;
    return isSpecialBracketTag(t);
  };

  const isPart7MessagingType = (textType: string): 'sms' | 'chat' | null => {
    const k = textType.trim().toLowerCase();
    if (/(text[\s-]*message|sms|mobile\s*message)/i.test(k)) return 'sms';
    if (/(online\s*chat|chat\s*discussion|\bchat\b|instant\s*message)/i.test(k)) return 'chat';
    return null;
  };

  const parsePart7Table = (tableLines: string[]): Part7TableData => {
    const rawRows = tableLines.map((l) => parsePipeCells(l));
    const hasSep = tableLines.length >= 2 && isSeparatorPipeRow(tableLines[1]);
    const headers = hasSep ? rawRows[0] : [];
    const dataRawRows = hasSep ? rawRows.slice(2) : rawRows.filter((_, idx) => !isSeparatorPipeRow(tableLines[idx]));

    // Determine column count from headers and multi-cell rows
    let colCount = headers.length;
    for (const r of dataRawRows) {
      if (r.length > colCount) colCount = r.length;
    }
    if (colCount === 0) colCount = 1;

    const grid: Part7TableCell[][] = [];
    for (let rIdx = 0; rIdx < dataRawRows.length; rIdx++) {
      const r = dataRawRows[rIdx];
      // Detect sub-group colspan row: ==Group Title== or single cell when colCount > 1
      const nonEmpty = r.filter((c) => c.trim().length > 0);
      const isExplicitGroup =
        nonEmpty.length === 1 && /^==\s*(.+?)\s*==$/.test(nonEmpty[0].trim());
      const isSingleCellRow = r.length === 1 && colCount > 1 && r[0].trim().length > 0;
      if (isExplicitGroup || isSingleCellRow) {
        const rawTxt = nonEmpty[0].trim();
        const grpMatch = rawTxt.match(/^==\s*(.+?)\s*==$/);
        const title = grpMatch ? grpMatch[1].trim() : rawTxt;
        const rowCells: Part7TableCell[] = [
          { text: title, colSpan: colCount, isGroupHeader: true },
        ];
        for (let c = 1; c < colCount; c++) {
          rowCells.push({ text: '', isMergedPlaceholder: true });
        }
        grid.push(rowCells);
        continue;
      }

      const rowCells: Part7TableCell[] = [];
      for (let c = 0; c < colCount; c++) {
        const val = (r[c] ?? '').trim();
        if (val === '^' && grid.length > 0) {
          // Merge upward with the nearest non-placeholder cell in column c
          let up = grid.length - 1;
          while (up >= 0 && grid[up][c]?.isMergedPlaceholder) {
            up--;
          }
          if (up >= 0 && grid[up][c] && !grid[up][c].isGroupHeader) {
            grid[up][c].rowSpan = (grid[up][c].rowSpan ?? 1) + 1;
            rowCells.push({ text: '', isMergedPlaceholder: true });
            continue;
          }
        }
        rowCells.push({ text: val });
      }
      grid.push(rowCells);
    }

    return {
      headers,
      rows: grid,
      hasHeaderRow: hasSep && headers.length > 0,
    };
  };

  const parsePart7Messages = (
    lines: string[]
  ): { messages: Part7MessageItem[]; remainingLines: string[] } => {
    const messages: Part7MessageItem[] = [];
    const remainingLines: string[] = [];
    const speakerMap = new Map<string, number>();

    const getSpeakerIdx = (sender: string): number => {
      const key = sender.trim().toLowerCase();
      if (!speakerMap.has(key)) {
        speakerMap.set(key, speakerMap.size);
      }
      return speakerMap.get(key)!;
    };

    // Match: "Sender (Time) | Message" or "Sender [Time] | Message"
    const pipeMsgRe = /^([^|()[\]]+?)\s*(?:\(([^)]+)\)|\[([^\]]+)\])\s*\|\s*(.+)$/;
    // Match: "Sender (Time): Message" or "Sender [Time]: Message"
    const colonMsgRe = /^([^:()[\]]+?)\s*(?:\(([^)]+)\)|\[([^\]]+)\])\s*:\s*(.+)$/;
    // Match header-only line: "Sender (Time)" or "Sender [Time]" (time contains digit or AM/PM/date)
    const senderHeaderRe =
      /^([^()[\]|]+?)\s*(?:\(([^)]*\d[^)]*)\)|\[([^\]]*\d[^\]]*)\])\s*:?\s*$/;

    let idx = 0;
    while (idx < lines.length) {
      const lt = lines[idx].trim();
      if (!lt) {
        idx++;
        continue;
      }
      const pm = lt.match(pipeMsgRe);
      if (pm) {
        const sender = pm[1].trim();
        const time = (pm[2] || pm[3] || '').trim();
        messages.push({
          sender,
          time,
          text: pm[4].trim(),
          speakerIndex: getSpeakerIdx(sender),
        });
        idx++;
        continue;
      }
      const cm = lt.match(colonMsgRe);
      if (cm && /\d/.test(cm[2] || cm[3] || '')) {
        const sender = cm[1].trim();
        const time = (cm[2] || cm[3] || '').trim();
        messages.push({
          sender,
          time,
          text: cm[4].trim(),
          speakerIndex: getSpeakerIdx(sender),
        });
        idx++;
        continue;
      }
      const hm = lt.match(senderHeaderRe);
      if (hm) {
        const sender = hm[1].trim();
        const time = (hm[2] || hm[3] || '').trim();
        idx++;
        const msgLines: string[] = [];
        while (idx < lines.length) {
          const nextT = lines[idx].trim();
          if (!nextT) {
            // Blank line separates messages if next non-blank is a sender header or pipe/colon msg
            let peek = idx + 1;
            while (peek < lines.length && !lines[peek].trim()) peek++;
            if (
              peek >= lines.length ||
              pipeMsgRe.test(lines[peek].trim()) ||
              colonMsgRe.test(lines[peek].trim()) ||
              senderHeaderRe.test(lines[peek].trim())
            ) {
              idx++;
              break;
            }
            msgLines.push('');
            idx++;
            continue;
          }
          if (
            pipeMsgRe.test(nextT) ||
            (colonMsgRe.test(nextT) && /\d/.test(nextT)) ||
            senderHeaderRe.test(nextT)
          ) {
            break;
          }
          msgLines.push(nextT);
          idx++;
        }
        messages.push({
          sender,
          time,
          text: msgLines.join('\n').trim(),
          speakerIndex: getSpeakerIdx(sender),
        });
        continue;
      }

      // If messages already started and this is a continuation line, append to last message
      if (messages.length > 0) {
        const lastMsg = messages[messages.length - 1];
        lastMsg.text = lastMsg.text ? `${lastMsg.text}\n${lt}` : lt;
      } else {
        remainingLines.push(lt);
      }
      idx++;
    }

    return { messages, remainingLines };
  };

  const parsePart7BodyNodes = (lines: string[]): Part7BodyNode[] => {
    const nodes: Part7BodyNode[] = [];
    let idx = 0;

    const flushPara = (buf: string[]) => {
      if (buf.length > 0) {
        nodes.push({ kind: 'paragraph', text: buf.join('\n') });
        buf.length = 0;
      }
    };

    const paraBuf: string[] = [];
    while (idx < lines.length) {
      const lt = lines[idx].trim();
      if (!lt) {
        flushPara(paraBuf);
        idx++;
        continue;
      }

      // [Đầu 2 cột] ... || / [Cột phải] ... [/Đầu 2 cột]
      if (/^\[(?:Đầu\s*2\s*cột|Dau\s*2\s*cot)\]$/i.test(lt)) {
        flushPara(paraBuf);
        idx++;
        const leftLines: string[] = [];
        const rightLines: string[] = [];
        let onRight = false;
        while (idx < lines.length) {
          const inner = lines[idx].trim();
          if (/^\[\/(?:Đầu\s*2\s*cột|Dau\s*2\s*cot)\]$/i.test(inner)) {
            idx++;
            break;
          }
          if (inner === '||' || /^\[(?:Cột\s*phải|Cot\s*phai)\]$/i.test(inner)) {
            onRight = true;
            idx++;
            continue;
          }
          if (inner.includes('||') && !onRight) {
            const [lPart, rPart] = inner.split('||');
            if (lPart.trim()) leftLines.push(lPart.trim());
            if (rPart.trim()) rightLines.push(rPart.trim());
            idx++;
            continue;
          }
          if (inner) {
            if (onRight) rightLines.push(inner);
            else leftLines.push(inner);
          }
          idx++;
        }
        nodes.push({ kind: 'dual-header', leftLines, rightLines });
        continue;
      }

      // [Hộp đôi] ... || / [Cột phải] ... [/Hộp đôi]
      if (/^\[(?:Hộp\s*đôi|Hop\s*doi)\]$/i.test(lt)) {
        flushPara(paraBuf);
        idx++;
        const leftLines: string[] = [];
        const rightLines: string[] = [];
        let onRight = false;
        while (idx < lines.length) {
          const inner = lines[idx].trim();
          if (/^\[\/(?:Hộp\s*đôi|Hop\s*doi)\]$/i.test(inner)) {
            idx++;
            break;
          }
          if (inner === '||' || /^\[(?:Cột\s*phải|Cot\s*phai)\]$/i.test(inner)) {
            onRight = true;
            idx++;
            continue;
          }
          if (inner) {
            if (onRight) rightLines.push(inner);
            else leftLines.push(inner);
          }
          idx++;
        }
        nodes.push({ kind: 'dual-box', leftLines, rightLines });
        continue;
      }

      // [Chữ ký: Name]
      const sigM = lt.match(/^\[(?:Chữ\s*ký|Chu\s*ky)\s*:\s*(.+)\]$/i);
      if (sigM) {
        flushPara(paraBuf);
        nodes.push({ kind: 'signature', name: sigM[1].trim() });
        idx++;
        continue;
      }

      // Horizontal rule ---
      if (/^-{3,}$/.test(lt)) {
        flushPara(paraBuf);
        nodes.push({ kind: 'divider' });
        idx++;
        continue;
      }

      // Embedded Markdown table
      if (isPipeRow(lt)) {
        flushPara(paraBuf);
        const tableLines: string[] = [];
        while (idx < lines.length && isPipeRow(lines[idx].trim())) {
          tableLines.push(lines[idx].trim());
          idx++;
        }
        nodes.push({ kind: 'table', table: parsePart7Table(tableLines) });
        continue;
      }

      // Bullet list (- item, • item, * item with space)
      const listM = lt.match(/^(?:[-•▪◦]|(?:\*(?=\s)))\s+(.+)$/);
      if (listM) {
        flushPara(paraBuf);
        const items: string[] = [];
        while (idx < lines.length) {
          const cur = lines[idx].trim();
          const m = cur.match(/^(?:[-•▪◦]|(?:\*(?=\s)))\s+(.+)$/);
          if (m) {
            items.push(m[1].trim());
            idx++;
          } else {
            break;
          }
        }
        nodes.push({ kind: 'list', items });
        continue;
      }

      // Footnote starting with * followed by non-space non-* (and not closed by * at the end like *italic*)
      if (/^\*[^\s*]/.test(lt) && !/^\*[^*]+\*$/.test(lt)) {
        flushPara(paraBuf);
        nodes.push({ kind: 'footnote', text: lt });
        idx++;
        continue;
      }

      paraBuf.push(lt);
      idx++;
    }
    flushPara(paraBuf);
    return nodes;
  };

  const BULLET_PREFIX_RE = /^[-•*▪◦▫‣⁃]\s+(.+)$/;
  const CUSTOM_SYMBOL_BULLET_RE = /^([★➔✓▸])\s+(.+)$/;

  const hasExplicitNumberOrLetterPrefix = (txt: string): boolean => {
    const plain = txt
      .replace(/^(\*\*|\[color:[^\]]+\]\s*)+/g, '')
      .trim();
    return /^(\d+[\.)]|\(\d+\)|[A-Za-z]\))\s+\S/.test(plain);
  };

  const stripRedundantBulletIfNumbered = (line: string): string => {
    const t = line.trim();
    const m = t.match(BULLET_PREFIX_RE);
    if (m && hasExplicitNumberOrLetterPrefix(m[1].trim())) {
      return m[1].trim();
    }
    return t;
  };

  const isListLine = (
    line: string,
    lineIdx?: number,
    insideList = false
  ): {
    ordered: boolean;
    startNumber?: number;
    marker?: string;
    isExplicitCustom?: boolean;
    text: string;
  } | null => {
    const t = line.trim();
    const customTagMatch = t.match(/^\[Mục:\s*([^|\]]*?)\|\s*(.+)\]$/i);
    if (customTagMatch) {
      return {
        ordered: false,
        marker: customTagMatch[1].trim(),
        isExplicitCustom: true,
        text: customTagMatch[2].trim(),
      };
    }
    const symMatch = t.match(CUSTOM_SYMBOL_BULLET_RE);
    if (symMatch) {
      return {
        ordered: false,
        marker: symMatch[1],
        isExplicitCustom: true,
        text: symMatch[2].trim(),
      };
    }
    const bulletMatch = t.match(BULLET_PREFIX_RE);
    if (bulletMatch) {
      const inner = bulletMatch[1].trim();
      // Do NOT render a redundant • bullet in front of items that already begin with 1., 2., a), etc.
      if (hasExplicitNumberOrLetterPrefix(inner)) {
        return null;
      }
      return { ordered: false, marker: '-', text: inner };
    }
    const parenMatch = t.match(/^(\d+[a-zA-Z]?)\)\s+(.+)$/);
    if (parenMatch) {
      const tok = parenMatch[1];
      const isPlainInt = /^\d+$/.test(tok);
      return {
        ordered: true,
        startNumber: isPlainInt ? parseInt(tok, 10) : undefined,
        marker: `${tok})`,
        isExplicitCustom: !isPlainInt,
        text: parenMatch[2].trim(),
      };
    }
    const dotMatch = t.match(/^(\d+[a-zA-Z]?)\.\s+(.+)$/);
    if (dotMatch && !isChapterLine(t, lineIdx)) {
      const tok = dotMatch[1];
      const isPlainInt = /^\d+$/.test(tok);
      return {
        ordered: true,
        startNumber: isPlainInt ? parseInt(tok, 10) : undefined,
        marker: `${tok}.`,
        isExplicitCustom: !isPlainInt,
        text: dotMatch[2].trim(),
      };
    }
    const alphaParenMatch = t.match(/^([a-zA-Z])\)\s+(.+)$/);
    if (alphaParenMatch && !isChapterLine(t, lineIdx)) {
      return {
        ordered: true,
        marker: `${alphaParenMatch[1]})`,
        isExplicitCustom: true,
        text: alphaParenMatch[2].trim(),
      };
    }
    const romanMatch = t.match(/^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.\s+(.+)$/);
    if (romanMatch && !isChapterLine(t, lineIdx)) {
      const nextRaw = lineIdx !== undefined ? rawLines[lineIdx + 1]?.trim() ?? '' : '';
      const nextIsRomanOrCustom =
        /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.\s+/.test(nextRaw) ||
        /^\[Mục:/i.test(nextRaw);
      if (insideList || (romanMatch[1] === 'I' && nextIsRomanOrCustom)) {
        return {
          ordered: true,
          marker: `${romanMatch[1]}.`,
          isExplicitCustom: true,
          text: romanMatch[2].trim(),
        };
      }
    }
    return null;
  };

  let pendingAlign: TextAlignment | undefined;
  let pendingAlignStart: number | null = null;

  while (i < n) {
    const line = rawLines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }

    const rawTrimmed = line.trim();
    const alignDir = extractAlignDirective(rawTrimmed);
    if (alignDir.isStandalone && alignDir.align) {
      pendingAlign = alignDir.align;
      if (pendingAlignStart === null) pendingAlignStart = i;
      i++;
      continue;
    }

    const blockAlign = alignDir.align ?? pendingAlign;
    const blockStart = pendingAlignStart !== null ? pendingAlignStart : i;
    pendingAlign = undefined;
    pendingAlignStart = null;
    const trimmed = alignDir.content;

    // -1. Explicit manual page break: [Ngắt trang], [Xuống trang], [Page break], or ===
    const pageBreakMatch = trimmed.match(
      /^(?:\[(Ngắt trang|Xuống trang|Page\s*break)\s*(?::\s*(.*))?\]|={3,})$/i
    );
    if (pageBreakMatch) {
      blocks.push({
        id: createId('pagebreak', ++blockSeq),
        type: 'pagebreak',
        chapterIndex: currentChapter,
        label: pageBreakMatch[1] || 'Ngắt trang',
        lineStart: blockStart,
        lineEnd: blockStart,
      });
      i++;
      continue;
    }

    // 0. Summary Box: [Tóm tắt] or [Tóm tắt: Tiêu đề]
    const summaryMatch = trimmed.match(/^\[Tóm tắt\s*:?\s*(.*)\]$/i);
    if (summaryMatch) {
      const title = summaryMatch[1].trim() || 'Tóm tắt';
      i++;
      const bodyLines: string[] = [];
      while (
        i < n &&
        !isBlank(rawLines[i]) &&
        !isSpecialBracketTag(rawLines[i]) &&
        (bodyLines.length === 0 || !isChapterLine(rawLines[i], i))
      ) {
        bodyLines.push(rawLines[i].trim());
        i++;
      }
      const block: SummaryBlock = {
        id: createId('summary', ++blockSeq),
        type: 'summary',
        chapterIndex: currentChapter,
        title,
        lines: bodyLines,
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.summaries++;
      lastWasHeading = false;
      continue;
    }

    // 0b. TOEIC Part 6 Header: [Part 6] or [Part 6: TEST 01]
    const part6HeaderMatch = trimmed.match(/^\[Part\s*6(?:\s*:\s*(.*))?\]$/i);
    if (part6HeaderMatch) {
      const testLabel = part6HeaderMatch[1]?.trim() || undefined;
      let directions = ETS_PART6_DIRECTIONS;
      let endIdx = i;
      i++;
      // Optional custom Directions line immediately following
      if (i < n && /^Directions\s*:/i.test(rawLines[i].trim())) {
        directions = rawLines[i].trim();
        endIdx = i;
        i++;
      }
      const block: Part6HeaderBlock = {
        id: createId('part6-header', ++blockSeq),
        type: 'part6-header',
        chapterIndex: currentChapter,
        ...(testLabel ? { testLabel } : {}),
        directions,
        lineStart: blockStart,
        lineEnd: endIdx,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      lastWasHeading = true;
      continue;
    }

    // 0b-2. TOEIC Part 7 Header: [Part 7] or [Part 7: TEST 01]
    const part7HeaderMatch = trimmed.match(/^\[Part\s*7(?:\s*:\s*(.*))?\]$/i);
    if (part7HeaderMatch) {
      const testLabel = part7HeaderMatch[1]?.trim() || undefined;
      let directions = ETS_PART7_DIRECTIONS;
      let endIdx = i;
      i++;
      if (i < n && /^Directions\s*:/i.test(rawLines[i].trim())) {
        directions = rawLines[i].trim();
        endIdx = i;
        i++;
      }
      const block: Part7HeaderBlock = {
        id: createId('part7-header', ++blockSeq),
        type: 'part7-header',
        chapterIndex: currentChapter,
        ...(testLabel ? { testLabel } : {}),
        directions,
        lineStart: blockStart,
        lineEnd: endIdx,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      lastWasHeading = true;
      continue;
    }

    // 0b-3. TOEIC Part 7 Cluster Lead-In: [Cụm Part 7: 147-148 | notice] or [Cụm Part 7: 176-180 | article and e-mail]
    const part7ClusterMatch = trimmed.match(
      /^\[(?:Cụm|Cum)\s*Part\s*7(?:\s*:\s*(.*))?\]$/i
    );
    if (part7ClusterMatch) {
      const metaRaw = (part7ClusterMatch[1] || '').trim();
      const parts = metaRaw.split('|').map((s) => s.trim()).filter(Boolean);
      const questionRange = parts[0] || '147-148';
      const textType = parts[1] || 'text';
      const block: Part7ClusterBlock = {
        id: createId('part7-cluster', ++blockSeq),
        type: 'part7-cluster',
        chapterIndex: currentChapter,
        questionRange,
        textType,
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      lastWasHeading = true;
      i++;
      continue;
    }

    // 0b-4. TOEIC Part 7 Passage Frame: [Đoạn Part 7: 147-148 | notice] or [Đoạn Part 7: e-mail] or [Đoạn Part 7: 155-157 | article | 2cot]
    const part7PassageMatch = trimmed.match(
      /^\[(?:Đoạn|Doan)\s*Part\s*7(?:\s*:\s*(.*))?\]$/i
    );
    if (part7PassageMatch) {
      const metaRaw = (part7PassageMatch[1] || '').trim();
      const metaParts = metaRaw.split('|').map((s) => s.trim()).filter(Boolean);
      let questionRange: string | undefined;
      let textType = 'text';
      let twoColumn = false;
      let blockLineHeight: number | undefined;

      const remainingMeta: string[] = [];
      for (const mp of metaParts) {
        if (/^2\s*(?:cot|cột|col|columns?)$/i.test(mp)) {
          twoColumn = true;
          continue;
        }
        const lhMatch = mp.match(
          /^(?:lh|line-?height|gi[aã]n\s*d[oò]ng|d[aã]n\s*d[oò]ng|gi[aã]n|dd)\s*[:=]\s*([0-9]+(?:[.,][0-9]+)?)\s*x?$/i
        );
        const shortLhMatch = !lhMatch ? mp.match(/^([1-3](?:[.,][0-9]{1,2})?)x$/i) : null;
        const rawVal = lhMatch?.[1] ?? shortLhMatch?.[1];
        if (rawVal !== undefined && blockLineHeight === undefined) {
          const parsedVal = parseFloat(rawVal.replace(',', '.'));
          if (Number.isFinite(parsedVal) && parsedVal >= 1.0 && parsedVal <= 4.0) {
            blockLineHeight = Math.round(Math.min(3.5, Math.max(1.1, parsedVal)) * 100) / 100;
            continue;
          }
        }
        remainingMeta.push(mp);
      }
      if (remainingMeta.length >= 2) {
        questionRange = remainingMeta[0];
        textType = remainingMeta[1];
      } else if (remainingMeta.length === 1) {
        if (/^\d{1,3}\s*[-–—]\s*\d{1,3}$/.test(remainingMeta[0])) {
          questionRange = remainingMeta[0];
          textType = 'text';
        } else {
          textType = remainingMeta[0];
        }
      }
      const showLeadIn = Boolean(questionRange);
      i++;

      const collectedRaw: string[] = [];
      while (i < n) {
        const curr = rawLines[i];
        const currTrim = curr.trim();
        if (
          currTrim &&
          (isPart7PassageStopTag(currTrim) ||
            (collectedRaw.length > 0 && isMcqStart(currTrim, i)) ||
            (collectedRaw.length > 0 && isChapterLine(currTrim, i) && !/^\[Nhãn\s*:/i.test(currTrim)))
        ) {
          break;
        }
        collectedRaw.push(curr);
        i++;
      }

      let trimEnd = collectedRaw.length;
      while (trimEnd > 0 && isBlank(collectedRaw[trimEnd - 1])) {
        trimEnd--;
      }
      const trimmedRaw = collectedRaw.slice(0, trimEnd);
      const actualLineEnd = Math.max(blockStart, i - 1 - (collectedRaw.length - trimEnd));

      let webUrl: string | undefined;
      let menuItems: { label: string; active: boolean }[] | undefined;
      let badgeLabel: string | undefined;
      let docTitle: string | undefined;
      let docSubtitle: string | undefined;
      let authorByline: string | undefined;
      let starRating: { rating: number; max: number } | undefined;
      const emailHeaders: { label: string; value: string }[] = [];

      // Scan metadata & email headers from top, also extract metadata tags that appear cleanly at line level
      const bodyRawLines: string[] = [];
      let inHeaderZone = true;
      let sawEmailHeader = false;

      for (let li = 0; li < trimmedRaw.length; li++) {
        const lt = trimmedRaw[li].trim();
        if (!lt) {
          if (sawEmailHeader) inHeaderZone = false;
          if (!inHeaderZone || bodyRawLines.length > 0) {
            bodyRawLines.push('');
          }
          continue;
        }
        const webM = lt.match(/^\[Web\s*:\s*(.+)\]$/i);
        if (webM && !webUrl) {
          webUrl = webM[1].trim();
          continue;
        }
        const menuM = lt.match(/^\[Menu\s*:\s*(.+)\]$/i);
        if (menuM && !menuItems) {
          menuItems = menuM[1]
            .split('|')
            .map((item) => {
              const t = item.trim();
              const active = t.endsWith('*');
              return { label: active ? t.slice(0, -1).trim() : t, active };
            })
            .filter((x) => x.label.length > 0);
          continue;
        }
        const badgeM = lt.match(/^\[(?:Nhãn|Nhan)\s*:\s*(.+)\]$/i);
        if (badgeM && !badgeLabel) {
          badgeLabel = badgeM[1].trim();
          continue;
        }
        const titleM = lt.match(/^\[(?:Tiêu\s*đề|Tieu\s*de)\s*:\s*(.+)\]$/i);
        if (titleM && !docTitle) {
          docTitle = titleM[1].trim();
          continue;
        }
        const subM = lt.match(/^\[(?:Phụ\s*đề|Phu\s*de)\s*:\s*(.+)\]$/i);
        if (subM && !docSubtitle) {
          docSubtitle = subM[1].trim();
          continue;
        }
        const authorM = lt.match(/^\[(?:Tác\s*giả|Tac\s*gia)\s*:\s*(.+)\]$/i);
        if (authorM && !authorByline) {
          authorByline = authorM[1].trim();
          continue;
        }
        const starM = lt.match(/^\[Sao\s*:\s*([0-9]+(?:\.[0-9]+)?)(?:\s*\/\s*([0-9]+))?\]$/i);
        if (starM && !starRating) {
          const rating = Math.max(0, Math.min(10, parseFloat(starM[1])));
          const max = starM[2] ? Math.max(1, Math.min(10, parseInt(starM[2], 10))) : 5;
          starRating = { rating, max };
          continue;
        }
        if (inHeaderZone) {
          const headerM = lt.match(
            /^(To|Cc|Bcc|From|Date|Subject|Re|Attachment|Attachments|Sent|Contact)\s*:\s*(.*)$/i
          );
          if (headerM) {
            emailHeaders.push({
              label: `${headerM[1]}:`,
              value: headerM[2].trim(),
            });
            sawEmailHeader = true;
            continue;
          }
          inHeaderZone = false;
        }
        bodyRawLines.push(trimmedRaw[li]);
      }

      const messagingMode = isPart7MessagingType(textType);
      let messages: Part7MessageItem[] | undefined;
      let bodyNodes: Part7BodyNode[] = [];

      if (messagingMode) {
        const parsedMsg = parsePart7Messages(bodyRawLines);
        if (parsedMsg.messages.length > 0) {
          messages = parsedMsg.messages;
          if (parsedMsg.remainingLines.length > 0) {
            bodyNodes = parsePart7BodyNodes(parsedMsg.remainingLines);
          }
        } else {
          bodyNodes = parsePart7BodyNodes(bodyRawLines);
        }
      } else {
        bodyNodes = parsePart7BodyNodes(bodyRawLines);
      }

      const block: Part7PassageBlock = {
        id: createId('part7-passage', ++blockSeq),
        type: 'part7-passage',
        chapterIndex: currentChapter,
        ...(questionRange ? { questionRange } : {}),
        textType,
        ...(twoColumn ? { twoColumn } : {}),
        showLeadIn,
        ...(webUrl ? { webUrl } : {}),
        ...(menuItems ? { menuItems } : {}),
        ...(badgeLabel ? { badgeLabel } : {}),
        ...(docTitle ? { docTitle } : {}),
        ...(docSubtitle ? { docSubtitle } : {}),
        ...(authorByline ? { authorByline } : {}),
        ...(starRating ? { starRating } : {}),
        emailHeaders,
        ...(messages ? { messages } : {}),
        bodyNodes,
        rawBodyLines: trimmedRaw,
        ...(blockLineHeight !== undefined ? { lineHeight: blockLineHeight } : {}),
        lineStart: blockStart,
        lineEnd: actualLineEnd,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.part7Sets++;
      lastWasHeading = false;
      continue;
    }

    // 0b-5. TOEIC Part 7 Questions Block: [Câu hỏi Part 7]
    const part7QuestionsMatch = trimmed.match(
      /^\[(?:Câu\s*hỏi|Cau\s*hoi)\s*Part\s*7(?:\s*:\s*(.*))?\]$/i
    );
    if (part7QuestionsMatch) {
      i++;
      const items: Part7QuestionItem[] = [];
      let currentItem: Part7QuestionItem | null = null;
      let lastContentLine = blockStart;

      const matchQStart = (s: string) =>
        s.match(/^(?:(?:Câu|Question)\s+)?(\d{1,3})\s*[.)]\s*(.+)$/);
      const matchOptionLine = (s: string) =>
        s.match(/^(?:\(([A-Za-z])\)|([A-Za-z])[.)])\s*(.+)$/);
      const isQuotedSentenceLine = (s: string) =>
        /^["“'‘].+["”'’.?!]$/.test(s.trim()) && s.trim().length >= 8;

      while (i < n) {
        const lt = rawLines[i].trim();
        if (!lt) {
          i++;
          continue;
        }
        if (isSpecialBracketTag(lt) || isChapterLine(lt, i)) {
          break;
        }
        const optM = matchOptionLine(lt);
        if (optM && currentItem) {
          const optLabel = (optM[1] || optM[2]).toUpperCase();
          currentItem.options.push({
            label: optLabel,
            text: optM[3].trim(),
          });
          lastContentLine = i;
          i++;
          continue;
        }
        const qM = matchQStart(lt);
        if (qM) {
          currentItem = {
            number: qM[1],
            stem: qM[2].trim(),
            options: [],
          };
          items.push(currentItem);
          lastContentLine = i;
          i++;
          continue;
        }
        // Continuation line inside current question
        if (currentItem && !isH2Line(lt) && !isH3Line(lt) && !isPipeRow(lt)) {
          if (currentItem.options.length > 0) {
            const prevOpt = currentItem.options[currentItem.options.length - 1];
            prevOpt.text = `${prevOpt.text} ${lt}`;
          } else if (isQuotedSentenceLine(lt) && !currentItem.quotedSentence) {
            currentItem.quotedSentence = lt;
          } else if (currentItem.quotedSentence) {
            currentItem.quotedSentence = `${currentItem.quotedSentence} ${lt}`;
          } else {
            currentItem.stem = `${currentItem.stem} ${lt}`;
          }
          lastContentLine = i;
          i++;
          continue;
        }
        break;
      }

      const block: Part7QuestionsBlock = {
        id: createId('part7-questions', ++blockSeq),
        type: 'part7-questions',
        chapterIndex: currentChapter,
        items,
        lineStart: blockStart,
        lineEnd: lastContentLine,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      lastWasHeading = false;
      continue;
    }

    // 0b-6. TOEIC Part 7 End Banner: [Kết thúc Part 7] or [Kết thúc đề]
    const part7EndMatch = trimmed.match(
      /^\[(?:Kết\s*thúc\s*Part\s*7|Ket\s*thuc\s*Part\s*7|Kết\s*thúc\s*đề|Ket\s*thuc\s*de)(?:\s*:\s*(.*))?\]$/i
    );
    if (part7EndMatch) {
      const customText = part7EndMatch[1]?.trim();
      const block: Part7EndBlock = {
        id: createId('part7-end', ++blockSeq),
        type: 'part7-end',
        chapterIndex: currentChapter,
        text: customText || ETS_PART7_END_TEXT,
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      lastWasHeading = false;
      i++;
      continue;
    }

    // 0b-7. ETS Footnote Glossary / WORDS bar:
    // [Từ vựng cuối trang], [Từ vựng cuối trang: TỪ VỰNG], [Từ vựng cuối trang: TỪ VỰNG | 2cot], [Words | 3cot]
    const footnoteWordsMatch = trimmed.match(
      /^\[(?:Từ\s*vựng\s*cuối\s*trang|Tu\s*vung\s*cuoi\s*trang|Words)([^\]]*)\]$/i
    );
    const footnoteRest = (footnoteWordsMatch?.[1] ?? '').trim();
    if (
      footnoteWordsMatch &&
      (footnoteRest === '' || footnoteRest.startsWith(':') || footnoteRest.startsWith('|'))
    ) {
      let label = 'WORDS';
      let layout: FootnoteWordsLayout = 'inline';

      const parseLayoutDirective = (token: string): FootnoteWordsLayout | null => {
        const clean = token.trim().toLowerCase();
        if (/^(?:2\s*c(?:ộ|o)t|2\s*col(?:s|umns?)?)$/.test(clean)) return '2col';
        if (/^(?:3\s*c(?:ộ|o)t|3\s*col(?:s|umns?)?)$/.test(clean)) return '3col';
        if (/^(?:ngang|inline|1\s*c(?:ộ|o)t|1\s*col)$/.test(clean)) return 'inline';
        return null;
      };

      if (footnoteRest.startsWith(':')) {
        const parts = footnoteRest.slice(1).split('|').map((p) => p.trim());
        const remainingLabelParts: string[] = [];
        for (const p of parts) {
          if (!p) continue;
          const dir = parseLayoutDirective(p);
          if (dir) {
            layout = dir;
          } else {
            remainingLabelParts.push(p);
          }
        }
        if (remainingLabelParts.length > 0) {
          label = remainingLabelParts.join(' | ');
        }
      } else if (footnoteRest.startsWith('|')) {
        const parts = footnoteRest.slice(1).split('|').map((p) => p.trim());
        for (const p of parts) {
          const dir = parseLayoutDirective(p);
          if (dir) layout = dir;
        }
      }

      i++;
      const collected: string[] = [];
      let lastLineIdx = blockStart;

      const stripInvisible = (s: string) =>
        s.replace(/[\u200B-\u200F\uFEFF\u00AD\u2028\u2029]/g, '').trim();

      const isNonGlossaryLine = (lineText: string, lineIdx: number): boolean => {
        if (
          isSpecialBracketTag(lineText) ||
          isChapterLine(lineText, lineIdx) ||
          isH2Line(lineText) ||
          isH3Line(lineText) ||
          isMcqStart(lineText, lineIdx) ||
          isPipeRow(lineText)
        ) {
          return true;
        }
        // Unordered bullets (e.g. `- **VD 3:** ...`, `-**VD 2:**`, `- The revised plan...`)
        if (/^[-*•–—+▪◦▸►➤](?:\s+|\*\*)/.test(lineText)) return true;
        // Dotted fill-in lines (e.g. `..........`)
        if (/^\.{4,}$/.test(lineText)) return true;
        // Bold heading / example labels with colon inside or right outside bold
        // (e.g. `**VD 2:** ...`, `**VD 2**: ...`, `**b. Nhận biết...:**`)
        if (/^\*\*[^*]+:\*\*/.test(lineText)) return true;
        if (/^\*\*[^*]+\*\*\s*:/.test(lineText)) return true;
        // Explicit example / exercise / lettered section / Vietnamese note prefixes
        if (
          /^(?:\*\*)?(?:VD|Ví\s*dụ|Example|Câu|Bài|Lưu\s*ý|Chú\s*ý|Ghi\s*chú|Yêu\s*cầu|Hướng\s*dẫn|Cấu\s*tạo|Cấu\s*trúc|Phủ\s*định|Nhấn\s*mạnh)\s*\d*\s*[:.]/i.test(
            lineText
          )
        ) {
          return true;
        }
        if (/^(?:\*\*)?[a-zA-Z]\.\s+/.test(lineText)) return true;
        // Numbered sentence without glossary separator (e.g. `1. The secretary passes...`)
        if (/^\d{1,3}[.)]\s+/.test(lineText) && !/[:|]/.test(lineText)) return true;
        // Any line with neither `:` nor `|` (except a standalone question number) is not a glossary entry
        if (!/[:|]/.test(lineText) && !/^\d{1,3}(?:\s*[-–—]\s*\d{1,3})?[.)]?$/.test(lineText)) {
          return true;
        }
        return false;
      };

      while (i < n) {
        const curr = rawLines[i];
        const currTrim = stripInvisible(curr);
        if (!currTrim) {
          // A blank line always terminates a [Từ vựng cuối trang] block once entries have been collected
          if (collected.length > 0) {
            break;
          }
          // If blank line appears right after the header tag before any entry, skip only if next non-blank line is a valid glossary line
          let peek = i + 1;
          while (peek < n && !stripInvisible(rawLines[peek])) peek++;
          if (peek < n && !isNonGlossaryLine(stripInvisible(rawLines[peek]), peek)) {
            i++;
            continue;
          }
          break;
        }
        if (isNonGlossaryLine(currTrim, i)) {
          break;
        }
        collected.push(currTrim);
        lastLineIdx = i;
        i++;
      }

      const groups = parseFootnoteWordsLines(collected);
      const block: FootnoteWordsBlock = {
        id: createId('footnote-words', ++blockSeq),
        type: 'footnote-words',
        chapterIndex: currentChapter,
        label,
        layout,
        groups,
        rawLines: collected,
        lineStart: blockStart,
        lineEnd: lastLineIdx,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.footnoteWords++;
      lastWasHeading = false;
      continue;
    }

    // 0c. TOEIC Part 6 / Legacy [Văn bản] Passage Frame: [Đoạn Part 6: 139-142 | e-mail], [Văn bản: Notice]
    const part6PassageMatch = trimmed.match(
      /^\[(?:(?:Đoạn|Doan)\s*Part\s*(6)|(Văn\s*bản|Van\s*ban))(?:\s*:\s*(.*))?\]$/i
    );
    if (part6PassageMatch) {
      const isPart7Passage = Boolean(part6PassageMatch[2]);
      const metaRaw = (part6PassageMatch[3] || '').trim();
      const rawMetaParts = metaRaw.split('|').map((s) => s.trim()).filter(Boolean);
      let blockLineHeight: number | undefined;
      const metaParts: string[] = [];
      for (const part of rawMetaParts) {
        const lhMatch = part.match(
          /^(?:lh|line-?height|gi[aã]n\s*d[oò]ng|d[aã]n\s*d[oò]ng|gi[aã]n|dd)\s*[:=]\s*([0-9]+(?:[.,][0-9]+)?)\s*x?$/i
        );
        const shortLhMatch = !lhMatch ? part.match(/^([1-3](?:[.,][0-9]{1,2})?)x$/i) : null;
        const rawVal = lhMatch?.[1] ?? shortLhMatch?.[1];
        if (rawVal !== undefined && blockLineHeight === undefined) {
          const parsedVal = parseFloat(rawVal.replace(',', '.'));
          if (Number.isFinite(parsedVal) && parsedVal >= 1.0 && parsedVal <= 4.0) {
            blockLineHeight = Math.round(Math.min(3.5, Math.max(1.1, parsedVal)) * 100) / 100;
            continue;
          }
        }
        metaParts.push(part);
      }
      const questionRange =
        isPart7Passage && metaParts.length === 1
          ? ''
          : metaParts[0] || (isPart7Passage ? '' : '131-134');
      const textType =
        isPart7Passage && metaParts.length === 1
          ? metaParts[0]
          : metaParts[1] || (isPart7Passage ? 'Passage' : 'text');
      const passageHeading = isPart7Passage ? textType : undefined;
      i++;

      const collectedRaw: string[] = [];
      while (i < n) {
        const curr = rawLines[i];
        const currTrim = curr.trim();
        if (
          currTrim &&
          (isSpecialBracketTag(currTrim) ||
            (isPart7Passage && collectedRaw.length > 0 && isMcqStart(currTrim, i)) ||
            (collectedRaw.length > 0 && isChapterLine(currTrim, i)))
        ) {
          break;
        }
        collectedRaw.push(curr);
        i++;
      }

      // Trim trailing blank lines so lineEnd stays tight to passage content
      let trimEnd = collectedRaw.length;
      while (trimEnd > 0 && isBlank(collectedRaw[trimEnd - 1])) {
        trimEnd--;
      }
      const trimmedRaw = collectedRaw.slice(0, trimEnd);
      const endLineIdx = blockStart + (trimmedRaw.length > 0 ? trimmedRaw.length : 0);
      // Adjust actual lineEnd using original cursor before trailing blanks
      const actualLineEnd = i - 1 - (collectedRaw.length - trimEnd);

      let webBreadcrumb: string | undefined;
      let docTitle: string | undefined;
      const emailHeaders: { label: string; value: string }[] = [];
      const paragraphs: string[] = [];

      let cursor = 0;
      while (cursor < trimmedRaw.length && isBlank(trimmedRaw[cursor])) cursor++;

      // Parse leading [Web: ...], [Tiêu đề: ...], and E-mail / Memo headers
      let sawEmailHeader = false;
      while (cursor < trimmedRaw.length) {
        const lt = trimmedRaw[cursor].trim();
        if (!lt) {
          if (sawEmailHeader) {
            cursor++;
            break;
          }
          cursor++;
          continue;
        }
        const webM = lt.match(/^\[Web\s*:\s*(.+)\]$/i);
        if (webM && !webBreadcrumb) {
          webBreadcrumb = webM[1].trim();
          cursor++;
          continue;
        }
        const titleM = lt.match(/^\[(?:Tiêu đề|Tieu de)\s*:\s*(.+)\]$/i);
        if (titleM && !docTitle) {
          docTitle = titleM[1].trim();
          cursor++;
          continue;
        }
        const headerM = lt.match(
          /^(To|From|Date|Subject|Re|Attachment|Attachments|Cc|Sent)\s*:\s*(.*)$/i
        );
        if (headerM) {
          emailHeaders.push({
            label: `${headerM[1]}:`,
            value: headerM[2].trim(),
          });
          sawEmailHeader = true;
          cursor++;
          continue;
        }
        break;
      }

      // Group remaining lines into paragraphs separated by blank lines
      let currentParaLines: string[] = [];
      for (; cursor < trimmedRaw.length; cursor++) {
        const lt = trimmedRaw[cursor].trim();
        if (!lt) {
          if (currentParaLines.length > 0) {
            paragraphs.push(currentParaLines.join('\n'));
            currentParaLines = [];
          }
          continue;
        }
        const inlineWebM = lt.match(/^\[Web\s*:\s*(.+)\]$/i);
        if (inlineWebM && !webBreadcrumb && paragraphs.length === 0 && currentParaLines.length === 0) {
          webBreadcrumb = inlineWebM[1].trim();
          continue;
        }
        const inlineTitleM = lt.match(/^\[(?:Tiêu đề|Tieu de)\s*:\s*(.+)\]$/i);
        if (inlineTitleM && !docTitle && paragraphs.length === 0 && currentParaLines.length === 0) {
          docTitle = inlineTitleM[1].trim();
          continue;
        }
        currentParaLines.push(lt);
      }
      if (currentParaLines.length > 0) {
        paragraphs.push(currentParaLines.join('\n'));
      }

      const block: Part6PassageBlock = {
        id: createId('part6-passage', ++blockSeq),
        type: 'part6-passage',
        chapterIndex: currentChapter,
        passageMode: isPart7Passage ? 'part7' : 'part6',
        ...(passageHeading ? { passageHeading } : {}),
        questionRange,
        textType,
        ...(webBreadcrumb ? { webBreadcrumb } : {}),
        ...(docTitle ? { docTitle } : {}),
        emailHeaders,
        paragraphs,
        rawBodyLines: trimmedRaw,
        ...(blockLineHeight !== undefined ? { lineHeight: blockLineHeight } : {}),
        lineStart: blockStart,
        lineEnd: Math.max(blockStart, Math.min(actualLineEnd, endLineIdx + (actualLineEnd - endLineIdx))),
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.part6Sets++;
      lastWasHeading = false;
      continue;
    }

    // 0d. TOEIC Part 6 Questions Grid: [Câu hỏi Part 6]
    const part6QuestionsMatch = trimmed.match(/^\[(?:Câu hỏi|Cau hoi)\s*Part\s*6(?:\s*:\s*(.*))?\]$/i);
    if (part6QuestionsMatch) {
      i++;
      const items: Part6QuestionItem[] = [];
      let currentItem: Part6QuestionItem | null = null;
      let lastContentLine = blockStart;

      const matchInlineQuestion = (s: string) =>
        s.match(/^(\d{1,3})\s*[.)]\s*(?:\(([A-Za-z])\)|([A-Za-z])[.)])\s*(.+)$/);
      const matchNumberOnlyQuestion = (s: string) =>
        s.match(/^(?:(?:Câu|Question)\s+)?(\d{1,3})\s*[.):]?\s*$/i);
      const matchOptionLine = (s: string) =>
        s.match(/^(?:\(([A-Za-z])\)|([A-Za-z])[.)])\s*(.+)$/);

      while (i < n) {
        const rawL = rawLines[i];
        const lt = rawL.trim();
        if (!lt) {
          i++;
          continue;
        }
        if (isSpecialBracketTag(lt) || isChapterLine(lt, i)) {
          break;
        }
        const inlineQ = matchInlineQuestion(lt);
        if (inlineQ) {
          const optLabel = (inlineQ[2] || inlineQ[3]).toUpperCase();
          currentItem = {
            number: inlineQ[1],
            options: [{ label: optLabel, text: inlineQ[4].trim() }],
          };
          items.push(currentItem);
          lastContentLine = i;
          i++;
          continue;
        }
        const numOnlyQ = matchNumberOnlyQuestion(lt);
        if (numOnlyQ) {
          currentItem = {
            number: numOnlyQ[1],
            options: [],
          };
          items.push(currentItem);
          lastContentLine = i;
          i++;
          continue;
        }
        const optM = matchOptionLine(lt);
        if (optM && currentItem) {
          const optLabel = (optM[1] || optM[2]).toUpperCase();
          currentItem.options.push({
            label: optLabel,
            text: optM[3].trim(),
          });
          lastContentLine = i;
          i++;
          continue;
        }
        // Continuation line for previous option if inside an active question
        if (currentItem && currentItem.options.length > 0 && !isH2Line(lt) && !isH3Line(lt) && !isPipeRow(lt)) {
          const prevOpt = currentItem.options[currentItem.options.length - 1];
          prevOpt.text = `${prevOpt.text} ${lt}`;
          lastContentLine = i;
          i++;
          continue;
        }
        break;
      }

      const block: Part6QuestionsBlock = {
        id: createId('part6-questions', ++blockSeq),
        type: 'part6-questions',
        chapterIndex: currentChapter,
        items,
        lineStart: blockStart,
        lineEnd: lastContentLine,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      lastWasHeading = false;
      continue;
    }

    // 1. Chapter / Level-1 detection
    const chap = isChapterLine(trimmed, i);
    if (chap) {
      if (hasExplicitChapter) {
        currentChapter = chap.explicitNum ?? currentChapter + 1;
      } else {
        const numMatch = chap.label.match(/(\d+)/);
        currentChapter = chap.explicitNum ?? (numMatch ? parseInt(numMatch[1], 10) : 1);
        hasExplicitChapter = true;
      }
      h2Counter = 0;
      h3Counter = 0;
      tableCounter = 0;
      figureCounter = 0;
      exampleCounter = 0;

      const id = createId('chap', ++blockSeq);
      const block: ChapterBlock = {
        id,
        type: 'chapter',
        chapterIndex: currentChapter,
        chapterLabel: chap.label,
        ...(chap.customLabel !== undefined ? { customLabel: chap.customLabel } : {}),
        outlineNumber:
          chap.customLabel !== undefined
            ? chap.customLabel.replace(/\.+$/, '')
            : String(currentChapter),
        title: chap.title,
        rawLine: trimmed,
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      chapters.push({
        index: currentChapter,
        label: chap.label,
        title: chap.title,
        blockId: id,
      });
      counts.chapters++;
      lastWasHeading = true;
      i++;
      continue;
    }

    // 2. H3 detection (1.1.1, 2.1.1, ...)
    const h3 = isH3Line(trimmed);
    if (h3) {
      if (h2Counter === 0) h2Counter = 1;
      h3Counter++;
      const autoNumber = `${currentChapter}.${h2Counter}.${h3Counter}`;
      const block: HeadingBlock = {
        id: createId('h3', ++blockSeq),
        type: 'h3',
        chapterIndex: currentChapter,
        autoNumber,
        ...(h3.customNumber !== undefined ? { customNumber: h3.customNumber } : {}),
        cleanTitle: h3.cleanTitle,
        text: h3.text,
        rawLine: trimmed,
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.headings++;
      lastWasHeading = true;
      i++;
      continue;
    }

    // 3. H2 detection (1.1, 1.2, 2.1, ...)
    const h2 = isH2Line(trimmed);
    if (h2) {
      h2Counter++;
      h3Counter = 0;
      const autoNumber = `${currentChapter}.${h2Counter}`;
      const block: HeadingBlock = {
        id: createId('h2', ++blockSeq),
        type: 'h2',
        chapterIndex: currentChapter,
        autoNumber,
        ...(h2.customNumber !== undefined ? { customNumber: h2.customNumber } : {}),
        cleanTitle: h2.cleanTitle,
        text: h2.text,
        rawLine: trimmed,
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.headings++;
      lastWasHeading = true;
      i++;
      continue;
    }

    // 4. Callout: Primary vs Warning/Accent + custom [Hộp: Kind | Title] / [Hộp!: Kind | Title]
    const calloutMatch = trimmed.match(
      /^\[(Hộp!?|Khung lý thuyết|Ghi chú|Lưu ý|Định nghĩa|Lỗi sai thường gặp|Cảnh báo|Bẫy đề|Mẹo làm nhanh)\s*:?\s*(.*)\]$/i
    );
    if (calloutMatch) {
      const tagKey = calloutMatch[1];
      const rawRest = calloutMatch[2].trim();
      const isCustomBox = /^hộp!?$/i.test(tagKey);
      let kind = tagKey;
      let title = rawRest || tagKey;
      let customKind = false;

      if (isCustomBox) {
        customKind = true;
        if (rawRest.includes('|')) {
          const pIdx = rawRest.indexOf('|');
          kind = rawRest.slice(0, pIdx).trim();
          title = rawRest.slice(pIdx + 1).trim();
        } else {
          kind = rawRest;
          title = '';
        }
      } else if (rawRest.includes('|')) {
        customKind = true;
        const pIdx = rawRest.indexOf('|');
        kind = rawRest.slice(0, pIdx).trim();
        title = rawRest.slice(pIdx + 1).trim();
      }

      const semanticTone: 'primary' | 'warning' = isCustomBox
        ? tagKey.endsWith('!')
          ? 'warning'
          : 'primary'
        : /^(lỗi sai thường gặp|cảnh báo|bẫy đề|mẹo làm nhanh|lưu ý)$/i.test(tagKey)
        ? 'warning'
        : 'primary';
      i++;
      const bodyLines: string[] = [];
      while (
        i < n &&
        !isBlank(rawLines[i]) &&
        !isSpecialBracketTag(rawLines[i]) &&
        (bodyLines.length === 0 || !isChapterLine(rawLines[i], i))
      ) {
        bodyLines.push(rawLines[i].trim());
        i++;
      }
      const block: CalloutBlock = {
        id: createId('callout', ++blockSeq),
        type: 'callout',
        chapterIndex: currentChapter,
        kind,
        ...(customKind ? { customKind: true } : {}),
        semanticTone,
        title,
        lines: bodyLines,
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.callouts++;
      lastWasHeading = false;
      continue;
    }

    // 4b. Stylized Italic Quote / Proverb / Folk Verse Box:
    // [Ca dao], [Tục ngữ: Tục ngữ Việt Nam], [Châm ngôn: Khổng Tử | thư pháp], [Danh ngôn], [Trích dẫn], [Quote]
    const quoteMatch = trimmed.match(
      /^\[(Ca\s*dao|Tục\s*ngữ|Tuc\s*ngu|Châm\s*ngôn|Cham\s*ngon|Danh\s*ngôn|Danh\s*ngon|Trích\s*dẫn|Trich\s*dan|Quote)(?:\s*[:|]\s*(.*))?\]$/i
    );
    if (quoteMatch) {
      const rawTag = quoteMatch[1].trim();
      const rawMeta = (quoteMatch[2] || '').trim();
      let styleVariant: QuoteStyle = 'classic';
      const attrParts: string[] = [];

      if (rawMeta) {
        for (const seg of rawMeta.split('|').map((s) => s.trim()).filter(Boolean)) {
          if (/^(?:thư\s*pháp|thu\s*phap|script|viết\s*tay|viet\s*tay)$/i.test(seg)) {
            styleVariant = 'script';
          } else if (/^(?:tối\s*giản|toi\s*gian|minimal|thanh\s*lịch|thanh\s*lich)$/i.test(seg)) {
            styleVariant = 'minimal';
          } else if (/^(?:cổ\s*điển|co\s*dien|classic|sách|sach)$/i.test(seg)) {
            styleVariant = 'classic';
          } else {
            attrParts.push(seg);
          }
        }
      }

      let attribution = attrParts.length > 0 ? attrParts.join(' — ') : undefined;
      i++;
      const quoteLines: string[] = [];
      while (
        i < n &&
        !isBlank(rawLines[i]) &&
        !isSpecialBracketTag(rawLines[i]) &&
        (quoteLines.length === 0 || !isChapterLine(rawLines[i], i))
      ) {
        quoteLines.push(rawLines[i].trim());
        i++;
      }

      // Allow trailing attribution line starting with — or -- (e.g. "— Ca dao Việt Nam")
      if (!attribution && quoteLines.length >= 2) {
        const lastLine = quoteLines[quoteLines.length - 1];
        const attrLineM = lastLine.match(/^(?:—|–|--)\s*(.+)$/);
        if (attrLineM && attrLineM[1].trim()) {
          attribution = attrLineM[1].trim();
          quoteLines.pop();
        }
      }

      const block: QuoteBlock = {
        id: createId('quote', ++blockSeq),
        type: 'quote',
        chapterIndex: currentChapter,
        tagLabel: rawTag,
        ...(attribution ? { attribution } : {}),
        styleVariant,
        lines: quoteLines,
        lineStart: blockStart,
        lineEnd: Math.max(blockStart, i - 1),
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.quotes++;
      lastWasHeading = false;
      continue;
    }

    // 5. Formula: [Công thức: caption | (1.1)] or $$...$$
    const formulaMatch = trimmed.match(/^\[Công thức\s*:?\s*(.*)\]$/i);
    if (formulaMatch) {
      const meta = formulaMatch[1];
      const parts = meta.split('|').map((s) => s.trim());
      const caption = parts[0] || undefined;
      const labelNumber = parts[1] || undefined;
      i++;
      const exprLines: string[] = [];
      while (i < n && !isBlank(rawLines[i]) && !isSpecialBracketTag(rawLines[i])) {
        exprLines.push(rawLines[i].trim());
        i++;
      }
      const block: FormulaBlock = {
        id: createId('formula', ++blockSeq),
        type: 'formula',
        chapterIndex: currentChapter,
        expression: exprLines.join(' '),
        caption,
        labelNumber,
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.formulas++;
      lastWasHeading = false;
      continue;
    }

    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
      const block: FormulaBlock = {
        id: createId('formula', ++blockSeq),
        type: 'formula',
        chapterIndex: currentChapter,
        expression: trimmed.slice(2, -2).trim(),
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.formulas++;
      lastWasHeading = false;
      i++;
      continue;
    }

    // 6. Example: [Ví dụ: Title], [Ví dụ: CustomLabel | Title], or [Ví dụ 2a: Title]
    const exampleMatch = trimmed.match(/^\[(Ví dụ(?:\s+[^:\]]+)?)\s*(?::\s*(.*))?\]$/i);
    if (exampleMatch) {
      exampleCounter++;
      const autoNumber = `${currentChapter}.${exampleCounter}`;
      const tagPrefix = exampleMatch[1].trim();
      const tagBody = (exampleMatch[2] || '').trim();
      let customLabel: string | undefined;
      let title = tagBody;

      if (tagPrefix.toLowerCase() !== 'ví dụ') {
        customLabel = tagPrefix;
      } else if (tagBody.includes('|')) {
        const pipeIdx = tagBody.indexOf('|');
        customLabel = tagBody.slice(0, pipeIdx).trim();
        title = tagBody.slice(pipeIdx + 1).trim();
      }

      i++;
      const exLines: string[] = [];
      while (
        i < n &&
        !isBlank(rawLines[i]) &&
        !isSpecialBracketTag(rawLines[i]) &&
        (exLines.length === 0 || !isChapterLine(rawLines[i], i))
      ) {
        exLines.push(rawLines[i].trim());
        i++;
      }
      const block: ExampleBlock = {
        id: createId('example', ++blockSeq),
        type: 'example',
        chapterIndex: currentChapter,
        autoNumber,
        ...(customLabel !== undefined ? { customLabel } : {}),
        title,
        lines: exLines,
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.examples++;
      lastWasHeading = false;
      continue;
    }

    // 7. Figure: [Hình: Caption | Description], [Hình: CustomLabel | Caption | Description], or [Hình 2a: Caption | Description]
    const figureMatch = trimmed.match(/^\[(Hình(?:\s+[^:\]]+)?)\s*(?::\s*(.*))?\]$/i);
    if (figureMatch) {
      figureCounter++;
      const autoNumber = `${currentChapter}.${figureCounter}`;
      const tagPrefix = figureMatch[1].trim();
      const tagBody = (figureMatch[2] || '').trim();
      const parts = tagBody.split('|').map((s) => s.trim());
      let customLabel: string | undefined;
      let caption: string;
      let description: string;

      if (tagPrefix.toLowerCase() !== 'hình') {
        customLabel = tagPrefix;
        caption = parts[0] || '';
        description = parts.slice(1).join(' | ').trim() || caption;
      } else if (parts.length >= 3) {
        customLabel = parts[0];
        caption = parts[1];
        description = parts.slice(2).join(' | ').trim() || caption;
      } else {
        caption = parts[0] || `Hình minh họa ${autoNumber}`;
        description = parts[1] || caption;
      }

      const block: FigureBlock = {
        id: createId('figure', ++blockSeq),
        type: 'figure',
        chapterIndex: currentChapter,
        autoNumber,
        ...(customLabel !== undefined ? { customLabel } : {}),
        caption,
        description,
        lineStart: blockStart,
        lineEnd: i,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.figures++;
      lastWasHeading = false;
      i++;
      continue;
    }

    // 7b. Bilingual Parallel Text: [Song ngữ: Title] or [Parallel: Title]
    const parallelMatch = trimmed.match(/^\[(?:Song ngữ|Parallel)\s*:?\s*(.*)\]$/i);
    if (parallelMatch) {
      const title = parallelMatch[1].trim() || undefined;
      i++;
      const pairs: { left: string; right: string }[] = [];
      while (
        i < n &&
        !isBlank(rawLines[i]) &&
        !isSpecialBracketTag(rawLines[i]) &&
        (pairs.length === 0 || !isChapterLine(rawLines[i], i))
      ) {
        const lineTxt = rawLines[i].trim();
        const sepIdx = lineTxt.indexOf('|');
        if (sepIdx !== -1) {
          pairs.push({
            left: lineTxt.slice(0, sepIdx).trim(),
            right: lineTxt.slice(sepIdx + 1).trim(),
          });
        } else {
          pairs.push({ left: lineTxt, right: '' });
        }
        i++;
      }
      const block: ParallelBlock = {
        id: createId('parallel', ++blockSeq),
        type: 'parallel',
        chapterIndex: currentChapter,
        title,
        pairs,
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.parallels++;
      lastWasHeading = false;
      continue;
    }

    // 8. Table: [Bảng: Caption], [Bảng: CustomLabel | Caption], [Bảng 22: Caption], OR standalone pipe table
    const tableTagMatch = trimmed.match(/^\[(Bảng(?:\s+[^:\]]+)?)\s*(?::\s*(.*))?\]$/i);
    if (tableTagMatch || isPipeRow(trimmed)) {
      tableCounter++;
      const autoNumber = `${currentChapter}.${tableCounter}`;
      let customLabel: string | undefined;
      let caption = `Bảng số liệu ${autoNumber}`;

      if (tableTagMatch) {
        const tagPrefix = tableTagMatch[1].trim();
        const tagBody = (tableTagMatch[2] || '').trim();

        if (tagPrefix.toLowerCase() !== 'bảng') {
          // e.g. [Bảng 22: Kết quả] or [Bảng 22]
          customLabel = tagPrefix;
          caption = tagBody || '';
        } else if (tagBody.includes('|')) {
          // e.g. [Bảng: Bảng 22 | Kết quả] or [Bảng: | Kết quả]
          const pipeIdx = tagBody.indexOf('|');
          customLabel = tagBody.slice(0, pipeIdx).trim();
          caption = tagBody.slice(pipeIdx + 1).trim();
        } else {
          // Auto-detect if user already typed "Bảng 22: ..." or "Bảng 22 - ..."
          const nestedMatch = tagBody.match(/^(Bảng\s+[^:\-–|]+)\s*[:\-–]\s*(.*)$/i);
          if (nestedMatch) {
            customLabel = nestedMatch[1].trim();
            caption = nestedMatch[2].trim();
          } else {
            caption = tagBody || caption;
          }
        }
        i++;
        while (i < n && isBlank(rawLines[i])) i++;
      }

      const pipeRows: string[][] = [];
      while (i < n && isPipeRow(rawLines[i])) {
        if (!isSeparatorPipeRow(rawLines[i])) {
          pipeRows.push(parsePipeCells(rawLines[i]));
        }
        i++;
      }

      if (pipeRows.length > 0) {
        const headers = pipeRows[0];
        const rows = pipeRows.slice(1);
        const block: TableBlock = {
          id: createId('table', ++blockSeq),
          type: 'table',
          chapterIndex: currentChapter,
          autoNumber,
          customLabel,
          caption,
          headers,
          rows,
          lineStart: blockStart,
          lineEnd: i - 1,
        };
        blocks.push(block);
        counts.tables++;
        lastWasHeading = false;
        continue;
      } else {
        tableCounter--;
      }
    }

    // 9. Multiple choice question (Câu X: ... / 1. ... / [Câu hỏi: Label | Text] + options + optional Part 1/2 notes)
    const mcqStart = parseMcqStartTag(trimmed, i);
    if (mcqStart) {
      const question = mcqStart.question;
      let translation: string | undefined;
      const options: { label: string; text: string; note?: string }[] = [];
      i++;
      // Optional Part 2 translation line directly below the question before (A)
      if (i < n && !isBlank(rawLines[i])) {
        const transLine = isMcqTranslationLine(rawLines[i]);
        if (transLine) {
          translation = transLine;
          i++;
        }
      }
      while (i < n) {
        const nextLine = rawLines[i];
        if (isBlank(nextLine)) {
          let j = i + 1;
          while (j < n && isBlank(rawLines[j])) j++;
          if (j < n && isMcqOption(rawLines[j])) {
            i = j;
            continue;
          }
          break;
        }
        const opt = isMcqOption(nextLine);
        if (opt) {
          const entry: { label: string; text: string; note?: string } = { ...opt };
          i++;
          // Check for optional Part 1 / Part 2 transcript or explanation sub-line directly below option
          if (i < n && !isBlank(rawLines[i])) {
            const subNote = isMcqSubNote(rawLines[i]);
            if (subNote) {
              entry.note = subNote;
              i++;
            }
          }
          options.push(entry);
        } else {
          break;
        }
      }
      if (options.length > 0) {
        const block: McqBlock = {
          id: createId('mcq', ++blockSeq),
          type: 'mcq',
          chapterIndex: currentChapter,
          question,
          ...(mcqStart.customLabel !== undefined ? { customLabel: mcqStart.customLabel } : {}),
          ...(mcqStart.questionBody !== undefined ? { questionBody: mcqStart.questionBody } : {}),
          ...(translation ? { translation } : {}),
          options,
          lineStart: blockStart,
          lineEnd: i - 1,
          ...(blockAlign ? { align: blockAlign } : {}),
        };
        blocks.push(block);
        counts.mcqs++;
        lastWasHeading = false;
        continue;
      } else {
        const block: ParagraphBlock = {
          id: createId('p', ++blockSeq),
          type: 'paragraph',
          chapterIndex: currentChapter,
          text: question,
          isFirstAfterHeading: lastWasHeading,
          lineStart: blockStart,
          lineEnd: i - 1,
          ...(blockAlign ? { align: blockAlign } : {}),
        };
        blocks.push(block);
        counts.paragraphs++;
        lastWasHeading = false;
        continue;
      }
    }

    // 10. List block
    const firstList = isListLine(trimmed, i, false);
    if (firstList) {
      const listEntries = [firstList];
      i++;
      while (i < n && !isBlank(rawLines[i])) {
        const nextList = isListLine(rawLines[i], i, true);
        if (
          nextList &&
          (nextList.isExplicitCustom ||
            firstList.isExplicitCustom ||
            nextList.ordered === firstList.ordered)
        ) {
          listEntries.push(nextList);
          i++;
        } else {
          break;
        }
      }
      const ordered = listEntries.some((e) => e.ordered);
      const firstOrd = listEntries.find((e) => e.ordered && e.startNumber !== undefined);
      const baseStart = firstOrd?.startNumber ?? 1;
      const needsCustomMarkers = listEntries.some(
        (e, idx) =>
          e.isExplicitCustom ||
          (ordered && e.marker !== `${baseStart + idx}.`) ||
          (!ordered && e.marker && e.marker !== '-')
      );
      const block: ListBlock = {
        id: createId('list', ++blockSeq),
        type: 'list',
        chapterIndex: currentChapter,
        ordered,
        startNumber: ordered ? baseStart : undefined,
        ...(needsCustomMarkers ? { customMarkers: listEntries.map((e) => e.marker ?? '') } : {}),
        items: listEntries.map((e) => e.text),
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.lists++;
      lastWasHeading = false;
      continue;
    }

    // 11. Dialogue speaker turn (Part 3 Conversations: Man:, Woman:, M:, W:) — keep each turn on its own line
    const dialogueTurn = matchDialogueTurn(trimmed);
    if (dialogueTurn) {
      i++;
      const block: ParagraphBlock = {
        id: createId('p', ++blockSeq),
        type: 'paragraph',
        chapterIndex: currentChapter,
        text: trimmed,
        dialogueSpeaker: dialogueTurn.speaker,
        isFirstAfterHeading: lastWasHeading,
        lineStart: blockStart,
        lineEnd: i - 1,
        ...(blockAlign ? { align: blockAlign } : {}),
      };
      blocks.push(block);
      counts.paragraphs++;
      lastWasHeading = false;
      continue;
    }

    // 12. Standard paragraph
    const paraLines: string[] = [stripRedundantBulletIfNumbered(trimmed)];
    i++;
    if (!alignDir.isWrapped) {
      while (i < n && !isBlank(rawLines[i])) {
        const nextTrimmed = rawLines[i].trim();
        if (
          extractAlignDirective(nextTrimmed).align ||
          isChapterLine(nextTrimmed, i) ||
          isH2Line(nextTrimmed) ||
          isH3Line(nextTrimmed) ||
          isSpecialBracketTag(nextTrimmed) ||
          isPipeRow(nextTrimmed) ||
          isMcqStart(nextTrimmed, i) ||
          matchDialogueTurn(nextTrimmed) ||
          isListLine(nextTrimmed, i) ||
          BULLET_PREFIX_RE.test(nextTrimmed)
        ) {
          break;
        }
        paraLines.push(nextTrimmed);
        i++;
      }
    }

    const block: ParagraphBlock = {
      id: createId('p', ++blockSeq),
      type: 'paragraph',
      chapterIndex: currentChapter,
      text: paraLines.join(' '),
      isFirstAfterHeading: lastWasHeading,
      lineStart: blockStart,
      lineEnd: i - 1,
      ...(blockAlign ? { align: blockAlign } : {}),
    };
    blocks.push(block);
    counts.paragraphs++;
    lastWasHeading = false;
  }

  counts.words = normalized.trim() ? normalized.trim().split(/\s+/).length : 0;

  return { blocks, chapters, counts };
}

/**
 * Rewrites all chapter, H2, and H3 lines in the raw manuscript so their numbers strictly follow
 * 1, 1.1, 1.1.1, ..., 1.2, ..., 2, 2.1, 2.1.1.
 */
export function renumberManuscriptHeadings(
  rawText: string,
  convertChaptersToNumbers = false
): string {
  const parsed = parseManuscript(rawText);
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let chapCount = 0;

  for (const block of parsed.blocks) {
    const inlinePrefix =
      block.lineStart === block.lineEnd && block.align
        ? `${alignmentToTag(block.align)} `
        : '';
    if (block.type === 'chapter') {
      chapCount++;
      if (convertChaptersToNumbers) {
        lines[block.lineEnd] = `${inlinePrefix}${chapCount}. ${block.title}`;
      } else if (/^\d+\.\s+/.test(block.rawLine)) {
        lines[block.lineEnd] = `${inlinePrefix}${chapCount}. ${block.title}`;
      } else {
        const prefixMatch = block.rawLine.match(
          /^(?:#\s*)?(Chương|CHƯƠNG|Unit|UNIT|Bài|BÀI|Phần|PHẦN)/
        );
        const prefix = prefixMatch ? prefixMatch[1] : 'Chương';
        lines[block.lineEnd] = `${inlinePrefix}${prefix} ${chapCount}: ${block.title}`;
      }
    } else if (block.type === 'h2') {
      lines[block.lineEnd] = `${inlinePrefix}${block.autoNumber} ${block.cleanTitle}`;
    } else if (block.type === 'h3') {
      lines[block.lineEnd] = `${inlinePrefix}${block.autoNumber} ${block.cleanTitle}`;
    }
  }

  return lines.join('\n');
}

/**
 * Strips leading bullet symbols (-, *, •, ▪, ◦, +) from lines so pasted AI/Word manuscripts
 * become clean paragraphs without excessive bullet dots.
 */
export function stripExcessBullets(rawText: string): string {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    const m = trimmed.match(/^[-•*+▪◦▫‣⁃]\s+(.+)$/);
    if (m) {
      const cleaned = m[1].trim();
      if (out.length > 0 && out[out.length - 1].trim() !== '') {
        out.push('');
      }
      out.push(cleaned);
    } else {
      out.push(raw);
    }
  }
  return out.join('\n');
}

/**
 * Merges multiple [Từ vựng cuối trang] / [Words] blocks belonging to the same page
 * into ONE single unified FootnoteWordsBlock anchored at the bottom of that page.
 */
export function mergeFootnoteWordsBlocks(
  sourceBlocks: FootnoteWordsBlock[]
): FootnoteWordsBlock {
  if (sourceBlocks.length === 1) return sourceBlocks[0];
  const first = sourceBlocks[0];
  const last = sourceBlocks[sourceBlocks.length - 1];

  const customLabelBlock = sourceBlocks.find(
    (b) => b.label && b.label.trim().toUpperCase() !== 'WORDS'
  );
  const label = customLabelBlock?.label || first.label || 'WORDS';

  const explicitLayoutBlock = sourceBlocks.find(
    (b) => b.layout && b.layout !== 'inline'
  );
  const layout: FootnoteWordsLayout =
    explicitLayoutBlock?.layout ?? first.layout ?? 'inline';

  const normalizeKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const mergedGroups: FootnoteWordGroup[] = [];
  const groupByKey = new Map<string, FootnoteWordGroup>();
  const seenEntriesByGroup = new Map<string, Set<string>>();

  for (const b of sourceBlocks) {
    for (const g of b.groups) {
      const gKey = g.questionNumber ? `q:${g.questionNumber.trim()}` : '__unnumbered__';
      let targetGroup = groupByKey.get(gKey);
      let seenSet = seenEntriesByGroup.get(gKey);
      if (!targetGroup) {
        targetGroup = {
          ...(g.questionNumber ? { questionNumber: g.questionNumber } : {}),
          entries: [],
        };
        groupByKey.set(gKey, targetGroup);
        seenSet = new Set<string>();
        seenEntriesByGroup.set(gKey, seenSet);
        mergedGroups.push(targetGroup);
      }
      for (const entry of g.entries) {
        const entryKey = `${normalizeKey(entry.term)}|${normalizeKey(entry.meaning)}`;
        if (seenSet!.has(entryKey)) continue;
        seenSet!.add(entryKey);
        targetGroup.entries.push(entry);
      }
    }
  }

  const nonEmptyGroups = mergedGroups.filter((g) => g.entries.length > 0);

  return {
    id: first.id,
    type: 'footnote-words',
    chapterIndex: first.chapterIndex,
    label,
    layout,
    groups: nonEmptyGroups,
    rawLines: sourceBlocks.flatMap((b) => b.rawLines),
    lineStart: first.lineStart,
    lineEnd: last.lineEnd,
    ...(first.align ? { align: first.align } : {}),
  };
}

/**
 * Reorders & merges all [Từ vựng cuối trang] / [Words] blocks scattered under individual
 * questions into ONE unified glossary block right before each [Ngắt trang] (and at document end).
 */
export function consolidateFootnoteWordsByPageBreak(
  blocks: ManuscriptBlock[],
  flushOnChapter = false
): ManuscriptBlock[] {
  const out: ManuscriptBlock[] = [];
  let pendingFootnotes: FootnoteWordsBlock[] = [];

  const flushPending = () => {
    if (pendingFootnotes.length > 0) {
      out.push(mergeFootnoteWordsBlocks(pendingFootnotes));
      pendingFootnotes = [];
    }
  };

  for (const block of blocks) {
    if (block.type === 'footnote-words') {
      pendingFootnotes.push(block);
      continue;
    }
    if (block.type === 'pagebreak') {
      flushPending();
      out.push(block);
      continue;
    }
    if (flushOnChapter && block.type === 'chapter' && out.length > 0) {
      flushPending();
    }
    out.push(block);
  }
  flushPending();
  return out;
}

