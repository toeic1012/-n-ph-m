import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopPosition,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { BookConfig, ManuscriptBlock, ParsedManuscript } from '../types/typesetting';
import {
  BilingualPassageData,
  BilingualQuestionItem,
  BilingualReadingSubText,
  BilingualStudyDocument,
  BilingualVocabSubSection,
  detectAndParseBilingualStudyDoc,
} from './bilingualToeicNormalizer';
import { parseInlineRuns } from './inlineFormatting';
import { consolidateFootnoteWordsByPageBreak } from './manuscriptParser';

// Exact A4 dimensions & margins from specification:
// A4 Portrait: 21 cm x 29.7 cm (1 cm = 566.93 twips -> 11906 x 16838 twips)
// Margins: Top 1.8 cm (1021), Bottom 1.8 cm (1021), Left 1.6 cm (907), Right 1.6 cm (907)
// Printable content width: 21 - 3.2 = 17.8 cm = 10092 twips
const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const MARGIN_TB_TWIPS = 1021; // 1.8 cm
const MARGIN_LR_TWIPS = 907; // 1.6 cm
const CONTENT_WIDTH_TWIPS = A4_WIDTH_TWIPS - MARGIN_LR_TWIPS * 2; // 10092 twips
const HALF_COL_TWIPS = Math.floor(CONTENT_WIDTH_TWIPS / 2); // 5046 twips
const HANGING_05CM_TWIPS = 284; // 0.5 cm

const DOC_FONT = 'Be Vietnam Pro';

// 3-tone disciplined modern study book palette (print-safe in B&W + crisp on screen)
const COLOR = {
  NAVY: '1E3A5F',
  TEAL: '0F766E',
  INK: '1E293B',
  MUTED: '64748B',
  WHITE: 'FFFFFF',
  ZEBRA: 'F8FAFC',
  HEADER_BG: 'E8EEF5',
  STEM_BG: 'F1F5F9',
  RULE_H: 'CBD5E1',
  RULE_V: 'E2E8F0',
  CORRECT_BG: 'ECFDF5',
  CORRECT_INK: '065F46',
  EXPLAIN_BG: 'FFFBEB',
  EXPLAIN_BORDER: 'D97706',
  EXPLAIN_LABEL: '92400E',
  BANNER_KICKER: 'CBD5E1',
};

const pt = (val: number) => Math.round(val * 2); // half-points for Word font size
const twipsPt = (val: number) => Math.round(val * 20); // points -> twips for spacing & padding

const NONE_BORDER = { style: BorderStyle.NONE, size: 0, color: 'auto' } as const;
const THIN_H_BORDER = { style: BorderStyle.SINGLE, size: 4, color: COLOR.RULE_H } as const; // 0.5 pt
const FAINT_V_BORDER = { style: BorderStyle.SINGLE, size: 4, color: COLOR.RULE_V } as const; // 0.5 pt

function makeRuns(
  text: string,
  opts: {
    sizePt?: number;
    color?: string;
    bold?: boolean;
    italics?: boolean;
    font?: string;
  } = {}
): TextRun[] {
  const size = pt(opts.sizePt ?? 9.5);
  const color = opts.color ?? COLOR.INK;
  const font = opts.font ?? DOC_FONT;
  const parsed = parseInlineRuns(text, true);

  return parsed.map((run) => {
    if (run.isLineBreak) {
      return new TextRun({ break: 1 });
    }
    if (run.blankNumber) {
      return new TextRun({
        text: ` [___${run.blankNumber}___] `,
        bold: true,
        size,
        color: COLOR.NAVY,
        font,
      });
    }
    if (run.insertMarker) {
      return new TextRun({
        text: ` — [${run.insertMarker}] — `,
        bold: true,
        size,
        color: COLOR.NAVY,
        font,
      });
    }
    if (run.checkbox) {
      return new TextRun({
        text: run.checkbox === 'checked' ? '☑ ' : '☐ ',
        size,
        color,
        font,
      });
    }
    return new TextRun({
      text: run.text,
      bold: Boolean(opts.bold || run.bold),
      italics: Boolean(opts.italics || run.italic),
      size,
      color: run.color ? run.color.replace('#', '') : color,
      font,
    });
  });
}

/**
 * Formats explanation text: bold amber "Giải thích:" label + English quotes in italics.
 */
function makeExplanationRuns(explanationText: string): TextRun[] {
  const runs: TextRun[] = [
    new TextRun({
      text: 'Giải thích: ',
      bold: true,
      size: pt(9),
      color: COLOR.EXPLAIN_LABEL,
      font: DOC_FONT,
    }),
  ];

  // Keep quoted English segments ("..." or “...”) in italics for easy passage cross-referencing
  const quoteRegex = /(["“][^"”]+["”])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = quoteRegex.exec(explanationText)) !== null) {
    if (m.index > last) {
      runs.push(
        ...makeRuns(explanationText.slice(last, m.index), {
          sizePt: 9,
          color: COLOR.INK,
        })
      );
    }
    runs.push(
      new TextRun({
        text: m[1],
        italics: true,
        size: pt(9),
        color: COLOR.NAVY,
        font: DOC_FONT,
      })
    );
    last = m.index + m[0].length;
  }
  if (last < explanationText.length) {
    runs.push(
      ...makeRuns(explanationText.slice(last), {
        sizePt: 9,
        color: COLOR.INK,
      })
    );
  }
  return runs;
}

/**
 * Formats Vocab subsection 1 item: bold English term + italic POS (v)/(n)/(adj) + regular Vietnamese meaning
 */
function makeVocabCoreRuns(num: number, rawItem: string): TextRun[] {
  const runs: TextRun[] = [
    new TextRun({
      text: `${num}. `,
      bold: true,
      size: pt(9.5),
      color: COLOR.NAVY,
      font: DOC_FONT,
    }),
  ];

  const colonIdx = rawItem.indexOf(':');
  if (colonIdx > 0 && colonIdx < 80) {
    const left = rawItem.slice(0, colonIdx).trim();
    const right = rawItem.slice(colonIdx + 1).trim();
    const posM = left.match(
      /^(.*?)\s*(\((?:n|v|adj|adv|phr|prep|conj|idm|v\.|n\.|adj\.|adv\.|phr\.|n\/v|v\/n|n,\s*v|v,\s*n|n\/adj|adj\/n)[^)]*\))$/i
    );
    if (posM) {
      runs.push(
        new TextRun({
          text: `${posM[1].replace(/\*\*/g, '').trim()} `,
          bold: true,
          size: pt(9.5),
          color: COLOR.INK,
          font: DOC_FONT,
        }),
        new TextRun({
          text: `${posM[2]}`,
          italics: true,
          size: pt(9.5),
          color: COLOR.MUTED,
          font: DOC_FONT,
        }),
        new TextRun({
          text: `: `,
          size: pt(9.5),
          color: COLOR.INK,
          font: DOC_FONT,
        })
      );
    } else {
      runs.push(
        new TextRun({
          text: `${left.replace(/\*\*/g, '')}: `,
          bold: true,
          size: pt(9.5),
          color: COLOR.INK,
          font: DOC_FONT,
        })
      );
    }
    runs.push(...makeRuns(right, { sizePt: 9.5, color: COLOR.INK }));
    return runs;
  }

  runs.push(...makeRuns(rawItem, { sizePt: 9.5, color: COLOR.INK }));
  return runs;
}

