export type PublicationType = 'Giáo trình' | 'Sách kỹ năng' | 'Sách học thuật' | 'Tiểu thuyết';

export type PaperSize = 'A4' | 'B5' | 'A5';

export type PrintMode = 'In 2 mặt đóng gáy' | 'Đọc PDF kỹ thuật số';

export type ParagraphStyle = 'spaced' | 'indented';

export type TextAlignment = 'left' | 'center' | 'right' | 'justify';

export type PageBreakMode = 'manual' | 'auto';

export type ExportFormat =
  | 'Word (.docx)'
  | 'HTML+CSS in PDF'
  | 'LaTeX'
  | 'Markdown / Word & InDesign';

export type FontStyleGroup = 'academic' | 'modern' | 'technical' | 'classic';

export type ColorSchemeId = 'navy' | 'teal' | 'moss' | 'custom';

export type PrintPurpose = 'screen-color' | 'cmyk-print' | 'bw-photocopy';

export type InternationalTemplateId =
  | 'default'
  | 'us-academic'
  | 'swiss-grid'
  | 'uk-editorial'
  | 'korea'
  | 'usa'
  | 'china-a'
  | 'china-b'
  | 'canada'
  | 'russia'
  | 'finland'
  | 'denmark'
  | 'belgium'
  | 'brazil'
  | 'uk'
  | 'france'
  | 'germany'
  | 'switzerland'
  | 'singapore'
  | 'sweden'
  | 'italy'
  | 'spain'
  | 'australia'
  | 'netherlands'
  | 'taiwan'
  | 'india'
  | 'thailand'
  | 'th-shortnote'
  | 'th-comic'
  | 'th-kawaii'
  | 'th-cheatsheet'
  | 'th-comic-green'
  | 'th-classroom'
  | 'toeic-1012'
  | 'vn-textbook'
  | 'vn-university'
  | 'vn-exam';

export type FontPairingId =
  | 'academic-be-lora'
  | 'academic-inter-source'
  | 'academic-ibm-noto'
  | 'modern-be-inter'
  | 'modern-jakarta-noto'
  | 'tech-ibm-jetbrains'
  | 'academic-serif-lora'
  | 'academic-serif-noto'
  | 'times-new-roman'
  | 'serif-classic'
  | 'literary-book'
  | 'us-academic-jakarta-ibm'
  | 'swiss-grid-inter'
  | 'uk-editorial-merriweather-be'
  | 'th-shortnote-quicksand-nunito'
  | 'th-cheatsheet-lexend-be'
  | 'korea-be-jakarta'
  | 'usa-montserrat-inter'
  | 'china-a-noto-lora'
  | 'china-b-bevietnam'
  | 'canada-lexend-inter'
  | 'russia-merriweather-noto'
  | 'finland-lexend-ibm'
  | 'denmark-source-jakarta'
  | 'belgium-be-inter'
  | 'brazil-cormorant-jakarta'
  | 'uk-playfair-source'
  | 'france-cormorant-lora'
  | 'germany-montserrat-ibm'
  | 'switzerland-inter-ibm'
  | 'singapore-jakarta-inter'
  | 'sweden-nunito-lora'
  | 'italy-cormorant-ibm'
  | 'spain-playfair-jakarta'
  | 'australia-lexend-jakarta'
  | 'netherlands-ibm-mono'
  | 'taiwan-noto-serif'
  | 'india-merriweather-inter'
  | 'thailand-baloo-nunito'
  | 'th-shortnote-mali-quicksand'
  | 'th-comic-baloo-nunito'
  | 'th-kawaii-quicksand-nunito'
  | 'th-cheatsheet-bevietnam'
  | 'th-comic-green-mali-be'
  | 'th-classroom-itim-nunito'
  | 'toeic-1012-jakarta-ibm'
  | 'vn-textbook-bevietnam'
  | 'vn-university-merriweather-source'
  | 'vn-exam-jakarta-ibm';

