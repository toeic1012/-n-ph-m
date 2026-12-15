import React from 'react';
import {
  BookConfig,
  InternationalTemplateId,
  Part7BodyNode,
  Part7ClusterBlock,
  Part7EndBlock,
  Part7HeaderBlock,
  Part7MessageItem,
  Part7PassageBlock,
  Part7QuestionsBlock,
  Part7TableData,
} from '../types/typesetting';
import { ETS_PART7_DIRECTIONS, ETS_PART7_END_TEXT } from '../engine/manuscriptParser';

export interface Part7InlineEditSpec {
  key: string;
  title?: string;
  subtitle?: string;
  body: string;
  fieldLabels?: { title?: string; subtitle?: string; body?: string };
  multiline?: boolean;
  onSave: (vals: { title?: string; subtitle?: string; body: string }) => void;
}

export interface Part7RenderContext {
  tpl: InternationalTemplateId;
  config: BookConfig;
  bodyCss: string;
  headingCss: string;
  monoCss: string;
  effectiveScale: number;
  mm: (val: number) => string;
  pt: (val: number) => string;
  isBwPhotocopy: boolean;
  primaryCol: string;
  accentCol: string;
  textCol: string;
  mutedCol: string;
  boxBgCol: string;
  canEdit: boolean;
  hoverEditClass: string;
  renderText: (text: string, defaultBoldColor?: string, suppressAccentBold?: boolean) => React.ReactNode;
  startEdit: (e: React.MouseEvent, spec: Part7InlineEditSpec) => void;
  onUpdateBlockLines?: (lineStart: number, lineEnd: number, replacementLines: string[]) => void;
  isFirstOnPage: boolean;
}

type Part7DocKind =
  | 'email'
  | 'memo'
  | 'letter'
  | 'sms'
  | 'chat'
  | 'article'
  | 'webpage'
  | 'review'
  | 'coupon'
  | 'invitation'
  | 'receipt'
  | 'form'
  | 'calendar'
  | 'chart'
  | 'press-release'
  | 'post'
  | 'contract'
  | 'general';

export function classifyPart7DocType(textType: string, hasWebUrl?: boolean): Part7DocKind {
  const t = textType.trim().toLowerCase();
  if (/(text[\s-]*message|sms|mobile\s*message)/i.test(t)) return 'sms';
  if (/(online\s*chat|chat\s*discussion|\bchat\b|instant\s*message)/i.test(t)) return 'chat';
  if (/\bcoupon\b|\bvoucher\b/i.test(t)) return 'coupon';
  if (/\binvitation\b/i.test(t)) return 'invitation';
  if (/\breceipt\b/i.test(t)) return 'receipt';
  if (/\bcalendar\b/i.test(t)) return 'calendar';
  if (/\breview\b/i.test(t)) return 'review';
  if (/(web\s*page|website|policy|homepage)/i.test(t)) return 'webpage';
  if (/\bpress\s*release\b/i.test(t)) return 'press-release';
  if (/\b(e-?mail|email\s*message)\b/i.test(t)) return 'email';
  if (/\bmemo\b|memorandum/i.test(t)) return 'memo';
  if (/\bletter\b/i.test(t)) return 'letter';
  if (/\barticle\b/i.test(t)) return 'article';
  if (/\b(invoice|order\s*form|work\s*order|form|report|application)\b/i.test(t)) return 'form';
  if (/\b(chart|price\s*list|contact\s*list|schedule|directory|table|itinerary|menu)\b/i.test(t)) return 'chart';
  if (/\b(blog\s*post|online\s*post|post|forum)\b/i.test(t)) return 'post';
  if (/\b(contract|agreement)\b/i.test(t)) return 'contract';
  if (hasWebUrl) return 'webpage';
  return 'general';
}

function formatRangeEnDash(range: string): string {
  return range.replace(/\s*-\s*/g, '–');
}

function isSummaryTotalRow(cells: { text: string }[]): boolean {
  const joined = cells.map((c) => c.text).join(' ').toLowerCase();
  return /\b(subtotal|sub-total|tax|sales\s*tax|tip|gratuity|discount|shipping|handling|total|amount\s*due|balance\s*due|grand\s*total)\b/i.test(
    joined
  );
}

function isGrandTotalRow(cells: { text: string }[]): boolean {
  const joined = cells.map((c) => c.text).join(' ').toLowerCase();
  return /\b(grand\s*total|total\s*due|amount\s*due|balance\s*due|\btotal\b)\b/i.test(joined) && !/subtotal|sub-total/i.test(joined);
}

function isNumericCell(text: string): boolean {
  const clean = text.replace(/\*\*/g, '').replace(/\*/g, '').trim();
  return /^[-+$€£¥₫]?\s*\d[\d,.\s]*(?:%|USD|EUR|GBP)?$/i.test(clean);
}

/** Ornamental geometric SVG corner for formal ETS invitations (photocopy-safe). */
function InvitationCorner({
  position,
  color,
  size,
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
  color: string;
  size: number;
}) {
  const transform =
    position === 'tr'
      ? 'scale(-1, 1)'
      : position === 'bl'
      ? 'scale(1, -1)'
      : position === 'br'
      ? 'scale(-1, -1)'
      : undefined;
  const posStyle: React.CSSProperties = {
    position: 'absolute',
    width: `${size}px`,
    height: `${size}px`,
    pointerEvents: 'none',
    ...(position === 'tl' ? { top: 4, left: 4 } : {}),
    ...(position === 'tr' ? { top: 4, right: 4 } : {}),
    ...(position === 'bl' ? { bottom: 4, left: 4 } : {}),
    ...(position === 'br' ? { bottom: 4, right: 4 } : {}),
  };
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      style={{ ...posStyle, transform }}
      aria-hidden="true"
    >
      <path d="M2 24V2H24" stroke={color} strokeWidth="1.6" />
      <path d="M6 20V6H20" stroke={color} strokeWidth="0.9" />
      <rect x="3.5" y="3.5" width="4.2" height="4.2" fill={color} />
      <circle cx="11.5" cy="6" r="1.2" fill={color} />
      <circle cx="6" cy="11.5" r="1.2" fill={color} />
    </svg>
  );
}