/**
 * Formats Vocab subsections 2 (Collocations) & 3 (Synonyms):
 * Teal "•", bold English phrases separated by "=", regular Vietnamese meaning.
 */
function makeVocabCollocationOrSynonymRuns(rawItem: string): TextRun[] {
  const runs: TextRun[] = [
    new TextRun({
      text: '• ',
      bold: true,
      size: pt(9.5),
      color: COLOR.TEAL,
      font: DOC_FONT,
    }),
  ];

  const eqParts = rawItem.split(/\s*=\s*/);
  if (eqParts.length >= 2) {
    const hasViAtEnd = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(
      eqParts[eqParts.length - 1]
    );
    eqParts.forEach((part, idx) => {
      if (idx > 0) {
        runs.push(
          new TextRun({
            text: ' = ',
            bold: false,
            size: pt(9.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          })
        );
      }
      const isMeaning = hasViAtEnd && idx === eqParts.length - 1;
      const cleanPart = part.replace(/\*\*/g, '').trim();
      runs.push(
        ...makeRuns(cleanPart, {
          sizePt: 9.5,
          color: COLOR.INK,
          bold: !isMeaning,
        })
      );
    });
    return runs;
  }

  const colonIdx = rawItem.indexOf(':');
  if (colonIdx > 0 && colonIdx < 80) {
    runs.push(
      new TextRun({
        text: `${rawItem.slice(0, colonIdx).replace(/\*\*/g, '').trim()}: `,
        bold: true,
        size: pt(9.5),
        color: COLOR.INK,
        font: DOC_FONT,
      }),
      ...makeRuns(rawItem.slice(colonIdx + 1).trim(), { sizePt: 9.5, color: COLOR.INK })
    );
    return runs;
  }

  runs.push(...makeRuns(rawItem, { sizePt: 9.5, color: COLOR.INK }));
  return runs;
}

/**
 * Formats Vocab subsection 4 (Paraphrase & Toeic Voca ETS, YBM.pdf citations):
 * Teal "▸", bold English paraphrase phrases around "↔", clean "→", and italic gray 8.5pt citation.
 */
function makeVocabParaphraseParagraphs(rawItem: string): Paragraph[] {
  // Split out trailing "Toeic Voca ETS, YBM.pdf (...)" citation onto a clean indented italic 8.5pt sub-line
  const citeRegex = /\s*((?:\(?Nguồn\s*:\s*)?Toeic\s+Voca\s+ETS[^\n]*)$/i;
  let mainText = rawItem.replace(/\n/g, ' ').trim();
  let citation: string | undefined;

  const citeM = mainText.match(citeRegex);
  if (citeM) {
    citation = citeM[1].trim();
    mainText = mainText.slice(0, citeM.index).trim().replace(/[.,;:\s]+$/, '');
  }

  const runs: TextRun[] = [
    new TextRun({
      text: '▸ ',
      bold: true,
      size: pt(9.5),
      color: COLOR.TEAL,
      font: DOC_FONT,
    }),
  ];

  // Bold English paraphrase pair before "→" (if present)
  const arrowSplit = mainText.split(/\s*→\s*/);
  const headPart = arrowSplit[0];
  const restPart = arrowSplit.slice(1).join(' → ');

  if (headPart.includes('↔')) {
    const sides = headPart.split(/\s*↔\s*/);
    sides.forEach((s, idx) => {
      if (idx > 0) {
        runs.push(
          new TextRun({
            text: ' ↔ ',
            bold: true,
            size: pt(9.5),
            color: COLOR.TEAL,
            font: DOC_FONT,
          })
        );
      }
      runs.push(
        new TextRun({
          text: s.replace(/\*\*/g, '').trim(),
          bold: true,
          size: pt(9.5),
          color: COLOR.INK,
          font: DOC_FONT,
        })
      );
    });
  } else {
    runs.push(...makeRuns(headPart, { sizePt: 9.5, color: COLOR.INK }));
  }

  if (restPart) {
    runs.push(
      new TextRun({
        text: ' → ',
        bold: true,
        size: pt(9.5),
        color: COLOR.TEAL,
        font: DOC_FONT,
      }),
      ...makeRuns(restPart, { sizePt: 9.5, color: COLOR.INK })
    );
  }

  const paragraphs: Paragraph[] = [
    new Paragraph({
      children: runs,
      spacing: { after: citation ? twipsPt(1) : twipsPt(2.5), line: 300 }, // 1.25x
      indent: { left: HANGING_05CM_TWIPS, hanging: HANGING_05CM_TWIPS },
      keepNext: Boolean(citation),
    }),
  ];

  if (citation) {
    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: citation,
            italics: true,
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
        ],
        spacing: { after: twipsPt(2.5), line: 276 },
        indent: { left: HANGING_05CM_TWIPS + 120 },
      })
    );
  }

  return paragraphs;
}