export interface FontPairing {
  id: FontPairingId;
  styleGroup: FontStyleGroup;
  label: string;
  headingFont: string;
  headingCss: string;
  bodyFont: string;
  bodyCss: string;
  labelSansFont: string;
  labelSansCss: string;
  monoFont?: string;
  monoCss?: string;
  recommendedFor: PublicationType[];
}

export interface TableLayoutOverride {
  tableWidthPct?: number; // 45..100, default 100
  colWidthsPct?: number[]; // column percentages summing to 100
  rowHeightsMm?: Record<number, number>; // -1 for header row, 0..N for data rows
  colAligns?: Record<number, 'left' | 'center' | 'right'>; // optional per-column alignment
}

export interface BookConfig {
  // Editable header / opening / running header text elements
  seriesTitle: string;
  seriesSubline: string;
  brandName: string;
  bookTitle: string;
  subtitle: string;
  author: string; // Giảng viên / Tác giả
  publishDate: string;
  publisher: string;
  // Layout & Typography parameters
  publicationType: PublicationType;
  paperSize: PaperSize;
  printMode: PrintMode;
  paragraphStyle: ParagraphStyle;
  bodyTextAlign?: TextAlignment;
  headingTextAlign?: 'left' | 'center' | 'right';
  listBulletStyle?: 'dash' | 'disc' | 'none';
  exportFormat: ExportFormat;
  fontPairing: FontPairingId;
  customHeadingFont?: string;
  customBodyFont?: string;
  fontSizePt: number;
  lineHeight: number;
  part6LineHeight?: number;
  part6QuestionLineHeight?: number;
  part7LineHeight?: number;
  part7QuestionLineHeight?: number;
  chapterOpenerPageNumber: boolean;
  startChapterOnRecto: boolean;
  pageBreakMode?: PageBreakMode;
  openingStyle: 'academic-header' | 'separate-cover';
  chapterStyle: 'academic-centered' | 'stacked-left' | 'numbered-outline';
  autoNumberHeadings?: boolean;
  showCoverPage: boolean;
  textColor: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string; // Nhấn phụ: Lỗi sai thường gặp, Cảnh báo, Bẫy đề, Mẹo làm nhanh
  boxBgColor?: string;  // Nền hộp 5-10% tint
  borderColor?: string; // Viền khung
  colorSchemeId?: ColorSchemeId;
  printPurpose?: PrintPurpose;
  ipaFontEnabled?: boolean;
  tabularNums?: boolean;
  chapterTitleColor?: string;
  h2Color?: string;
  h3Color?: string;
  tableLayouts?: Record<string, TableLayoutOverride>;
  // Logo & Watermark
  logoEnabled?: boolean;
  logoDataUrl?: string;
  logoPlacement?: 'cover-and-header' | 'header-right' | 'cover-only';
  logoHeightMm?: number;
  watermarkEnabled?: boolean;
  watermarkMode?: 'image' | 'text';
  watermarkImageUrl?: string;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkRotationDeg?: number;
  watermarkScalePct?: number;
  watermarkPattern?: 'center' | 'tile';
  watermarkOnCover?: boolean;
  // International Layout Templates
  internationalTemplate?: InternationalTemplateId;
  thailandGridPattern?: 'dot-grid' | 'grid' | 'none';
  chinaBQuickAnswerKey?: boolean;
  // Direct Format & STT Customization
  pageNumberStart?: number;
  customPageNumbers?: Record<number, string>;
  formatLabels?: Record<string, string>;
  // ETS Footnote Glossary (WORDS bar)
  footnoteWordsDivider?: boolean;
  footnoteWordsJustify?: boolean;
  // Cover Contact & QR Card
  coverSocialVisible?: boolean;
  coverFacebook?: string;
  coverTiktok?: string;
  coverQrImageUrl?: string;
  coverQrCaption?: string;
  coverQrWidthMm?: number;
  // Uploaded Illustrations (Figure frames & Thai Comic Study character avatars)
  figureImages?: Record<string, { dataUrl: string; heightMm?: number }>;
  comicIllustrations?: {
    teacherAvatar?: string;
    warningAvatar?: string;
    speakerAAvatar?: string;
    speakerBAvatar?: string;
  };
}

