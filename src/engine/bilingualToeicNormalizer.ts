export interface BilingualPairRow {
  en: string;
  vi: string;
  isBullet?: boolean;
  chatSpeaker?: string;
  chatTimestamp?: string;
  viChatSpeaker?: string;
  viChatTimestamp?: string;
}

export interface BilingualReadingSubText {
  subLabel?: string; // e.g. "Văn bản 1: Thông cáo báo chí (Press Release)"
  emailHeaders: string[]; // Merged 2-col header lines (e.g. "To: Lindsey Galloway", "From: Samuel Bains")
  rows: BilingualPairRow[];
}

export interface BilingualQuestionOption {
  letter: string; // A, B, C, D
  en: string;
  vi: string;
  isCorrect: boolean;
}

export interface BilingualQuestionItem {
  label: string; // e.g. "Câu 1"
  stemEn: string;
  stemVi: string;
  options: BilingualQuestionOption[];
  explanation?: string;
}

export interface BilingualVocabSubSection {
  index: 1 | 2 | 3 | 4;
  title: string;
  items: string[];
}

export interface BilingualPassageData {
  passageNumber: number;
  questionRange?: string; // e.g. "1–2"
  title: string; // e.g. "Quảng cáo Medillo Shoes"
  section1Title: string;
  readingSubTexts: BilingualReadingSubText[];
  section2Title: string;
  questions: BilingualQuestionItem[];
  section3Title: string;
  vocabSubSections: BilingualVocabSubSection[];
}

export interface BilingualStudyDocument {
  headerLeft?: string;
  headerRight?: string;
  overallQuestionRange?: string;
  passages: BilingualPassageData[];
}

const DEFAULT_SEC1_TITLE = '1. Dịch song ngữ bài đọc (Sát nghĩa & Đúng thứ tự)';
const DEFAULT_SEC2_TITLE = '2. Dịch Câu hỏi – Phương án & Giải thích';
const DEFAULT_SEC3_TITLE = '3. Ghi chú Từ vựng (RC T10 GIAI ĐOẠN 1 & Toeic Voca ETS, YBM.pdf)';

const CANONICAL_VOCAB_TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: '1. Từ vựng cốt lõi (V / N / Adj):',
  2: '2. Collocations (Cụm từ cố định):',
  3: '3. Từ đồng nghĩa (Synonyms):',
  4: '4. Diễn đạt tương đương (Paraphrase thực chiến) & Đối chiếu Toeic Voca ETS, YBM.pdf:',
};

/**
 * Cleans common copy-paste glitches without altering original content, answers, explanations, or citations:
 * - Splits glued table headers like "Tiếng AnhTiếng Việt" -> "Tiếng Anh | Tiếng Việt"
 * - Removes stray markdown escape backslashes "\"
 * - Removes stray numbering/bullet prefixes before table headers ("1. Tiếng Anh", "- Tiếng Anh")
 * - Splits merged online chat turns joined by "/" before a speaker + timestamp (e.g. "/ Cassie Alswith [9:26 A.M.]")
 */
export function normalizeBilingualCopyPasteText(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];

  for (let line of lines) {
    // Strip zero-width invisible characters
    line = line.replace(/[\u200B-\u200D\uFEFF]/g, '');

    // Remove stray markdown escape backslashes before punctuation or trailing "\"
    line = line
      .replace(/\\([_*[\]()#+\-.!|<>:])/g, '$1')
      .replace(/\\\s*$/g, '')
      .replace(/(^|\s)\\(\s|$)/g, '$1$2');

    // Fix glued bilingual header "Tiếng AnhTiếng Việt" or "EnglishTiếng Việt"
    line = line.replace(
      /(?:^|\|\s*)(?:[-•*]|\d+[.)])?\s*(Tiếng\s*Anh|English)\s*(Tiếng\s*Việt|Vietnamese)\s*(?:\||$)/i,
      '$1 | $2'
    );

    // Strip stray bullet/number before "Tiếng Anh | Tiếng Việt"
    line = line.replace(
      /^\s*(?:[-•*]|\d+[.)])\s*(Tiếng\s*Anh\s*(?:\||\t)\s*Tiếng\s*Việt)\s*$/i,
      '$1'
    );

    // Strip stray bullet/number before Markdown pipe header row "| 1. Tiếng Anh | Tiếng Việt |"
    line = line.replace(
      /^\|\s*(?:[-•*]|\d+[.)])\s*(Tiếng\s*Anh)\s*\|\s*(?:[-•*]|\d+[.)])?\s*(Tiếng\s*Việt)\s*\|$/i,
      '| $1 | $2 |'
    );

    // Split merged chat turns inside a single line joined by " / Speaker Name [9:26 A.M.]"
    // Handles both plain lines and pipe-delimited 2-column rows
    const chatSplitRegex = /\s*\/\s+(?=[A-ZÀ-Ỹ][A-Za-zÀ-ỹ.'-]+(?:\s+[A-ZÀ-Ỹ][A-Za-zÀ-ỹ.'-]+){0,3}\s*[\[(]\s*\d{1,2}:\d{2}\s*(?:A\.?M\.?|P\.?M\.?|AM|PM)?\s*[\])])/g;

    if (line.includes('|') && chatSplitRegex.test(line)) {
      chatSplitRegex.lastIndex = 0;
      const cols = splitPipeRow(line);
      if (cols.length === 2) {
        const enParts = cols[0].split(chatSplitRegex).map((s) => s.trim()).filter(Boolean);
        const viParts = cols[1].split(chatSplitRegex).map((s) => s.trim()).filter(Boolean);
        const maxLen = Math.max(enParts.length, viParts.length);
        if (maxLen > 1) {
          for (let k = 0; k < maxLen; k++) {
            out.push(`| ${enParts[k] || ''} | ${viParts[k] || ''} |`);
          }
          continue;
        }
      }
    } else if (chatSplitRegex.test(line)) {
      chatSplitRegex.lastIndex = 0;
      const parts = line.split(chatSplitRegex).map((s) => s.trim()).filter(Boolean);
      if (parts.length > 1) {
        for (const p of parts) out.push(p);
        continue;
      }
    }

    out.push(line);
  }

  return out.join('\n');
}

function splitPipeRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

function isMarkdownDividerRow(line: string): boolean {
  const t = line.trim();
  if (!t.includes('-')) return false;
  return /^\|?[\s:|-]+\|?$/.test(t) && t.replace(/[^-]/g, '').length >= 3;
}

function isBilingualTableHeader(line: string): boolean {
  const cleaned = line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .replace(/[*_`]/g, '')
    .trim();
  if (/^(?:[-•*]|\d+[.)])?\s*(?:Tiếng\s*Anh|English)\s*(?:\||\t)\s*(?:Tiếng\s*Việt|Vietnamese)$/i.test(cleaned)) {
    return true;
  }
  if (/^(?:[-•*]|\d+[.)])?\s*(?:Tiếng\s*Anh|English)\s*(?:Tiếng\s*Việt|Vietnamese)$/i.test(cleaned)) {
    return true;
  }
  return false;
}

function cleanHeaderOrCellText(s: string): string {
  return s
    .replace(/\\([_*[\]()#+\-.!|<>:])/g, '$1')
    .replace(/\\\s*$/g, '')
    .replace(/^\s*(?:[-•*]|\d+[.)])\s*(?=(?:Tiếng\s*Anh|Tiếng\s*Việt)\b)/i, '')
    .trim();
}

function extractChatPrefix(text: string): {
  speaker?: string;
  timestamp?: string;
  body: string;
} {
  const t = text.trim();
  // Match "**Name** [9:16 A.M.]: ..." or "Name [9:16 A.M.] ..." or "Name (9:16 A.M.): ..."
  const m = t.match(
    /^(?:\*\*)?([A-ZÀ-Ỹ][A-Za-zÀ-ỹ.'-]+(?:\s+[A-ZÀ-Ỹ][A-Za-zÀ-ỹ.'-]+){0,3})(?:\*\*)?\s*([\[(]\s*\d{1,2}:\d{2}\s*(?:A\.?M\.?|P\.?M\.?|AM|PM)?\s*[\])])\s*:?\s*(.*)$/
  );
  if (m) {
    return {
      speaker: m[1].trim(),
      timestamp: m[2].replace(/^\(/, '[').replace(/\)$/, ']').trim(),
      body: m[3].trim(),
    };
  }
  return { body: t };
}

function isEmailHeaderText(text: string): boolean {
  return /^(?:\*\*)?(?:To|From|Date|Subject|Re|Cc|Sent|Attachment|Attachments)(?:\*\*)?\s*:/i.test(
    text.trim()
  );
}

function normalizeEmailHeaderLine(text: string): string {
  return text
    .replace(/\\([_*[\]()#+\-.!|<>:])/g, '$1')
    .replace(/\*\*/g, '')
    .trim();
}

function stripLeadingMarkdownBold(s: string): string {
  const t = s.trim();
  if (t.startsWith('**') && t.endsWith('**') && t.length > 4) {
    return t.slice(2, -2).trim();
  }
  return t;
}

function parsePairFromLine(line: string): { en: string; vi: string } | null {
  const t = line.trim();
  if (!t || isMarkdownDividerRow(t) || isBilingualTableHeader(t)) return null;

  if (t.includes('|')) {
    const cols = splitPipeRow(t);
    if (cols.length >= 2) {
      return {
        en: cleanHeaderOrCellText(cols[0]),
        vi: cleanHeaderOrCellText(cols.slice(1).join(' | ')),
      };
    }
  }
  if (t.includes('\t')) {
    const cols = t.split('\t').map((c) => c.trim()).filter((c) => c.length > 0);
    if (cols.length >= 2) {
      return {
        en: cleanHeaderOrCellText(cols[0]),
        vi: cleanHeaderOrCellText(cols.slice(1).join(' ')),
      };
    }
  }
  return null;
}

function isPassageBannerLine(line: string): {
  num: number;
  range?: string;
  title: string;
} | null {
  const t = line.trim().replace(/^#{1,4}\s*/, '').replace(/\*\*/g, '').trim();
  // Matches:
  // "ĐOẠN 1 (Questions 1–2): Quảng cáo Medillo Shoes"
  // "ĐOẠN 1 • QUESTIONS 1–2 — Quảng cáo Medillo Shoes"
  // "Đoạn 1: Quảng cáo Medillo Shoes (Questions 1-2)"
  // "PASSAGE 1 (Questions 1-2): ..."
  const m = t.match(
    /^(?:ĐOẠN|Đoạn|DOAN|PASSAGE|Passage)\s*(\d+)\s*(?:[•·—–\-:|(]\s*(.*))?$/i
  );
  if (!m) return null;
  const num = parseInt(m[1], 10);
  let rest = (m[2] || '').trim();
  let range: string | undefined;

  const qRangeM = rest.match(
    /(?:\(\s*)?(?:Questions?|Câu|Q\.?)\s*(\d+\s*[-–—]\s*\d+|\d+)(?:\s*\))?/i
  );
  if (qRangeM) {
    range = qRangeM[1].replace(/\s*[-–—]\s*/g, '–').trim();
    rest = rest
      .replace(qRangeM[0], '')
      .replace(/^[\s•·—–\-:|()]+/, '')
      .replace(/[\s•·—–\-:|()]+$/, '')
      .trim();
  }
  // Clean leading punctuation
  rest = rest.replace(/^[\s:–—\-•·)]+/, '').trim();
  return {
    num,
    range,
    title: rest || `Bài đọc số ${num}`,
  };
}

function detectMajorSection(line: string): 1 | 2 | 3 | null {
  const t = line.trim().replace(/^#{1,4}\s*/, '').replace(/\*\*/g, '').trim();
  if (/^(?:1[.)]\s*)?Dịch\s+song\s+ngữ/i.test(t)) return 1;
  if (/^(?:2[.)]\s*)?Dịch\s+Câu\s+hỏi/i.test(t) || /^(?:2[.)]\s*)?Câu\s+hỏi\s*[–—\-]\s*Phương\s+án/i.test(t)) {
    return 2;
  }
  if (/^(?:3[.)]\s*)?(?:Ghi\s+chú\s+Từ\s+vựng|Từ\s+vựng\s+trọng\s+tâm)/i.test(t)) return 3;
  return null;
}

function detectVocabSubSection(line: string): { index: 1 | 2 | 3 | 4; title: string } | null {
  const t = line.trim().replace(/^#{1,4}\s*/, '').replace(/^[-•*▸►]\s*/, '').replace(/\*\*/g, '').trim();
  if (/^(?:1[.)]\s*)?Từ\s+vựng\s+cốt\s+lõi/i.test(t)) {
    return { index: 1, title: CANONICAL_VOCAB_TITLES[1] };
  }
  if (/^(?:2[.)]\s*)?Collocations?\b/i.test(t)) {
    return { index: 2, title: CANONICAL_VOCAB_TITLES[2] };
  }
  if (/^(?:3[.)]\s*)?(?:Từ\s+đồng\s+nghĩa|Synonyms?)\b/i.test(t)) {
    return { index: 3, title: CANONICAL_VOCAB_TITLES[3] };
  }
  if (/^(?:4[.)]\s*)?(?:Diễn\s+đạt\s+tương\s+đương|Paraphrase)/i.test(t)) {
    return { index: 4, title: CANONICAL_VOCAB_TITLES[4] };
  }
  return null;
}

function detectDualSubTextLabel(line: string): string | null {
  const t = line.trim().replace(/^#{1,4}\s*/, '').replace(/^[-•*]\s*/, '').replace(/\*\*/g, '').trim();
  if (/^(?:Văn\s*bản|Text|Document)\s*[123]\s*[:–—\-]/i.test(t)) {
    return t;
  }
  return null;
}

function detectQuestionHeading(line: string): string | null {
  const t = line.trim().replace(/^#{1,4}\s*/, '').replace(/^[-•*]\s*/, '').replace(/\*\*/g, '').trim();
  const m = t.match(/^(Câu\s*\d+|Question\s*\d+)\s*[:.\-–—]?\s*$/i);
  if (m) return m[1].replace(/^question/i, 'Câu');
  return null;
}

function parseOptionPair(enRaw: string, viRaw: string): BilingualQuestionOption | null {
  const enTrim = enRaw.trim();
  const viTrim = viRaw.trim();
  const enM = enTrim.match(/^(?:[✓✔]\s*)?(?:\*\*)?\(?([A-D])\)?[.)]?(?:\*\*)?\s*(.*)$/);
  const viM = viTrim.match(/^(?:[✓✔]\s*)?(?:\*\*)?\(?([A-D])\)?[.)]?(?:\*\*)?\s*(.*)$/);
  const letter = enM?.[1] || viM?.[1];
  if (!letter) return null;

  const combined = `${enTrim} ${viTrim}`;
  const isCorrect =
    /[✓✔]/.test(combined) ||
    /\(?\s*Đáp\s*án\s*đúng\s*\)?/i.test(combined) ||
    /\[\s*Đúng\s*\]/i.test(combined) ||
    /\(\s*Correct\s*\)/i.test(combined);

  const cleanOptText = (raw: string, matchBody?: string) => {
    const base = (matchBody !== undefined ? matchBody : raw).trim();
    return stripLeadingMarkdownBold(base)
      .replace(/^[✓✔]\s*/, '')
      .replace(/\s*[✓✔]\s*$/, '')
      .trim();
  };

  return {
    letter: letter.toUpperCase(),
    en: cleanOptText(enTrim, enM?.[2]),
    vi: cleanOptText(viTrim, viM?.[2]),
    isCorrect,
  };
}

function parseReadingSubTextLines(lines: string[]): BilingualReadingSubText[] {
  const subTexts: BilingualReadingSubText[] = [];
  let current: BilingualReadingSubText = { emailHeaders: [], rows: [] };

  const pushCurrentIfNotEmpty = () => {
    if (current.subLabel || current.emailHeaders.length > 0 || current.rows.length > 0) {
      subTexts.push(current);
    }
  };

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw || isMarkdownDividerRow(raw) || isBilingualTableHeader(raw)) {
      i++;
      continue;
    }

    const subLabel = detectDualSubTextLabel(raw);
    if (subLabel) {
      pushCurrentIfNotEmpty();
      current = { subLabel, emailHeaders: [], rows: [] };
      i++;
      continue;
    }

    const pair = parsePairFromLine(raw);
    if (pair) {
      // Check if this row is an email header (e.g. "To: Lindsey Galloway | Đến: Lindsey Galloway" or "To: Lindsey Galloway | ")
      if (isEmailHeaderText(pair.en) && current.rows.length === 0) {
        const hdr = normalizeEmailHeaderLine(pair.en);
        const viHdr = pair.vi ? normalizeEmailHeaderLine(pair.vi) : '';
        current.emailHeaders.push(viHdr && viHdr !== hdr ? `${hdr}  (${viHdr})` : hdr);
        i++;
        continue;
      }

      // Check bulleted requirement item
      const isBulletEn = /^[•\-*▪]\s+/.test(pair.en);
      const isBulletVi = /^[•\-*▪]\s+/.test(pair.vi);
      const isBullet = isBulletEn || isBulletVi;
      const cleanEn = isBullet ? pair.en.replace(/^[•\-*▪]\s+/, '').trim() : pair.en;
      const cleanVi = isBullet ? pair.vi.replace(/^[•\-*▪]\s+/, '').trim() : pair.vi;

      // Check online chat speaker + timestamp
      const chatEn = extractChatPrefix(cleanEn);
      const chatVi = extractChatPrefix(cleanVi);

      current.rows.push({
        en: chatEn.body,
        vi: chatVi.body,
        ...(isBullet ? { isBullet: true } : {}),
        ...(chatEn.speaker ? { chatSpeaker: chatEn.speaker, chatTimestamp: chatEn.timestamp } : {}),
        ...(chatVi.speaker
          ? { viChatSpeaker: chatVi.speaker, viChatTimestamp: chatVi.timestamp }
          : chatEn.speaker
          ? { viChatSpeaker: chatEn.speaker, viChatTimestamp: chatEn.timestamp }
          : {}),
      });
      i++;
      continue;
    }

    // Standalone email header line outside pipe table
    if (isEmailHeaderText(raw) && current.rows.length === 0) {
      current.emailHeaders.push(normalizeEmailHeaderLine(raw));
      i++;
      continue;
    }

    // Fallback: consecutive 2 non-empty lines treated as EN / VI pair if no pipe delimiter
    let nextIdx = i + 1;
    while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx++;
    const nextLine = nextIdx < lines.length ? lines[nextIdx].trim() : '';
    if (
      nextLine &&
      !detectDualSubTextLabel(nextLine) &&
      !isBilingualTableHeader(nextLine) &&
      !parsePairFromLine(nextLine)
    ) {
      const isBullet = /^[•\-*▪]\s+/.test(raw) || /^[•\-*▪]\s+/.test(nextLine);
      const cleanEn = isBullet ? raw.replace(/^[•\-*▪]\s+/, '').trim() : raw;
      const cleanVi = isBullet ? nextLine.replace(/^[•\-*▪]\s+/, '').trim() : nextLine;
      const chatEn = extractChatPrefix(cleanEn);
      const chatVi = extractChatPrefix(cleanVi);
      current.rows.push({
        en: chatEn.body,
        vi: chatVi.body,
        ...(isBullet ? { isBullet: true } : {}),
        ...(chatEn.speaker ? { chatSpeaker: chatEn.speaker, chatTimestamp: chatEn.timestamp } : {}),
        ...(chatVi.speaker
          ? { viChatSpeaker: chatVi.speaker, viChatTimestamp: chatVi.timestamp }
          : chatEn.speaker
          ? { viChatSpeaker: chatEn.speaker, viChatTimestamp: chatEn.timestamp }
          : {}),
      });
      i = nextIdx + 1;
      continue;
    }

    // Single unpaired line
    current.rows.push({ en: raw, vi: '' });
    i++;
  }

  pushCurrentIfNotEmpty();
  return subTexts;
}

function parseQuestionsSectionLines(lines: string[]): BilingualQuestionItem[] {
  const questions: BilingualQuestionItem[] = [];
  let current: BilingualQuestionItem | null = null;
  let inExplanation = false;

  const ensureQuestion = (label?: string): BilingualQuestionItem => {
    if (!current) {
      current = {
        label: label || `Câu ${questions.length + 1}`,
        stemEn: '',
        stemVi: '',
        options: [],
      };
      questions.push(current);
    }
    return current;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || isMarkdownDividerRow(raw) || isBilingualTableHeader(raw)) {
      continue;
    }

    const qHead = detectQuestionHeading(raw);
    if (qHead) {
      current = {
        label: qHead,
        stemEn: '',
        stemVi: '',
        options: [],
      };
      questions.push(current);
      inExplanation = false;
      continue;
    }

    // Check Explanation line: "Giải thích: ..." or "**Giải thích:** ..."
    const expM = raw.match(/^(?:[-•*>\s]*)(?:\*\*)?Giải\s*thích(?:\*\*)?\s*:?\s*(.*)$/i);
    if (expM) {
      const q = ensureQuestion();
      q.explanation = expM[1].trim();
      inExplanation = true;
      continue;
    }

    // Check bilingual pair row (pipe or tab)
    const pair = parsePairFromLine(raw);
    if (pair) {
      inExplanation = false;
      const opt = parseOptionPair(pair.en, pair.vi);
      if (opt) {
        const q = ensureQuestion();
        q.options.push(opt);
        continue;
      }

      // If this row starts a new numbered question stem (e.g. "1. What is... | 1. Điều gì...")
      const numberedStemM = pair.en.match(/^(?:\*\*)?(\d+)\.\s*(.+)$/);
      if (numberedStemM && current && current.options.length > 0) {
        current = {
          label: `Câu ${numberedStemM[1]}`,
          stemEn: stripLeadingMarkdownBold(pair.en),
          stemVi: stripLeadingMarkdownBold(pair.vi),
          options: [],
        };
        questions.push(current);
        continue;
      }

      const q = ensureQuestion();
      if (!q.stemEn) {
        q.stemEn = stripLeadingMarkdownBold(pair.en);
        q.stemVi = stripLeadingMarkdownBold(pair.vi);
      } else {
        q.stemEn += ` ${stripLeadingMarkdownBold(pair.en)}`;
        q.stemVi += ` ${stripLeadingMarkdownBold(pair.vi)}`;
      }
      continue;
    }

    // Continuation of explanation
    if (inExplanation && current) {
      current.explanation = `${current.explanation || ''} ${raw}`.trim();
      continue;
    }

    // Inline question heading + stem: "Câu 1: What is...?"
    const inlineQM = raw.match(/^(?:\*\*)?(Câu\s*\d+|Question\s*\d+)\s*[:.]\s*(.+)$/i);
    if (inlineQM) {
      current = {
        label: inlineQM[1].replace(/^question/i, 'Câu'),
        stemEn: stripLeadingMarkdownBold(inlineQM[2]),
        stemVi: '',
        options: [],
      };
      questions.push(current);
      inExplanation = false;
      continue;
    }

    // Single-line option fallback: "(A) ... | ..." already handled above; "(A) ..." without pipe
    const singleOptM = raw.match(/^(?:[✓✔]\s*)?(?:\*\*)?\(?([A-D])\)?[.)]?(?:\*\*)?\s+(.+)$/);
    if (singleOptM && current) {
      const opt = parseOptionPair(raw, '');
      if (opt) {
        current.options.push(opt);
        continue;
      }
    }

    // Fallback: pair stemEn with stemVi if stemVi is still empty
    if (current && current.stemEn && !current.stemVi && current.options.length === 0) {
      current.stemVi = stripLeadingMarkdownBold(raw);
    }
  }

  return questions;
}

function parseVocabSectionLines(lines: string[]): BilingualVocabSubSection[] {
  const subs: BilingualVocabSubSection[] = [];
  let current: BilingualVocabSubSection | null = null;

  const ensureSub = (index: 1 | 2 | 3 | 4 = 1): BilingualVocabSubSection => {
    if (!current) {
      current = { index, title: CANONICAL_VOCAB_TITLES[index], items: [] };
      subs.push(current);
    }
    return current;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || isMarkdownDividerRow(trimmed)) continue;

    const sub = detectVocabSubSection(trimmed);
    if (sub) {
      current = { index: sub.index, title: sub.title, items: [] };
      subs.push(current);
      continue;
    }

    // If pasted accidentally as a pipe row in raw text, flatten cleanly into list item (NEVER a table!)
    let itemText = trimmed;
    if (itemText.startsWith('|') && itemText.endsWith('|')) {
      const cols = splitPipeRow(itemText).filter(Boolean);
      if (cols.length >= 2) {
        itemText = `${cols[0]}: ${cols.slice(1).join(' — ')}`;
      } else {
        itemText = cols.join(' ');
      }
    }

    // Strip messy bullet/number prefixes so Word exporter applies crisp canonical numbering/bullets
    itemText = itemText.replace(/^(?:[-•*▸►▪◦]|\d+[.)])\s+/, '').trim();
    if (!itemText) continue;

    // If this line is ONLY a source citation continuation (e.g. "Toeic Voca ETS, YBM.pdf (...)"), attach to previous item
    if (
      current &&
      current.items.length > 0 &&
      /^(?:\(?Nguồn\s*:|\(?Toeic\s+Voca\s+ETS)/i.test(itemText)
    ) {
      current.items[current.items.length - 1] += `\n${itemText}`;
      continue;
    }

    ensureSub().items.push(itemText);
  }

  return subs;
}

/**
 * Detects whether the manuscript is a structured TOEIC Bilingual Reading Study document
 * (ĐOẠN 1..N with Section 1 Bilingual Reading, Section 2 Questions & Explanations, Section 3 Vocab Notes).
 * Returns null for general books/manuscripts so the general Word exporter handles them cleanly.
 */
export function detectAndParseBilingualStudyDoc(raw: string): BilingualStudyDocument | null {
  const cleaned = normalizeBilingualCopyPasteText(raw);
  const lines = cleaned.split('\n');

  let headerLeft: string | undefined;
  let headerRight: string | undefined;

  const passageSlices: {
    banner: { num: number; range?: string; title: string };
    lines: string[];
  }[] = [];

  let activeSlice: {
    banner: { num: number; range?: string; title: string };
    lines: string[];
  } | null = null;

  for (const line of lines) {
    const t = line.trim();
    const banner = isPassageBannerLine(t);
    if (banner) {
      activeSlice = { banner, lines: [] };
      passageSlices.push(activeSlice);
      continue;
    }
    if (!activeSlice) {
      // Inspect preamble for chapter/range metadata
      if (!headerLeft && /TOEIC|CHƯƠNG|CHAPTER|VOCAB/i.test(t) && t.length <= 90) {
        headerLeft = t.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
      } else if (!headerRight && /Questions?\s*\d+\s*[-–—]\s*\d+/i.test(t) && t.length <= 70) {
        headerRight = t.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
      }
      continue;
    }
    activeSlice.lines.push(line);
  }

  if (passageSlices.length === 0) return null;

  const passages: BilingualPassageData[] = [];
  let hasStructuredSection = false;

  for (const slice of passageSlices) {
    let activeSec: 1 | 2 | 3 = 1;
    let sec1Title = DEFAULT_SEC1_TITLE;
    let sec2Title = DEFAULT_SEC2_TITLE;
    let sec3Title = DEFAULT_SEC3_TITLE;
    const sec1Lines: string[] = [];
    const sec2Lines: string[] = [];
    const sec3Lines: string[] = [];

    for (const l of slice.lines) {
      const detected = detectMajorSection(l);
      if (detected) {
        hasStructuredSection = true;
        activeSec = detected;
        const cleanTitle = l.trim().replace(/^#{1,4}\s*/, '').replace(/\*\*/g, '').trim();
        if (detected === 1 && cleanTitle.length > 6) sec1Title = cleanTitle;
        if (detected === 2 && cleanTitle.length > 6) sec2Title = cleanTitle;
        if (detected === 3 && cleanTitle.length > 6) sec3Title = cleanTitle;
        continue;
      }
      if (activeSec === 1) sec1Lines.push(l);
      else if (activeSec === 2) sec2Lines.push(l);
      else sec3Lines.push(l);
    }

    passages.push({
      passageNumber: slice.banner.num,
      questionRange: slice.banner.range,
      title: slice.banner.title,
      section1Title: sec1Title,
      readingSubTexts: parseReadingSubTextLines(sec1Lines),
      section2Title: sec2Title,
      questions: parseQuestionsSectionLines(sec2Lines),
      section3Title: sec3Title,
      vocabSubSections: parseVocabSectionLines(sec3Lines),
    });
  }

  // Require at least one passage with bilingual reading/question/vocab structure
  const hasRichContent =
    hasStructuredSection ||
    passages.some(
      (p) =>
        p.readingSubTexts.some((s) => s.rows.length > 0) ||
        p.questions.length > 0 ||
        p.vocabSubSections.length > 0
    );

  if (!hasRichContent) return null;

  // Compute overall question range (e.g. "1–18")
  const allNums: number[] = [];
  for (const p of passages) {
    if (p.questionRange) {
      const nums = p.questionRange.match(/\d+/g);
      if (nums) nums.forEach((n) => allNums.push(parseInt(n, 10)));
    }
    for (const q of p.questions) {
      const qm = q.label.match(/\d+/);
      if (qm) allNums.push(parseInt(qm[0], 10));
    }
  }
  const overallQuestionRange =
    allNums.length >= 2
      ? `Questions ${Math.min(...allNums)}–${Math.max(...allNums)} (A2–B1)`
      : undefined;

  return {
    headerLeft,
    headerRight: headerRight || overallQuestionRange,
    overallQuestionRange,
    passages,
  };
}

/**
 * Sample A2-B1 Bilingual Reading Study Manuscript demonstrating all 5 passage styles
 * (Ad, Bullet Requirements, Online Chat, Email, Double Passage: Press Release + Review).
 */
export const TOEIC_BILINGUAL_A2B1_SAMPLE = `TOEIC 1012 | CHƯƠNG 1: VOCAB CORE
Questions 1–18 (A2–B1)

ĐOẠN 1 (Questions 1–2): Quảng cáo Medillo Shoes

1. Dịch song ngữ bài đọc (Sát nghĩa & Đúng thứ tự)
| Tiếng Anh | Tiếng Việt |
| Medillo Shoes is holding its biggest annual clearance sale this weekend! | Cửa hàng Giày Medillo đang tổ chức đợt xả hàng lớn nhất trong năm vào cuối tuần này! |
| All running shoes and hiking boots are reduced by up to 40 percent through Sunday. | Tất cả giày chạy bộ và ủng leo núi đều được giảm giá lên tới 40% cho đến hết Chủ nhật. |
| Customers who spend $100 or more will receive a complimentary pair of athletic socks. | Khách hàng chi tiêu từ 100 đô la trở lên sẽ nhận được một đôi tất thể thao miễn phí. |

2. Dịch Câu hỏi – Phương án & Giải thích
Câu 1
| Tiếng Anh | Tiếng Việt |
| What is being advertised? | Điều gì đang được quảng cáo? |
| (A) A new athletic club | (A) Một câu lạc bộ thể thao mới |
| (B) A seasonal footwear sale (Đáp án đúng) | (B) Một đợt giảm giá giày dép theo mùa (Đáp án đúng) |
| (C) A local marathon event | (C) Một sự kiện chạy marathon địa phương |
| (D) A shoe repair service | (D) Một dịch vụ sửa chữa giày |
Giải thích: Ngay câu mở đầu quảng cáo nêu rõ "Medillo Shoes is holding its biggest annual clearance sale this weekend!", tương đương với "a seasonal footwear sale".

Câu 2
| Tiếng Anh | Tiếng Việt |
| How can shoppers receive a free gift? | Người mua sắm có thể nhận quà tặng miễn phí bằng cách nào? |
| (A) By signing up for a newsletter | (A) Bằng cách đăng ký nhận bản tin |
| (B) By visiting before noon | (B) Bằng cách ghé thăm trước buổi trưa |
| (C) By spending at least $100 (Đáp án đúng) | (C) Bằng cách chi tiêu ít nhất 100 đô la (Đáp án đúng) |
| (D) By bringing an old pair of shoes | (D) Bằng cách mang theo một đôi giày cũ |
Giải thích: Câu cuối nêu "Customers who spend $100 or more will receive a complimentary pair of athletic socks." — "complimentary" đồng nghĩa với "free".

3. Ghi chú Từ vựng (RC T10 GIAI ĐOẠN 1 & Toeic Voca ETS, YBM.pdf)
1. Từ vựng cốt lõi (V / N / Adj):
1. clearance (n): đợt xả hàng, thanh lý hàng tồn kho
2. reduce (v): giảm (giá, số lượng)
3. complimentary (adj): miễn phí, tặng kèm
2. Collocations (Cụm từ cố định):
- annual clearance sale = đợt xả hàng thường niên
- up to 40 percent = lên tới 40 phần trăm
3. Từ đồng nghĩa (Synonyms):
- complimentary = free = at no cost = miễn phí
- reduced = discounted = marked down = được giảm giá
4. Diễn đạt tương đương (Paraphrase thực chiến) & Đối chiếu Toeic Voca ETS, YBM.pdf:
- spend $100 or more ↔ spend at least $100 → Ví dụ: Spend at least $50 to qualify for free delivery. Toeic Voca ETS, YBM.pdf (Unit 3, Shopping & Retail)
- running shoes and hiking boots ↔ footwear → Từ bao hàm thường gặp trong Part 7. Toeic Voca ETS, YBM.pdf (Unit 3, Paraphrasing)

ĐOẠN 2 (Questions 3–5): Yêu cầu công việc — Trợ lý Dự án

1. Dịch song ngữ bài đọc (Sát nghĩa & Đúng thứ tự)
| Tiếng Anh | Tiếng Việt |
| • At least two years of experience in office administration. | • Có ít nhất hai năm kinh nghiệm trong lĩnh vực hành chính văn phòng. |
| • Strong proficiency in spreadsheet software and scheduling tools. | • Thành thạo phần mềm bảng tính và các công cụ lập lịch trình. |
| • Ability to coordinate multiple deadlines under pressure. | • Có khả năng điều phối nhiều hạn chót cùng lúc dưới áp lực. |

2. Dịch Câu hỏi – Phương án & Giải thích
Câu 3
| Tiếng Anh | Tiếng Việt |
| What is required for applicants? | Ứng viên cần đáp ứng yêu cầu nào? |
| (A) A degree in graphic design | (A) Bằng cấp về thiết kế đồ họa |
| (B) Prior administrative experience (Đáp án đúng) | (B) Kinh nghiệm hành chính trước đây (Đáp án đúng) |
| (C) Fluency in three languages | (C) Thông thạo ba ngoại ngữ |
| (D) Willingness to relocate overseas | (D) Sẵn sàng chuyển công tác ra nước ngoài |
Giải thích: Gạch đầu dòng thứ nhất ghi rõ "At least two years of experience in office administration."

3. Ghi chú Từ vựng (RC T10 GIAI ĐOẠN 1 & Toeic Voca ETS, YBM.pdf)
1. Từ vựng cốt lõi (V / N / Adj):
1. proficiency (n): sự thành thạo, trình độ chuyên môn cao
2. coordinate (v): điều phối, phối hợp
2. Collocations (Cụm từ cố định):
- office administration = hành chính văn phòng
- under pressure = dưới áp lực
3. Từ đồng nghĩa (Synonyms):
- proficiency = competence = expertise = sự thành thạo
4. Diễn đạt tương đương (Paraphrase thực chiến) & Đối chiếu Toeic Voca ETS, YBM.pdf:
- at least two years of experience ↔ prior experience → Dạng paraphrase kinh điển ở thông báo tuyển dụng. Toeic Voca ETS, YBM.pdf (Unit 1, Recruitment)

ĐOẠN 3 (Questions 6–8): Hội thoại trực tuyến (Online Chat)

1. Dịch song ngữ bài đọc (Sát nghĩa & Đúng thứ tự)
| Tiếng Anh | Tiếng Việt |
| David Park [9:16 A.M.] Hi team, has the printer technician arrived on the third floor yet? | David Park [9:16 A.M.] Chào cả nhóm, kỹ thuật viên máy in đã lên tầng ba chưa? |
| Elena Gomez [9:20 A.M.] Not yet, he called reception to say traffic is heavy on Elm Street. / Cassie Alswith [9:26 A.M.] He just signed in at the front desk and is heading up now. | Elena Gomez [9:20 A.M.] Chưa đâu, anh ấy gọi lễ tân báo đường Elm đang kẹt xe. / Cassie Alswith [9:26 A.M.] Anh ấy vừa ký tên ở quầy lễ tân và đang đi lên ngay bây giờ. |

2. Dịch Câu hỏi – Phương án & Giải thích
Câu 6
| Tiếng Anh | Tiếng Việt |
| Why was the technician delayed? | Tại sao kỹ thuật viên bị trễ? |
| (A) He went to the wrong building | (A) Anh ấy đi nhầm tòa nhà |
| (B) He encountered heavy traffic (Đáp án đúng) | (B) Anh ấy gặp tình trạng giao thông đông đúc (Đáp án đúng) |
| (C) He forgot a replacement part | (C) Anh ấy quên mang linh kiện thay thế |
| (D) He had another urgent appointment | (D) Anh ấy có một cuộc hẹn khẩn cấp khác |
Giải thích: Ở mốc 9:20 A.M., Elena nói "he called reception to say traffic is heavy on Elm Street."

3. Ghi chú Từ vựng (RC T10 GIAI ĐOẠN 1 & Toeic Voca ETS, YBM.pdf)
1. Từ vựng cốt lõi (V / N / Adj):
1. technician (n): kỹ thuật viên
2. reception (n): quầy lễ tân, bộ phận tiếp đón
2. Collocations (Cụm từ cố định):
- sign in at the front desk = ký tên đăng ký tại quầy lễ tân
- head up = đi lên (tầng trên)
3. Từ đồng nghĩa (Synonyms):
- front desk = reception = quầy lễ tân
4. Diễn đạt tương đương (Paraphrase thực chiến) & Đối chiếu Toeic Voca ETS, YBM.pdf:
- traffic is heavy ↔ encountered heavy traffic → Paraphrase nguyên nhân chậm trễ trong chuỗi tin nhắn. Toeic Voca ETS, YBM.pdf (Unit 5, Office Operations)

ĐOẠN 4 (Questions 9–11): Thư điện tử (E-mail)

1. Dịch song ngữ bài đọc (Sát nghĩa & Đúng thứ tự)
| Tiếng Anh | Tiếng Việt |
| To: Lindsey Galloway | Đến: Lindsey Galloway |
| From: Samuel Bains | Từ: Samuel Bains |
| Thank you for submitting the revised budget proposal ahead of schedule. | Cảm ơn bạn đã nộp bản đề xuất ngân sách đã chỉnh sửa sớm hơn dự kiến. |
| Please join the finance committee meeting at 2:00 P.M. tomorrow to walk us through the projections. | Vui lòng tham dự cuộc họp ủy ban tài chính lúc 2 giờ chiều mai để trình bày chi tiết các con số dự báo cho chúng tôi. |

2. Dịch Câu hỏi – Phương án & Giải thích
Câu 9
| Tiếng Anh | Tiếng Việt |
| What is Ms. Galloway asked to do tomorrow? | Cô Galloway được yêu cầu làm gì vào ngày mai? |
| (A) Hire a new accountant | (A) Tuyển một kế toán viên mới |
| (B) Present financial projections at a meeting (Đáp án đúng) | (B) Trình bày các dự báo tài chính tại cuộc họp (Đáp án đúng) |
| (C) Revise the travel reimbursement policy | (C) Sửa đổi chính sách hoàn trả công tác phí |
| (D) Postpone the committee session | (D) Hoãn phiên họp của ủy ban |
Giải thích: Samuel viết "Please join the finance committee meeting at 2:00 P.M. tomorrow to walk us through the projections." — "walk us through" nghĩa là giải thích/trình bày chi tiết.

3. Ghi chú Từ vựng (RC T10 GIAI ĐOẠN 1 & Toeic Voca ETS, YBM.pdf)
1. Từ vựng cốt lõi (V / N / Adj):
1. proposal (n): bản đề xuất
2. projection (n): dự báo, ước tính (doanh thu/chi phí)
2. Collocations (Cụm từ cố định):
- ahead of schedule = sớm hơn lịch trình
- walk someone through something = hướng dẫn/trình bày cặn kẽ cho ai điều gì
3. Từ đồng nghĩa (Synonyms):
- revised = updated = modified = đã chỉnh sửa
4. Diễn đạt tương đương (Paraphrase thực chiến) & Đối chiếu Toeic Voca ETS, YBM.pdf:
- walk us through the projections ↔ present financial projections → Cụm động từ thường xuất hiện trong email nội bộ. Toeic Voca ETS, YBM.pdf (Unit 4, Finance & Meetings)

ĐOẠN 5 (Questions 12–18): Đoạn kép — Thông cáo báo chí & Bài đánh giá

1. Dịch song ngữ bài đọc (Sát nghĩa & Đúng thứ tự)
Văn bản 1: Thông cáo báo chí (Press Release)
| Tiếng Anh | Tiếng Việt |
| Harborview Hotel officially reopened its rooftop dining room on May 4 after a six-month renovation. | Khách sạn Harborview đã chính thức mở cửa lại phòng ăn sân thượng vào ngày 4 tháng 5 sau sáu tháng cải tạo. |
| Executive Chef Hannah Cho introduced a seasonal seafood menu featuring locally sourced ingredients. | Bếp trưởng điều hành Hannah Cho đã giới thiệu thực đơn hải sản theo mùa sử dụng nguyên liệu có nguồn gốc địa phương. |

Văn bản 2: Bài đánh giá (Review)
| Tiếng Anh | Tiếng Việt |
| We visited Harborview's rooftop restaurant last Saturday evening to celebrate our anniversary. | Chúng tôi đã ghé nhà hàng sân thượng của Harborview tối thứ Bảy tuần trước để kỷ niệm ngày cưới. |
| The grilled sea bass was remarkably fresh, though waiting twenty minutes for our table despite a reservation was slightly disappointing. | Món cá vược nướng tươi ngon đáng kinh ngạc, dù phải chờ hai mươi phút mới có bàn bất chấp đã đặt trước khiến tôi hơi thất vọng. |

2. Dịch Câu hỏi – Phương án & Giải thích
Câu 12
| Tiếng Anh | Tiếng Việt |
| What happened at Harborview Hotel in May? | Điều gì đã diễn ra tại Khách sạn Harborview vào tháng 5? |
| (A) A renovated restaurant reopened (Đáp án đúng) | (A) Một nhà hàng đã cải tạo được mở cửa trở lại (Đáp án đúng) |
| (B) A new hotel wing was constructed | (B) Một khu nhà mới của khách sạn được xây dựng |
| (C) The hotel lowered its room rates | (C) Khách sạn đã hạ giá phòng |
| (D) A cooking competition was hosted | (D) Một cuộc thi nấu ăn đã được tổ chức |
Giải thích: Văn bản 1 nêu rõ "Harborview Hotel officially reopened its rooftop dining room on May 4 after a six-month renovation."

Câu 13
| Tiếng Anh | Tiếng Việt |
| What does the reviewer criticize about the restaurant? | Người đánh giá phàn nàn điều gì về nhà hàng? |
| (A) The limited menu selection | (A) Lựa chọn thực đơn hạn chế |
| (B) The high cost of desserts | (B) Giá món tráng miệng cao |
| (C) The delay in being seated (Đáp án đúng) | (C) Sự chậm trễ khi xếp bàn ngồi (Đáp án đúng) |
| (D) The loud background music | (D) Nhạc nền quá ồn ào |
Giải thích: Ở Văn bản 2, người viết nhận xét "waiting twenty minutes for our table despite a reservation was slightly disappointing."

3. Ghi chú Từ vựng (RC T10 GIAI ĐOẠN 1 & Toeic Voca ETS, YBM.pdf)
1. Từ vựng cốt lõi (V / N / Adj):
1. renovation (n): sự cải tạo, tân trang
2. ingredient (n): nguyên liệu, thành phần
3. reservation (n): sự đặt bàn, đặt chỗ trước
2. Collocations (Cụm từ cố định):
- locally sourced ingredients = nguyên liệu có nguồn gốc địa phương
- despite a reservation = bất chấp đã đặt chỗ trước
3. Từ đồng nghĩa (Synonyms):
- renovation = remodeling = refurbishment = cải tạo, nâng cấp
- remarkably = exceptionally = notably = đáng kinh ngạc, nổi bật
4. Diễn đạt tương đương (Paraphrase thực chiến) & Đối chiếu Toeic Voca ETS, YBM.pdf:
- waiting twenty minutes for our table ↔ the delay in being seated → Paraphrase phàn nàn kinh điển trong bài Review Part 7. Toeic Voca ETS, YBM.pdf (Unit 7, Dining & Hospitality)
`;