function buildPageHeader(leftText: string, rightText: string): Header {
  return new Header({
    children: [
      new Paragraph({
        tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR.RULE_V, space: 4 },
        },
        spacing: { after: twipsPt(4) },
        children: [
          new TextRun({
            text: leftText,
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
          new TextRun({
            text: `\t${rightText}`,
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
        ],
      }),
    ],
  });
}

function buildPageFooter(): Footer {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: twipsPt(4) },
        children: [
          new TextRun({
            text: 'Trang ',
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
          new TextRun({
            children: [PageNumber.CURRENT],
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
          new TextRun({
            text: ' / ',
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
          new TextRun({
            children: [PageNumber.TOTAL_PAGES],
            size: pt(8.5),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
        ],
      }),
    ],
  });
}

function buildPassageBanner(passage: BilingualPassageData, addPageBreakBefore: boolean): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  if (addPageBreakBefore) {
    out.push(
      new Paragraph({
        children: [new PageBreak()],
        spacing: { before: 0, after: 0 },
      })
    );
  }

  const kicker = passage.questionRange
    ? `PASSAGE ${passage.passageNumber} • QUESTIONS ${passage.questionRange}`
    : `PASSAGE ${passage.passageNumber}`;

  const bannerTable = new Table({
    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
    columnWidths: [CONTENT_WIDTH_TWIPS],
    layout: TableLayoutType.FIXED,
    borders: {
      top: NONE_BORDER,
      bottom: NONE_BORDER,
      left: NONE_BORDER,
      right: NONE_BORDER,
      insideHorizontal: NONE_BORDER,
      insideVertical: NONE_BORDER,
    },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.NAVY },
            margins: {
              top: twipsPt(7),
              bottom: twipsPt(7),
              left: twipsPt(12),
              right: twipsPt(12),
            },
            children: [
              new Paragraph({
                keepNext: true,
                spacing: { before: 0, after: twipsPt(1.5) },
                children: [
                  new TextRun({
                    text: kicker,
                    size: pt(8.5),
                    color: COLOR.BANNER_KICKER,
                    bold: true,
                    font: DOC_FONT,
                  }),
                ],
              }),
              new Paragraph({
                keepNext: true,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: passage.title,
                    size: pt(13.5),
                    color: COLOR.WHITE,
                    bold: true,
                    font: DOC_FONT,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  out.push(bannerTable);
  return out;
}

function buildSectionHeading(title: string): Paragraph {
  return new Paragraph({
    keepNext: true,
    spacing: { before: twipsPt(10), after: twipsPt(4) },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: COLOR.RULE_H, space: 3 }, // 1 pt
    },
    children: [
      new TextRun({
        text: title,
        bold: true,
        size: pt(11),
        color: COLOR.NAVY,
        font: DOC_FONT,
      }),
    ],
  });
}

function buildReadingSubTextBlocks(sub: BilingualReadingSubText, isFirstSub: boolean): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  if (sub.subLabel) {
    out.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: isFirstSub ? twipsPt(4) : twipsPt(10), after: twipsPt(3) },
        children: [
          new TextRun({
            text: sub.subLabel,
            bold: true,
            size: pt(10),
            color: COLOR.TEAL,
            font: DOC_FONT,
          }),
        ],
      })
    );
  }

  const rows: TableRow[] = [];

  // Optional merged 2-column email header row (#F1F5F9, 9pt)
  if (sub.emailHeaders.length > 0) {
    rows.push(
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            columnSpan: 2,
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.STEM_BG },
            margins: {
              top: twipsPt(5),
              bottom: twipsPt(5),
              left: twipsPt(8),
              right: twipsPt(8),
            },
            children: sub.emailHeaders.map((hdr, hIdx) => {
              const colonIdx = hdr.indexOf(':');
              const children =
                colonIdx > 0
                  ? [
                      new TextRun({
                        text: hdr.slice(0, colonIdx + 1),
                        bold: true,
                        size: pt(9),
                        color: COLOR.NAVY,
                        font: DOC_FONT,
                      }),
                      new TextRun({
                        text: hdr.slice(colonIdx + 1),
                        size: pt(9),
                        color: COLOR.INK,
                        font: DOC_FONT,
                      }),
                    ]
                  : [new TextRun({ text: hdr, size: pt(9), color: COLOR.INK, font: DOC_FONT })];
              return new Paragraph({
                spacing: { after: hIdx < sub.emailHeaders.length - 1 ? twipsPt(1.5) : 0, line: 276 },
                children,
              });
            }),
          }),
        ],
      })
    );
  }

  // Table header row (repeat across pages)
  rows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: ['Tiếng Anh', 'Tiếng Việt'].map(
        (colLabel) =>
          new TableCell({
            width: { size: HALF_COL_TWIPS, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.HEADER_BG },
            margins: {
              top: twipsPt(5),
              bottom: twipsPt(5),
              left: twipsPt(8),
              right: twipsPt(8),
            },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: colLabel,
                    bold: true,
                    size: pt(9.5),
                    color: COLOR.NAVY,
                    font: DOC_FONT,
                  }),
                ],
              }),
            ],
          })
      ),
    })
  );

  // Bilingual content rows with subtle Zebra shading
  sub.rows.forEach((row, rIdx) => {
    const fill = rIdx % 2 === 1 ? COLOR.ZEBRA : COLOR.WHITE;
    const buildCellParagraph = (
      bodyText: string,
      speaker?: string,
      timestamp?: string,
      isBullet?: boolean
    ) => {
      const runs: TextRun[] = [];
      if (isBullet) {
        runs.push(
          new TextRun({
            text: '• ',
            bold: true,
            size: pt(9.5),
            color: COLOR.TEAL,
            font: DOC_FONT,
          })
        );
      }
      if (speaker) {
        runs.push(
          new TextRun({
            text: speaker,
            bold: true,
            size: pt(9.5),
            color: COLOR.NAVY,
            font: DOC_FONT,
          })
        );
        if (timestamp) {
          runs.push(
            new TextRun({
              text: ` ${timestamp} `,
              size: pt(8.5),
              color: COLOR.MUTED,
              font: DOC_FONT,
            })
          );
        } else {
          runs.push(new TextRun({ text: ' ', size: pt(9.5), font: DOC_FONT }));
        }
      }
      runs.push(...makeRuns(bodyText, { sizePt: 9.5, color: COLOR.INK }));
      return new Paragraph({
        spacing: { before: 0, after: twipsPt(2), line: 300 }, // 1.25x
        indent: isBullet ? { left: 220, hanging: 180 } : undefined,
        children: runs,
      });
    };

    rows.push(
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: HALF_COL_TWIPS, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
            verticalAlign: VerticalAlign.TOP,
            margins: {
              top: twipsPt(5),
              bottom: twipsPt(5),
              left: twipsPt(8),
              right: twipsPt(8),
            },
            children: [buildCellParagraph(row.en, row.chatSpeaker, row.chatTimestamp, row.isBullet)],
          }),
          new TableCell({
            width: { size: HALF_COL_TWIPS, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
            verticalAlign: VerticalAlign.TOP,
            margins: {
              top: twipsPt(5),
              bottom: twipsPt(5),
              left: twipsPt(8),
              right: twipsPt(8),
            },
            children: [
              buildCellParagraph(row.vi, row.viChatSpeaker, row.viChatTimestamp, row.isBullet),
            ],
          }),
        ],
      })
    );
  });

  out.push(
    new Table({
      width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
      columnWidths: [HALF_COL_TWIPS, HALF_COL_TWIPS],
      layout: TableLayoutType.FIXED,
      borders: {
        top: THIN_H_BORDER,
        bottom: THIN_H_BORDER,
        left: NONE_BORDER,
        right: NONE_BORDER,
        insideHorizontal: THIN_H_BORDER,
        insideVertical: FAINT_V_BORDER,
      },
      rows,
    })
  );

  return out;
}