export type BlockType =
  | 'summary'
  | 'chapter'
  | 'h2'
  | 'h3'
  | 'paragraph'
  | 'callout'
  | 'formula'
  | 'example'
  | 'figure'
  | 'table'
  | 'mcq'
  | 'list'
  | 'parallel'
  | 'part6-header'
  | 'part6-passage'
  | 'part6-questions'
  | 'part7-header'
  | 'part7-cluster'
  | 'part7-passage'
  | 'part7-questions'
  | 'part7-end'
  | 'footnote-words'
  | 'quote'
  | 'pagebreak';

export interface BaseBlock {
  id: string;
  type: BlockType;
  chapterIndex: number;
  lineStart: number; // 0-indexed inclusive line in raw manuscript
  lineEnd: number;   // 0-indexed inclusive line in raw manuscript
  align?: TextAlignment;
}

export interface SummaryBlock extends BaseBlock {
  type: 'summary';
  title: string;
  lines: string[];
}

export interface ChapterBlock extends BaseBlock {
  type: 'chapter';
  chapterLabel: string;
  customLabel?: string;
  outlineNumber: string;
  title: string;
  rawLine: string;
}

export interface HeadingBlock extends BaseBlock {
  type: 'h2' | 'h3';
  autoNumber: string;
  customNumber?: string;
  cleanTitle: string;
  text: string;
  rawLine: string;
}

export interface ParagraphBlock extends BaseBlock {
  type: 'paragraph';
  text: string;
  isFirstAfterHeading?: boolean;
  dialogueSpeaker?: string;
}

export interface CalloutBlock extends BaseBlock {
  type: 'callout';
  kind: string;
  customKind?: boolean;
  semanticTone?: 'primary' | 'warning';
  title: string;
  lines: string[];
}

export type QuoteStyle = 'classic' | 'script' | 'minimal';

export interface QuoteBlock extends BaseBlock {
  type: 'quote';
  tagLabel: string; // e.g. 'Châm ngôn', 'Ca dao', 'Tục ngữ', 'Trích dẫn'
  attribution?: string; // e.g. 'Ca dao Việt Nam', 'Tục ngữ Việt Nam', author name
  styleVariant: QuoteStyle;
  lines: string[];
}

export interface FormulaBlock extends BaseBlock {
  type: 'formula';
  expression: string;
  caption?: string;
  labelNumber?: string;
}

export interface ExampleBlock extends BaseBlock {
  type: 'example';
  autoNumber: string;
  customLabel?: string;
  title: string;
  lines: string[];
}

export interface FigureBlock extends BaseBlock {
  type: 'figure';
  autoNumber: string;
  customLabel?: string;
  caption: string;
  description: string;
}

export interface TableBlock extends BaseBlock {
  type: 'table';
  autoNumber: string;
  customLabel?: string;
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface McqBlock extends BaseBlock {
  type: 'mcq';
  question: string;
  customLabel?: string;
  questionBody?: string;
  translation?: string;
  options: { label: string; text: string; note?: string }[];
}

export interface ListBlock extends BaseBlock {
  type: 'list';
  ordered: boolean;
  startNumber?: number;
  customMarkers?: string[];
  items: string[];
}

export interface ParallelBlock extends BaseBlock {
  type: 'parallel';
  title?: string;
  pairs: { left: string; right: string }[];
}

export interface Part6HeaderBlock extends BaseBlock {
  type: 'part6-header';
  testLabel?: string;
  directions: string;
}

export interface Part6PassageBlock extends BaseBlock {
  type: 'part6-passage';
  passageMode?: 'part6' | 'part7';
  passageHeading?: string;
  questionRange: string;
  textType: string;
  webBreadcrumb?: string;
  docTitle?: string;
  emailHeaders: { label: string; value: string }[];
  paragraphs: string[];
  rawBodyLines: string[];
  lineHeight?: number;
}

export interface Part6QuestionItem {
  number: string;
  options: { label: string; text: string }[];
}

export interface Part6QuestionsBlock extends BaseBlock {
  type: 'part6-questions';
  items: Part6QuestionItem[];
}

export interface Part7HeaderBlock extends BaseBlock {
  type: 'part7-header';
  testLabel?: string;
  directions: string;
}

export interface Part7ClusterBlock extends BaseBlock {
  type: 'part7-cluster';
  questionRange: string;
  textType: string;
}

export interface Part7TableCell {
  text: string;
  rowSpan?: number;
  colSpan?: number;
  isGroupHeader?: boolean;
  isMergedPlaceholder?: boolean;
}

export interface Part7TableData {
  headers: string[];
  rows: Part7TableCell[][];
  hasHeaderRow: boolean;
}

export interface Part7MessageItem {
  sender: string;
  time?: string;
  text: string;
  speakerIndex: number; // 0 = first speaker (left), 1 = second speaker (right), 2+ = alternating/left-tinted
}

export type Part7BodyNode =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; table: Part7TableData }
  | { kind: 'signature'; name: string }
  | { kind: 'dual-header'; leftLines: string[]; rightLines: string[] }
  | { kind: 'dual-box'; leftLines: string[]; rightLines: string[] }
  | { kind: 'divider' }
  | { kind: 'footnote'; text: string };