/** 1. PART 7 OPENING HEADER */
export const Part7HeaderView: React.FC<{
  block: Part7HeaderBlock;
  ctx: Part7RenderContext;
}> = ({ block, ctx }) => {
  const {
    tpl,
    config,
    bodyCss,
    headingCss,
    effectiveScale,
    mm,
    pt,
    isBwPhotocopy,
    primaryCol,
    textCol,
    boxBgCol,
    canEdit,
    hoverEditClass,
    startEdit,
    onUpdateBlockLines,
    isFirstOnPage,
  } = ctx;

  const isComic = tpl === 'th-comic';
  const isMono = tpl === 'toeic-1012' || isBwPhotocopy;
  const headerInk = isMono ? '#111111' : isComic ? '#0F172A' : primaryCol;
  const ruleCol = isMono ? '#111111' : isComic ? '#111111' : primaryCol;
  const badgeBg = isMono ? '#111111' : isComic ? '#FACC15' : primaryCol;
  const badgeInk = isMono ? '#FFFFFF' : isComic ? '#0F172A' : '#FFFFFF';
  const dirMatch = block.directions.match(/^(Directions\s*:)\s*([\s\S]*)$/i);

  const handleEdit = (e: React.MouseEvent) =>
    startEdit(e, {
      key: block.id,
      title: block.testLabel || '',
      body: block.directions,
      fieldLabels: {
        title: 'Nhãn đề thi (vd: TEST 01 — để trống nếu chỉ hiện PART 7)',
        body: 'Đoạn hướng dẫn chuẩn ETS (Directions)',
      },
      multiline: true,
      onSave: ({ title, body }) => {
        const tagLine = title?.trim() ? `[Part 7: ${title.trim()}]` : '[Part 7]';
        const trimmedDir = body.trim();
        const outLines =
          trimmedDir && trimmedDir !== ETS_PART7_DIRECTIONS
            ? [
                tagLine,
                trimmedDir.startsWith('Directions:') ? trimmedDir : `Directions: ${trimmedDir}`,
              ]
            : [tagLine];
        onUpdateBlockLines?.(block.lineStart, block.lineEnd, outLines);
      },
    });

  return (
    <section
      title={canEdit ? 'Nhấp để chỉnh sửa phần mở đầu Part 7' : undefined}
      onClick={handleEdit}
      className={hoverEditClass}
      style={{
        marginTop: isFirstOnPage ? 0 : mm(3.2),
        marginBottom: mm(3.6),
        textAlign: block.align ?? 'left',
        breakAfter: 'avoid',
        pageBreakAfter: 'avoid',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `${1.8 * effectiveScale}px solid ${ruleCol}`,
          paddingBottom: mm(1.4),
          marginBottom: mm(1.8),
        }}
      >
        <div
          style={{
            fontFamily: headingCss,
            fontSize: pt(Math.max(13, config.fontSizePt * 1.42)),
            fontWeight: 800,
            letterSpacing: '0.07em',
            color: headerInk,
            lineHeight: 1.15,
            textTransform: 'uppercase',
          }}
        >
          PART 7
        </div>
        {block.testLabel && (
          <span
            style={{
              fontFamily: headingCss,
              fontSize: pt(Math.max(8, config.fontSizePt * 0.82)),
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              backgroundColor: tpl === 'toeic-1012' ? 'transparent' : badgeBg,
              color: tpl === 'toeic-1012' ? '#111111' : badgeInk,
              border:
                tpl === 'toeic-1012'
                  ? `1px solid #111111`
                  : isComic
                  ? `${1.3 * effectiveScale}px solid #111111`
                  : `1px solid ${ruleCol}`,
              padding: `${1.5 * effectiveScale}px ${7 * effectiveScale}px`,
              borderRadius: isMono ? '2px' : '3px',
              lineHeight: 1.25,
            }}
          >
            {block.testLabel}
          </span>
        )}
      </div>

      <p
        style={{
          fontFamily: bodyCss,
          fontSize: pt(Math.max(8.5, config.fontSizePt * 0.91)),
          lineHeight: 1.5,
          color: isMono ? '#111111' : textCol,
          margin: 0,
          backgroundColor:
            tpl === 'toeic-1012' || isBwPhotocopy ? 'transparent' : boxBgCol,
          padding:
            tpl === 'toeic-1012' || isBwPhotocopy
              ? 0
              : `${mm(1.6)} ${mm(2.4)}`,
          borderLeft:
            tpl === 'toeic-1012' || isBwPhotocopy
              ? 'none'
              : `${2.2 * effectiveScale}px solid ${ruleCol}`,
        }}
      >
        {dirMatch ? (
          <>
            <strong style={{ fontWeight: 700, color: headerInk }}>{dirMatch[1]}</strong>{' '}
            {dirMatch[2]}
          </>
        ) : (
          block.directions
        )}
      </p>
    </section>
  );
};

/** 2. PART 7 CLUSTER LEAD-IN (Single / Double / Triple) */
export const Part7ClusterView: React.FC<{
  block: Part7ClusterBlock;
  ctx: Part7RenderContext;
}> = ({ block, ctx }) => {
  const {
    tpl,
    config,
    bodyCss,
    mm,
    pt,
    isBwPhotocopy,
    primaryCol,
    textCol,
    canEdit,
    hoverEditClass,
    startEdit,
    onUpdateBlockLines,
    isFirstOnPage,
  } = ctx;

  const isMono = tpl === 'toeic-1012' || isBwPhotocopy;
  const leadInk = isMono ? '#111111' : primaryCol;

  const handleEdit = (e: React.MouseEvent) =>
    startEdit(e, {
      key: block.id,
      title: block.questionRange,
      body: block.textType,
      fieldLabels: {
        title: 'Phạm vi câu hỏi (vd: 147-148, 176-180, 186-190)',
        body: 'Loại văn bản (vd: notice, article and e-mail, advertisement, form, and review)',
      },
      multiline: false,
      onSave: ({ title, body }) => {
        const range = (title || block.questionRange).trim();
        const type = body.trim() || block.textType;
        onUpdateBlockLines?.(block.lineStart, block.lineEnd, [
          `[Cụm Part 7: ${range} | ${type}]`,
        ]);
      },
    });

  return (
    <div
      title={canEdit ? 'Nhấp để chỉnh sửa dòng dẫn cụm Part 7' : undefined}
      onClick={handleEdit}
      className={hoverEditClass}
      style={{
        marginTop: isFirstOnPage ? 0 : mm(3.2),
        marginBottom: mm(1.6),
        fontFamily: bodyCss,
        fontSize: pt(Math.max(8.8, config.fontSizePt * 0.94)),
        lineHeight: 1.45,
        color: isMono ? '#111111' : textCol,
        fontWeight: 700,
        textAlign: block.align ?? 'left',
        breakAfter: 'avoid',
        pageBreakAfter: 'avoid',
      }}
    >
      <span style={{ color: leadInk }}>
        Questions {formatRangeEnDash(block.questionRange)}
      </span>{' '}
      refer to the following {block.textType}.
    </div>
  );
};