function buildQuestionCluster(q: BilingualQuestionItem, qIdx: number): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];

  // Question label with Teal left accent bar + keepNext
  out.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: qIdx === 0 ? twipsPt(4) : twipsPt(10), after: twipsPt(3) },
      border: {
        left: { style: BorderStyle.SINGLE, size: 18, color: COLOR.TEAL, space: 6 },
      },
      children: [
        new TextRun({
          text: q.label,
          bold: true,
          size: pt(10),
          color: COLOR.NAVY,
          font: DOC_FONT,
        }),
      ],
    })
  );

  const qRows: TableRow[] = [];

  // Subtle 8.5pt column header only on the first question of each passage so subsequent clusters stay crisp
  if (qIdx === 0) {
    qRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: ['Tiếng Anh', 'Tiếng Việt'].map(
          (lbl) =>
            new TableCell({
              width: { size: HALF_COL_TWIPS, type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.HEADER_BG },
              margins: {
                top: twipsPt(3),
                bottom: twipsPt(3),
                left: twipsPt(8),
                right: twipsPt(8),
              },
              children: [
                new Paragraph({
                  keepNext: true,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: lbl,
                      bold: true,
                      size: pt(8.5),
                      color: COLOR.NAVY,
                      font: DOC_FONT,
                    }),
                  ],
                }),
              ],
            })
        ),
      })
    );
  }

  // Question stem row (#F1F5F9, bold 9.5pt)
  if (q.stemEn || q.stemVi) {
    qRows.push(
      new TableRow({
        cantSplit: true,
        children: [q.stemEn, q.stemVi].map(
          (stemText) =>
            new TableCell({
              width: { size: HALF_COL_TWIPS, type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.STEM_BG },
              margins: {
                top: twipsPt(4.5),
                bottom: twipsPt(4.5),
                left: twipsPt(8),
                right: twipsPt(8),
              },
              children: [
                new Paragraph({
                  keepNext: true,
                  keepLines: true,
                  spacing: { before: 0, after: 0, line: 288 },
                  children: makeRuns(stemText, { sizePt: 9.5, bold: true, color: COLOR.INK }),
                }),
              ],
            })
        ),
      })
    );
  }

  // 4 Option rows (A, B, C, D)
  q.options.forEach((opt, optIdx) => {
    const isLastOption = optIdx === q.options.length - 1;
    const keepWithNext = !isLastOption || Boolean(q.explanation);
    const fill = opt.isCorrect
      ? COLOR.CORRECT_BG
      : optIdx % 2 === 1
      ? COLOR.ZEBRA
      : COLOR.WHITE;
    const textColor = opt.isCorrect ? COLOR.CORRECT_INK : COLOR.INK;

    const buildOptRuns = (optText: string) => {
      const runs: TextRun[] = [];
      if (opt.isCorrect) {
        runs.push(
          new TextRun({
            text: '✓ ',
            bold: true,
            size: pt(9.5),
            color: COLOR.CORRECT_INK,
            font: DOC_FONT,
          })
        );
      }
      runs.push(
        new TextRun({
          text: `(${opt.letter}) `,
          bold: true,
          size: pt(9.5),
          color: opt.isCorrect ? COLOR.CORRECT_INK : COLOR.NAVY,
          font: DOC_FONT,
        })
      );
      runs.push(
        ...makeRuns(optText, {
          sizePt: 9.5,
          color: textColor,
          bold: opt.isCorrect,
        })
      );
      return runs;
    };

    qRows.push(
      new TableRow({
        cantSplit: true,
        children: [opt.en, opt.vi].map(
          (cellText) =>
            new TableCell({
              width: { size: HALF_COL_TWIPS, type: WidthType.DXA },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill },
              verticalAlign: VerticalAlign.TOP,
              margins: {
                top: twipsPt(4),
                bottom: twipsPt(4),
                left: twipsPt(8),
                right: twipsPt(8),
              },
              children: [
                new Paragraph({
                  keepNext: keepWithNext,
                  keepLines: true,
                  spacing: { before: 0, after: 0, line: 288 }, // 1.2x
                  children: buildOptRuns(cellText),
                }),
              ],
            })
        ),
      })
    );
  });

  if (qRows.length > 0) {
    out.push(
      new Table({
        width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
        columnWidths: [HALF_COL_TWIPS, HALF_COL_TWIPS],
        layout: TableLayoutType.FIXED,
        borders: {
          top: THIN_H_BORDER,
          bottom: THIN_H_BORDER,
          left: NONE_BORDER,
          right: NONE_BORDER,
          insideHorizontal: THIN_H_BORDER,
          insideVertical: FAINT_V_BORDER,
        },
        rows: qRows,
      })
    );
  }

  // Explanation callout box immediately below table (2pt gap, #FFFBEB fill, 3pt #D97706 left border only)
  if (q.explanation) {
    out.push(
      new Paragraph({
        spacing: { before: twipsPt(2), after: 0 },
        keepNext: true,
        children: [],
      })
    );
    out.push(
      new Table({
        width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
        columnWidths: [CONTENT_WIDTH_TWIPS],
        layout: TableLayoutType.FIXED,
        borders: {
          top: NONE_BORDER,
          bottom: NONE_BORDER,
          right: NONE_BORDER,
          left: { style: BorderStyle.SINGLE, size: 24, color: COLOR.EXPLAIN_BORDER }, // 3 pt
          insideHorizontal: NONE_BORDER,
          insideVertical: NONE_BORDER,
        },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.EXPLAIN_BG },
                margins: {
                  top: twipsPt(6),
                  bottom: twipsPt(6),
                  left: twipsPt(10),
                  right: twipsPt(10),
                },
                children: [
                  new Paragraph({
                    keepLines: true,
                    spacing: { before: 0, after: 0, line: 300 }, // 1.25x
                    children: makeExplanationRuns(q.explanation),
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  return out;
}

function buildVocabSubSectionBlocks(sub: BilingualVocabSubSection): Paragraph[] {
  const out: Paragraph[] = [
    new Paragraph({
      keepNext: true,
      spacing: { before: twipsPt(7), after: twipsPt(2.5) },
      children: [
        new TextRun({
          text: sub.title,
          bold: true,
          size: pt(10),
          color: COLOR.TEAL,
          font: DOC_FONT,
        }),
      ],
    }),
  ];

  sub.items.forEach((item, idx) => {
    if (sub.index === 1) {
      out.push(
        new Paragraph({
          spacing: { before: 0, after: twipsPt(2), line: 300 }, // 1.25x
          indent: { left: HANGING_05CM_TWIPS, hanging: HANGING_05CM_TWIPS },
          children: makeVocabCoreRuns(idx + 1, item),
        })
      );
    } else if (sub.index === 2 || sub.index === 3) {
      out.push(
        new Paragraph({
          spacing: { before: 0, after: twipsPt(2), line: 300 },
          indent: { left: HANGING_05CM_TWIPS, hanging: HANGING_05CM_TWIPS },
          children: makeVocabCollocationOrSynonymRuns(item),
        })
      );
    } else {
      out.push(...makeVocabParaphraseParagraphs(item));
    }
  });

  return out;
}

function buildBilingualDocChildren(studyDoc: BilingualStudyDocument): (Paragraph | Table)[] {
  const children: (Paragraph | Table)[] = [];

  studyDoc.passages.forEach((passage, pIdx) => {
    // Page break before Passage 2, 3, 4, 5...
    children.push(...buildPassageBanner(passage, pIdx > 0));

    // Section 1: Bilingual Reading Table(s)
    if (passage.readingSubTexts.length > 0) {
      children.push(buildSectionHeading(passage.section1Title));
      passage.readingSubTexts.forEach((sub, sIdx) => {
        children.push(...buildReadingSubTextBlocks(sub, sIdx === 0));
      });
    }

    // Section 2: Questions, Options & Explanations
    if (passage.questions.length > 0) {
      children.push(buildSectionHeading(passage.section2Title));
      passage.questions.forEach((q, qIdx) => {
        children.push(...buildQuestionCluster(q, qIdx));
      });
    }

    // Section 3: Vocabulary Notes (100% Lists — NEVER Tables)
    if (passage.vocabSubSections.length > 0) {
      children.push(buildSectionHeading(passage.section3Title));
      passage.vocabSubSections.forEach((sub) => {
        children.push(...buildVocabSubSectionBlocks(sub));
      });
    }
  });

  return children;
}

/**
 * General fallback builder so ANY manuscript in the studio (Textbooks, Part 6, Part 7, Callouts, Quotes, Tables)
 * also exports to a crisp, modern, A4 Word (.docx) document using the same typography & anti-break rules.
 */
function buildGeneralManuscriptDocChildren(
  parsed: ParsedManuscript,
  config: BookConfig
): (Paragraph | Table)[] {
  const children: (Paragraph | Table)[] = [];
  const blocks: ManuscriptBlock[] = consolidateFootnoteWordsByPageBreak(parsed.blocks);

  if (config.showCoverPage) {
    children.push(
      new Paragraph({
        spacing: { before: twipsPt(90), after: twipsPt(8) },
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: (config.brandName || config.seriesTitle || 'TOEIC 1012').toUpperCase(),
            bold: true,
            size: pt(11),
            color: COLOR.TEAL,
            font: DOC_FONT,
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: twipsPt(8), after: twipsPt(10) },
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: config.bookTitle || 'Tài liệu học tập',
            bold: true,
            size: pt(24),
            color: COLOR.NAVY,
            font: DOC_FONT,
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 0, after: twipsPt(24) },
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: config.subtitle || '',
            size: pt(12),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: twipsPt(40), after: 0 },
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: [config.author, config.publisher, config.publishDate].filter(Boolean).join(' • '),
            size: pt(10),
            color: COLOR.MUTED,
            font: DOC_FONT,
          }),
        ],
      }),
      new Paragraph({ children: [new PageBreak()] })
    );
  }

  let sawChapter = false;

  for (const block of blocks) {
    switch (block.type) {
      case 'pagebreak':
        children.push(new Paragraph({ children: [new PageBreak()] }));
        break;

      case 'chapter': {
        if (sawChapter) {
          children.push(new Paragraph({ children: [new PageBreak()] }));
        }
        sawChapter = true;
        children.push(
          new Table({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            columnWidths: [CONTENT_WIDTH_TWIPS],
            layout: TableLayoutType.FIXED,
            borders: {
              top: NONE_BORDER,
              bottom: NONE_BORDER,
              left: NONE_BORDER,
              right: NONE_BORDER,
              insideHorizontal: NONE_BORDER,
              insideVertical: NONE_BORDER,
            },
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.NAVY },
                    margins: {
                      top: twipsPt(7),
                      bottom: twipsPt(7),
                      left: twipsPt(12),
                      right: twipsPt(12),
                    },
                    children: [
                      ...(block.chapterLabel
                        ? [
                            new Paragraph({
                              keepNext: true,
                              spacing: { after: twipsPt(1.5) },
                              children: [
                                new TextRun({
                                  text: block.chapterLabel.toUpperCase(),
                                  size: pt(8.5),
                                  color: COLOR.BANNER_KICKER,
                                  bold: true,
                                  font: DOC_FONT,
                                }),
                              ],
                            }),
                          ]
                        : []),
                      new Paragraph({
                        keepNext: true,
                        spacing: { after: 0 },
                        children: [
                          new TextRun({
                            text: block.title,
                            size: pt(13.5),
                            color: COLOR.WHITE,
                            bold: true,
                            font: DOC_FONT,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
        break;
      }

      case 'h2':
        children.push(buildSectionHeading(block.text));
        break;

      case 'h3':
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: twipsPt(8), after: twipsPt(3) },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                size: pt(10),
                color: COLOR.TEAL,
                font: DOC_FONT,
              }),
            ],
          })
        );
        break;

      case 'paragraph':
        children.push(
          new Paragraph({
            spacing: { after: twipsPt(4), line: 300 },
            children: makeRuns(block.text, { sizePt: 9.5, color: COLOR.INK }),
          })
        );
        break;

      case 'list':
        block.items.forEach((it, idx) => {
          children.push(
            new Paragraph({
              spacing: { after: twipsPt(2.5), line: 300 },
              indent: { left: HANGING_05CM_TWIPS, hanging: HANGING_05CM_TWIPS },
              children: [
                new TextRun({
                  text: block.ordered ? `${idx + 1}. ` : '• ',
                  bold: true,
                  size: pt(9.5),
                  color: block.ordered ? COLOR.NAVY : COLOR.TEAL,
                  font: DOC_FONT,
                }),
                ...makeRuns(it, { sizePt: 9.5, color: COLOR.INK }),
              ],
            })
          );
        });
        break;

      case 'callout':
      case 'summary':
      case 'example': {
        const isWarning = block.type === 'callout' && block.semanticTone === 'warning';
        const title =
          block.type === 'callout'
            ? [block.kind, block.title].filter(Boolean).join(': ')
            : block.type === 'example'
            ? `${block.customLabel ?? `Ví dụ ${block.autoNumber}`}${block.title ? `: ${block.title}` : ''}`
            : block.title;
        children.push(
          new Table({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            columnWidths: [CONTENT_WIDTH_TWIPS],
            layout: TableLayoutType.FIXED,
            borders: {
              top: NONE_BORDER,
              bottom: NONE_BORDER,
              right: NONE_BORDER,
              left: {
                style: BorderStyle.SINGLE,
                size: 24,
                color: isWarning ? COLOR.EXPLAIN_BORDER : COLOR.NAVY,
              },
              insideHorizontal: NONE_BORDER,
              insideVertical: NONE_BORDER,
            },
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
                    shading: {
                      type: ShadingType.CLEAR,
                      color: 'auto',
                      fill: isWarning ? COLOR.EXPLAIN_BG : COLOR.ZEBRA,
                    },
                    margins: {
                      top: twipsPt(6),
                      bottom: twipsPt(6),
                      left: twipsPt(10),
                      right: twipsPt(10),
                    },
                    children: [
                      ...(title
                        ? [
                            new Paragraph({
                              keepNext: true,
                              spacing: { after: twipsPt(2.5) },
                              children: [
                                new TextRun({
                                  text: title,
                                  bold: true,
                                  size: pt(9.5),
                                  color: isWarning ? COLOR.EXPLAIN_LABEL : COLOR.NAVY,
                                  font: DOC_FONT,
                                }),
                              ],
                            }),
                          ]
                        : []),
                      ...block.lines.map(
                        (ln, lIdx) =>
                          new Paragraph({
                            spacing: { after: lIdx < block.lines.length - 1 ? twipsPt(2) : 0, line: 300 },
                            children: makeRuns(ln, { sizePt: 9.5, color: COLOR.INK }),
                          })
                      ),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
        break;
      }

      case 'quote': {
        children.push(
          new Table({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            columnWidths: [CONTENT_WIDTH_TWIPS],
            layout: TableLayoutType.FIXED,
            borders: {
              top: { style: BorderStyle.SINGLE, size: 10, color: COLOR.NAVY },
              bottom: { style: BorderStyle.SINGLE, size: 10, color: COLOR.NAVY },
              left: NONE_BORDER,
              right: NONE_BORDER,
              insideHorizontal: NONE_BORDER,
              insideVertical: NONE_BORDER,
            },
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.ZEBRA },
                    margins: {
                      top: twipsPt(8),
                      bottom: twipsPt(8),
                      left: twipsPt(14),
                      right: twipsPt(14),
                    },
                    children: [
                      ...block.lines.map(
                        (ln) =>
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            spacing: { after: twipsPt(2), line: 310 },
                            children: makeRuns(ln, {
                              sizePt: 10.5,
                              italics: true,
                              color: COLOR.NAVY,
                            }),
                          })
                      ),
                      ...(block.attribution
                        ? [
                            new Paragraph({
                              alignment: AlignmentType.RIGHT,
                              spacing: { before: twipsPt(3), after: 0 },
                              children: [
                                new TextRun({
                                  text: `— ${block.attribution}`,
                                  italics: true,
                                  size: pt(8.5),
                                  color: COLOR.MUTED,
                                  font: DOC_FONT,
                                }),
                              ],
                            }),
                          ]
                        : []),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
        break;
      }

      case 'table': {
        const colCount = Math.max(1, block.headers.length, block.rows[0]?.length || 1);
        const colW = Math.floor(CONTENT_WIDTH_TWIPS / colCount);
        const colWidths = Array(colCount).fill(colW);
        if (block.caption) {
          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: twipsPt(6), after: twipsPt(3) },
              children: [
                new TextRun({
                  text: `${block.customLabel ?? `Bảng ${block.autoNumber}`}: ${block.caption}`,
                  bold: true,
                  size: pt(9.5),
                  color: COLOR.NAVY,
                  font: DOC_FONT,
                }),
              ],
            })
          );
        }
        const tRows: TableRow[] = [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: block.headers.map(
              (h) =>
                new TableCell({
                  width: { size: colW, type: WidthType.DXA },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: COLOR.HEADER_BG },
                  margins: { top: twipsPt(5), bottom: twipsPt(5), left: twipsPt(7), right: twipsPt(7) },
                  children: [
                    new Paragraph({
                      spacing: { after: 0 },
                      children: makeRuns(h, { sizePt: 9.5, bold: true, color: COLOR.NAVY }),
                    }),
                  ],
                })
            ),
          }),
          ...block.rows.map(
            (r, rIdx) =>
              new TableRow({
                cantSplit: true,
                children: Array.from({ length: colCount }, (_, cIdx) => {
                  const cellVal = r[cIdx] ?? '';
                  return new TableCell({
                    width: { size: colW, type: WidthType.DXA },
                    shading: {
                      type: ShadingType.CLEAR,
                      color: 'auto',
                      fill: rIdx % 2 === 1 ? COLOR.ZEBRA : COLOR.WHITE,
                    },
                    margins: { top: twipsPt(4.5), bottom: twipsPt(4.5), left: twipsPt(7), right: twipsPt(7) },
                    children: [
                      new Paragraph({
                        spacing: { after: 0, line: 295 },
                        children: makeRuns(cellVal, { sizePt: 9.5, color: COLOR.INK }),
                      }),
                    ],
                  });
                }),
              })
          ),
        ];
        children.push(
          new Table({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            columnWidths: colWidths,
            layout: TableLayoutType.FIXED,
            borders: {
              top: THIN_H_BORDER,
              bottom: THIN_H_BORDER,
              left: NONE_BORDER,
              right: NONE_BORDER,
              insideHorizontal: THIN_H_BORDER,
              insideVertical: FAINT_V_BORDER,
            },
            rows: tRows,
          })
        );
        break;
      }

      case 'parallel': {
        if (block.title) {
          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: twipsPt(6), after: twipsPt(3) },
              children: [
                new TextRun({
                  text: block.title,
                  bold: true,
                  size: pt(10),
                  color: COLOR.TEAL,
                  font: DOC_FONT,
                }),
              ],
            })
          );
        }
        children.push(
          ...buildReadingSubTextBlocks(
            {
              emailHeaders: [],
              rows: block.pairs.map((p) => ({ en: p.left, vi: p.right })),
            },
            true
          )
        );
        break;
      }

      case 'mcq': {
        const mcqChildren: TextRun[] = [];
        if (block.customLabel) {
          mcqChildren.push(
            new TextRun({
              text: `${block.customLabel} `,
              bold: true,
              size: pt(9.5),
              color: COLOR.NAVY,
              font: DOC_FONT,
            })
          );
        }
        mcqChildren.push(
          ...makeRuns(block.questionBody || block.question, {
            sizePt: 9.5,
            bold: true,
            color: COLOR.INK,
          })
        );
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: twipsPt(6), after: twipsPt(2) },
            children: mcqChildren,
          })
        );
        block.options.forEach((opt, oIdx) => {
          children.push(
            new Paragraph({
              keepNext: oIdx < block.options.length - 1,
              spacing: { after: twipsPt(1.5), line: 288 },
              indent: { left: HANGING_05CM_TWIPS },
              children: [
                new TextRun({
                  text: `(${opt.label}) `,
                  bold: true,
                  size: pt(9.5),
                  color: COLOR.NAVY,
                  font: DOC_FONT,
                }),
                ...makeRuns(opt.text, { sizePt: 9.5, color: COLOR.INK }),
              ],
            })
          );
        });
        break;
      }

      case 'part6-passage': {
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: twipsPt(8), after: twipsPt(3) },
            children: [
              new TextRun({
                text: `Questions ${block.questionRange.replace(/\s*[-–—]\s*/g, '–')} refer to the following ${block.textType}.`,
                bold: true,
                size: pt(9.5),
                color: COLOR.NAVY,
                font: DOC_FONT,
              }),
            ],
          }),
          new Table({
            width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
            columnWidths: [CONTENT_WIDTH_TWIPS],
            layout: TableLayoutType.FIXED,
            borders: {
              top: THIN_H_BORDER,
              bottom: THIN_H_BORDER,
              left: THIN_H_BORDER,
              right: THIN_H_BORDER,
              insideHorizontal: NONE_BORDER,
              insideVertical: NONE_BORDER,
            },
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
                    margins: { top: twipsPt(7), bottom: twipsPt(7), left: twipsPt(10), right: twipsPt(10) },
                    children: [
                      ...(block.docTitle
                        ? [
                            new Paragraph({
                              alignment: AlignmentType.CENTER,
                              spacing: { after: twipsPt(4) },
                              children: makeRuns(block.docTitle, { sizePt: 10.5, bold: true, color: COLOR.NAVY }),
                            }),
                          ]
                        : []),
                      ...block.emailHeaders.map(
                        (h) =>
                          new Paragraph({
                            spacing: { after: twipsPt(1.5) },
                            children: [
                              new TextRun({ text: `${h.label} `, bold: true, size: pt(9), color: COLOR.NAVY, font: DOC_FONT }),
                              ...makeRuns(h.value, { sizePt: 9, color: COLOR.INK }),
                            ],
                          })
                      ),
                      ...block.paragraphs.map(
                        (p) =>
                          new Paragraph({
                            spacing: { after: twipsPt(5), line: Math.round((block.lineHeight ?? config.part6LineHeight ?? 2.2) * 240) },
                            children: makeRuns(p, { sizePt: 9.5, color: COLOR.INK }),
                          })
                      ),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
        break;
      }

      case 'part6-questions':
      case 'part7-questions': {
        for (const item of block.items) {
          const stem = 'stem' in item ? item.stem : '';
          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: twipsPt(5), after: twipsPt(1.5) },
              children: [
                new TextRun({ text: `${item.number}. `, bold: true, size: pt(9.5), color: COLOR.NAVY, font: DOC_FONT }),
                ...(stem ? makeRuns(stem, { sizePt: 9.5, bold: true, color: COLOR.INK }) : []),
              ],
            })
          );
          item.options.forEach((o, oIdx) => {
            children.push(
              new Paragraph({
                keepNext: oIdx < item.options.length - 1,
                spacing: { after: twipsPt(1.5), line: 288 },
                indent: { left: HANGING_05CM_TWIPS },
                children: [
                  new TextRun({ text: `(${o.label}) `, bold: true, size: pt(9.5), color: COLOR.NAVY, font: DOC_FONT }),
                  ...makeRuns(o.text, { sizePt: 9.5, color: COLOR.INK }),
                ],
              })
            );
          });
        }
        break;
      }

      case 'part7-passage': {
        if (block.showLeadIn && block.questionRange) {
          children.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: twipsPt(8), after: twipsPt(3) },
              children: [
                new TextRun({
                  text: `Questions ${block.questionRange.replace(/\s*[-–—]\s*/g, '–')} refer to the following ${block.textType}.`,
                  bold: true,
                  size: pt(9.5),
                  color: COLOR.NAVY,
                  font: DOC_FONT,
                }),
              ],
            })
          );
        }
        const cellChildren: Paragraph[] = [];
        if (block.docTitle) {
          cellChildren.push(
            new Paragraph({
              spacing: { after: twipsPt(3) },
              children: makeRuns(block.docTitle, { sizePt: 10.5, bold: true, color: COLOR.NAVY }),
            })
          );
        }
        for (const h of block.emailHeaders) {
          cellChildren.push(
            new Paragraph({
              spacing: { after: twipsPt(1.5) },
              children: [
                new TextRun({ text: `${h.label} `, bold: true, size: pt(9), color: COLOR.NAVY, font: DOC_FONT }),
                ...makeRuns(h.value, { sizePt: 9, color: COLOR.INK }),
              ],
            })
          );
        }
        const p7Line = Math.round((block.lineHeight ?? config.part7LineHeight ?? 1.45) * 240);
        if (block.messages && block.messages.length > 0) {
          for (const m of block.messages) {
            cellChildren.push(
              new Paragraph({
                spacing: { after: twipsPt(2.5), line: p7Line },
                children: [
                  new TextRun({ text: m.sender, bold: true, size: pt(9.5), color: COLOR.NAVY, font: DOC_FONT }),
                  ...(m.time
                    ? [new TextRun({ text: ` [${m.time}] `, size: pt(8.5), color: COLOR.MUTED, font: DOC_FONT })]
                    : [new TextRun({ text: ': ', bold: true, size: pt(9.5), font: DOC_FONT })]),
                  ...makeRuns(m.text, { sizePt: 9.5, color: COLOR.INK }),
                ],
              })
            );
          }
        }
        for (const node of block.bodyNodes) {
          if (node.kind === 'paragraph') {
            cellChildren.push(
              new Paragraph({
                spacing: { after: twipsPt(3), line: p7Line },
                children: makeRuns(node.text, { sizePt: 9.5, color: COLOR.INK }),
              })
            );
          } else if (node.kind === 'list') {
            for (const it of node.items) {
              cellChildren.push(
                new Paragraph({
                  spacing: { after: twipsPt(2), line: p7Line },
                  indent: { left: 220, hanging: 180 },
                  children: [
                    new TextRun({ text: '• ', bold: true, size: pt(9.5), color: COLOR.TEAL, font: DOC_FONT }),
                    ...makeRuns(it, { sizePt: 9.5, color: COLOR.INK }),
                  ],
                })
              );
            }
          }
        }
        if (cellChildren.length > 0) {
          children.push(
            new Table({
              width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
              columnWidths: [CONTENT_WIDTH_TWIPS],
              layout: TableLayoutType.FIXED,
              borders: {
                top: THIN_H_BORDER,
                bottom: THIN_H_BORDER,
                left: THIN_H_BORDER,
                right: THIN_H_BORDER,
                insideHorizontal: NONE_BORDER,
                insideVertical: NONE_BORDER,
              },
              rows: [
                new TableRow({
                  cantSplit: true,
                  children: [
                    new TableCell({
                      width: { size: CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
                      margins: { top: twipsPt(6), bottom: twipsPt(6), left: twipsPt(9), right: twipsPt(9) },
                      children: cellChildren,
                    }),
                  ],
                }),
              ],
            })
          );
        }
        break;
      }

      case 'footnote-words': {
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: twipsPt(7), after: twipsPt(2) },
            border: { top: THIN_H_BORDER },
            children: [
              new TextRun({
                text: block.label || 'TỪ VỰNG',
                bold: true,
                size: pt(9),
                color: COLOR.TEAL,
                font: DOC_FONT,
              }),
            ],
          })
        );
        for (const grp of block.groups) {
          const runs: TextRun[] = [];
          if (grp.questionNumber) {
            runs.push(
              new TextRun({
                text: `[${grp.questionNumber}] `,
                bold: true,
                size: pt(8.5),
                color: COLOR.NAVY,
                font: DOC_FONT,
              })
            );
          }
          grp.entries.forEach((e, eIdx) => {
            if (eIdx > 0) {
              runs.push(new TextRun({ text: '   ', size: pt(8.5), font: DOC_FONT }));
            }
            runs.push(
              new TextRun({ text: `${e.term} `, bold: true, size: pt(8.5), color: COLOR.INK, font: DOC_FONT })
            );
            if (e.pos) {
              runs.push(
                new TextRun({ text: `${e.pos} `, italics: true, size: pt(8.5), color: COLOR.MUTED, font: DOC_FONT })
              );
            }
            if (e.meaning) {
              runs.push(
                new TextRun({ text: e.meaning, size: pt(8.5), color: COLOR.INK, font: DOC_FONT })
              );
            }
          });
          children.push(
            new Paragraph({
              spacing: { after: twipsPt(1.5), line: 276 },
              children: runs,
            })
          );
        }
        break;
      }

      default:
        break;
    }
  }

  return children;
}