export interface Part7PassageBlock extends BaseBlock {
  type: 'part7-passage';
  questionRange?: string; // Present when inline e.g. [Đoạn Part 7: 147-148 | notice], absent on secondary passage
  textType: string; // e.g. 'e-mail', 'text-message chain', 'article', 'Web page', 'coupon', etc.
  twoColumn?: boolean; // true when `| 2cot` or `| 2 cột` is specified
  showLeadIn: boolean; // true if questionRange is provided directly on this passage
  webUrl?: string; // [Web: https://...]
  menuItems?: { label: string; active: boolean }[]; // [Menu: Home | About* | Contact]
  badgeLabel?: string; // [Nhãn: *E-mail*] or [Nhãn: E-Mail Message]
  docTitle?: string; // [Tiêu đề: ...]
  docSubtitle?: string; // [Phụ đề: ...]
  authorByline?: string; // [Tác giả: By ...]
  starRating?: { rating: number; max: number }; // [Sao: 5] or [Sao: 4/5]
  emailHeaders: { label: string; value: string }[]; // To:, From:, Cc:, Bcc:, Date:, Subject:, Re:, Attachment:, Contact:
  messages?: Part7MessageItem[]; // For text-message chain / text message / online chat discussion / chat
  bodyNodes: Part7BodyNode[];
  rawBodyLines: string[];
  lineHeight?: number;
}

export interface Part7QuestionItem {
  number: string;
  stem: string;
  quotedSentence?: string;
  options: { label: string; text: string }[];
}

export interface Part7QuestionsBlock extends BaseBlock {
  type: 'part7-questions';
  items: Part7QuestionItem[];
}

export interface Part7EndBlock extends BaseBlock {
  type: 'part7-end';
  text: string;
}

export interface FootnoteWordEntry {
  term: string;
  pos?: string;
  ipa?: string;
  meaning: string;
  rawToken: string;
}

export interface FootnoteWordGroup {
  questionNumber?: string;
  entries: FootnoteWordEntry[];
}

export type FootnoteWordsLayout = 'inline' | '2col' | '3col';

export interface FootnoteWordsBlock extends BaseBlock {
  type: 'footnote-words';
  label: string;
  layout?: FootnoteWordsLayout;
  groups: FootnoteWordGroup[];
  rawLines: string[];
}

export interface PageBreakBlock extends BaseBlock {
  type: 'pagebreak';
  label?: string;
}

export type ManuscriptBlock =
  | SummaryBlock
  | ChapterBlock
  | HeadingBlock
  | ParagraphBlock
  | CalloutBlock
  | FormulaBlock
  | ExampleBlock
  | FigureBlock
  | TableBlock
  | McqBlock
  | ListBlock
  | ParallelBlock
  | Part6HeaderBlock
  | Part6PassageBlock
  | Part6QuestionsBlock
  | Part7HeaderBlock
  | Part7ClusterBlock
  | Part7PassageBlock
  | Part7QuestionsBlock
  | Part7EndBlock
  | FootnoteWordsBlock
  | QuoteBlock
  | PageBreakBlock;