/** 3. PART 7 PASSAGE FRAME (20+ ETS 2026 Document Simulations) */
export const Part7PassageView: React.FC<{
  block: Part7PassageBlock;
  ctx: Part7RenderContext;
}> = ({ block, ctx }) => {
  const {
    tpl,
    config,
    bodyCss,
    headingCss,
    monoCss,
    effectiveScale,
    mm,
    pt,
    isBwPhotocopy,
    primaryCol,
    accentCol,
    textCol,
    mutedCol,
    boxBgCol,
    canEdit,
    hoverEditClass,
    renderText,
    startEdit,
    onUpdateBlockLines,
    isFirstOnPage,
  } = ctx;

  const docKind = classifyPart7DocType(block.textType, Boolean(block.webUrl));
  const isMono = tpl === 'toeic-1012' || isBwPhotocopy;
  const inkCol = isMono ? '#111111' : textCol;
  const borderCol = isMono ? '#111111' : '#334155';
  const subtleBorderCol = isMono ? '#475569' : '#CBD5E1';
  const headingInk = isMono ? '#111111' : primaryCol;
  const secondaryInk = isMono ? '#333333' : mutedCol;
  const headerTint = isMono ? '#F1F5F9' : boxBgCol;
  const bodyFontPt = Math.max(8.5, config.fontSizePt * 0.92);
  const defaultBodyLineHeight = config.part7LineHeight ?? Math.max(1.42, config.lineHeight * 0.95);
  const bodyLineHeight = block.lineHeight ?? defaultBodyLineHeight;
  const hasCustomFrameLh = block.lineHeight !== undefined;

  const alignPrefixLines = (): string[] => {
    if (block.align === 'center') return ['[Căn giữa]'];
    if (block.align === 'right') return ['[Căn phải]'];
    if (block.align === 'justify') return ['[Căn đều]'];
    if (block.align === 'left') return ['[Căn trái]'];
    return [];
  };

  const buildHeaderMeta = (lhVal: number | undefined) =>
    [
      block.questionRange,
      block.textType,
      block.twoColumn ? '2cot' : undefined,
      lhVal !== undefined ? `lh=${Number(lhVal.toFixed(2))}` : undefined,
    ]
      .filter(Boolean)
      .join(' | ');

  const applyPart7LineHeight = (nextVal: number | undefined) => {
    if (!onUpdateBlockLines) return;
    const clamped =
      nextVal === undefined
        ? undefined
        : Math.round(Math.min(2.8, Math.max(1.15, nextVal)) * 100) / 100;
    const meta = buildHeaderMeta(clamped);
    const tag = meta ? `[Đoạn Part 7: ${meta}]` : '[Đoạn Part 7]';
    onUpdateBlockLines(block.lineStart, block.lineEnd, [
      ...alignPrefixLines(),
      tag,
      ...block.rawBodyLines,
    ]);
  };

  const handleEdit = (e: React.MouseEvent) => {
    const headerMeta = buildHeaderMeta(block.lineHeight);
    startEdit(e, {
      key: block.id,
      title: headerMeta,
      body: block.rawBodyLines.join('\n'),
      fieldLabels: {
        title: 'Cấu hình đoạn Part 7 (vd: 147-148 | notice | lh=1.65 hoặc 155-157 | article | 2cot | lh=1.8)',
        body: 'Nội dung đoạn văn (hỗ trợ [Tiêu đề:], [Web:], [Menu:], [Sao:], [Chữ ký:], bảng Markdown, SMS/Chat...)',
      },
      multiline: true,
      onSave: ({ title, body }) => {
        const meta = (title || headerMeta).trim();
        const tag = meta ? `[Đoạn Part 7: ${meta}]` : '[Đoạn Part 7]';
        const outBody = body.replace(/\r\n/g, '\n').split('\n');
        onUpdateBlockLines?.(block.lineStart, block.lineEnd, [
          ...alignPrefixLines(),
          tag,
          ...outBody,
        ]);
      },
    });
  };

  // Render an embedded Part 7 Markdown table with rowspan (^), colspan group headers, and receipt/form auto-styling
  const renderPart7Table = (table: Part7TableData, keyStr: string) => {
    const isReceipt = docKind === 'receipt';
    const isCalendar = docKind === 'calendar';
    const isForm = docKind === 'form';
    const cellPadY = `${Math.max(2.2, 3.2 * effectiveScale)}px`;
    const cellPadX = `${Math.max(4, 6 * effectiveScale)}px`;

    return (
      <table
        key={keyStr}
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          marginTop: mm(1.6),
          marginBottom: mm(1.8),
          fontFamily: isReceipt ? monoCss : bodyCss,
          fontSize: pt(Math.max(7.8, bodyFontPt * (isCalendar ? 0.88 : 0.93))),
          lineHeight: 1.38,
          color: inkCol,
          border: isReceipt ? 'none' : `${1 * effectiveScale}px solid ${borderCol}`,
        }}
      >
        {table.hasHeaderRow && table.headers.length > 0 && (
          <thead>
            <tr
              style={{
                backgroundColor: isReceipt ? 'transparent' : headerTint,
                borderBottom: isReceipt
                  ? `${1.1 * effectiveScale}px dashed ${borderCol}`
                  : `${1.2 * effectiveScale}px solid ${borderCol}`,
              }}
            >
              {table.headers.map((h, hIdx) => (
                <th
                  key={hIdx}
                  style={{
                    padding: `${cellPadY} ${cellPadX}`,
                    fontWeight: 700,
                    textAlign:
                      isCalendar && hIdx > 0
                        ? 'center'
                        : isReceipt && hIdx === table.headers.length - 1
                        ? 'right'
                        : 'left',
                    borderRight:
                      isReceipt || hIdx === table.headers.length - 1
                        ? 'none'
                        : `${0.75 * effectiveScale}px solid ${subtleBorderCol}`,
                    color: headingInk,
                  }}
                >
                  {renderText(h, headingInk, true)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {table.rows.map((row, rIdx) => {
            const visibleCells = row.filter((c) => !c.isMergedPlaceholder);
            const isSummary = (isReceipt || isForm) && isSummaryTotalRow(visibleCells);
            const isGrand = (isReceipt || isForm) && isGrandTotalRow(visibleCells);
            const prevRow = rIdx > 0 ? table.rows[rIdx - 1] : null;
            const prevWasSummary =
              prevRow && (isReceipt || isForm)
                ? isSummaryTotalRow(prevRow.filter((c) => !c.isMergedPlaceholder))
                : false;
            const needSummaryTopDash = isSummary && !prevWasSummary && rIdx > 0;

            return (
              <tr
                key={rIdx}
                style={{
                  borderTop: needSummaryTopDash
                    ? `${1.1 * effectiveScale}px dashed ${borderCol}`
                    : isReceipt
                    ? 'none'
                    : `${0.7 * effectiveScale}px solid ${subtleBorderCol}`,
                  borderBottom:
                    isGrand && isReceipt
                      ? `${1.4 * effectiveScale}px double ${borderCol}`
                      : undefined,
                  backgroundColor: isGrand && !isReceipt ? headerTint : undefined,
                }}
              >
                {row.map((cell, cIdx) => {
                  if (cell.isMergedPlaceholder) return null;
                  if (cell.isGroupHeader) {
                    return (
                      <td
                        key={cIdx}
                        colSpan={cell.colSpan}
                        style={{
                          padding: `${cellPadY} ${cellPadX}`,
                          fontWeight: 700,
                          textAlign: 'left',
                          backgroundColor: isMono ? '#E5E7EB' : headerTint,
                          color: headingInk,
                          borderTop: `${0.9 * effectiveScale}px solid ${borderCol}`,
                          borderBottom: `${0.9 * effectiveScale}px solid ${borderCol}`,
                        }}
                      >
                        {renderText(cell.text, headingInk, true)}
                      </td>
                    );
                  }
                  const numericRight =
                    (isReceipt || isForm) &&
                    cIdx > 0 &&
                    (isNumericCell(cell.text) || cIdx === row.length - 1);
                  const isCalTimeCol = isCalendar && cIdx === 0;
                  const isFormKeyCol = isForm && !table.hasHeaderRow && cIdx === 0 && row.length === 2;

                  return (
                    <td
                      key={cIdx}
                      rowSpan={cell.rowSpan}
                      colSpan={cell.colSpan}
                      style={{
                        padding: `${cellPadY} ${cellPadX}`,
                        verticalAlign: cell.rowSpan && cell.rowSpan > 1 ? 'middle' : 'top',
                        textAlign: isCalendar && cIdx > 0 ? 'center' : numericRight ? 'right' : 'left',
                        fontWeight:
                          isGrand || isCalTimeCol || isFormKeyCol ? 700 : isSummary ? 600 : 400,
                        whiteSpace: isCalTimeCol ? 'nowrap' : undefined,
                        backgroundColor:
                          isCalTimeCol || isFormKeyCol
                            ? isMono
                              ? '#F8FAFC'
                              : headerTint
                            : undefined,
                        borderRight:
                          isReceipt || cIdx === row.length - 1
                            ? 'none'
                            : `${0.7 * effectiveScale}px solid ${subtleBorderCol}`,
                      }}
                    >
                      {renderText(cell.text, inkCol, true)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  // Render body nodes (paragraphs, lists, embedded tables, dual-header, dual-box, signature, divider, footnote)
  const renderBodyNode = (node: Part7BodyNode, nIdx: number) => {
    switch (node.kind) {
      case 'dual-header':
        return (
          <div
            key={`dh-${nIdx}`}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: mm(4),
              alignItems: 'start',
              marginBottom: mm(2.2),
              paddingBottom: mm(1.6),
              borderBottom: `${1 * effectiveScale}px solid ${subtleBorderCol}`,
              breakInside: 'avoid',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              {node.leftLines.map((l, i) => (
                <div key={i} style={{ lineHeight: bodyLineHeight }}>
                  {renderText(l, inkCol, true)}
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'right' }}>
              {node.rightLines.map((l, i) => (
                <div key={i} style={{ lineHeight: bodyLineHeight }}>
                  {renderText(l, inkCol, true)}
                </div>
              ))}
            </div>
          </div>
        );

      case 'dual-box':
        return (
          <div
            key={`db-${nIdx}`}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: mm(3),
              marginTop: mm(1.6),
              marginBottom: mm(1.8),
              breakInside: 'avoid',
            }}
          >
            {[node.leftLines, node.rightLines].map((colLines, colIdx) => (
              <div
                key={colIdx}
                style={{
                  border: `${0.9 * effectiveScale}px solid ${borderCol}`,
                  padding: `${mm(1.8)} ${mm(2.4)}`,
                  backgroundColor: isMono ? '#FFFFFF' : '#FAFAFA',
                }}
              >
                {colLines.map((l, i) => (
                  <div
                    key={i}
                    style={{
                      marginBottom: i < colLines.length - 1 ? mm(0.8) : 0,
                      lineHeight: bodyLineHeight,
                    }}
                  >
                    {renderText(l, inkCol, true)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        );

      case 'signature':
        return (
          <div
            key={`sig-${nIdx}`}
            style={{
              fontFamily: `'Dancing Script', cursive`,
              fontSize: pt(Math.max(15, bodyFontPt * 1.85)),
              fontWeight: 700,
              color: isMono ? '#111111' : primaryCol,
              lineHeight: 1.15,
              marginTop: mm(1.4),
              marginBottom: mm(0.8),
              paddingLeft: mm(0.8),
            }}
          >
            {node.name}
          </div>
        );

      case 'divider':
        return (
          <hr
            key={`div-${nIdx}`}
            style={{
              border: 'none',
              borderTop: `${0.9 * effectiveScale}px ${docKind === 'receipt' ? 'dashed' : 'solid'} ${subtleBorderCol}`,
              margin: `${mm(1.6)} 0`,
            }}
          />
        );

      case 'table':
        return renderPart7Table(node.table, `tbl-${nIdx}`);

      case 'list':
        return (
          <ul
            key={`ul-${nIdx}`}
            style={{
              margin: `${mm(1)} 0 ${mm(1.6)} 0`,
              paddingLeft: mm(4.2),
              listStyleType: 'disc',
            }}
          >
            {node.items.map((item, i) => (
              <li key={i} style={{ marginBottom: mm(0.75), lineHeight: bodyLineHeight }}>
                {renderText(item, inkCol, true)}
              </li>
            ))}
          </ul>
        );

      case 'footnote':
        return (
          <div
            key={`fn-${nIdx}`}
            style={{
              fontSize: pt(Math.max(7.6, bodyFontPt * 0.86)),
              fontStyle: 'italic',
              color: secondaryInk,
              marginTop: mm(1),
              lineHeight: 1.38,
            }}
          >
            {renderText(node.text, secondaryInk, true)}
          </div>
        );

      case 'paragraph':
      default: {
        const lines = node.text.split('\n');
        return (
          <p
            key={`p-${nIdx}`}
            style={{
              margin: `0 0 ${mm(1.6)} 0`,
              lineHeight: bodyLineHeight,
              textAlign:
                docKind === 'invitation' || docKind === 'coupon'
                  ? 'center'
                  : block.align ?? (block.twoColumn ? 'justify' : 'left'),
            }}
          >
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderText(line, inkCol, true)}
              </React.Fragment>
            ))}
          </p>
        );
      }
    }
  };

  // Render aligned 2-column email / memo / press-release header grid
  const renderEmailHeaderBlock = () => {
    if (block.emailHeaders.length === 0) return null;
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `${mm(20)} minmax(0, 1fr)`,
          rowGap: mm(0.75),
          columnGap: mm(1.6),
          paddingBottom: mm(2),
          marginBottom: mm(2.2),
          borderBottom: `${1 * effectiveScale}px solid ${borderCol}`,
          fontSize: pt(Math.max(8.2, bodyFontPt * 0.95)),
          lineHeight: 1.38,
        }}
      >
        {block.emailHeaders.map((h, hIdx) => (
          <React.Fragment key={hIdx}>
            <div style={{ fontWeight: 700, color: headingInk, whiteSpace: 'nowrap' }}>
              {h.label}
            </div>
            <div style={{ color: inkCol, minWidth: 0, wordBreak: 'break-word' }}>
              {renderText(h.value, inkCol, true)}
            </div>
          </React.Fragment>
        ))}
      </div>
    );
  };

  // Render star rating row for reviews
  const renderStars = () => {
    if (!block.starRating) return null;
    const { rating, max } = block.starRating;
    const fullCount = Math.floor(rating);
    const hasHalf = rating - fullCount >= 0.4;
    const emptyCount = Math.max(0, max - fullCount - (hasHalf ? 1 : 0));
    const starColor = isMono ? '#111111' : accentCol || '#B45309';

    return (
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: `${2 * effectiveScale}px`,
          marginBottom: mm(1.2),
          fontSize: pt(Math.max(10.5, bodyFontPt * 1.2)),
          color: starColor,
          lineHeight: 1,
        }}
        aria-label={`Rating ${rating} out of ${max}`}
      >
        {Array.from({ length: fullCount }).map((_, i) => (
          <span key={`f-${i}`}>★</span>
        ))}
        {hasHalf && <span>⯨</span>}
        {Array.from({ length: emptyCount }).map((_, i) => (
          <span key={`e-${i}`} style={{ color: isMono ? '#666666' : '#94A3B8' }}>
            ☆
          </span>
        ))}
      </div>
    );
  };

  // Render document header block (title / subtitle / byline)
  const renderDocHeadings = (centered = false) => {
    if (!block.docTitle && !block.docSubtitle && !block.authorByline && !block.starRating) {
      return null;
    }
    const isArticle = docKind === 'article';
    const isNewspaper = isArticle && block.twoColumn;
    return (
      <div
        style={{
          textAlign: centered ? 'center' : 'left',
          marginBottom: mm(2.2),
          paddingBottom: isArticle || docKind === 'post' ? mm(1.4) : 0,
          borderBottom:
            isArticle
              ? `${1 * effectiveScale}px solid ${subtleBorderCol}`
              : undefined,
          columnSpan: isNewspaper ? 'all' : undefined,
        }}
      >
        {docKind === 'review' && renderStars()}
        {block.docTitle && (
          <div
            style={{
              fontFamily: headingCss,
              fontSize: pt(
                Math.max(
                  10.5,
                  bodyFontPt *
                    (isArticle || docKind === 'coupon' || docKind === 'invitation' ? 1.32 : 1.18)
                )
              ),
              fontWeight: 800,
              color: headingInk,
              lineHeight: 1.25,
              marginBottom: block.docSubtitle || block.authorByline ? mm(0.8) : 0,
            }}
          >
            {renderText(block.docTitle, headingInk, true)}
          </div>
        )}
        {block.docSubtitle && (
          <div
            style={{
              fontFamily: bodyCss,
              fontSize: pt(Math.max(8.5, bodyFontPt * 0.98)),
              fontStyle: isArticle ? 'italic' : 'normal',
              fontWeight: isArticle ? 500 : 600,
              color: secondaryInk,
              lineHeight: 1.35,
              marginBottom: block.authorByline ? mm(0.7) : 0,
            }}
          >
            {renderText(block.docSubtitle, secondaryInk, true)}
          </div>
        )}
        {block.authorByline && (
          <div
            style={{
              fontFamily: bodyCss,
              fontSize: pt(Math.max(8, bodyFontPt * 0.88)),
              fontWeight: 600,
              color: secondaryInk,
              lineHeight: 1.3,
            }}
          >
            {renderText(block.authorByline, secondaryInk, true)}
          </div>
        )}
        {docKind !== 'review' && block.starRating && (
          <div style={{ marginTop: mm(1) }}>{renderStars()}</div>
        )}
      </div>
    );
  };

  // Render SMS Phone/Tablet Bezel Frame
  const renderSmsFrame = () => {
    const msgs: Part7MessageItem[] = block.messages ?? [];
    const bezelCol = isMono ? '#111111' : '#1E293B';
    const screenBg = isMono ? '#F4F4F5' : '#F1F5F9';

    return (
      <div
        style={{
          width: '84%',
          maxWidth: mm(138),
          margin: '0 auto',
          border: `${2.2 * effectiveScale}px solid ${bezelCol}`,
          borderRadius: `${14 * effectiveScale}px`,
          backgroundColor: '#FFFFFF',
          padding: `${mm(2.2)} ${mm(2.6)}`,
          boxSizing: 'border-box',
        }}
      >
        {/* Top phone status / earpiece bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: mm(1.8),
            padding: `0 ${mm(1.2)}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: `${2.5 * effectiveScale}px` }}>
            <span
              style={{
                width: `${4 * effectiveScale}px`,
                height: `${4 * effectiveScale}px`,
                borderRadius: '50%',
                backgroundColor: bezelCol,
                display: 'inline-block',
              }}
            />
            <span
              style={{
                width: `${4 * effectiveScale}px`,
                height: `${4 * effectiveScale}px`,
                borderRadius: '50%',
                backgroundColor: bezelCol,
                display: 'inline-block',
              }}
            />
            <span
              style={{
                width: `${4 * effectiveScale}px`,
                height: `${4 * effectiveScale}px`,
                borderRadius: '50%',
                border: `${0.9 * effectiveScale}px solid ${bezelCol}`,
                display: 'inline-block',
              }}
            />
          </div>
          <div
            style={{
              width: mm(14),
              height: `${3.2 * effectiveScale}px`,
              borderRadius: `${2 * effectiveScale}px`,
              backgroundColor: bezelCol,
            }}
          />
          <div
            style={{
              fontFamily: monoCss,
              fontSize: pt(7),
              fontWeight: 700,
              color: bezelCol,
              letterSpacing: '0.02em',
            }}
          >
            {block.badgeLabel || 'SMS'}
          </div>
        </div>

        {/* Inner screen */}
        <div
          style={{
            backgroundColor: screenBg,
            border: `${1 * effectiveScale}px solid ${bezelCol}`,
            borderRadius: `${5 * effectiveScale}px`,
            padding: `${mm(2.6)} ${mm(2.8)}`,
            fontFamily: bodyCss,
            fontSize: pt(Math.max(8.2, bodyFontPt * 0.94)),
            color: inkCol,
          }}
        >
          {block.docTitle && (
            <div
              style={{
                textAlign: 'center',
                fontWeight: 700,
                fontSize: pt(Math.max(8.2, bodyFontPt * 0.92)),
                paddingBottom: mm(1.4),
                marginBottom: mm(1.8),
                borderBottom: `${0.8 * effectiveScale}px solid ${subtleBorderCol}`,
                color: headingInk,
              }}
            >
              {renderText(block.docTitle, headingInk, true)}
            </div>
          )}

          {block.emailHeaders.length > 0 && renderEmailHeaderBlock()}

          {msgs.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: mm(1.8) }}>
              {msgs.map((msg, mIdx) => {
                const isRight = msg.speakerIndex === 1;
                const isThird = msg.speakerIndex >= 2;
                return (
                  <div
                    key={mIdx}
                    style={{
                      display: 'flex',
                      justifyContent: isRight ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '84%',
                        minWidth: '48%',
                        backgroundColor: '#FFFFFF',
                        border: `${(isRight ? 1.25 : 1) * effectiveScale}px ${
                          isThird ? 'dashed' : 'solid'
                        } ${bezelCol}`,
                        borderLeft: isThird
                          ? `${3 * effectiveScale}px solid ${bezelCol}`
                          : undefined,
                        borderRadius: `${7 * effectiveScale}px`,
                        padding: `${mm(1.5)} ${mm(2.4)}`,
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: pt(Math.max(7.8, bodyFontPt * 0.88)),
                          color: headingInk,
                          marginBottom: mm(0.6),
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: mm(2),
                        }}
                      >
                        <span>{msg.sender}</span>
                        {msg.time && (
                          <span style={{ fontWeight: 600, color: secondaryInk }}>
                            ({msg.time})
                          </span>
                        )}
                      </div>
                      <div style={{ lineHeight: bodyLineHeight, color: inkCol }}>
                        {msg.text.split('\n').map((ln, lIdx) => (
                          <React.Fragment key={lIdx}>
                            {lIdx > 0 && <br />}
                            {renderText(ln, inkCol, true)}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid ${bezelCol}`,
                borderRadius: `${7 * effectiveScale}px`,
                padding: `${mm(2)} ${mm(2.6)}`,
              }}
            >
              {block.bodyNodes.map((n, idx) => renderBodyNode(n, idx))}
            </div>
          )}

          {msgs.length > 0 && block.bodyNodes.length > 0 && (
            <div style={{ marginTop: mm(1.6) }}>
              {block.bodyNodes.map((n, idx) => renderBodyNode(n, idx))}
            </div>
          )}
        </div>

        {/* Bottom Home indicator */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            marginTop: mm(1.8),
          }}
        >
          <div
            style={{
              width: mm(7.5),
              height: mm(2.6),
              borderRadius: `${3 * effectiveScale}px`,
              border: `${1.2 * effectiveScale}px solid ${bezelCol}`,
            }}
          />
        </div>
      </div>
    );
  };

  // Render Online Chat Discussion Window
  const renderChatFrame = () => {
    const msgs: Part7MessageItem[] = block.messages ?? [];
    return (
      <div
        style={{
          border: `${1.35 * effectiveScale}px solid ${borderCol}`,
          borderRadius: `${4 * effectiveScale}px`,
          backgroundColor: '#FFFFFF',
          overflow: 'hidden',
          fontFamily: bodyCss,
          fontSize: pt(bodyFontPt),
          color: inkCol,
        }}
      >
        {/* Chat desktop title bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: headerTint,
            borderBottom: `${1 * effectiveScale}px solid ${borderCol}`,
            padding: `${mm(1.3)} ${mm(2.8)}`,
          }}
        >
          <div
            style={{
              fontFamily: headingCss,
              fontWeight: 700,
              fontSize: pt(Math.max(8, bodyFontPt * 0.9)),
              color: headingInk,
            }}
          >
            {block.docTitle || block.badgeLabel || 'Online Chat Discussion'}
          </div>
          <div style={{ display: 'flex', gap: `${4 * effectiveScale}px`, alignItems: 'center' }}>
            {['−', '□', '×'].map((sym, i) => (
              <span
                key={i}
                style={{
                  fontFamily: monoCss,
                  fontSize: pt(7.5),
                  fontWeight: 700,
                  color: borderCol,
                  lineHeight: 1,
                }}
              >
                {sym}
              </span>
            ))}
          </div>
        </div>

        <div style={{ padding: `${mm(2.6)} ${mm(3.4)}` }}>
          {block.emailHeaders.length > 0 && renderEmailHeaderBlock()}
          {msgs.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: mm(1.8) }}>
              {msgs.map((msg, mIdx) => (
                <div
                  key={mIdx}
                  style={{
                    paddingBottom: mIdx < msgs.length - 1 ? mm(1.4) : 0,
                    borderBottom:
                      mIdx < msgs.length - 1
                        ? `${0.6 * effectiveScale}px dotted ${subtleBorderCol}`
                        : 'none',
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: headingInk,
                      fontSize: pt(Math.max(8.2, bodyFontPt * 0.94)),
                      marginBottom: mm(0.45),
                    }}
                  >
                    {msg.sender}
                    {msg.time ? (
                      <span
                        style={{
                          fontWeight: 500,
                          color: secondaryInk,
                          marginLeft: mm(1.4),
                        }}
                      >
                        [{msg.time}]
                      </span>
                    ) : null}
                  </div>
                  <div style={{ paddingLeft: mm(2.2), lineHeight: bodyLineHeight }}>
                    {msg.text.split('\n').map((ln, lIdx) => (
                      <React.Fragment key={lIdx}>
                        {lIdx > 0 && <br />}
                        {renderText(ln, inkCol, true)}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            block.bodyNodes.map((n, idx) => renderBodyNode(n, idx))
          )}
        </div>
      </div>
    );
  };

  // Render Web Browser Chrome wrapper (for Web page / company Web page / policy / online review with [Web:])
  const renderBrowserChrome = (innerContent: React.ReactNode) => (
    <div
      style={{
        border: `${1.35 * effectiveScale}px solid ${borderCol}`,
        borderRadius: `${4 * effectiveScale}px`,
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
        fontFamily: bodyCss,
        fontSize: pt(bodyFontPt),
        color: inkCol,
      }}
    >
      {/* Address Bar Chrome */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: mm(2),
          backgroundColor: headerTint,
          borderBottom: `${1 * effectiveScale}px solid ${borderCol}`,
          padding: `${mm(1.3)} ${mm(2.4)}`,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: `${4 * effectiveScale}px`,
            fontFamily: monoCss,
            fontSize: pt(8.5),
            fontWeight: 700,
            color: borderCol,
            flexShrink: 0,
          }}
        >
          <span>◀</span>
          <span>▶</span>
          <span>↻</span>
        </div>
        <div
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            border: `${0.85 * effectiveScale}px solid ${borderCol}`,
            borderRadius: `${3 * effectiveScale}px`,
            padding: `${1.5 * effectiveScale}px ${6 * effectiveScale}px`,
            fontFamily: monoCss,
            fontSize: pt(Math.max(7.4, bodyFontPt * 0.84)),
            color: inkCol,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {block.webUrl || 'https://www.example.com'}
        </div>
      </div>

      {/* Optional Horizontal Navigation Menu [Menu: Home | About Us* | Contact] */}
      {block.menuItems && block.menuItems.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: mm(4.5),
            borderBottom: `${1 * effectiveScale}px solid ${subtleBorderCol}`,
            backgroundColor: '#FFFFFF',
            padding: `${mm(1.2)} ${mm(3)}`,
            fontSize: pt(Math.max(7.8, bodyFontPt * 0.88)),
          }}
        >
          {block.menuItems.map((m, idx) => (
            <span
              key={idx}
              style={{
                fontWeight: m.active ? 800 : 500,
                color: m.active ? headingInk : secondaryInk,
                borderBottom: m.active
                  ? `${1.6 * effectiveScale}px solid ${headingInk}`
                  : 'none',
                paddingBottom: m.active ? `${1 * effectiveScale}px` : 0,
              }}
            >
              {m.label}
            </span>
          ))}
        </div>
      )}

      <div style={{ padding: `${mm(3)} ${mm(3.8)}` }}>{innerContent}</div>
    </div>
  );

  // Render standard or specialized document body
  const renderDocumentFrame = () => {
    if (docKind === 'sms') return renderSmsFrame();
    if (docKind === 'chat') return renderChatFrame();

    const isNewspaperTwoCol = Boolean(block.twoColumn);
    const bodyContent = (
      <>
        {block.badgeLabel && docKind !== 'email' && docKind !== 'memo' && (
          <div
            style={{
              fontFamily: headingCss,
              fontSize: pt(Math.max(7.6, bodyFontPt * 0.84)),
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: secondaryInk,
              marginBottom: mm(1),
            }}
          >
            {renderText(block.badgeLabel, secondaryInk, true)}
          </div>
        )}

        {docKind === 'press-release' && (
          <div
            style={{
              fontFamily: headingCss,
              fontSize: pt(Math.max(8, bodyFontPt * 0.88)),
              fontWeight: 800,
              letterSpacing: '0.08em',
              color: headingInk,
              borderBottom: `${1 * effectiveScale}px solid ${borderCol}`,
              paddingBottom: mm(1),
              marginBottom: mm(1.6),
            }}
          >
            FOR IMMEDIATE RELEASE
          </div>
        )}

        {docKind === 'memo' && (
          <div
            style={{
              fontFamily: headingCss,
              fontSize: pt(Math.max(11, bodyFontPt * 1.3)),
              fontWeight: 800,
              letterSpacing: '0.12em',
              color: headingInk,
              borderBottom: `${2.2 * effectiveScale}px double ${borderCol}`,
              paddingBottom: mm(1.1),
              marginBottom: mm(2),
            }}
          >
            {block.badgeLabel ? renderText(block.badgeLabel, headingInk, true) : 'MEMO'}
          </div>
        )}

        {docKind === 'email' && block.badgeLabel && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: headerTint,
              borderBottom: `${1 * effectiveScale}px solid ${borderCol}`,
              margin: `-${mm(3)} -${mm(3.8)} ${mm(2.2)} -${mm(3.8)}`,
              padding: `${mm(1.2)} ${mm(3.8)}`,
              fontFamily: headingCss,
              fontSize: pt(Math.max(8, bodyFontPt * 0.88)),
              fontWeight: 700,
              color: headingInk,
            }}
          >
            <span>{renderText(block.badgeLabel, headingInk, true)}</span>
          </div>
        )}

        {docKind === 'coupon' && (
          <div
            style={{
              textAlign: 'center',
              fontFamily: headingCss,
              fontSize: pt(Math.max(8.5, bodyFontPt * 0.95)),
              fontWeight: 800,
              letterSpacing: '0.18em',
              color: headingInk,
              marginBottom: mm(1.2),
            }}
          >
            ✂ — COUPON — ✂
          </div>
        )}

        {renderEmailHeaderBlock()}

        {renderDocHeadings(
          docKind === 'coupon' ||
            docKind === 'invitation' ||
            docKind === 'receipt' ||
            docKind === 'chart' ||
            docKind === 'calendar' ||
            docKind === 'general'
        )}

        <div
          style={
            isNewspaperTwoCol
              ? {
                  columnCount: 2,
                  columnGap: `${18 * effectiveScale}px`,
                  columnRule: `${0.75 * effectiveScale}px solid ${subtleBorderCol}`,
                }
              : undefined
          }
        >
          {block.bodyNodes.map((n, idx) => renderBodyNode(n, idx))}
        </div>
      </>
    );

    // Web page or review with URL → Browser chrome
    if (docKind === 'webpage' || (docKind === 'review' && block.webUrl)) {
      return renderBrowserChrome(bodyContent);
    }

    // Coupon → thick dashed border
    if (docKind === 'coupon') {
      return (
        <div
          style={{
            border: `${2.3 * effectiveScale}px dashed ${borderCol}`,
            backgroundColor: '#FFFFFF',
            padding: `${mm(3.2)} ${mm(4.5)}`,
            fontFamily: bodyCss,
            fontSize: pt(bodyFontPt),
            color: inkCol,
          }}
        >
          {bodyContent}
        </div>
      );
    }

    // Invitation → double border + SVG corner ornaments
    if (docKind === 'invitation') {
      const cornerSz = Math.round(20 * effectiveScale);
      return (
        <div
          style={{
            position: 'relative',
            border: `${1.5 * effectiveScale}px solid ${borderCol}`,
            padding: `${mm(1.2)}`,
            backgroundColor: '#FFFFFF',
          }}
        >
          <div
            style={{
              position: 'relative',
              border: `${0.85 * effectiveScale}px solid ${borderCol}`,
              padding: `${mm(4.2)} ${mm(6)}`,
              fontFamily: bodyCss,
              fontSize: pt(bodyFontPt),
              color: inkCol,
              textAlign: 'center',
            }}
          >
            <InvitationCorner position="tl" color={borderCol} size={cornerSz} />
            <InvitationCorner position="tr" color={borderCol} size={cornerSz} />
            <InvitationCorner position="bl" color={borderCol} size={cornerSz} />
            <InvitationCorner position="br" color={borderCol} size={cornerSz} />
            {bodyContent}
          </div>
        </div>
      );
    }

    // Receipt → narrow centered retail receipt frame
    if (docKind === 'receipt') {
      return (
        <div
          style={{
            width: '70%',
            maxWidth: mm(116),
            margin: '0 auto',
            border: `${1.2 * effectiveScale}px solid ${borderCol}`,
            borderTop: `${2.4 * effectiveScale}px dashed ${borderCol}`,
            borderBottom: `${2.4 * effectiveScale}px dashed ${borderCol}`,
            backgroundColor: '#FFFFFF',
            padding: `${mm(3)} ${mm(4)}`,
            fontFamily: monoCss,
            fontSize: pt(Math.max(8, bodyFontPt * 0.9)),
            color: inkCol,
          }}
        >
          {bodyContent}
        </div>
      );
    }

    // Default crisp ETS bordered document box (email, memo, letter, article, form, calendar, chart, notice, ad, etc.)
    return (
      <div
        style={{
          border: `${1.25 * effectiveScale}px solid ${borderCol}`,
          backgroundColor: '#FFFFFF',
          padding: `${mm(3)} ${mm(3.8)}`,
          fontFamily: bodyCss,
          fontSize: pt(bodyFontPt),
          color: inkCol,
          overflow: 'hidden',
        }}
      >
        {bodyContent}
      </div>
    );
  };

  const hoverLineHeightBar =
    canEdit && onUpdateBlockLines ? (
      <div
        className="no-print absolute right-1.5 top-0 z-20 flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-1.5 py-0.5 shadow-sm opacity-0 group-hover/p7:opacity-100 focus-within:opacity-100 transition-opacity"
        style={{ fontFamily: headingCss }}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[9.5px] font-semibold text-slate-500 whitespace-nowrap">
          Dãn dòng:
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            applyPart7LineHeight(bodyLineHeight - 0.1);
          }}
          className="w-4 h-4 flex items-center justify-center rounded border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          title="Thu hẹp giãn dòng khung Part 7 này (-0.10)"
        >
          −
        </button>
        <span className="font-mono tabular-nums text-[10px] font-bold text-[#1E3A5F] min-w-[30px] text-center">
          {bodyLineHeight.toFixed(2)}×
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            applyPart7LineHeight(bodyLineHeight + 0.1);
          }}
          className="w-4 h-4 flex items-center justify-center rounded border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          title="Tăng giãn dòng khung Part 7 này (+0.10)"
        >
          +
        </button>
        <div className="h-3 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
        {[1.25, 1.45, 1.65, 1.9, 2.2].map((v) => {
          const active = hasCustomFrameLh && Math.abs(bodyLineHeight - v) < 0.02;
          return (
            <button
              key={v}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                applyPart7LineHeight(v);
              }}
              className={`px-1 py-0.5 text-[9.5px] font-mono tabular-nums font-semibold rounded transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1E3A5F] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title={`Đặt giãn dòng riêng khung Part 7 này thành ${v}×`}
            >
              {v}
            </button>
          );
        })}
        {hasCustomFrameLh && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              applyPart7LineHeight(undefined);
            }}
            className="ml-0.5 px-1 py-0.5 text-[9.5px] font-semibold rounded text-amber-700 bg-amber-50 hover:bg-amber-100 cursor-pointer"
            title="Đặt lại về giãn dòng Part 7 chung"
          >
            ↺
          </button>
        )}
      </div>
    ) : null;

  return (
    <section
      title={canEdit ? 'Nhấp để chỉnh sửa đoạn văn Part 7' : undefined}
      onClick={handleEdit}
      className={`relative group/p7 ${hoverEditClass}`}
      style={{
        marginTop: isFirstOnPage ? 0 : mm(2.2),
        marginBottom: mm(2.8),
        textAlign: block.align ?? 'left',
      }}
    >
      {hoverLineHeightBar}
      {block.showLeadIn && block.questionRange ? (
        <div
          style={{
            fontFamily: bodyCss,
            fontSize: pt(Math.max(8.8, config.fontSizePt * 0.94)),
            fontWeight: 700,
            lineHeight: 1.45,
            color: inkCol,
            marginBottom: mm(1.6),
            breakAfter: 'avoid',
            pageBreakAfter: 'avoid',
          }}
        >
          <span style={{ color: headingInk }}>
            Questions {formatRangeEnDash(block.questionRange)}
          </span>{' '}
          refer to the following {block.textType}.
          {canEdit && hasCustomFrameLh && (
            <span
              className="no-print ml-2 inline-block align-middle rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[#1E3A5F] group-hover/p7:opacity-0 transition-opacity"
              style={{ fontFamily: headingCss, lineHeight: 1.1 }}
            >
              Dãn dòng: {bodyLineHeight.toFixed(2)}×
            </span>
          )}
        </div>
      ) : (
        canEdit &&
        hasCustomFrameLh && (
          <span
            className="no-print pointer-events-none absolute right-1.5 top-1 z-10 rounded border border-emerald-200 bg-emerald-50/95 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[#1E3A5F] group-hover/p7:opacity-0 transition-opacity"
            style={{ fontFamily: headingCss, lineHeight: 1.1 }}
          >
            Dãn dòng: {bodyLineHeight.toFixed(2)}×
          </span>
        )
      )}
      {renderDocumentFrame()}
    </section>
  );
};

/** 4. PART 7 QUESTIONS BLOCK (2-Column Balanced Grid, Strict 3-Axis ETS Alignment) */
export const Part7QuestionsView: React.FC<{
  block: Part7QuestionsBlock;
  ctx: Part7RenderContext;
}> = ({ block, ctx }) => {
  const {
    tpl,
    config,
    bodyCss,
    effectiveScale,
    mm,
    pt,
    isBwPhotocopy,
    primaryCol,
    textCol,
    canEdit,
    hoverEditClass,
    renderText,
    startEdit,
    onUpdateBlockLines,
    isFirstOnPage,
  } = ctx;

  const isMono = tpl === 'toeic-1012' || isBwPhotocopy;
  const qNumCol = isMono ? '#111111' : primaryCol;
  const inkCol = isMono ? '#111111' : textCol;
  const qFontPt = Math.max(8.5, config.fontSizePt * 0.92);

  const serialized = block.items
    .map((item) => {
      const lines = [`${item.number}. ${item.stem}`];
      if (item.quotedSentence) lines.push(item.quotedSentence);
      for (const opt of item.options) {
        lines.push(`(${opt.label}) ${opt.text}`);
      }
      return lines.join('\n');
    })
    .join('\n\n');

  const handleEdit = (e: React.MouseEvent) =>
    startEdit(e, {
      key: block.id,
      body: serialized,
      fieldLabels: {
        body: 'Danh sách câu hỏi Part 7 (2–5 câu; hỗ trợ câu trích dẫn nằm riêng dòng trước (A) cho dạng chèn câu)',
      },
      multiline: true,
      onSave: ({ body }) => {
        const outLines = body.replace(/\r\n/g, '\n').split('\n');
        onUpdateBlockLines?.(block.lineStart, block.lineEnd, [
          '[Câu hỏi Part 7]',
          ...outLines,
        ]);
      },
    });

  const renderQuestionCard = (
    item: Part7QuestionsBlock['items'][number],
    qIdx: number
  ) => (
    <div
      key={`${item.number}-${qIdx}`}
      style={{
        display: 'grid',
        gridTemplateColumns: `${mm(8.6)} minmax(0, 1fr)`,
        alignItems: 'baseline',
        fontFamily: bodyCss,
        fontSize: pt(qFontPt),
        lineHeight: config.part7QuestionLineHeight ?? 1.46,
        color: inkCol,
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {/* Axis 1: Question Number */}
      <div
        style={{
          fontWeight: 700,
          color: qNumCol,
          fontVariantNumeric: 'tabular-nums',
          paddingRight: mm(1.2),
          whiteSpace: 'nowrap',
        }}
      >
        {item.number}.
      </div>

      {/* Axis 2: Stem + Optional Quoted Insertion Sentence + Aligned (A)-(D) Options */}
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontWeight: 500,
            color: inkCol,
            marginBottom: item.quotedSentence ? 0 : mm(1.2),
            wordBreak: 'break-word',
          }}
        >
          {renderText(item.stem, inkCol, true)}
        </div>

        {item.quotedSentence && (
          <div
            style={{
              margin: `${5 * effectiveScale}px 0 ${6 * effectiveScale}px 0`,
              fontStyle: 'italic',
              color: inkCol,
              wordBreak: 'break-word',
            }}
          >
            {renderText(item.quotedSentence, inkCol, true)}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: mm(0.95),
          }}
        >
          {item.options.map((opt, oIdx) => (
            <div
              key={`${opt.label}-${oIdx}`}
              style={{
                display: 'grid',
                gridTemplateColumns: `${mm(6.6)} minmax(0, 1fr)`,
                alignItems: 'baseline',
              }}
            >
              {/* Axis 2 option label */}
              <div
                style={{
                  fontWeight: 600,
                  color: inkCol,
                  whiteSpace: 'nowrap',
                }}
              >
                ({opt.label})
              </div>
              {/* Axis 3 hanging option text */}
              <div style={{ minWidth: 0, wordBreak: 'break-word' }}>
                {renderText(opt.text, inkCol, true)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // TOEIC 1012 keeps single-column generous vertical breathing room
  if (tpl === 'toeic-1012') {
    return (
      <section
        title={canEdit ? 'Nhấp để chỉnh sửa khối câu hỏi Part 7' : undefined}
        onClick={handleEdit}
        className={hoverEditClass}
        style={{
          marginTop: isFirstOnPage ? 0 : mm(2),
          marginBottom: mm(4.2),
          display: 'flex',
          flexDirection: 'column',
          gap: mm(3.4),
          textAlign: 'left',
        }}
      >
        {block.items.map((item, idx) => renderQuestionCard(item, idx))}
      </section>
    );
  }

  // Standard ETS 2026: Balanced 2-column layout (2->1+1, 3->2+1, 4->2+2, 5->3+2)
  const splitIdx = Math.ceil(block.items.length / 2);
  const leftCol = block.items.slice(0, splitIdx);
  const rightCol = block.items.slice(splitIdx);

  return (
    <section
      title={canEdit ? 'Nhấp để chỉnh sửa khối câu hỏi Part 7' : undefined}
      onClick={handleEdit}
      className={hoverEditClass}
      style={{
        marginTop: isFirstOnPage ? 0 : mm(2.2),
        marginBottom: mm(4),
        display: 'grid',
        gridTemplateColumns:
          rightCol.length > 0 ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
        columnGap: mm(6.5),
        alignItems: 'start',
        textAlign: 'left',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: mm(3) }}>
        {leftCol.map((item, idx) => renderQuestionCard(item, idx))}
      </div>
      {rightCol.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: mm(3) }}>
          {rightCol.map((item, idx) => renderQuestionCard(item, idx + splitIdx))}
        </div>
      )}
    </section>
  );
};

/** 5. PART 7 END-OF-TEST BANNER */
export const Part7EndView: React.FC<{
  block: Part7EndBlock;
  ctx: Part7RenderContext;
}> = ({ block, ctx }) => {
  const {
    tpl,
    config,
    bodyCss,
    effectiveScale,
    mm,
    pt,
    isBwPhotocopy,
    primaryCol,
    textCol,
    boxBgCol,
    canEdit,
    hoverEditClass,
    startEdit,
    onUpdateBlockLines,
    isFirstOnPage,
  } = ctx;

  const isMono = tpl === 'toeic-1012' || isBwPhotocopy;
  const borderCol = isMono ? '#111111' : primaryCol;

  const handleEdit = (e: React.MouseEvent) =>
    startEdit(e, {
      key: block.id,
      body: block.text,
      fieldLabels: {
        body: 'Nội dung khung kết thúc đề thi (để nguyên để dùng câu chuẩn ETS)',
      },
      multiline: true,
      onSave: ({ body }) => {
        const cleaned = body.trim();
        const tag =
          !cleaned || cleaned === ETS_PART7_END_TEXT
            ? '[Kết thúc Part 7]'
            : `[Kết thúc Part 7: ${cleaned}]`;
        onUpdateBlockLines?.(block.lineStart, block.lineEnd, [tag]);
      },
    });

  return (
    <section
      title={canEdit ? 'Nhấp để chỉnh sửa khung kết thúc đề thi' : undefined}
      onClick={handleEdit}
      className={hoverEditClass}
      style={{
        marginTop: isFirstOnPage ? 0 : mm(4.5),
        marginBottom: mm(3),
        borderTop: `${1.6 * effectiveScale}px solid ${borderCol}`,
        borderBottom: `${1.6 * effectiveScale}px solid ${borderCol}`,
        backgroundColor: isMono ? 'transparent' : boxBgCol,
        padding: `${mm(2.8)} ${mm(4.5)}`,
        textAlign: 'center',
        fontFamily: bodyCss,
        fontSize: pt(Math.max(8.8, config.fontSizePt * 0.94)),
        fontWeight: 700,
        lineHeight: 1.48,
        color: isMono ? '#111111' : textCol,
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {block.text}
    </section>
  );
};