export interface DocxBuildSummary {
  mode: 'bilingual-toeic' | 'general-book';
  passageCount: number;
  questionCount: number;
  vocabItemCount: number;
  headerLeft: string;
  headerRight: string;
}

export function inspectDocxBuildSummary(rawManuscript: string, config: BookConfig): DocxBuildSummary {
  const studyDoc = detectAndParseBilingualStudyDoc(rawManuscript);
  if (studyDoc) {
    const questionCount = studyDoc.passages.reduce((acc, p) => acc + p.questions.length, 0);
    const vocabItemCount = studyDoc.passages.reduce(
      (acc, p) => acc + p.vocabSubSections.reduce((sAcc, s) => sAcc + s.items.length, 0),
      0
    );
    const headerLeft =
      studyDoc.headerLeft ||
      [config.brandName || 'TOEIC 1012', config.bookTitle || 'CHƯƠNG 1: VOCAB CORE']
        .filter(Boolean)
        .join(' | ');
    const headerRight = studyDoc.headerRight || config.subtitle || 'Questions 1–18 (A2–B1)';
    return {
      mode: 'bilingual-toeic',
      passageCount: studyDoc.passages.length,
      questionCount,
      vocabItemCount,
      headerLeft,
      headerRight,
    };
  }

  return {
    mode: 'general-book',
    passageCount: 0,
    questionCount: 0,
    vocabItemCount: 0,
    headerLeft: [config.brandName, config.bookTitle].filter(Boolean).join(' | ') || 'Ấn Bản Studio',
    headerRight: config.subtitle || config.paperSize,
  };
}