export interface ParsedManuscript {
  blocks: ManuscriptBlock[];
  chapters: { index: number; label: string; title: string; blockId: string }[];
  counts: {
    summaries: number;
    chapters: number;
    headings: number;
    paragraphs: number;
    callouts: number;
    quotes: number;
    formulas: number;
    examples: number;
    figures: number;
    tables: number;
    mcqs: number;
    lists: number;
    parallels: number;
    part6Sets: number;
    part7Sets: number;
    footnoteWords: number;
    words: number;
  };
}

export interface PageDimensionsMm {
  widthMm: number;
  heightMm: number;
  topMm: number;
  bottomMm: number;
  innerMm: number;
  outerMm: number;
}

export type PageKind = 'cover' | 'blank-verso' | 'chapter-opener' | 'content';

export type RenderedFragment =
  | {
      kind: 'opening-header';
    }
  | {
      kind: 'summary';
      block: SummaryBlock;
    }
  | {
      kind: 'chapter';
      block: ChapterBlock;
    }
  | {
      kind: 'h2' | 'h3';
      block: HeadingBlock;
    }
  | {
      kind: 'paragraph-slice';
      block: ParagraphBlock;
      lines: string[];
      isContinuation: boolean;
      continuesNext: boolean;
      indentFirstLine: boolean;
    }
  | {
      kind: 'callout';
      block: CalloutBlock;
    }
  | {
      kind: 'formula';
      block: FormulaBlock;
    }
  | {
      kind: 'example';
      block: ExampleBlock;
    }
  | {
      kind: 'figure';
      block: FigureBlock;
    }
  | {
      kind: 'table-slice';
      block: TableBlock;
      rows: string[][];
      isContinuation: boolean;
      continuesNext: boolean;
    }
  | {
      kind: 'mcq';
      block: McqBlock;
    }
  | {
      kind: 'list';
      block: ListBlock;
      items?: string[];
      startOffset?: number;
    }
  | {
      kind: 'parallel';
      block: ParallelBlock;
    }
  | {
      kind: 'part6-header';
      block: Part6HeaderBlock;
    }
  | {
      kind: 'part6-passage';
      block: Part6PassageBlock;
    }
  | {
      kind: 'part6-questions';
      block: Part6QuestionsBlock;
    }
  | {
      kind: 'part7-header';
      block: Part7HeaderBlock;
    }
  | {
      kind: 'part7-cluster';
      block: Part7ClusterBlock;
    }
  | {
      kind: 'part7-passage';
      block: Part7PassageBlock;
    }
  | {
      kind: 'part7-questions';
      block: Part7QuestionsBlock;
    }
  | {
      kind: 'part7-end';
      block: Part7EndBlock;
    }
  | {
      kind: 'footnote-words';
      block: FootnoteWordsBlock;
    }
  | {
      kind: 'quote';
      block: QuoteBlock;
    }
  | {
      kind: 'pagebreak-marker';
      block: PageBreakBlock;
    };

export interface PaginatedPage {
  pageNumber: number;
  folioNumber: number | null;
  side: 'recto' | 'verso';
  kind: PageKind;
  chapterIndex: number;
  chapterTitle: string;
  showRunningHeader: boolean;
  showFooterNumber: boolean;
  fragments: RenderedFragment[];
  usedHeightMm: number;
  availableHeightMm: number;
}

export interface PaginationResult {
  pages: PaginatedPage[];
  dimensions: PageDimensionsMm;
  whitespaceRatioPct: number;
  auditStats: {
    widowOrphanProtectedParagraphs: number;
    keepWithNextHeadings: number;
    keepTogetherBlocks: number;
    hardChapterBreaks: number;
    splitTablesWithRepeatedHeaders: number;
    autoNumberedTables: number;
    autoNumberedFigures: number;
    autoNumberedExamples: number;
    suppressedHeaderPages: number;
    blankVersoPages: number;
  };
}