/**
 * Generates a real, print-ready Microsoft Word (.docx) Blob matching the A2-B1 TOEIC modern
 * minimalist exam-book specification (or general manuscript layout if not bilingual study format).
 */
export async function generateWordDocxBlob(
  rawManuscript: string,
  parsed: ParsedManuscript,
  config: BookConfig
): Promise<{ blob: Blob; filename: string; summary: DocxBuildSummary }> {
  const studyDoc = detectAndParseBilingualStudyDoc(rawManuscript);
  const summary = inspectDocxBuildSummary(rawManuscript, config);

  const isBilingual = Boolean(studyDoc);
  const children = studyDoc
    ? buildBilingualDocChildren(studyDoc)
    : buildGeneralManuscriptDocChildren(parsed, config);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: DOC_FONT,
            size: pt(9.5),
            color: COLOR.INK,
          },
          paragraph: {
            spacing: { line: 300, after: twipsPt(2) },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: !isBilingual && config.showCoverPage,
          page: {
            size: {
              width: A4_WIDTH_TWIPS,
              height: A4_HEIGHT_TWIPS,
            },
            margin: {
              top: MARGIN_TB_TWIPS,
              bottom: MARGIN_TB_TWIPS,
              left: MARGIN_LR_TWIPS,
              right: MARGIN_LR_TWIPS,
              header: 510, // ~0.9 cm
              footer: 510,
            },
          },
        },
        headers: {
          default: buildPageHeader(summary.headerLeft, summary.headerRight),
        },
        footers: {
          default: buildPageFooter(),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const slugBase = (
    studyDoc?.headerLeft ||
    config.bookTitle ||
    'toeic-song-ngu-a2-b1'
  )
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return {
    blob,
    filename: `${slugBase || 'an-ban-word'}.docx`,
    summary,
  };
}
