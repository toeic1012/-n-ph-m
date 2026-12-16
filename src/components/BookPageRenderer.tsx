import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Check,
  ImagePlus,
  Lightbulb,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_MONO_CSS,
  getTypographicScale,
  resolveEffectiveColors,
  resolveEffectiveFontPairing,
} from '../data/presets';
import { renderInlineReact } from '../engine/inlineFormatting';
import { alignmentToTag, mergeFootnoteWordsBlocks } from '../engine/manuscriptParser';
import { computeSmartTableSizing, SmartTableSizing } from '../engine/tableSizing';
import {
  BookConfig,
  FootnoteWordsBlock,
  FootnoteWordsLayout,
  InternationalTemplateId,
  PageDimensionsMm,
  PaginatedPage,
  RenderedFragment,
  TableLayoutOverride,
  TextAlignment,
} from '../types/typesetting';
import {
  Part7ClusterView,
  Part7EndView,
  Part7HeaderView,
  Part7PassageView,
  Part7QuestionsView,
  Part7RenderContext,
} from './Part7Renderer';

interface BookPageRendererProps {
  page: PaginatedPage;
  dimensions: PageDimensionsMm;
  config: BookConfig;
  scale?: number;
  showGuides?: boolean;
  isPrintMode?: boolean;
  onUpdateConfig?: (next: Partial<BookConfig>) => void;
  onUpdateBlockLines?: (lineStart: number, lineEnd: number, newLines: string[]) => void;
}

const MM_TO_PX = 3.779527559;
const PT_TO_MM = 0.352778;

interface EditingTarget {
  key: string;
  title?: string;
  secondary?: string;
  body: string;
  fieldLabels?: {
    title?: string;
    secondary?: string;
    body?: string;
  };
  multiline?: boolean;
  allowColorTag?: boolean;
  allowAlign?: boolean;
  allowJustify?: boolean;
  align?: TextAlignment;
  extraActions?: {
    label: string;
    title?: string;
    danger?: boolean;
    onClick: () => void;
  }[];
  onSave: (vals: {
    title?: string;
    secondary?: string;
    body: string;
    align?: TextAlignment;
  }) => void;
}

const INLINE_COLOR_SWATCHES = [
  { label: 'Đen than', hex: '#111827' },
  { label: 'Navy chính', hex: '#1E3A5F' },
  { label: 'Xanh Cổ Vịt', hex: '#0F4C5C' },
  { label: 'Xanh Rêu', hex: '#1B4332' },
  { label: 'Đỏ nhấn', hex: '#B91C1C' },
];

export const BookPageRenderer: React.FC<BookPageRendererProps> = ({
  page,
  dimensions,
  config,
  scale = 0.85,
  showGuides = false,
  isPrintMode = false,
  onUpdateConfig,
  onUpdateBlockLines,
}) => {
  const [editing, setEditing] = useState<EditingTarget | null>(null);
  const [draftTableLayouts, setDraftTableLayouts] = useState<Record<string, TableLayoutOverride>>({});
  const [dragHud, setDragHud] = useState<{ tableKey: string; label: string } | null>(null);
  const [hoveredTableKey, setHoveredTableKey] = useState<string | null>(null);
  const bodyFieldRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const justResizedRef = useRef<boolean>(false);
  const pageRootRef = useRef<HTMLDivElement | null>(null);
  const [measuredHeightPx, setMeasuredHeightPx] = useState<number>(0);
  const imageUploadInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageUploadCbRef = useRef<((dataUrl: string) => void) | null>(null);
  const footnoteWordsLatestRef = useRef<
    Record<string, { layout: FootnoteWordsLayout; lineStart: number; lineEnd: number }>
  >({});
  const [activeMergedFwIdx, setActiveMergedFwIdx] = useState<number>(0);

  const triggerImageUpload = (onLoaded: (dataUrl: string) => void) => {
    if (!onUpdateConfig) return;
    pendingImageUploadCbRef.current = onLoaded;
    imageUploadInputRef.current?.click();
  };

  const setComicAvatar = (
    slot: 'teacherAvatar' | 'warningAvatar' | 'speakerAAvatar' | 'speakerBAvatar',
    dataUrl: string | undefined
  ) => {
    if (!onUpdateConfig) return;
    const next = { ...(config.comicIllustrations || {}) };
    if (dataUrl) {
      next[slot] = dataUrl;
    } else {
      delete next[slot];
    }
    onUpdateConfig({ comicIllustrations: next });
  };

  const setFigureImage = (
    figAutoNum: string,
    patch: { dataUrl: string; heightMm?: number } | null
  ) => {
    if (!onUpdateConfig) return;
    const next = { ...(config.figureImages || {}) };
    if (patch === null) {
      delete next[figAutoNum];
    } else {
      next[figAutoNum] = patch;
    }
    onUpdateConfig({ figureImages: next });
  };

  const pairing = resolveEffectiveFontPairing(config);
  const isDuplex = config.printMode === 'In 2 mặt đóng gáy';

  const typo = getTypographicScale(config);
  const colors = resolveEffectiveColors(config);
  const {
    textCol,
    subTextCol,
    primaryCol,
    secondaryCol,
    accentCol,
    boxBgCol,
    warningBgCol,
    borderCol,
    chapterTitleCol,
    h2Col,
    h3Col,
    isBwPhotocopy,
  } = colors;
  const ipaEnabled = config.ipaFontEnabled !== false;
  const monoCss = pairing.monoCss || DEFAULT_MONO_CSS;
  const tpl =
    config.internationalTemplate && config.internationalTemplate !== 'default'
      ? config.internationalTemplate
      : null;
  const bodyTabular =
    config.tabularNums !== false || pairing.styleGroup === 'technical'
      ? 'tabular-nums'
      : undefined;
  const effectiveScale = isPrintMode ? 1 : scale;
  const pageWidthPx = dimensions.widthMm * MM_TO_PX * effectiveScale;
  const pageHeightPx = dimensions.heightMm * MM_TO_PX * effectiveScale;

  const renderText = (txt: string, boldCol?: string, disableHighlight?: boolean) =>
    renderInlineReact(
      txt,
      boldCol,
      ipaEnabled,
      monoCss,
      !disableHighlight && tpl === 'th-shortnote' && !isBwPhotocopy
        ? 'linear-gradient(transparent 58%, #EDE9FE 58%)'
        : undefined,
      effectiveScale
    );

  const leftMarginMm = isDuplex
    ? page.side === 'recto'
      ? dimensions.innerMm
      : dimensions.outerMm
    : dimensions.innerMm;

  const rightMarginMm = isDuplex
    ? page.side === 'recto'
      ? dimensions.outerMm
      : dimensions.innerMm
    : dimensions.outerMm;

  useEffect(() => {
    if (isPrintMode || !showGuides) return;
    const el = pageRootRef.current;
    if (!el) return;
    const measure = () => {
      setMeasuredHeightPx(el.offsetHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPrintMode, showGuides, pageHeightPx, page.fragments.length, config.pageBreakMode]);

  const mm = (valMm: number) => `${valMm * effectiveScale}mm`;
  const pt = (valPt: number) => `${valPt * effectiveScale}pt`;

  const canEdit = !isPrintMode && (Boolean(onUpdateConfig) || Boolean(onUpdateBlockLines));

  const hoverEditClass = canEdit
    ? 'cursor-text transition-colors hover:bg-blue-50/60 hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#2B5B84]/50 rounded-[1px]'
    : '';

  const startEdit = (e: React.MouseEvent, target: EditingTarget) => {
    if (!canEdit || justResizedRef.current) return;
    e.stopPropagation();
    setEditing(target);
  };

  const getFmt = (fmtKey: string, fallback: string) =>
    config.formatLabels?.[fmtKey] !== undefined ? config.formatLabels[fmtKey] : fallback;

  const setFmt = (fmtKey: string, value: string | undefined) => {
    if (!onUpdateConfig) return;
    const next = { ...(config.formatLabels || {}) };
    if (value === undefined) {
      delete next[fmtKey];
    } else {
      next[fmtKey] = value;
    }
    onUpdateConfig({ formatLabels: next });
  };

  const startFormatLabelEdit = (
    e: React.MouseEvent,
    fmtKey: string,
    fallback: string,
    fieldLabel = 'Nhãn / nội dung định dạng (để trống để ẩn)'
  ) => {
    if (!canEdit || !onUpdateConfig) return;
    const current = getFmt(fmtKey, fallback);
    const hasCustom = config.formatLabels?.[fmtKey] !== undefined;
    startEdit(e, {
      key: `fmt-${fmtKey}`,
      body: current,
      fieldLabels: { body: fieldLabel },
      multiline: false,
      allowColorTag: false,
      extraActions: hasCustom
        ? [
            {
              label: 'Khôi phục mặc định',
              onClick: () => setFmt(fmtKey, undefined),
            },
          ]
        : undefined,
      onSave: ({ body }) => {
        const trimmed = body.trim();
        if (trimmed === fallback) {
          setFmt(fmtKey, undefined);
        } else {
          setFmt(fmtKey, trimmed);
        }
      },
    });
  };

  const joinKindTitle = (kind: string, title: string, sep = ': ') => {
    const k = kind.trim();
    const t = title.trim();
    if (k && t) return `${k}${sep}${t}`;
    return k || t;
  };

  const renderFmtPopover = (
    fmtKey: string,
    alignSide: 'left' | 'right' | 'center' = 'left',
    anchorTop = false
  ) => {
    if (editing?.key !== `fmt-${fmtKey}`) return null;
    const posStyle: React.CSSProperties =
      alignSide === 'right'
        ? { right: 0 }
        : alignSide === 'center'
        ? { left: '50%', transform: 'translateX(-50%)' }
        : { left: 0 };
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          ...(anchorTop ? { bottom: '100%', marginBottom: 4 } : { top: '100%', marginTop: 4 }),
          ...posStyle,
          width: 260,
          zIndex: 60,
          textTransform: 'none',
          fontWeight: 400,
          fontStyle: 'normal',
          letterSpacing: 'normal',
          lineHeight: 1.4,
          color: '#111827',
          textAlign: 'left',
          whiteSpace: 'normal',
          cursor: 'default',
        }}
      >
        {renderInlineEditorBox(editing)}
      </div>
    );
  };

  const resolveTableLayout = (
    tableKey: string,
    colCount: number,
    headers?: string[],
    rows?: string[][]
  ): {
    tableWidthPct: number;
    colWidthsPct: number[];
    rowHeightsMm: Record<number, number>;
    colAligns: Record<number, 'left' | 'center' | 'right'>;
    hasCustom: boolean;
    hasCustomCols: boolean;
    smart: SmartTableSizing;
  } => {
    const raw = draftTableLayouts[tableKey] ?? config.tableLayouts?.[tableKey];
    const safeCols = Math.max(1, colCount);
    const smart: SmartTableSizing =
      headers && headers.length === safeCols
        ? computeSmartTableSizing(headers, rows ?? [])
        : {
            colWidthsPct: Array(safeCols).fill(100 / safeCols),
            roles: Array(safeCols).fill('generic'),
            defaultAligns: Array(safeCols).fill('left'),
            noWrapCols: Array(safeCols).fill(false),
            softWrapCols: Array(safeCols).fill(false),
          };
    const hasCustomCols = Boolean(raw?.colWidthsPct && raw.colWidthsPct.length === safeCols);
    let colWidthsPct: number[];
    if (hasCustomCols && raw?.colWidthsPct) {
      const sum = raw.colWidthsPct.reduce((a, b) => a + b, 0) || 100;
      colWidthsPct = raw.colWidthsPct.map((w) => (w / sum) * 100);
    } else {
      colWidthsPct = smart.colWidthsPct;
    }
    const tableWidthPct = Math.min(100, Math.max(45, raw?.tableWidthPct ?? 100));
    const rowHeightsMm = raw?.rowHeightsMm ?? {};
    const colAligns = raw?.colAligns ?? {};
    const hasCustom = Boolean(
      raw &&
        (raw.tableWidthPct !== undefined ||
          raw.colWidthsPct !== undefined ||
          (raw.rowHeightsMm && Object.keys(raw.rowHeightsMm).length > 0) ||
          (raw.colAligns && Object.keys(raw.colAligns).length > 0))
    );
    return {
      tableWidthPct,
      colWidthsPct,
      rowHeightsMm,
      colAligns,
      hasCustom,
      hasCustomCols,
      smart,
    };
  };

  const commitTableLayout = (tableKey: string, nextLayout: TableLayoutOverride | null) => {
    if (!onUpdateConfig) return;
    const prevAll = { ...(config.tableLayouts || {}) };
    if (nextLayout === null) {
      delete prevAll[tableKey];
    } else {
      prevAll[tableKey] = nextLayout;
    }
    onUpdateConfig({ tableLayouts: prevAll });
  };

  const beginColumnResize = (
    e: React.PointerEvent<HTMLDivElement>,
    tableKey: string,
    colIdx: number,
    colCount: number,
    headers?: string[],
    rows?: string[][]
  ) => {
    if (!canEdit || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const tableEl = e.currentTarget.closest('table');
    if (!tableEl) return;

    const startX = e.clientX;
    const tablePxWidth = Math.max(80, tableEl.getBoundingClientRect().width);
    const initial = resolveTableLayout(tableKey, colCount, headers, rows);
    const startCols = [...initial.colWidthsPct];
    let latestLayout: TableLayoutOverride = {
      tableWidthPct: initial.tableWidthPct,
      colWidthsPct: startCols,
      rowHeightsMm: initial.rowHeightsMm,
      colAligns: initial.colAligns,
    };

    const onMove = (ev: PointerEvent) => {
      const deltaPx = ev.clientX - startX;
      const deltaPct = (deltaPx / tablePxWidth) * 100;
      const nextCols = [...startCols];
      const pairSum = startCols[colIdx] + startCols[colIdx + 1];
      const minCol = Math.min(5, pairSum / 2);
      const nextLeft = Math.min(pairSum - minCol, Math.max(minCol, startCols[colIdx] + deltaPct));
      const nextRight = pairSum - nextLeft;
      nextCols[colIdx] = Math.round(nextLeft * 10) / 10;
      nextCols[colIdx + 1] = Math.round(nextRight * 10) / 10;

      latestLayout = {
        ...latestLayout,
        colWidthsPct: nextCols,
      };
      setDraftTableLayouts((prev) => ({ ...prev, [tableKey]: latestLayout }));
      setDragHud({
        tableKey,
        label: `Cột ${colIdx + 1}: ${nextCols[colIdx].toFixed(1)}% · Cột ${colIdx + 2}: ${nextCols[colIdx + 1].toFixed(1)}%`,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      justResizedRef.current = true;
      setTimeout(() => {
        justResizedRef.current = false;
      }, 160);
      setDragHud(null);
      setDraftTableLayouts((prev) => {
        const copy = { ...prev };
        delete copy[tableKey];
        return copy;
      });
      commitTableLayout(tableKey, latestLayout);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const beginTableWidthResize = (
    e: React.PointerEvent<HTMLDivElement>,
    tableKey: string,
    colCount: number,
    headers?: string[],
    rows?: string[][]
  ) => {
    if (!canEdit || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const tableEl = e.currentTarget.closest('table');
    const wrapEl = tableEl?.parentElement;
    if (!tableEl || !wrapEl) return;

    const startX = e.clientX;
    const containerPxWidth = Math.max(120, wrapEl.getBoundingClientRect().width);
    const initial = resolveTableLayout(tableKey, colCount, headers, rows);
    const startWidthPct = initial.tableWidthPct;
    let latestLayout: TableLayoutOverride = {
      tableWidthPct: startWidthPct,
      colWidthsPct: initial.hasCustomCols ? initial.colWidthsPct : undefined,
      rowHeightsMm: initial.rowHeightsMm,
      colAligns: initial.colAligns,
    };

    const onMove = (ev: PointerEvent) => {
      const deltaPx = ev.clientX - startX;
      const deltaPct = (deltaPx / containerPxWidth) * 100;
      const nextWidth = Math.min(100, Math.max(45, Math.round((startWidthPct + deltaPct) * 10) / 10));
      latestLayout = {
        ...latestLayout,
        tableWidthPct: nextWidth,
      };
      setDraftTableLayouts((prev) => ({ ...prev, [tableKey]: latestLayout }));
      setDragHud({
        tableKey,
        label: `Độ rộng bảng: ${nextWidth.toFixed(0)}%`,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      justResizedRef.current = true;
      setTimeout(() => {
        justResizedRef.current = false;
      }, 160);
      setDragHud(null);
      setDraftTableLayouts((prev) => {
        const copy = { ...prev };
        delete copy[tableKey];
        return copy;
      });
      commitTableLayout(tableKey, latestLayout);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const beginRowResize = (
    e: React.PointerEvent<HTMLDivElement>,
    tableKey: string,
    rowKey: number,
    colCount: number,
    headers?: string[],
    rows?: string[][]
  ) => {
    if (!canEdit || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const trEl = e.currentTarget.closest('tr');
    if (!trEl) return;

    const startY = e.clientY;
    const startHeightMm = trEl.getBoundingClientRect().height / (MM_TO_PX * effectiveScale);
    const initial = resolveTableLayout(tableKey, colCount, headers, rows);
    let latestLayout: TableLayoutOverride = {
      tableWidthPct: initial.tableWidthPct,
      colWidthsPct: initial.hasCustomCols ? initial.colWidthsPct : undefined,
      rowHeightsMm: { ...initial.rowHeightsMm },
      colAligns: initial.colAligns,
    };

    const onMove = (ev: PointerEvent) => {
      const deltaMm = (ev.clientY - startY) / (MM_TO_PX * effectiveScale);
      const nextMm = Math.min(120, Math.max(5, Math.round((startHeightMm + deltaMm) * 10) / 10));
      latestLayout = {
        ...latestLayout,
        rowHeightsMm: {
          ...(latestLayout.rowHeightsMm || {}),
          [rowKey]: nextMm,
        },
      };
      setDraftTableLayouts((prev) => ({ ...prev, [tableKey]: latestLayout }));
      setDragHud({
        tableKey,
        label: `${rowKey === -1 ? 'Hàng tiêu đề' : `Hàng ${rowKey + 1}`}: ${nextMm.toFixed(1)} mm`,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      justResizedRef.current = true;
      setTimeout(() => {
        justResizedRef.current = false;
      }, 160);
      setDragHud(null);
      setDraftTableLayouts((prev) => {
        const copy = { ...prev };
        delete copy[tableKey];
        return copy;
      });
      commitTableLayout(tableKey, latestLayout);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const applyInlineColorToBody = (hex: string) => {
    if (!editing) return;
    const el = bodyFieldRef.current;
    const body = editing.body;
    if (el && el.selectionStart !== null && el.selectionEnd !== null) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (end > start) {
        const selected = body.slice(start, end);
        const wrapped = `[color:${hex}]${selected}[/color]`;
        const nextBody = body.slice(0, start) + wrapped + body.slice(end);
        setEditing({ ...editing, body: nextBody });
        return;
      }
    }
    // No substring selected -> apply color to entire body
    const stripped = body.replace(/^\[color:#[0-9a-fA-F]{3,8}\]([\s\S]*)\[\/color\]$/, '$1');
    setEditing({ ...editing, body: `[color:${hex}]${stripped}[/color]` });
  };

  const applyInlineBoldToBody = () => {
    if (!editing) return;
    const el = bodyFieldRef.current;
    const body = editing.body;
    if (el && el.selectionStart !== null && el.selectionEnd !== null) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (end > start) {
        const selected = body.slice(start, end);
        const nextBody = body.slice(0, start) + `**${selected}**` + body.slice(end);
        setEditing({ ...editing, body: nextBody });
        return;
      }
    }
    setEditing({ ...editing, body: `**${body}**` });
  };

  const renderInlineEditorBox = (target: EditingTarget) => (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`my-1 p-2.5 bg-white border border-[#1E3A5F] shadow-lg rounded text-left z-30 relative ${
        (target.extraActions && target.extraActions.length > 0) || target.fieldLabels
          ? 'min-w-[235px]'
          : ''
      }`}
      style={{
        fontFamily: pairing.labelSansCss,
        textTransform: 'none',
        fontWeight: 400,
        fontStyle: 'normal',
        letterSpacing: 'normal',
        lineHeight: 1.4,
        color: '#111827',
        textAlign: 'left',
        whiteSpace: 'normal',
        cursor: 'default',
      }}
    >
      {target.title !== undefined && (
        <div className="mb-1.5">
          {target.fieldLabels?.title && (
            <div className="text-[10px] font-medium text-slate-500 mb-0.5">
              {target.fieldLabels.title}
            </div>
          )}
          <input
            type="text"
            value={target.title}
            onChange={(e) => setEditing({ ...target, title: e.target.value })}
            placeholder="Tiêu đề / Nhãn..."
            className="w-full px-2 py-1 text-xs font-semibold text-[#111827] border border-slate-300 rounded focus:outline-none focus:border-[#1E3A5F]"
          />
        </div>
      )}
      {target.secondary !== undefined && (
        <div className="mb-1.5">
          {target.fieldLabels?.secondary && (
            <div className="text-[10px] font-medium text-slate-500 mb-0.5">
              {target.fieldLabels.secondary}
            </div>
          )}
          <input
            type="text"
            value={target.secondary}
            onChange={(e) => setEditing({ ...target, secondary: e.target.value })}
            placeholder="Thông tin phụ..."
            className="w-full px-2 py-1 text-xs text-[#111827] border border-slate-300 rounded focus:outline-none focus:border-[#1E3A5F]"
          />
        </div>
      )}
      {target.fieldLabels?.body && (
        <div className="text-[10px] font-medium text-slate-500 mb-0.5">
          {target.fieldLabels.body}
        </div>
      )}
      {target.multiline ? (
        <textarea
          ref={(el) => {
            bodyFieldRef.current = el;
          }}
          autoFocus
          rows={Math.min(8, Math.max(3, target.body.split('\n').length + 1))}
          value={target.body}
          onChange={(e) => setEditing({ ...target, body: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(null);
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              target.onSave({
                title: target.title,
                secondary: target.secondary,
                body: target.body,
                align: target.align,
              });
              setEditing(null);
            }
          }}
          className="w-full px-2 py-1.5 text-xs leading-relaxed text-[#111827] border border-slate-300 rounded focus:outline-none focus:border-[#1E3A5F]"
        />
      ) : (
        <input
          ref={(el) => {
            bodyFieldRef.current = el;
          }}
          autoFocus
          type="text"
          value={target.body}
          onChange={(e) => setEditing({ ...target, body: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(null);
            if (e.key === 'Enter') {
              target.onSave({
                title: target.title,
                secondary: target.secondary,
                body: target.body,
                align: target.align,
              });
              setEditing(null);
            }
          }}
          className="w-full px-2 py-1 text-xs text-[#111827] border border-slate-300 rounded focus:outline-none focus:border-[#1E3A5F]"
        />
      )}

      {/* Quick Bold + Text Color Toolbar */}
      {target.allowColorTag !== false && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pb-1 border-b border-slate-100">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={applyInlineBoldToBody}
            className="px-1.5 py-0.5 text-[10px] font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
            title="In đậm đoạn đang chọn hoặc toàn bộ"
          >
            B
          </button>
          <span className="text-[10px] text-slate-400">Màu chữ:</span>
          {INLINE_COLOR_SWATCHES.map((sw) => (
            <button
              key={sw.hex}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyInlineColorToBody(sw.hex)}
              title={`Đổi màu ${sw.label} (${sw.hex})`}
              className="w-4 h-4 rounded-sm border border-slate-300 cursor-pointer shrink-0"
              style={{ backgroundColor: sw.hex }}
            />
          ))}
          <label
            title="Chọn màu chữ tùy ý"
            className="inline-flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer"
          >
            <input
              type="color"
              defaultValue={primaryCol}
              onChange={(e) => applyInlineColorToBody(e.target.value)}
              className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Quick Alignment Toolbar */}
      {target.allowAlign && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1 pb-1 border-b border-slate-100">
          <span className="text-[10px] text-slate-400 mr-0.5">Canh lề:</span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setEditing({ ...target, align: undefined })}
            className={`px-1.5 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
              !target.align
                ? 'bg-[#1E3A5F] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
            title="Theo cấu hình mặc định"
          >
            Mặc định
          </button>
          {(
            [
              { id: 'left', label: 'Trái', Icon: AlignLeft },
              { id: 'center', label: 'Giữa', Icon: AlignCenter },
              { id: 'right', label: 'Phải', Icon: AlignRight },
              ...(target.allowJustify !== false
                ? [{ id: 'justify' as const, label: 'Đều', Icon: AlignJustify }]
                : []),
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = target.align === id;
            return (
              <button
                key={id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEditing({ ...target, align: id })}
                title={`Canh ${label.toLowerCase()}`}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded cursor-pointer ${
                  active
                    ? 'bg-[#1E3A5F] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] text-slate-500">
          Bôi đen chữ rồi chọn màu hoặc **đậm** · Esc hủy
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {target.extraActions?.map((act, aIdx) => (
            <button
              key={aIdx}
              type="button"
              title={act.title}
              onClick={() => {
                act.onClick();
                setEditing(null);
              }}
              className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                act.danger
                  ? 'text-red-700 bg-red-50 hover:bg-red-100 border border-red-200'
                  : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
              }`}
            >
              {act.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              target.onSave({
                title: target.title,
                secondary: target.secondary,
                body: target.body,
                align: target.align,
              });
              setEditing(null);
            }}
            className="px-2.5 py-0.5 text-[11px] font-semibold text-white bg-[#1E3A5F] hover:bg-[#2B5B84] rounded cursor-pointer"
          >
            Lưu
          </button>
        </div>
      </div>
    </div>
  );

  const renderFragment = (
    frag: RenderedFragment,
    idx: number,
    isFirstOnPage: boolean,
    inCompactGrid = false
  ) => {
    switch (frag.kind) {
      case 'opening-header': {
        const key = 'opening-header';
        if (editing?.key === key) {
          return <div key={key}>{renderInlineEditorBox(editing)}</div>;
        }
        const editOpeningHandler = (e: React.MouseEvent) =>
          startEdit(e, {
            key,
            title: config.bookTitle,
            secondary: config.author,
            body: config.publishDate,
            multiline: false,
            allowColorTag: false,
            onSave: ({ title, secondary, body }) =>
              onUpdateConfig?.({
                bookTitle: title ?? config.bookTitle,
                author: secondary ?? config.author,
                publishDate: body,
              }),
          });
        if (tpl === 'toeic-1012') {
          return (
            <section
              key={key}
              title={canEdit ? 'Nhấp để chỉnh sửa khối mở đầu chuyên đề' : undefined}
              onClick={editOpeningHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                padding: `${mm(2)} 0 ${mm(4)}`,
                marginBottom: `${18 * effectiveScale}px`,
                textAlign: 'left',
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
              }}
            >
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.32,
                  fontWeight: 800,
                  color: '#111111',
                  margin: 0,
                }}
              >
                {config.bookTitle || 'Tiêu đề giáo trình TOEIC 1012'}
              </h1>
              {(config.author || config.publishDate) && (
                <p
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(Math.max(8.8, typo.metaPt + 0.5)),
                    color: '#444444',
                    margin: `${6 * effectiveScale}px 0 0`,
                    lineHeight: 1.5,
                  }}
                >
                  {[config.author, config.publishDate].filter(Boolean).join(' · ')}
                </p>
              )}
            </section>
          );
        }
        if (tpl === 'th-comic-green') {
          const ink = isBwPhotocopy ? '#111111' : '#14532D';
          const bg = isBwPhotocopy ? '#262626' : '#15803D';
          const sh = isBwPhotocopy ? '#888888' : '#86EFAC';
          return (
            <section
              key={key}
              title={canEdit ? 'Nhấp để chỉnh sửa khối mở đầu chuyên đề' : undefined}
              onClick={editOpeningHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: bg,
                color: '#FFFFFF',
                border: `${2 * effectiveScale}px solid ${ink}`,
                borderRadius: `${12 * effectiveScale}px`,
                boxShadow: `${4 * effectiveScale}px ${4 * effectiveScale}px 0px ${sh}`,
                padding: `${6.5 * effectiveScale}px ${12 * effectiveScale}px`,
                marginBottom: `${9 * effectiveScale}px`,
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: `${8 * effectiveScale}px`,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt),
                    lineHeight: 1.2,
                    fontWeight: 800,
                    color: '#FFFFFF',
                    margin: 0,
                  }}
                >
                  {config.bookTitle || 'Tiêu đề chuyên đề'}
                </h1>
                {(config.author || config.publishDate) && (
                  <p
                    style={{
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(Math.max(8, typo.metaPt)),
                      color: isBwPhotocopy ? '#E5E7EB' : '#DCFCE7',
                      margin: `${2 * effectiveScale}px 0 0`,
                      lineHeight: 1.25,
                    }}
                  >
                    {[config.author, config.publishDate].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              {!config.showCoverPage &&
                config.logoEnabled &&
                config.logoDataUrl &&
                config.logoPlacement !== 'header-right' && (
                  <img
                    src={config.logoDataUrl}
                    alt="Logo"
                    style={{
                      height: mm(Math.min(11, (config.logoHeightMm ?? 7.5) * 1.2)),
                      width: 'auto',
                      objectFit: 'contain',
                      flexShrink: 0,
                      backgroundColor: '#FFFFFF',
                      borderRadius: `${6 * effectiveScale}px`,
                      padding: `${2 * effectiveScale}px`,
                    }}
                  />
                )}
            </section>
          );
        }
        return (
          <section
            key={key}
            title={canEdit ? 'Nhấp để chỉnh sửa khối mở đầu chuyên đề' : undefined}
            onClick={editOpeningHandler}
            className={hoverEditClass}
            style={{
              textAlign: 'center',
              borderTop: `${1.2 * effectiveScale}pt solid ${primaryCol}`,
              borderBottom: `${1.2 * effectiveScale}pt solid ${primaryCol}`,
              padding: `${mm(4.5)} ${mm(3)}`,
              marginBottom: mm(5.5),
            }}
          >
            {!config.showCoverPage &&
              config.logoEnabled &&
              config.logoDataUrl &&
              config.logoPlacement !== 'header-right' && (
                <div className="flex justify-center" style={{ marginBottom: mm(2.5) }}>
                  <img
                    src={config.logoDataUrl}
                    alt="Logo"
                    style={{
                      height: mm(Math.min(22, (config.logoHeightMm ?? 7.5) * 1.8)),
                      width: 'auto',
                      objectFit: 'contain',
                    }}
                  />
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: chapterTitleCol,
                  margin: `0 0 ${mm(2)}`,
                }}
              >
                {config.bookTitle || 'Tiêu đề chuyên đề'}
              </h1>
            {config.author && (
              <p
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.bodyPt * 0.96),
                  fontStyle: 'italic',
                  color: primaryCol,
                  margin: `0 0 ${mm(1)}`,
                }}
              >
                {config.author}
              </p>
            )}
            {config.publishDate && (
              <p
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.metaPt + 1),
                  color: subTextCol,
                  margin: 0,
                }}
              >
                {config.publishDate}
              </p>
            )}
          </section>
        );
      }

      case 'summary': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        if (tpl === 'toeic-1012') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa phần Tóm tắt' : undefined}
              onClick={(e) =>
                startEdit(e, {
                  key,
                  title: frag.block.title,
                  body: frag.block.lines.join('\n'),
                  multiline: true,
                  allowAlign: true,
                  align: frag.block.align,
                  onSave: ({ title, body, align }) => {
                    const cleanTitle = (title ?? '').replace(/[\[\]]/g, '').trim();
                    const tag =
                      cleanTitle && cleanTitle !== 'Tóm tắt'
                        ? `[Tóm tắt: ${cleanTitle}]`
                        : '[Tóm tắt]';
                    const contentLines = body
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean);
                    const alignLine = align ? [alignmentToTag(align)] : [];
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                      ...alignLine,
                      tag,
                      ...contentLines,
                    ]);
                  },
                })
              }
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: isFirstOnPage ? 0 : `${16 * effectiveScale}px`,
                marginBottom: `${18 * effectiveScale}px`,
                padding: 0,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {frag.block.title && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.bodyPt),
                    fontWeight: 700,
                    color: '#111111',
                    marginBottom: `${4 * effectiveScale}px`,
                    lineHeight: 1.4,
                  }}
                >
                  {frag.block.title}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.bodyPt),
                  lineHeight: Math.max(1.65, config.lineHeight),
                  color: '#111111',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i} style={{ marginBottom: `${3 * effectiveScale}px` }}>
                    {renderText(l, '#111111')}
                  </div>
                ))}
              </div>
            </aside>
          );
        }
        if (tpl === 'th-comic-green') {
          const ink = isBwPhotocopy ? '#111111' : '#14532D';
          const dashCol = isBwPhotocopy ? '#333333' : '#16A34A';
          const tabBg = isBwPhotocopy ? '#262626' : '#15803D';
          const bgCol = isBwPhotocopy ? '#FFFFFF' : '#F0FDF4';
          const shCol = isBwPhotocopy ? '#888888' : '#86EFAC';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa hộp Tóm tắt' : undefined}
              onClick={(e) =>
                startEdit(e, {
                  key,
                  title: frag.block.title,
                  body: frag.block.lines.join('\n'),
                  multiline: true,
                  allowAlign: true,
                  align: frag.block.align,
                  onSave: ({ title, body, align }) => {
                    const cleanTitle = (title ?? '').replace(/[\[\]]/g, '').trim();
                    const tag =
                      cleanTitle && cleanTitle !== 'Tóm tắt'
                        ? `[Tóm tắt: ${cleanTitle}]`
                        : '[Tóm tắt]';
                    const contentLines = body
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean);
                    const alignLine = align ? [alignmentToTag(align)] : [];
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                      ...alignLine,
                      tag,
                      ...contentLines,
                    ]);
                  },
                })
              }
              className={`relative ${hoverEditClass}`}
              style={{
                width: '100%',
                marginTop: `${8 * effectiveScale}px`,
                marginBottom: `${8 * effectiveScale}px`,
                backgroundColor: bgCol,
                backgroundImage: !isBwPhotocopy
                  ? 'radial-gradient(#CBD5E1 0.8px, transparent 0.8px)'
                  : undefined,
                backgroundSize: !isBwPhotocopy
                  ? `${14 * effectiveScale}px ${14 * effectiveScale}px`
                  : undefined,
                border: `${2 * effectiveScale}px dashed ${dashCol}`,
                borderRadius: `${12 * effectiveScale}px`,
                padding: `${10 * effectiveScale}px ${10 * effectiveScale}px ${7 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: `${-9 * effectiveScale}px`,
                  left: `${12 * effectiveScale}px`,
                  display: 'inline-block',
                  backgroundColor: tabBg,
                  color: '#FFFFFF',
                  border: `${1.5 * effectiveScale}px solid ${ink}`,
                  borderRadius: `${7 * effectiveScale}px`,
                  boxShadow: `${2 * effectiveScale}px ${2 * effectiveScale}px 0px ${shCol}`,
                  padding: `${1 * effectiveScale}px ${8 * effectiveScale}px`,
                  fontFamily: pairing.headingCss,
                  fontSize: pt(Math.max(8, typo.boxPt - 0.5)),
                  fontWeight: 700,
                  lineHeight: 1.25,
                }}
              >
                ✦ {frag.block.title || 'Tóm tắt nhanh'}
              </span>
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.32,
                  color: ink,
                  textAlign: frag.block.align ?? 'left',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.length > 0 ? (
                  frag.block.lines.map((line, lIdx) => (
                    <div key={lIdx}>{renderText(line, ink)}</div>
                  ))
                ) : (
                  <div style={{ fontStyle: 'italic', color: subTextCol }}>
                    {canEdit ? 'Nhấp để nhập nội dung tóm tắt...' : ''}
                  </div>
                )}
              </div>
            </aside>
          );
        }
        return (
          <aside
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa hộp Tóm tắt' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                title: frag.block.title,
                body: frag.block.lines.join('\n'),
                multiline: true,
                allowAlign: true,
                align: frag.block.align,
                onSave: ({ title, body, align }) => {
                  const cleanTitle = (title ?? '').replace(/[\[\]]/g, '').trim();
                  const tag =
                    cleanTitle && cleanTitle !== 'Tóm tắt'
                      ? `[Tóm tắt: ${cleanTitle}]`
                      : '[Tóm tắt]';
                  const contentLines = body
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const alignLine = align ? [alignmentToTag(align)] : [];
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    ...alignLine,
                    tag,
                    ...contentLines,
                  ]);
                },
              })
            }
            className={hoverEditClass}
            style={{
              width: '88%',
              margin: `0 auto ${mm(5.5)}`,
              backgroundColor: boxBgCol,
              border: `${0.75 * effectiveScale}pt solid ${borderCol}`,
              borderRadius: 0,
              padding: `${mm(3.6)} ${mm(5)}`,
              textAlign: frag.block.align ?? 'left',
            }}
          >
            <div
              style={{
                fontFamily: pairing.headingCss,
                fontSize: pt(typo.bodyPt),
                fontWeight: 700,
                textAlign: frag.block.align ?? 'center',
                color: primaryCol,
                marginBottom: mm(1.8),
              }}
            >
              {frag.block.title}
            </div>
            <div
              style={{
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.boxPt),
                lineHeight: 1.35,
                color: textCol,
                textAlign: frag.block.align ?? 'justify',
                fontVariantNumeric: bodyTabular,
              }}
            >
              {frag.block.lines.length > 0 ? (
                frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, textCol)}</div>
                ))
              ) : (
                <div style={{ fontStyle: 'italic', color: subTextCol, textAlign: 'center' }}>
                  {canEdit ? 'Nhấp để nhập nội dung tóm tắt...' : ''}
                </div>
              )}
            </div>
          </aside>
        );
      }

      case 'chapter': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const unitNumMatch =
          frag.block.chapterLabel.match(/(\d+)/) ||
          frag.block.chapterLabel.match(/\b([IVXLC]+)\b/);
        const padNum = String(unitNumMatch ? unitNumMatch[1] : frag.block.chapterIndex).padStart(2, '0');
        const chapPad = String(frag.block.chapterIndex).padStart(2, '0');
        const defaultVisibleChapLabel =
          tpl === 'us-academic'
            ? `CHƯƠNG / UNIT ${padNum}`
            : tpl === 'swiss-grid'
            ? `SECTION ${padNum}`
            : tpl === 'uk-editorial'
            ? `Chapter ${padNum}`
            : tpl === 'korea'
            ? `UNIT ${padNum}`
            : tpl === 'china-b'
            ? `BÀI ${chapPad}`
            : tpl === 'russia'
            ? `§ ${frag.block.chapterIndex} · ${frag.block.chapterLabel.toUpperCase()}`
            : tpl === 'th-cheatsheet'
            ? `CHƯƠNG ${chapPad}`
            : tpl === 'th-shortnote'
            ? `UNIT ${padNum}`
            : tpl === 'th-kawaii'
            ? `✦ ${frag.block.chapterLabel} ♡`
            : tpl === 'finland'
            ? `CHỦ ĐỀ ${padNum}`
            : tpl === 'denmark'
            ? `KAPITEL ${padNum}`
            : tpl === 'belgium'
            ? `CHƯƠNG ${padNum}`
            : tpl === 'brazil'
            ? `CAPÍTULO ${padNum}`
            : tpl === 'uk'
            ? `CHAPTER ${padNum}`
            : tpl === 'france'
            ? `CHAPITRE ${padNum}`
            : tpl === 'germany'
            ? `KAPITEL ${padNum}`
            : tpl === 'switzerland'
            ? `SECTION ${padNum}`
            : tpl === 'singapore'
            ? `UNIT ${padNum}`
            : tpl === 'sweden'
            ? `KAPITEL ${padNum}`
            : tpl === 'italy'
            ? `TAVOLA ${padNum}`
            : tpl === 'spain'
            ? `TEMA ${padNum}`
            : tpl === 'australia'
            ? `MODULE ${padNum}`
            : tpl === 'netherlands'
            ? `[${padNum}]`
            : tpl === 'taiwan'
            ? `卷 ${padNum}`
            : tpl === 'india'
            ? `CHAPTER ${padNum}`
            : tpl === 'usa' || tpl === 'thailand' || tpl === 'th-comic' || (!tpl && config.chapterStyle !== 'numbered-outline')
            ? frag.block.chapterLabel.toUpperCase()
            : !tpl && config.chapterStyle === 'numbered-outline'
            ? `${frag.block.outlineNumber}.`
            : frag.block.chapterLabel;

        const visibleChapLabel =
          frag.block.customLabel !== undefined
            ? frag.block.customLabel
            : defaultVisibleChapLabel;

        const editChapterHandler = (e: React.MouseEvent) =>
          startEdit(e, {
            key,
            title: visibleChapLabel,
            body: frag.block.title,
            fieldLabels: {
              title: 'STT / Nhãn chương (để trống để ẩn)',
              body: 'Tên chương',
            },
            multiline: false,
            allowAlign: true,
            allowJustify: false,
            align: frag.block.align,
            extraActions:
              frag.block.customLabel !== undefined && onUpdateBlockLines
                ? [
                    {
                      label: 'Khôi phục nhãn gốc',
                      onClick: () => {
                        const prefix = frag.block.align ? `${alignmentToTag(frag.block.align)} ` : '';
                        onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                          `${prefix}Chương ${frag.block.chapterIndex}: ${frag.block.title}`,
                        ]);
                      },
                    },
                  ]
                : undefined,
            onSave: ({ title, body, align }) => {
              const enteredLabel = (title ?? '').trim();
              const cleanBody = body.trim();
              const prefix = align ? `${alignmentToTag(align)} ` : '';
              if (
                frag.block.customLabel === undefined &&
                enteredLabel === defaultVisibleChapLabel
              ) {
                if (config.chapterStyle === 'numbered-outline' && /^\d+\.?$/.test(enteredLabel)) {
                  const nVal = enteredLabel.replace(/\.+$/, '');
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    `${prefix}${nVal}. ${cleanBody}`,
                  ]);
                  return;
                }
                if (/^(Chương|CHƯƠNG|Unit|UNIT|Bài|BÀI|Phần|PHẦN)\s+[0-9IVXLC]+$/i.test(enteredLabel)) {
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    `${prefix}${enteredLabel}: ${cleanBody}`,
                  ]);
                  return;
                }
              }
              onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                `${prefix}[Nhãn: ${enteredLabel}] ${cleanBody}`,
              ]);
            },
          });

        // --- International Template Chapter Headers ---
        if (tpl === 'korea') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#EFF6FF',
                borderRadius: mm(4.2),
                padding: `${mm(4.5)} ${mm(5)}`,
                marginBottom: mm(5.5),
                display: 'flex',
                alignItems: 'flex-start',
                gap: mm(4),
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    backgroundColor: primaryCol,
                    color: '#FFFFFF',
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8.5),
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    padding: `${mm(1.3)} ${mm(3.2)}`,
                    borderRadius: '9999px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    marginTop: mm(0.8),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0, textAlign: frag.block.align ?? 'left' }}>
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt),
                    lineHeight: 1.25,
                    fontWeight: 700,
                    color: chapterTitleCol,
                    margin: `0 0 ${mm(1.8)}`,
                  }}
                >
                  {renderText(frag.block.title, chapterTitleCol)}
                </h1>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: `${mm(1)} ${mm(3.5)}`,
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.metaPt),
                    color: '#475569',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: mm(1) }}>
                    <Check size={Math.max(10, 11 * effectiveScale)} style={{ color: primaryCol }} />
                    <span>{config.author || 'Hệ thống hóa kiến thức trọng tâm'}</span>
                  </span>
                  {config.subtitle && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: mm(1) }}>
                      <Check size={Math.max(10, 11 * effectiveScale)} style={{ color: accentCol }} />
                      <span>{config.subtitle}</span>
                    </span>
                  )}
                </div>
              </div>
            </header>
          );
        }

        if (tpl === 'usa') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: primaryCol,
                color: '#FFFFFF',
                borderBottom: `${3 * effectiveScale}px solid ${accentCol}`,
                padding: `${mm(4.5)} ${mm(5)}`,
                marginBottom: mm(5.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8.5),
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#CBD5E1',
                    marginBottom: mm(1),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.2,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  color: '#FFFFFF',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#FFFFFF')}
              </h1>
            </header>
          );
        }

        if (tpl === 'china-a') {
          const sealKey = `chinaASeal:${key}`;
          const defaultSeal =
            frag.block.customLabel !== undefined
              ? frag.block.customLabel
              : `BÀI ${chapPad}`;
          const sealText = getFmt(sealKey, defaultSeal);
          const sealParts = sealText.trim().split(/\s+/);
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                paddingTop: isFirstOnPage ? mm(2) : mm(4),
                marginBottom: mm(6),
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: mm(3.5), marginBottom: mm(3) }}>
                {(sealText || (!isPrintMode && canEdit)) && (
                  <div
                    className={`relative ${hoverEditClass} ${!sealText ? 'opacity-25 hover:opacity-100' : ''}`}
                    title={canEdit ? 'Nhấp để sửa chữ trong con dấu đỏ' : undefined}
                    onClick={(e) => startFormatLabelEdit(e, sealKey, defaultSeal, 'Chữ trong con dấu đỏ (để trống để ẩn)')}
                    style={{
                      minWidth: mm(7.8),
                      height: mm(7.8),
                      padding: `0 ${mm(1)}`,
                      backgroundColor: '#B83227',
                      color: '#FCFBF7',
                      border: `${1 * effectiveScale}px solid #8E231A`,
                      outline: `${1 * effectiveScale}px solid #B83227`,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(8.5),
                      fontWeight: 700,
                      lineHeight: 1.05,
                      flexShrink: 0,
                      borderRadius: '2px',
                      cursor: canEdit ? 'pointer' : undefined,
                    }}
                  >
                    {sealText ? (
                      sealParts.length === 2 ? (
                        <>
                          <span style={{ fontSize: pt(6.5), opacity: 0.9 }}>{sealParts[0]}</span>
                          <span>{sealParts[1]}</span>
                        </>
                      ) : (
                        <span>{sealText}</span>
                      )
                    ) : (
                      <span style={{ fontSize: pt(6) }}>Dấu</span>
                    )}
                    {renderFmtPopover(sealKey, 'left')}
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0, textAlign: frag.block.align ?? 'left' }}>
                  {visibleChapLabel && (
                    <div
                      style={{
                        fontFamily: pairing.bodyCss,
                        fontSize: pt(8.5),
                        letterSpacing: '0.12em',
                        color: '#B83227',
                        marginBottom: mm(0.6),
                      }}
                    >
                      {visibleChapLabel}
                    </div>
                  )}
                  <h1
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.h1Pt),
                      lineHeight: 1.25,
                      fontWeight: 700,
                      color: chapterTitleCol,
                      margin: 0,
                    }}
                  >
                    {renderText(frag.block.title, chapterTitleCol)}
                  </h1>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: mm(1.5) }}>
                <div style={{ flex: 1, height: `${0.75 * effectiveScale}pt`, backgroundColor: '#C5B49A' }} />
                <span style={{ color: '#B83227', fontSize: pt(7), lineHeight: 1 }}>●</span>
              </div>
            </header>
          );
        }

        if (tpl === 'china-b') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                marginBottom: mm(4.5),
                borderBottom: `${1.5 * effectiveScale}px solid ${primaryCol}`,
                backgroundColor: '#EFF6FF',
                display: 'flex',
                alignItems: 'stretch',
                overflow: 'hidden',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    backgroundColor: primaryCol,
                    color: '#FFFFFF',
                    padding: `${mm(2.4)} ${mm(5)} ${mm(2.4)} ${mm(4)}`,
                    transform: 'skewX(-14deg)',
                    marginLeft: `-${mm(1.8)}`,
                    display: 'flex',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      transform: 'skewX(14deg)',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(9.5),
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                </div>
              )}
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: `${mm(2)} ${mm(3.5)}`,
                  display: 'flex',
                  alignItems: 'center',
                  textAlign: frag.block.align ?? 'left',
                }}
              >
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt * 0.92),
                    lineHeight: 1.25,
                    fontWeight: 800,
                    color: '#0F172A',
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, '#0F172A')}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'canada') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                paddingTop: isFirstOnPage ? mm(1) : mm(3),
                marginBottom: mm(5.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8.5),
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#C83E37',
                    marginBottom: mm(1.5),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.22,
                  fontWeight: 700,
                  color: '#1E4D3B',
                  margin: `0 0 ${mm(3.5)}`,
                }}
              >
                {renderText(frag.block.title, '#1E4D3B')}
              </h1>
              <div style={{ height: `${0.75 * effectiveScale}pt`, backgroundColor: '#D6D0C4', width: '100%' }} />
            </header>
          );
        }

        if (tpl === 'russia') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                textAlign: frag.block.align ?? 'center',
                marginBottom: mm(5.5),
              }}
            >
              <div style={{ borderTop: `${2 * effectiveScale}px solid ${primaryCol}`, paddingTop: `${1.5 * effectiveScale}px` }}>
                <div
                  style={{
                    borderTop: `${0.75 * effectiveScale}px solid ${primaryCol}`,
                    padding: `${mm(3.2)} ${mm(2)}`,
                    borderBottom: `${0.75 * effectiveScale}px solid ${primaryCol}`,
                  }}
                >
                  {visibleChapLabel && (
                    <div
                      style={{
                        fontFamily: pairing.bodyCss,
                        fontSize: pt(9),
                        fontWeight: 700,
                        letterSpacing: '0.12em',
                        color: accentCol,
                        marginBottom: mm(1),
                      }}
                    >
                      {visibleChapLabel}
                    </div>
                  )}
                  <h1
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.h1Pt),
                      lineHeight: 1.25,
                      fontWeight: 900,
                      color: chapterTitleCol,
                      margin: 0,
                    }}
                  >
                    {renderText(frag.block.title, chapterTitleCol)}
                  </h1>
                </div>
              </div>
              <div style={{ borderTop: `${2 * effectiveScale}px solid ${primaryCol}`, marginTop: `${1.5 * effectiveScale}px` }} />
            </header>
          );
        }

        if (tpl === 'thailand') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                marginBottom: mm(5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    display: 'inline-block',
                    backgroundColor: '#06D6A0',
                    color: '#1E293B',
                    border: `${1.4 * effectiveScale}px solid #1E293B`,
                    borderRadius: '9999px',
                    padding: `${mm(0.5)} ${mm(2.8)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(8.5),
                    fontWeight: 800,
                    marginBottom: mm(1.6),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <div className="relative inline-block w-full">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 320 26"
                  preserveAspectRatio="none"
                  style={{
                    position: 'absolute',
                    left: 0,
                    bottom: mm(0.4),
                    width: '86%',
                    height: mm(4.8),
                    zIndex: 0,
                    pointerEvents: 'none',
                  }}
                >
                  <path
                    d="M2,16 Q85,6 170,15 T316,12"
                    fill="none"
                    stroke="#FFD166"
                    strokeWidth="16"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                </svg>
                <h1
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt * 1.05),
                    lineHeight: 1.25,
                    fontWeight: 800,
                    color: '#1E293B',
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, '#1E293B')}
                </h1>
              </div>
            </header>
          );
        }
        if (tpl === 'us-academic') {
          const navyInk = isBwPhotocopy ? '#383838' : '#1E3A8A';
          const accentInk = isBwPhotocopy ? '#111111' : '#DC2626';
          const titleInk = isBwPhotocopy ? '#000000' : '#0F172A';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(1),
                marginBottom: mm(5.5),
                borderBottom: `${1.5 * effectiveScale}px solid ${navyInk}`,
                paddingBottom: mm(3),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  backgroundColor: navyInk,
                  color: '#FFFFFF',
                  borderRadius: mm(1.1),
                  padding: `${mm(1.3)} ${mm(3.4)}`,
                  fontFamily: pairing.headingCss,
                  fontSize: pt(8.4),
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  marginBottom: mm(2.6),
                }}
              >
                {visibleChapLabel || `CHƯƠNG / UNIT ${padNum}`}
              </div>
              <div className="flex items-baseline gap-3">
                <span
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt * 1.55),
                    lineHeight: 0.95,
                    fontWeight: 800,
                    color: accentInk,
                    fontVariantNumeric: 'tabular-nums',
                    flexShrink: 0,
                  }}
                >
                  {padNum}
                </span>
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt * 1.04),
                    lineHeight: 1.2,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.02em',
                    color: titleInk,
                    margin: 0,
                    flex: 1,
                  }}
                >
                  {renderText(frag.block.title, titleInk, true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'swiss-grid') {
          const blackInk = '#18181B';
          const swissRed = isBwPhotocopy ? '#18181B' : '#E11D48';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                display: 'grid',
                gridTemplateColumns: '25% 1fr',
                columnGap: mm(4.5),
                alignItems: 'start',
                borderTop: `${1 * effectiveScale}px solid ${blackInk}`,
                borderBottom: `${1 * effectiveScale}px solid ${blackInk}`,
                paddingTop: mm(3.5),
                paddingBottom: mm(4),
                marginTop: mm(1),
                marginBottom: mm(5.5),
                borderRadius: 0,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(36),
                  lineHeight: 0.92,
                  fontWeight: 800,
                  color: swissRed,
                  letterSpacing: '-0.04em',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {padNum}
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  aria-hidden="true"
                  style={{
                    width: mm(14),
                    height: `${3 * effectiveScale}px`,
                    backgroundColor: swissRed,
                    marginBottom: mm(2),
                  }}
                />
                {visibleChapLabel && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(7.8),
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: isBwPhotocopy ? '#3F3F46' : '#52525B',
                      marginBottom: mm(1),
                    }}
                  >
                    {visibleChapLabel}
                  </div>
                )}
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt * 1.08),
                    lineHeight: 1.18,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: blackInk,
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, blackInk, true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'uk-editorial') {
          const oxfordGreen = isBwPhotocopy ? '#222222' : '#163A32';
          const bronzeInk = isBwPhotocopy ? '#1F2937' : '#B45309';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                borderTop: `${3 * effectiveScale}px double ${oxfordGreen}`,
                borderBottom: `${3 * effectiveScale}px double ${oxfordGreen}`,
                paddingTop: mm(3.8),
                paddingBottom: mm(3.8),
                marginTop: mm(1.5),
                marginBottom: mm(5.5),
                textAlign: frag.block.align ?? 'center',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(9.2),
                    fontWeight: 700,
                    fontStyle: 'italic',
                    letterSpacing: '0.08em',
                    color: bronzeInk,
                    marginBottom: mm(1.4),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt * 1.05),
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: oxfordGreen,
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, oxfordGreen, true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'th-shortnote') {
          const purpleInk = isBwPhotocopy ? '#111111' : '#6D28D9';
          const coralInk = isBwPhotocopy ? '#111111' : '#EC4899';
          const borderPurple = isBwPhotocopy ? '#111111' : '#8B5CF6';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                marginTop: mm(1),
                marginBottom: mm(5),
                paddingBottom: mm(3.2),
                borderBottom: `${1.5 * effectiveScale}px dashed ${borderPurple}`,
                display: 'flex',
                alignItems: 'center',
                gap: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '9999px',
                  padding: `${mm(1.2)} ${mm(3.4)}`,
                  backgroundColor: isBwPhotocopy ? '#FFFFFF' : coralInk,
                  border: isBwPhotocopy ? `${1.5 * effectiveScale}px solid #111111` : 'none',
                  color: isBwPhotocopy ? '#111111' : '#FFFFFF',
                  fontFamily: pairing.headingCss,
                  fontSize: pt(8.6),
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  flexShrink: 0,
                }}
              >
                {visibleChapLabel || `UNIT ${padNum}`}
              </span>
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt * 1.02),
                  lineHeight: 1.28,
                  fontWeight: 700,
                  color: purpleInk,
                  margin: 0,
                  flex: 1,
                }}
              >
                <span
                  style={{
                    background: isBwPhotocopy
                      ? 'linear-gradient(transparent 78%, #D4D4D8 78%)'
                      : 'linear-gradient(transparent 58%, #EDE9FE 58%)',
                    padding: `0 ${mm(0.8)}`,
                    borderRadius: mm(1),
                  }}
                >
                  {renderText(frag.block.title, purpleInk, true)}
                </span>
              </h1>
            </header>
          );
        }

        if (tpl === 'th-comic') {
          const epKey = `thComicEp:${key}`;
          const defaultEp = `EP.${chapPad}`;
          const epText = getFmt(epKey, defaultEp);
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                marginTop: mm(2),
                marginBottom: mm(5.5),
                display: 'flex',
                alignItems: 'center',
                gap: mm(3),
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  backgroundColor: '#FFFFFF',
                  border: `${2 * effectiveScale}px solid #0F172A`,
                  boxShadow: `${4 * effectiveScale}px ${4 * effectiveScale}px 0px #0F172A`,
                  transform: 'skewX(-4deg)',
                  padding: `${mm(3)} ${mm(4.5)}`,
                  textAlign: frag.block.align ?? 'left',
                }}
              >
                <div style={{ transform: 'skewX(4deg)' }}>
                  {visibleChapLabel && (
                    <div
                      style={{
                        display: 'inline-block',
                        backgroundColor: '#EF4444',
                        color: '#FFFFFF',
                        border: `${1.4 * effectiveScale}px solid #0F172A`,
                        padding: `${mm(0.3)} ${mm(2.2)}`,
                        fontFamily: pairing.headingCss,
                        fontSize: pt(8),
                        fontWeight: 800,
                        letterSpacing: '0.06em',
                        marginBottom: mm(1),
                      }}
                    >
                      {visibleChapLabel}
                    </div>
                  )}
                  <h1
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.h1Pt * 1.02),
                      lineHeight: 1.2,
                      fontWeight: 800,
                      color: '#0F172A',
                      margin: 0,
                    }}
                  >
                    {renderText(frag.block.title, '#0F172A', true)}
                  </h1>
                </div>
              </div>
              {(epText || (!isPrintMode && canEdit)) && (
                <div
                  title={canEdit ? 'Nhấp để sửa huy hiệu EP' : undefined}
                  onClick={(e) => startFormatLabelEdit(e, epKey, defaultEp, 'Chữ trên huy hiệu (để trống để ẩn)')}
                  className={`${hoverEditClass} ${!epText ? 'opacity-25 hover:opacity-100' : ''}`}
                  style={{
                    position: 'relative',
                    width: mm(15),
                    height: mm(15),
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: canEdit ? 'pointer' : undefined,
                  }}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 64 64"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                  >
                    <polygon
                      points="32,2 39,14 53,9 49,23 62,28 51,38 58,51 44,49 41,62 31,52 20,61 19,47 5,48 14,36 4,26 17,22 14,8 27,14"
                      fill="#FACC15"
                      stroke="#0F172A"
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      textAlign: 'center',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(8),
                      fontWeight: 800,
                      lineHeight: 1.05,
                      color: '#0F172A',
                      transform: 'rotate(-6deg)',
                    }}
                  >
                    {epText || 'EP'}
                  </div>
                  {renderFmtPopover(epKey, 'right')}
                </div>
              )}
            </header>
          );
        }

        if (tpl === 'th-kawaii') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                background: 'linear-gradient(135deg, #FCE7F3 0%, #FFF9FB 55%, #E0F2FE 100%)',
                border: `${2 * effectiveScale}px solid #FBCFE8`,
                borderRadius: mm(5.5),
                padding: `${mm(4.5)} ${mm(5)}`,
                marginBottom: mm(5.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 48 32"
                style={{
                  position: 'absolute',
                  right: mm(4.5),
                  top: mm(3),
                  width: mm(11),
                  height: mm(7.5),
                  opacity: 0.9,
                  pointerEvents: 'none',
                }}
              >
                <path
                  d="M12,26 H37 C41.4,26 45,22.6 45,18.4 C45,14.5 42,11.3 38.2,10.9 C36.9,5.8 32.2,2 26.6,2 C20.4,2 15.3,6.7 14.7,12.7 C14.1,12.5 13.5,12.4 12.8,12.4 C8,12.4 4,16.1 4,20.8 C4,23.8 7.5,26 12,26 Z"
                  fill="#FFFFFF"
                  stroke="#BAE6FD"
                  strokeWidth="2.2"
                />
              </svg>
              {visibleChapLabel && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: mm(1.2),
                    backgroundColor: '#FFFFFF',
                    border: `${1.5 * effectiveScale}px solid #F9A8D4`,
                    borderRadius: '9999px',
                    padding: `${mm(0.5)} ${mm(3)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(8.5),
                    fontWeight: 700,
                    color: '#EC4899',
                    marginBottom: mm(1.6),
                  }}
                >
                  <span>{visibleChapLabel}</span>
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: '#BE185D',
                  margin: 0,
                  paddingRight: mm(10),
                }}
              >
                {renderText(frag.block.title, '#BE185D', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'th-cheatsheet') {
          const darkInk = '#0F172A';
          const orangeAccent = isBwPhotocopy ? '#4D4D4D' : '#EA580C';
          const shadowCol = isBwPhotocopy ? '#111111' : '#EA580C';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                display: 'flex',
                alignItems: 'stretch',
                border: `${2 * effectiveScale}px solid ${darkInk}`,
                borderRadius: mm(1.1),
                boxShadow: `${4 * effectiveScale}px ${4 * effectiveScale}px 0px ${shadowCol}`,
                backgroundColor: '#FFFFFF',
                marginTop: mm(1),
                marginBottom: mm(5.5),
                overflow: 'hidden',
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  backgroundColor: orangeAccent,
                  color: '#FFFFFF',
                  borderRight: `${2 * effectiveScale}px solid ${darkInk}`,
                  padding: `${mm(2.8)} ${mm(4)}`,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  flexShrink: 0,
                  minWidth: mm(20),
                }}
              >
                <span
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(7.2),
                    fontWeight: 800,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    opacity: 0.92,
                  }}
                >
                  {visibleChapLabel || 'CHƯƠNG'}
                </span>
                <span
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt * 1.15),
                    lineHeight: 1.05,
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {padNum}
                </span>
              </div>
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: `${mm(3)} ${mm(4.2)}`,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt),
                    lineHeight: 1.22,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    color: darkInk,
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, darkInk, true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'toeic-1012') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: isFirstOnPage ? 0 : `${20 * effectiveScale}px`,
                marginBottom: `${14 * effectiveScale}px`,
                padding: 0,
                textAlign: frag.block.align ?? 'left',
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8.5, typo.metaPt + 0.5)),
                    fontWeight: 600,
                    color: '#444444',
                    letterSpacing: '0.04em',
                    marginBottom: `${3 * effectiveScale}px`,
                    lineHeight: 1.3,
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.32,
                  fontWeight: 800,
                  color: '#111111',
                  margin: 0,
                  borderBottom: 'none',
                }}
              >
                {renderText(frag.block.title, '#111111', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'vn-textbook') {
          const vnBlue = isBwPhotocopy ? '#1F1F1F' : '#0B5ED7';
          const vnOrange = isBwPhotocopy ? '#333333' : '#D9480F';
          const vnBorder = isBwPhotocopy ? '#555555' : '#BFDBFE';
          const bodyInk = isBwPhotocopy ? '#000000' : '#1E293B';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề bài học' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(2.5),
                marginBottom: mm(4.2),
                borderTop: `${2.8 * effectiveScale}px solid ${vnBlue}`,
                borderBottom: `${1 * effectiveScale}px solid ${vnBorder}`,
                paddingTop: mm(2.4),
                paddingBottom: mm(2.4),
                textAlign: frag.block.align ?? 'left',
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8.5, typo.metaPt + 0.5)),
                    fontWeight: 800,
                    color: vnOrange,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    marginBottom: mm(1),
                    lineHeight: 1.25,
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.28,
                  fontWeight: 800,
                  color: vnBlue,
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, vnBlue, true)}
              </h1>
              <div
                style={{
                  marginTop: mm(1.2),
                  fontSize: pt(Math.max(7.8, typo.metaPt)),
                  color: bodyInk,
                  opacity: 0.72,
                  fontFamily: pairing.bodyCss,
                }}
              >
                Giáo khoa chuẩn chương trình Việt Nam
              </div>
            </header>
          );
        }

        if (tpl === 'vn-university') {
          const vnRed = isBwPhotocopy ? '#111111' : '#8C1D18';
          const ink = isBwPhotocopy ? '#000000' : '#1C1917';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(3),
                marginBottom: mm(5),
                paddingTop: mm(2.8),
                paddingBottom: mm(3),
                borderTop: `${0.9 * effectiveScale}px solid ${vnRed}`,
                borderBottom: `${2.8 * effectiveScale}px double ${vnRed}`,
                textAlign: frag.block.align ?? 'center',
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(9, typo.metaPt + 0.8)),
                    fontWeight: 700,
                    color: vnRed,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    marginBottom: mm(1.2),
                    lineHeight: 1.3,
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.32,
                  fontWeight: 900,
                  color: ink,
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, ink, true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'vn-exam') {
          const vnGreen = isBwPhotocopy ? '#1A1A1A' : '#0F5132';
          const vnCrimson = isBwPhotocopy ? '#333333' : '#B91C1C';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề chuyên đề' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(2),
                marginBottom: mm(4),
                backgroundColor: vnGreen,
                borderBottom: `${2.5 * effectiveScale}px solid ${vnCrimson}`,
                borderRadius: `${3 * effectiveScale}px`,
                padding: `${mm(2.6)} ${mm(3.6)}`,
                textAlign: frag.block.align ?? 'left',
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8, typo.metaPt)),
                    fontWeight: 700,
                    color: isBwPhotocopy ? '#E5E5E5' : '#D1FAE5',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    marginBottom: mm(0.8),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt * 0.94),
                  lineHeight: 1.25,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#FFFFFF', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'th-comic-green') {
          const ink = isBwPhotocopy ? '#111111' : '#14532D';
          const bg = isBwPhotocopy ? '#262626' : '#15803D';
          const sh = isBwPhotocopy ? '#777777' : '#86EFAC';
          const badgeBg = isBwPhotocopy ? '#F3F4F6' : '#BBF7D0';
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: `${8 * effectiveScale}px`,
                backgroundColor: bg,
                color: '#FFFFFF',
                border: `${2 * effectiveScale}px solid ${ink}`,
                borderRadius: `${12 * effectiveScale}px`,
                boxShadow: `${4 * effectiveScale}px ${4 * effectiveScale}px 0px ${sh}`,
                padding: `${6.5 * effectiveScale}px ${11 * effectiveScale}px`,
                marginTop: isFirstOnPage ? 0 : `${4 * effectiveScale}px`,
                marginBottom: `${9 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <span
                  style={{
                    backgroundColor: badgeBg,
                    color: ink,
                    border: `${1.5 * effectiveScale}px solid ${ink}`,
                    borderRadius: `${999 * effectiveScale}px`,
                    padding: `${1.5 * effectiveScale}px ${8 * effectiveScale}px`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8, typo.boxPt - 0.8)),
                    fontWeight: 800,
                    letterSpacing: '0.03em',
                    textTransform: 'uppercase',
                    flexShrink: 0,
                    lineHeight: 1.2,
                  }}
                >
                  {visibleChapLabel}
                </span>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.2,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  margin: 0,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {renderText(frag.block.title, '#FFFFFF', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'th-classroom') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: '#1E463A',
                border: `${3.5 * effectiveScale}px solid #B45309`,
                borderRadius: mm(2.2),
                padding: `${mm(3.8)} ${mm(4.8)}`,
                marginBottom: mm(5.2),
                boxShadow: `0 ${2 * effectiveScale}px ${6 * effectiveScale}px rgba(15, 23, 42, 0.14)`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(9),
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: '#FDE047',
                    textTransform: 'uppercase',
                    marginBottom: mm(0.8),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt * 1.05),
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  margin: 0,
                  paddingBottom: mm(1.6),
                  borderBottom: `${1.4 * effectiveScale}px dashed rgba(253, 224, 71, 0.65)`,
                }}
              >
                {renderText(frag.block.title, '#FDE047', true)}
              </h1>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: mm(4),
                  bottom: `-${mm(1.2)}`,
                  display: 'flex',
                  gap: mm(1.5),
                }}
              >
                <span style={{ width: mm(5), height: mm(1.2), backgroundColor: '#FFFFFF', borderRadius: '2px' }} />
                <span style={{ width: mm(4), height: mm(1.2), backgroundColor: '#FDE047', borderRadius: '2px' }} />
              </div>
            </header>
          );
        }

        if (tpl === 'finland') {
          const finStepKey = 'finlandProgressStrip';
          const finStepLabel = getFmt(finStepKey, '● Khởi động  —  ● Khám phá  —  ○ Vận dụng');
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F0F7F8',
                border: `${1 * effectiveScale}px solid #C5E0E5`,
                borderRadius: mm(2.8),
                padding: `${mm(4.2)} ${mm(5)}`,
                marginBottom: mm(6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2"
                style={{ marginBottom: mm(2) }}
              >
                {visibleChapLabel && (
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8.5),
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: '#2A6F7B',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                )}
                {(finStepLabel !== '' || canEdit) && (
                  <span
                    className={`relative ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa thanh tiến trình bài học (để trống để ẩn)' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        finStepKey,
                        '● Khởi động  —  ● Khám phá  —  ○ Vận dụng',
                        'Thanh tiến trình học tập Phần Lan (để trống để ẩn)'
                      )
                    }
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.6),
                      fontWeight: 600,
                      color: '#D97736',
                      letterSpacing: '0.02em',
                      opacity: finStepLabel === '' ? 0.45 : 1,
                    }}
                  >
                    {finStepLabel || '(ẩn tiến trình)'}
                    {renderFmtPopover(finStepKey, 'right')}
                  </span>
                )}
              </div>
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 1),
                  lineHeight: 1.24,
                  fontWeight: 700,
                  color: '#1E293B',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#1E293B', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'denmark') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                paddingTop: mm(2.5),
                paddingBottom: mm(4.2),
                marginBottom: mm(6.5),
                borderBottom: `${0.75 * effectiveScale}pt solid #D6D1C4`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8),
                    fontWeight: 700,
                    letterSpacing: '0.16em',
                    textTransform: 'uppercase',
                    color: '#A4644B',
                    marginBottom: mm(1.6),
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 2.2),
                  lineHeight: 1.18,
                  fontWeight: 600,
                  color: '#3E5641',
                  margin: 0,
                  maxWidth: '82%',
                }}
              >
                {renderText(frag.block.title, '#3E5641', true)}
              </h1>
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '68%',
                  bottom: `-${1.2 * effectiveScale}pt`,
                  width: `${1.5 * effectiveScale}pt`,
                  height: mm(2.6),
                  backgroundColor: '#3E5641',
                }}
              />
            </header>
          );
        }

        if (tpl === 'belgium') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                marginTop: mm(3.2),
                marginBottom: mm(6),
                backgroundColor: '#FFFFFF',
                border: `${1.25 * effectiveScale}pt solid #18181B`,
                borderRadius: mm(1.2),
                padding: `${mm(5)} ${mm(4.8)} ${mm(4)} ${mm(4.8)}`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    position: 'absolute',
                    top: `-${mm(3)}`,
                    left: mm(4),
                    backgroundColor: '#E09F3E',
                    border: `${1.25 * effectiveScale}pt solid #18181B`,
                    borderRadius: mm(0.8),
                    padding: `${mm(0.6)} ${mm(2.4)}`,
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8),
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: '#18181B',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt + 0.6),
                    lineHeight: 1.24,
                    fontWeight: 800,
                    color: '#18181B',
                    margin: 0,
                    flex: 1,
                  }}
                >
                  {renderText(frag.block.title, '#18181B', true)}
                </h1>
                <span
                  aria-hidden="true"
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(15),
                    fontWeight: 800,
                    color: '#2B5B84',
                    fontVariantNumeric: 'tabular-nums',
                    flexShrink: 0,
                  }}
                >
                  {chapPad}
                </span>
              </div>
            </header>
          );
        }

        if (tpl === 'brazil') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#0E5A46',
                color: '#FFFFFF',
                borderRadius: `0 0 ${mm(7.5)} 0`,
                padding: `${mm(5.2)} ${mm(5.8)}`,
                marginBottom: mm(6.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  className="flex items-center gap-2"
                  style={{ marginBottom: mm(1.8) }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      width: mm(5.5),
                      height: `${2 * effectiveScale}px`,
                      backgroundColor: '#FBBF24',
                    }}
                  />
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8.2),
                      fontWeight: 700,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: '#FBBF24',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 3.5),
                  lineHeight: 1.12,
                  fontWeight: 600,
                  color: '#FFFFFF',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#FFFFFF', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'uk') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                textAlign: frag.block.align ?? 'center',
                borderTop: `${2 * effectiveScale}pt solid #002147`,
                borderBottom: `${0.75 * effectiveScale}pt solid #002147`,
                padding: `${mm(4.5)} ${mm(4)} ${mm(3.8)}`,
                marginBottom: mm(6.5),
                boxShadow: `inset 0 ${2 * effectiveScale}pt 0 0 #FDFCF9, inset 0 ${2.5 * effectiveScale}pt 0 0 #002147`,
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8),
                    fontWeight: 700,
                    letterSpacing: '0.2em',
                    textTransform: 'uppercase',
                    color: '#8C2D19',
                    marginBottom: mm(1.6),
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 2),
                  lineHeight: 1.2,
                  fontWeight: 700,
                  color: '#002147',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#002147', true)}
              </h1>
              <div
                aria-hidden="true"
                style={{
                  marginTop: mm(2),
                  fontSize: pt(8),
                  color: '#8C2D19',
                  letterSpacing: '0.3em',
                }}
              >
                ❖
              </div>
            </header>
          );
        }

        if (tpl === 'france') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                textAlign: frag.block.align ?? 'center',
                border: `${0.9 * effectiveScale}pt solid #1E1B18`,
                padding: mm(1.4),
                marginBottom: mm(6.8),
              }}
            >
              <div
                style={{
                  border: `${0.75 * effectiveScale}pt solid #B91C1C`,
                  padding: `${mm(4.5)} ${mm(4.5)}`,
                }}
              >
                {visibleChapLabel && (
                  <div
                    style={{
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(8.2),
                      fontWeight: 600,
                      letterSpacing: '0.22em',
                      textTransform: 'uppercase',
                      color: '#B91C1C',
                      marginBottom: mm(1.8),
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </div>
                )}
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt + 3),
                    lineHeight: 1.16,
                    fontWeight: 600,
                    color: '#1E1B18',
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, '#1E1B18', true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'germany') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                borderTop: `${4 * effectiveScale}px solid #111111`,
                borderBottom: `${1.5 * effectiveScale}px solid #111111`,
                paddingTop: mm(3.2),
                paddingBottom: mm(3.6),
                marginBottom: mm(6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                className="flex items-center justify-between gap-3"
                style={{ marginBottom: mm(2) }}
              >
                <div className="flex items-center gap-1.5">
                  <span style={{ width: mm(3.2), height: mm(3.2), backgroundColor: '#D92B2B', display: 'inline-block' }} />
                  <span style={{ width: mm(3.2), height: mm(3.2), backgroundColor: '#FACC15', display: 'inline-block' }} />
                  <span style={{ width: mm(3.2), height: mm(3.2), backgroundColor: '#1D4ED8', display: 'inline-block' }} />
                  {visibleChapLabel && (
                    <span
                      style={{
                        marginLeft: mm(1.8),
                        fontFamily: pairing.labelSansCss,
                        fontSize: pt(8),
                        fontWeight: 800,
                        letterSpacing: '0.14em',
                        textTransform: 'uppercase',
                        color: '#111111',
                      }}
                    >
                      {visibleChapLabel}
                    </span>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(18),
                    lineHeight: 1,
                    fontWeight: 800,
                    color: '#D92B2B',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {chapPad}
                </span>
              </div>
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 1.2),
                  lineHeight: 1.18,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.02em',
                  color: '#111111',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#111111', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'switzerland') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                borderTop: `${2.2 * effectiveScale}px solid #09090B`,
                borderBottom: `${0.75 * effectiveScale}pt solid #D4D4D8`,
                paddingTop: mm(3.4),
                paddingBottom: mm(4.2),
                marginBottom: mm(6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div className="grid items-baseline" style={{ gridTemplateColumns: '28% 1fr', gap: mm(4.5) }}>
                <div>
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(24),
                      lineHeight: 1,
                      fontWeight: 800,
                      color: '#E11D2E',
                      fontVariantNumeric: 'tabular-nums',
                      letterSpacing: '-0.03em',
                    }}
                  >
                    {chapPad}
                  </div>
                  {visibleChapLabel && (
                    <div
                      style={{
                        fontFamily: pairing.labelSansCss,
                        fontSize: pt(7.4),
                        fontWeight: 700,
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        color: '#52525B',
                        marginTop: mm(1),
                      }}
                    >
                      {visibleChapLabel}
                    </div>
                  )}
                </div>
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt + 2),
                    lineHeight: 1.14,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: '#09090B',
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, '#09090B', true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'singapore') {
          const sgTagKey = 'singaporeSkillTag';
          const sgTagLabel = getFmt(sgTagKey, 'Skill Mastery · Practice');
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F0FDFA',
                border: `${1 * effectiveScale}px solid #99F6E4`,
                borderTop: `${4 * effectiveScale}px solid #0F766E`,
                borderRadius: mm(1.8),
                padding: `${mm(3.8)} ${mm(4.8)}`,
                marginBottom: mm(5.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2"
                style={{ marginBottom: mm(1.8) }}
              >
                {visibleChapLabel && (
                  <span
                    style={{
                      backgroundColor: '#0F766E',
                      color: '#FFFFFF',
                      padding: `${mm(0.5)} ${mm(2.2)}`,
                      borderRadius: mm(1),
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.8),
                      fontWeight: 800,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                )}
                {(sgTagLabel !== '' || canEdit) && (
                  <span
                    className={`relative ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa nhãn kỹ năng (để trống để ẩn)' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        sgTagKey,
                        'Skill Mastery · Practice',
                        'Nhãn kỹ năng Singapore SAP (để trống để ẩn)'
                      )
                    }
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.6),
                      fontWeight: 700,
                      color: '#EA580C',
                      opacity: sgTagLabel === '' ? 0.45 : 1,
                    }}
                  >
                    {sgTagLabel || '(ẩn nhãn kỹ năng)'}
                    {renderFmtPopover(sgTagKey, 'right')}
                  </span>
                )}
              </div>
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 0.8),
                  lineHeight: 1.24,
                  fontWeight: 800,
                  color: '#0F172A',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#0F172A', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'sweden') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F2EFE9',
                border: `${1 * effectiveScale}px solid #DDD6CA`,
                borderRadius: mm(3.2),
                padding: `${mm(4.5)} ${mm(5.4)}`,
                marginBottom: mm(6.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8),
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#C07A5B',
                    marginBottom: mm(1.4),
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 1.2),
                  lineHeight: 1.26,
                  fontWeight: 700,
                  color: '#4A665A',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#4A665A', true)}
              </h1>
              <div
                aria-hidden="true"
                style={{
                  marginTop: mm(2),
                  fontSize: pt(9),
                  letterSpacing: '0.45em',
                  color: '#C07A5B',
                }}
              >
                ···
              </div>
            </header>
          );
        }

        if (tpl === 'italy') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                borderTop: `${1.1 * effectiveScale}pt solid #1C1917`,
                borderBottom: `${0.75 * effectiveScale}pt solid #D6CEC2`,
                paddingTop: mm(3.6),
                paddingBottom: mm(4.4),
                marginBottom: mm(6.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div className="flex items-center justify-between gap-2" style={{ marginBottom: mm(1.6) }}>
                {visibleChapLabel ? (
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.8),
                      fontWeight: 700,
                      letterSpacing: '0.18em',
                      textTransform: 'uppercase',
                      color: '#B45338',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                ) : (
                  <span />
                )}
                <span aria-hidden="true" style={{ fontSize: pt(10), color: '#B45338', fontWeight: 400 }}>
                  +
                </span>
              </div>
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 3.4),
                  lineHeight: 1.12,
                  fontWeight: 600,
                  color: '#1C1917',
                  margin: 0,
                  maxWidth: '86%',
                }}
              >
                {renderText(frag.block.title, '#1C1917', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'spain') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#1E4E8C',
                borderBottom: `${3 * effectiveScale}px solid #C85A32`,
                padding: `${mm(4.6)} ${mm(5.4)}`,
                marginBottom: mm(6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  className="flex items-center gap-2"
                  style={{ marginBottom: mm(1.5) }}
                >
                  <span aria-hidden="true" style={{ color: '#D99B26', fontSize: pt(8.5) }}>
                    ◆
                  </span>
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8),
                      fontWeight: 700,
                      letterSpacing: '0.16em',
                      textTransform: 'uppercase',
                      color: '#FDE68A',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 2.2),
                  lineHeight: 1.18,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#FFFFFF', true)}
              </h1>
            </header>
          );
        }

        if (tpl === 'australia') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                background: 'linear-gradient(95deg, #EFF8F8 0%, #F9F5EE 100%)',
                borderRadius: `${mm(2.4)} ${mm(2.4)} 0 0`,
                padding: `${mm(4.4)} ${mm(5.2)} ${mm(3.8)}`,
                marginBottom: mm(6),
                position: 'relative',
                overflow: 'hidden',
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8),
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#E07A5F',
                    marginBottom: mm(1.4),
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 1.4),
                  lineHeight: 1.22,
                  fontWeight: 700,
                  color: '#0B6E75',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#0B6E75', true)}
              </h1>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: `${3 * effectiveScale}px`,
                  display: 'flex',
                }}
              >
                <span style={{ flex: 3, backgroundColor: '#0B6E75' }} />
                <span style={{ flex: 1, backgroundColor: '#E07A5F' }} />
              </div>
            </header>
          );
        }

        if (tpl === 'netherlands') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                display: 'grid',
                gridTemplateColumns: `${mm(16)} 1fr`,
                border: `${1 * effectiveScale}pt solid #18181B`,
                marginBottom: mm(6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                className="flex flex-col items-center justify-center"
                style={{
                  backgroundColor: '#EA580C',
                  color: '#FFFFFF',
                  borderRight: `${1 * effectiveScale}pt solid #18181B`,
                  padding: mm(2.4),
                  fontFamily: pairing.labelSansCss,
                  fontSize: pt(15),
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {chapPad}
              </div>
              <div style={{ padding: `${mm(3.2)} ${mm(4.2)}`, backgroundColor: '#FFFFFF' }}>
                {visibleChapLabel && (
                  <div
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.6),
                      fontWeight: 600,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      color: '#EA580C',
                      marginBottom: mm(1),
                    }}
                  >
                    {visibleChapLabel}
                  </div>
                )}
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt + 0.8),
                    lineHeight: 1.2,
                    fontWeight: 700,
                    color: '#18181B',
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, '#18181B', true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'taiwan') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                display: 'flex',
                alignItems: 'stretch',
                gap: mm(3.6),
                paddingTop: mm(2),
                paddingBottom: mm(4.2),
                marginBottom: mm(6.5),
                borderBottom: `${0.75 * effectiveScale}pt solid #DCD4C6`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                className="flex flex-col items-center justify-between shrink-0"
                style={{
                  borderRight: `${1.1 * effectiveScale}pt solid #9B5B44`,
                  paddingRight: mm(3),
                  color: '#9B5B44',
                }}
              >
                <span
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(15),
                    fontWeight: 600,
                    lineHeight: 1.1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {chapPad}
                </span>
                {visibleChapLabel && (
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7),
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      marginTop: mm(1.2),
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h1
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h1Pt + 1.8),
                    lineHeight: 1.28,
                    fontWeight: 600,
                    color: '#2F4858',
                    margin: 0,
                  }}
                >
                  {renderText(frag.block.title, '#2F4858', true)}
                </h1>
              </div>
            </header>
          );
        }

        if (tpl === 'india') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#EEF2FF',
                border: `${1 * effectiveScale}px solid #C7D2FE`,
                borderTop: `${3.5 * effectiveScale}px solid #1E3A8A`,
                padding: `${mm(4)} ${mm(4.8)}`,
                marginBottom: mm(5.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {visibleChapLabel && (
                <div
                  className="flex items-center gap-1.5"
                  style={{ marginBottom: mm(1.5) }}
                >
                  <span aria-hidden="true" style={{ color: '#D97706', fontSize: pt(8) }}>
                    ◆
                  </span>
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8),
                      fontWeight: 800,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: '#D97706',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {visibleChapLabel}
                  </span>
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt + 1),
                  lineHeight: 1.24,
                  fontWeight: 700,
                  color: '#1E3A8A',
                  margin: 0,
                }}
              >
                {renderText(frag.block.title, '#1E3A8A', true)}
              </h1>
            </header>
          );
        }

        if (config.chapterStyle === 'academic-centered') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề & nhãn chương' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                textAlign: frag.block.align ?? 'center',
                borderTop: `${1.2 * effectiveScale}pt solid ${primaryCol}`,
                borderBottom: `${1.2 * effectiveScale}pt solid ${primaryCol}`,
                padding: `${mm(4.5)} ${mm(3)}`,
                marginBottom: mm(5.5),
              }}
            >
              {visibleChapLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(8.5),
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: secondaryCol,
                    marginBottom: mm(1.2),
                  }}
                >
                  {visibleChapLabel}
                </div>
              )}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: chapterTitleCol,
                  margin: `0 0 ${mm(2)}`,
                }}
              >
                {renderText(frag.block.title, chapterTitleCol)}
              </h1>
              {config.author && (
                <p
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.bodyPt * 0.96),
                    fontStyle: 'italic',
                    color: primaryCol,
                    margin: `0 0 ${mm(1)}`,
                  }}
                >
                  {config.author}
                </p>
              )}
              {config.publishDate && (
                <p
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.metaPt + 1),
                    color: subTextCol,
                    margin: 0,
                  }}
                >
                  {config.publishDate}
                </p>
              )}
            </header>
          );
        }
        if (config.chapterStyle === 'numbered-outline') {
          return (
            <header
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa STT & đề mục cấp 1' : undefined}
              onClick={editChapterHandler}
              className={hoverEditClass}
              style={{
                paddingTop: isFirstOnPage ? mm(2) : mm(4),
                marginBottom: mm(4.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h1Pt),
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: chapterTitleCol,
                  paddingBottom: mm(2.2),
                  borderBottom: `${1 * effectiveScale}pt solid ${primaryCol}`,
                  margin: 0,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {visibleChapLabel && (
                  <span style={{ color: primaryCol, marginRight: mm(1.5) }}>
                    {visibleChapLabel}
                  </span>
                )}
                {renderText(frag.block.title, chapterTitleCol)}
              </h1>
            </header>
          );
        }
        return (
          <header
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa tên & nhãn chương' : undefined}
            onClick={editChapterHandler}
            className={hoverEditClass}
            style={{
              paddingTop: isFirstOnPage ? mm(2) : mm(4),
              marginBottom: mm(4.5),
              textAlign: frag.block.align ?? 'left',
            }}
          >
            {visibleChapLabel && (
              <div
                style={{
                  fontFamily: pairing.labelSansCss,
                  fontSize: pt(typo.metaPt + 0.5),
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: secondaryCol,
                  marginBottom: mm(0.8),
                }}
              >
                {visibleChapLabel}
              </div>
            )}
            <h1
              style={{
                fontFamily: pairing.headingCss,
                fontSize: pt(typo.h1Pt),
                lineHeight: 1.25,
                fontWeight: 700,
                color: chapterTitleCol,
                paddingBottom: mm(2.2),
                borderBottom: `${1 * effectiveScale}pt solid ${primaryCol}`,
                margin: 0,
              }}
            >
              {renderText(frag.block.title, chapterTitleCol)}
            </h1>
          </header>
        );
      }

      case 'h2': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const autoNumberEnabled = config.autoNumberHeadings !== false;
        const effectiveH2Num =
          frag.block.customNumber !== undefined
            ? frag.block.customNumber
            : autoNumberEnabled
            ? frag.block.autoNumber
            : '';
        const displayH2 =
          frag.block.customNumber !== undefined
            ? effectiveH2Num
              ? `${effectiveH2Num} ${frag.block.cleanTitle}`
              : frag.block.cleanTitle
            : autoNumberEnabled
            ? `${frag.block.autoNumber} ${frag.block.cleanTitle}`
            : frag.block.text;
        const h2Align = frag.block.align ?? config.headingTextAlign ?? 'left';
        return (
          <React.Fragment key={`${key}-${idx}`}>
            {tpl === 'russia' && !isFirstOnPage && (
              <div
                aria-hidden="true"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: mm(2.5),
                  marginTop: mm(3),
                  marginBottom: mm(1),
                }}
              >
                <span style={{ width: mm(14), height: `${0.75 * effectiveScale}pt`, backgroundColor: borderCol }} />
                <span style={{ fontSize: pt(8), color: accentCol, lineHeight: 1 }}>◆</span>
                <span style={{ width: mm(14), height: `${0.75 * effectiveScale}pt`, backgroundColor: borderCol }} />
              </div>
            )}
            <h2
              title={canEdit ? 'Nhấp để chỉnh sửa STT & tiêu đề mục' : undefined}
              onClick={(e) =>
                startEdit(e, {
                  key,
                  title: effectiveH2Num,
                  body:
                    autoNumberEnabled || frag.block.customNumber !== undefined
                      ? frag.block.cleanTitle
                      : frag.block.text,
                  fieldLabels: {
                    title: 'STT đề mục (để trống để ẩn)',
                    body: 'Nội dung tiêu đề mục',
                  },
                  multiline: false,
                  allowAlign: true,
                  allowJustify: false,
                  align: frag.block.align,
                  extraActions: onUpdateBlockLines
                    ? [
                        ...(frag.block.customNumber !== undefined
                          ? [
                              {
                                label: 'Khôi phục STT tự động',
                                onClick: () => {
                                  const alignPrefix = frag.block.align
                                    ? `${alignmentToTag(frag.block.align)} `
                                    : '';
                                  onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                                    `${alignPrefix}## ${frag.block.autoNumber} ${frag.block.cleanTitle}`,
                                  ]);
                                },
                              },
                            ]
                          : []),
                        {
                          label: 'Xuống trang từ mục này',
                          title: 'Chèn lệnh [Ngắt trang] ngay phía trên để đẩy mục này sang trang mới',
                          onClick: () => {
                            const alignPrefix = frag.block.align
                              ? `${alignmentToTag(frag.block.align)} `
                              : '';
                            onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                              '[Ngắt trang]',
                              '',
                              `${alignPrefix}${frag.block.rawLine}`,
                            ]);
                          },
                        },
                      ]
                    : undefined,
                  onSave: ({ title, body, align }) => {
                    const enteredNum = (title ?? '').trim();
                    const cleanBody = body.trim();
                    const alignPrefix = align ? `${alignmentToTag(align)} ` : '';
                    const isUnchanged =
                      frag.block.customNumber === undefined &&
                      enteredNum === (autoNumberEnabled ? frag.block.autoNumber : '');
                    if (isUnchanged) {
                      const prefix = frag.block.rawLine.startsWith('##') ? '## ' : '';
                      const numPart = autoNumberEnabled ? `${frag.block.autoNumber} ` : '';
                      onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                        `${alignPrefix}${prefix}${numPart}${cleanBody}`,
                      ]);
                    } else {
                      onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                        `${alignPrefix}## [STT: ${enteredNum}] ${cleanBody}`,
                      ]);
                    }
                  },
                })
              }
              className={hoverEditClass}
              style={{
                fontFamily: pairing.headingCss,
                fontSize: pt(typo.h2Pt),
                lineHeight: tpl === 'th-comic-green' ? 1.26 : tpl === 'toeic-1012' ? 1.4 : 1.3,
                fontWeight:
                  tpl === 'usa' ||
                  tpl === 'us-academic' ||
                  tpl === 'swiss-grid' ||
                  tpl === 'th-cheatsheet' ||
                  tpl === 'th-comic-green'
                    ? 800
                    : 700,
                color:
                  tpl === 'toeic-1012'
                    ? '#111111'
                    : tpl === 'th-comic-green'
                    ? isBwPhotocopy
                      ? '#111111'
                      : '#14532D'
                    : h2Col,
                textAlign: h2Align,
                marginTop: isFirstOnPage
                  ? 0
                  : tpl === 'toeic-1012'
                  ? `${20 * effectiveScale}px`
                  : tpl === 'th-comic-green'
                  ? `${7 * effectiveScale}px`
                  : mm(typo.h2BeforePt * PT_TO_MM),
                marginBottom:
                  tpl === 'toeic-1012'
                    ? `${10 * effectiveScale}px`
                    : tpl === 'th-comic-green'
                    ? `${5 * effectiveScale}px`
                    : mm(typo.h2AfterPt * PT_TO_MM),
                fontVariantNumeric: bodyTabular,
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
                ...(tpl === 'toeic-1012'
                  ? {
                      borderBottom: 'none',
                      textDecoration: 'none',
                    }
                  : tpl === 'th-comic-green'
                  ? {
                      display: 'flex',
                      alignItems: 'center',
                      gap: `${6 * effectiveScale}px`,
                      flexWrap: 'wrap' as const,
                    }
                  : tpl === 'us-academic'
                  ? {
                      borderBottom: `${1.5 * effectiveScale}px solid ${isBwPhotocopy ? '#333333' : '#1E3A8A'}`,
                      paddingBottom: mm(0.8),
                    }
                  : tpl === 'swiss-grid'
                  ? {
                      borderTop: `${1 * effectiveScale}px solid #18181B`,
                      paddingTop: mm(1.8),
                    }
                  : tpl === 'uk-editorial'
                  ? {
                      borderBottom: `${3 * effectiveScale}px double ${isBwPhotocopy ? '#222222' : '#B45309'}`,
                      paddingBottom: mm(0.8),
                    }
                  : tpl === 'thailand'
                  ? {
                      display: 'inline-block',
                      borderBottom: `${2 * effectiveScale}px solid ${primaryCol}`,
                      paddingBottom: mm(0.6),
                    }
                  : tpl === 'th-shortnote'
                  ? {
                      borderBottom: `${1.4 * effectiveScale}px dashed ${isBwPhotocopy ? '#111111' : '#8B5CF6'}`,
                      paddingBottom: mm(0.8),
                    }
                  : tpl === 'th-comic'
                  ? {
                      display: 'inline-block',
                      backgroundColor: '#FACC15',
                      border: `${1.5 * effectiveScale}px solid #0F172A`,
                      padding: `${mm(0.5)} ${mm(2.2)}`,
                      boxShadow: `${2 * effectiveScale}px ${2 * effectiveScale}px 0px #0F172A`,
                    }
                  : tpl === 'th-kawaii'
                  ? {
                      display: 'inline-block',
                      backgroundColor: '#FCE7F3',
                      borderRadius: '9999px',
                      padding: `${mm(0.5)} ${mm(2.8)}`,
                    }
                  : tpl === 'th-cheatsheet'
                  ? {
                      borderLeft: `${4 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#EA580C'}`,
                      paddingLeft: mm(2.4),
                    }
                  : tpl === 'th-classroom'
                  ? {
                      borderBottom: `${1.6 * effectiveScale}px dashed #1E463A`,
                      paddingBottom: mm(0.6),
                    }
                  : {}),
              }}
            >
              {tpl === 'th-comic-green' ? (
                <>
                  {effectiveH2Num && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isBwPhotocopy ? '#262626' : '#16A34A',
                        color: '#FFFFFF',
                        border: `${1.5 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#14532D'}`,
                        borderRadius: '9999px',
                        padding: `${0.8 * effectiveScale}px ${7 * effectiveScale}px`,
                        fontSize: pt(Math.max(8, typo.h2Pt - 1.6)),
                        fontWeight: 800,
                        lineHeight: 1.2,
                        flexShrink: 0,
                      }}
                    >
                      {effectiveH2Num}
                    </span>
                  )}
                  <span
                    style={{
                      backgroundImage: isBwPhotocopy
                        ? 'linear-gradient(180deg, transparent 62%, #E5E7EB 62%)'
                        : 'linear-gradient(180deg, transparent 58%, #BBF7D0 58%)',
                      padding: `0 ${3 * effectiveScale}px`,
                      borderRadius: `${3 * effectiveScale}px`,
                    }}
                  >
                    {renderText(
                      autoNumberEnabled || frag.block.customNumber !== undefined
                        ? frag.block.cleanTitle
                        : frag.block.text,
                      isBwPhotocopy ? '#111111' : '#14532D',
                      true
                    )}
                  </span>
                </>
              ) : (
                renderText(displayH2, h2Col, tpl === 'th-comic')
              )}
            </h2>
          </React.Fragment>
        );
      }

      case 'h3': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const autoNumberEnabled = config.autoNumberHeadings !== false;
        const effectiveH3Num =
          frag.block.customNumber !== undefined
            ? frag.block.customNumber
            : autoNumberEnabled
            ? frag.block.autoNumber
            : '';
        const displayH3 =
          frag.block.customNumber !== undefined
            ? effectiveH3Num
              ? `${effectiveH3Num} ${frag.block.cleanTitle}`
              : frag.block.cleanTitle
            : autoNumberEnabled
            ? `${frag.block.autoNumber} ${frag.block.cleanTitle}`
            : frag.block.text;
        const h3Align = frag.block.align ?? config.headingTextAlign ?? 'left';
        return (
          <h3
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa STT & tiêu đề tiểu mục' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                title: effectiveH3Num,
                body:
                  autoNumberEnabled || frag.block.customNumber !== undefined
                    ? frag.block.cleanTitle
                    : frag.block.text,
                fieldLabels: {
                  title: 'STT tiểu mục (để trống để ẩn)',
                  body: 'Nội dung tiêu đề tiểu mục',
                },
                multiline: false,
                allowAlign: true,
                allowJustify: false,
                align: frag.block.align,
                extraActions: onUpdateBlockLines
                  ? [
                      ...(frag.block.customNumber !== undefined
                        ? [
                            {
                              label: 'Khôi phục STT tự động',
                              onClick: () => {
                                const alignPrefix = frag.block.align
                                  ? `${alignmentToTag(frag.block.align)} `
                                  : '';
                                onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                                  `${alignPrefix}### ${frag.block.autoNumber} ${frag.block.cleanTitle}`,
                                ]);
                              },
                            },
                          ]
                        : []),
                      {
                        label: 'Xuống trang từ mục này',
                        title: 'Chèn lệnh [Ngắt trang] ngay phía trên để đẩy mục này sang trang mới',
                        onClick: () => {
                          const alignPrefix = frag.block.align
                            ? `${alignmentToTag(frag.block.align)} `
                            : '';
                          onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                            '[Ngắt trang]',
                            '',
                            `${alignPrefix}${frag.block.rawLine}`,
                          ]);
                        },
                      },
                    ]
                  : undefined,
                onSave: ({ title, body, align }) => {
                  const enteredNum = (title ?? '').trim();
                  const cleanBody = body.trim();
                  const alignPrefix = align ? `${alignmentToTag(align)} ` : '';
                  const isUnchanged =
                    frag.block.customNumber === undefined &&
                    enteredNum === (autoNumberEnabled ? frag.block.autoNumber : '');
                  if (isUnchanged) {
                    const prefix = frag.block.rawLine.startsWith('###') ? '### ' : '';
                    const numPart = autoNumberEnabled ? `${frag.block.autoNumber} ` : '';
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                      `${alignPrefix}${prefix}${numPart}${cleanBody}`,
                    ]);
                  } else {
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                      `${alignPrefix}### [STT: ${enteredNum}] ${cleanBody}`,
                    ]);
                  }
                },
              })
            }
            className={hoverEditClass}
            style={{
              fontFamily: pairing.headingCss,
              fontSize: pt(typo.h3Pt),
              lineHeight: tpl === 'toeic-1012' ? 1.45 : 1.3,
              fontWeight: tpl === 'toeic-1012' ? 600 : 700,
              color: tpl === 'toeic-1012' ? '#111111' : h3Col,
              textAlign: h3Align,
              marginTop: isFirstOnPage
                ? 0
                : tpl === 'toeic-1012'
                ? `${16 * effectiveScale}px`
                : mm(typo.h3BeforePt * PT_TO_MM),
              marginBottom:
                tpl === 'toeic-1012'
                  ? `${8 * effectiveScale}px`
                  : mm(typo.h3AfterPt * PT_TO_MM),
              fontVariantNumeric: bodyTabular,
              borderBottom: tpl === 'toeic-1012' ? 'none' : undefined,
              breakAfter: 'avoid',
              pageBreakAfter: 'avoid',
            }}
          >
            {renderText(displayH3, tpl === 'toeic-1012' ? '#111111' : h3Col)}
          </h3>
        );
      }

      case 'paragraph-slice': {
        const key = `${frag.block.id}-${idx}`;
        if (editing?.key === frag.block.id) {
          return <div key={key}>{renderInlineEditorBox(editing)}</div>;
        }
        const text = frag.lines.join(' ');
        const spacingAfter =
          tpl === 'russia'
            ? mm(2.5 * PT_TO_MM)
            : config.paragraphStyle === 'spaced' && !frag.continuesNext
            ? mm((tpl === 'korea' ? 11 : typo.paraAfterPt) * PT_TO_MM)
            : '0';
        const indent =
          tpl === 'russia'
            ? !frag.isContinuation
              ? '1.5em'
              : '0'
            : frag.indentFirstLine
            ? mm(6)
            : '0';
        const paraAlign =
          tpl === 'russia'
            ? frag.block.align ?? 'justify'
            : frag.block.align ?? config.bodyTextAlign ?? 'justify';
        return (
          <p
            key={key}
            title={canEdit ? 'Nhấp để chỉnh sửa đoạn văn, canh lề hoặc đổi màu chữ' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key: frag.block.id,
                body: frag.block.text,
                multiline: true,
                allowAlign: true,
                align: frag.block.align,
                extraActions:
                  onUpdateBlockLines && !frag.isContinuation
                    ? [
                        {
                          label: 'Xuống trang từ đoạn này',
                          title: 'Chèn lệnh [Ngắt trang] ngay phía trên để đẩy đoạn này sang trang mới',
                          onClick: () => {
                            const alignPrefix = frag.block.align
                              ? `${alignmentToTag(frag.block.align)} `
                              : '';
                            onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                              '[Ngắt trang]',
                              '',
                              `${alignPrefix}${frag.block.text}`,
                            ]);
                          },
                        },
                      ]
                    : undefined,
                onSave: ({ body, align }) => {
                  const alignPrefix = align ? `${alignmentToTag(align)} ` : '';
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    `${alignPrefix}${body.trim()}`,
                  ]);
                },
              })
            }
            className={hoverEditClass}
            style={{
              fontFamily: pairing.bodyCss,
              fontSize: pt(typo.bodyPt),
              lineHeight:
                tpl === 'toeic-1012'
                  ? Math.max(1.65, config.lineHeight)
                  : tpl === 'china-a'
                  ? Math.max(1.6, config.lineHeight)
                  : tpl === 'th-comic-green'
                  ? Math.min(config.lineHeight, 1.34)
                  : config.lineHeight,
              letterSpacing: tpl === 'canada' ? '0.01em' : undefined,
              color: tpl === 'toeic-1012' ? '#111111' : textCol,
              textAlign: tpl === 'toeic-1012' ? frag.block.align ?? 'left' : paraAlign,
              textIndent: frag.block.dialogueSpeaker || tpl === 'toeic-1012' ? '0' : indent,
              marginTop: 0,
              marginBottom:
                tpl === 'toeic-1012'
                  ? frag.continuesNext
                    ? '0'
                    : frag.block.dialogueSpeaker
                    ? `${8 * effectiveScale}px`
                    : `${12 * effectiveScale}px`
                  : tpl === 'th-comic-green'
                  ? frag.continuesNext
                    ? '0'
                    : `${7 * effectiveScale}px`
                  : spacingAfter,
              fontVariantNumeric: bodyTabular,
            }}
          >
            {frag.block.dialogueSpeaker && !frag.isContinuation && text.startsWith(frag.block.dialogueSpeaker) ? (
              <>
                <strong
                  style={{
                    fontWeight: 700,
                    color: tpl === 'toeic-1012' ? '#111111' : primaryCol,
                    marginRight: `${5 * effectiveScale}px`,
                  }}
                >
                  {frag.block.dialogueSpeaker}
                </strong>
                {renderText(
                  text.slice(frag.block.dialogueSpeaker.length).trimStart(),
                  tpl === 'toeic-1012' ? '#111111' : textCol
                )}
              </>
            ) : (
              renderText(text, tpl === 'toeic-1012' ? '#111111' : textCol)
            )}
          </p>
        );
      }

      case 'callout': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const isWarning = frag.block.semanticTone === 'warning';
        const toneColor = isWarning ? accentCol : primaryCol;
        const toneBg = isWarning ? warningBgCol : boxBgCol;
        const thComicPrefixKey = isWarning ? `thComicCalloutWarn:${key}` : `thComicCalloutPrim:${key}`;
        const thComicPrefixDef = isWarning ? 'BẪY HAY SAI!' : 'LƯU Ý CỦA GIÁO VIÊN:';
        const thComicPrefixVal = getFmt(thComicPrefixKey, thComicPrefixDef);
        const chinaBPrefixKey = isWarning ? `chinaBWarn:${key}` : `chinaBPrim:${key}`;
        const chinaBPrefixDefault = isWarning ? '[BẪY HAY SAI]' : '[TRỌNG TÂM RA THI]';
        const chinaBPrefixVal = getFmt(chinaBPrefixKey, chinaBPrefixDefault);

        const effectiveEditorKind =
          !frag.block.customKind && tpl === 'th-comic'
            ? thComicPrefixVal
            : !frag.block.customKind && tpl === 'china-b'
            ? chinaBPrefixVal
            : frag.block.kind;

        const saveCalloutLines = (
          enteredKind: string,
          enteredTitle: string,
          enteredBody: string,
          nextIsWarning: boolean,
          align?: TextAlignment,
          forceCustomKind = false
        ) => {
          const kTrim = enteredKind.trim();
          const tTrim = enteredTitle.trim();
          const contentLines = enteredBody
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          const isThemedPrefixTpl = tpl === 'th-comic' || tpl === 'china-b';
          const keptThemedDefault =
            isThemedPrefixTpl && !frag.block.customKind && !forceCustomKind && kTrim === effectiveEditorKind;
          const stdWarn = /^(lỗi sai thường gặp|cảnh báo|bẫy đề|mẹo làm nhanh|lưu ý)$/i.test(kTrim);
          const stdPrim = /^(khung lý thuyết|ghi chú|định nghĩa)$/i.test(kTrim);
          const canUseStd =
            !forceCustomKind &&
            !frag.block.customKind &&
            !isThemedPrefixTpl &&
            kTrim !== '' &&
            tTrim !== '' &&
            ((nextIsWarning && stdWarn) || (!nextIsWarning && stdPrim));
          const headerTag = keptThemedDefault
            ? `[${frag.block.kind}: ${tTrim}]`
            : canUseStd
            ? `[${kTrim}: ${tTrim}]`
            : `[${nextIsWarning ? 'Hộp!' : 'Hộp'}: ${kTrim} | ${tTrim}]`;
          const alignLine = align ? [alignmentToTag(align)] : [];
          onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
            ...alignLine,
            headerTag,
            ...contentLines,
          ]);
        };

        const editCalloutHandler = (e: React.MouseEvent) =>
          startEdit(e, {
            key,
            title: effectiveEditorKind,
            secondary: frag.block.title,
            body: frag.block.lines.join('\n'),
            fieldLabels: {
              title: 'Nhãn khung (để trống để ẩn)',
              secondary: 'Tiêu đề khung',
              body: 'Nội dung khung',
            },
            multiline: true,
            allowAlign: true,
            align: frag.block.align,
            extraActions: onUpdateBlockLines
              ? [
                  {
                    label: isWarning ? 'Đổi màu chính' : 'Đổi màu cảnh báo',
                    onClick: () =>
                      saveCalloutLines(
                        effectiveEditorKind,
                        frag.block.title,
                        frag.block.lines.join('\n'),
                        !isWarning,
                        frag.block.align,
                        frag.block.customKind
                      ),
                  },
                ]
              : undefined,
            onSave: ({ title, secondary, body, align }) =>
              saveCalloutLines(title ?? '', secondary ?? '', body, isWarning, align),
          });

        const calloutHeadingText = joinKindTitle(frag.block.kind, frag.block.title);

        if (tpl === 'korea') {
          const kBg = isWarning ? '#FEF2F2' : '#EFF6FF';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: kBg,
                borderRadius: mm(3.2),
                padding: `${calloutHeadingText ? mm(4.5) : mm(3.4)} ${mm(4)} ${mm(3.4)}`,
                marginTop: calloutHeadingText ? mm(5.2) : mm(3.2),
                marginBottom: mm(4.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    position: 'absolute',
                    top: `-${mm(2.2)}`,
                    left: mm(3.2),
                    backgroundColor: toneColor,
                    color: '#FFFFFF',
                    borderRadius: '9999px',
                    padding: `${mm(0.5)} ${mm(2.4)}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: mm(1),
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.metaPt - 0.3),
                    fontWeight: 700,
                  }}
                >
                  {isWarning ? (
                    <AlertTriangle size={Math.max(10, 10 * effectiveScale)} />
                  ) : (
                    <Lightbulb size={Math.max(10, 10 * effectiveScale)} />
                  )}
                  <span>{calloutHeadingText}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.4,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, textCol)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'usa') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F1F5F9',
                borderLeft: `${4 * effectiveScale}px solid ${toneColor}`,
                borderRadius: 0,
                padding: `${mm(2.8)} ${mm(3.4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt + 0.3),
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: toneColor,
                    marginBottom: mm(1),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt * 0.94),
                  lineHeight: 1.38,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, textCol)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'china-a') {
          const cornerSize = mm(2.6);
          const cornerBorder = `${1.4 * effectiveScale}px solid #B83227`;
          const chinaAHead = frag.block.kind.trim()
            ? `〔${frag.block.kind.trim()}〕${frag.block.title.trim() ? ` ${frag.block.title.trim()}` : ''}`
            : frag.block.title.trim();
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: '#FAF7F0',
                border: `${0.75 * effectiveScale}pt solid #C5B49A`,
                padding: `${mm(3.6)} ${mm(4.5)}`,
                marginTop: mm(3.8),
                marginBottom: mm(4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <span aria-hidden="true" style={{ position: 'absolute', top: '-1px', left: '-1px', width: cornerSize, height: cornerSize, borderTop: cornerBorder, borderLeft: cornerBorder }} />
              <span aria-hidden="true" style={{ position: 'absolute', top: '-1px', right: '-1px', width: cornerSize, height: cornerSize, borderTop: cornerBorder, borderRight: cornerBorder }} />
              <span aria-hidden="true" style={{ position: 'absolute', bottom: '-1px', left: '-1px', width: cornerSize, height: cornerSize, borderBottom: cornerBorder, borderLeft: cornerBorder }} />
              <span aria-hidden="true" style={{ position: 'absolute', bottom: '-1px', right: '-1px', width: cornerSize, height: cornerSize, borderBottom: cornerBorder, borderRight: cornerBorder }} />
              {chinaAHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.3),
                    fontWeight: 700,
                    color: '#B83227',
                    marginBottom: mm(1.4),
                  }}
                >
                  {chinaAHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.55,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, textCol)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'china-b') {
          const chinaBPrefix = chinaBPrefixVal;
          const showBanner = frag.block.customKind
            ? Boolean(joinKindTitle(frag.block.kind, frag.block.title, ' '))
            : Boolean(chinaBPrefix || frag.block.title.trim());
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                border: `${1 * effectiveScale}px solid ${toneColor}`,
                backgroundColor: isWarning ? '#FEF2F2' : '#EFF6FF',
                marginTop: mm(2.8),
                marginBottom: mm(3),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {showBanner && (
                <div
                  style={{
                    backgroundColor: toneColor,
                    color: '#FFFFFF',
                    padding: `${mm(1.2)} ${mm(3)}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: mm(2),
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt),
                    fontWeight: 800,
                  }}
                >
                  <span>
                    {frag.block.customKind ? (
                      joinKindTitle(frag.block.kind, frag.block.title, ' ').toUpperCase()
                    ) : (
                      <>
                        {(chinaBPrefix || (!isPrintMode && canEdit)) && (
                          <span
                            title={canEdit ? 'Nhấp để sửa nhãn khung mẫu' : undefined}
                            onClick={(e) => startFormatLabelEdit(e, chinaBPrefixKey, chinaBPrefixDefault)}
                            className={`relative ${hoverEditClass} ${!chinaBPrefix ? 'opacity-40' : ''}`}
                          >
                            {(chinaBPrefix || 'Nhãn').toUpperCase()}
                            {renderFmtPopover(chinaBPrefixKey, 'left')}
                          </span>
                        )}
                        {frag.block.title ? ` ${frag.block.title.toUpperCase()}` : ''}
                      </>
                    )}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', color: '#FEF08A', flexShrink: 0 }}>
                    <Star size={Math.max(9, 9 * effectiveScale)} fill="#FEF08A" />
                    <Star size={Math.max(9, 9 * effectiveScale)} fill="#FEF08A" />
                    <Star size={Math.max(9, 9 * effectiveScale)} fill="#FEF08A" />
                  </span>
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.2)} ${mm(3)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt * 0.95),
                  lineHeight: 1.35,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, textCol)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'canada') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FDF2F0' : '#F4F0EA',
                borderRadius: mm(2.2),
                padding: `${mm(4.2)} ${mm(4.5)}`,
                marginTop: mm(3.6),
                marginBottom: mm(3.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.3),
                    fontWeight: 700,
                    color: isWarning ? '#C83E37' : '#1E4D3B',
                    marginBottom: mm(1.4),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.45,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, textCol)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'russia') {
          const russiaNumKey = `russiaCalloutNum:${key}`;
          const russiaDefaultNum = `${frag.block.chapterIndex}.1.`;
          const russiaNum = getFmt(russiaNumKey, russiaDefaultNum);
          const russiaCustomHead = joinKindTitle(frag.block.kind.toUpperCase(), frag.block.title, '. ');
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F6F4EF',
                border: `${1.5 * effectiveScale}px double #1A2634`,
                borderRadius: 0,
                padding: `${mm(3)} ${mm(4)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'justify',
              }}
            >
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.4,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {(frag.block.customKind ? russiaCustomHead : calloutHeadingText) && (
                  <span
                    style={{
                      fontFamily: pairing.headingCss,
                      fontWeight: 900,
                      fontSize: pt(typo.metaPt + 0.4),
                      letterSpacing: '0.04em',
                      color: isWarning ? '#8B1E24' : '#1A2634',
                      textTransform: 'uppercase',
                      marginRight: mm(1.5),
                    }}
                  >
                    {frag.block.customKind ? (
                      `${russiaCustomHead}:`
                    ) : (
                      <>
                        {frag.block.kind.toUpperCase()}{' '}
                        {(russiaNum || (!isPrintMode && canEdit)) && (
                          <span
                            title={canEdit ? 'Nhấp để sửa STT mục Nga' : undefined}
                            onClick={(e) => startFormatLabelEdit(e, russiaNumKey, russiaDefaultNum, 'STT mục (để trống để ẩn)')}
                            className={`relative ${hoverEditClass} ${!russiaNum ? 'opacity-30' : ''}`}
                          >
                            {russiaNum || 'STT'}
                            {renderFmtPopover(russiaNumKey, 'left')}
                          </span>
                        )}
                        {frag.block.title ? ` ${frag.block.title}` : ''}:
                      </>
                    )}
                  </span>
                )}
                {frag.block.lines.map((line, lIdx) => (
                  <span key={lIdx}>
                    {lIdx > 0 && <br />}
                    {renderText(line, textCol)}
                  </span>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'thailand') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: isWarning ? '#FFEAE5' : '#FFF8E1',
                border: `${1.5 * effectiveScale}px solid #1E293B`,
                borderRadius: mm(1.8),
                boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px #1E293B`,
                transform: 'rotate(-0.6deg)',
                padding: `${mm(4.2)} ${mm(4)} ${mm(3.4)}`,
                marginTop: mm(5),
                marginBottom: mm(4.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: `-${mm(1.8)}`,
                  left: '50%',
                  transform: 'translateX(-50%) rotate(1.5deg)',
                  width: mm(14),
                  height: mm(3.2),
                  backgroundColor: isWarning ? 'rgba(255, 122, 89, 0.55)' : 'rgba(6, 214, 160, 0.55)',
                  border: '1px dashed rgba(30, 41, 59, 0.35)',
                }}
              />
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.5),
                    fontWeight: 800,
                    color: '#1E293B',
                    marginBottom: mm(1.2),
                  }}
                >
                  ★ {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.45,
                  color: '#1E293B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E293B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'us-academic') {
          const barCol = isWarning
            ? isBwPhotocopy
              ? '#111111'
              : '#DC2626'
            : isBwPhotocopy
            ? '#383838'
            : '#1E3A8A';
          const bgCol = isBwPhotocopy ? '#F5F5F5' : '#F1F5F9';
          const inkCol = isBwPhotocopy ? '#000000' : '#0F172A';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: bgCol,
                borderRadius: mm(1.1),
                border: isBwPhotocopy ? `${1 * effectiveScale}px solid #333333` : 'none',
                borderLeft: `${4 * effectiveScale}px ${isWarning && isBwPhotocopy ? 'double' : 'solid'} ${barCol}`,
                padding: `${mm(3)} ${mm(3.8)}`,
                marginTop: mm(3.4),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  className="flex items-center gap-1.5"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.3),
                    fontWeight: 800,
                    color: barCol,
                    marginBottom: mm(1),
                  }}
                >
                  {isWarning ? (
                    <AlertTriangle style={{ width: mm(3.4), height: mm(3.4), flexShrink: 0 }} />
                  ) : (
                    <Lightbulb style={{ width: mm(3.4), height: mm(3.4), flexShrink: 0 }} />
                  )}
                  <span>
                    {isWarning && !/⚠|cảnh báo|lỗi/i.test(calloutHeadingText) ? '[!] ' : ''}
                    {calloutHeadingText}
                  </span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.46,
                  color: inkCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, inkCol)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'swiss-grid') {
          const blackInk = '#18181B';
          const labelCol = isBwPhotocopy ? '#18181B' : '#E11D48';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                display: 'grid',
                gridTemplateColumns: '25% 1fr',
                columnGap: mm(4.5),
                borderTop: `${1.5 * effectiveScale}px solid ${blackInk}`,
                borderBottom: `${1.5 * effectiveScale}px solid ${blackInk}`,
                borderRadius: 0,
                padding: `${mm(2.8)} 0`,
                marginTop: mm(3.6),
                marginBottom: mm(3.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.metaPt + 0.3),
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: labelCol,
                  lineHeight: 1.32,
                }}
              >
                {isWarning ? '! ' : ''}
                {calloutHeadingText || (isWarning ? 'CẢNH BÁO' : 'GHI CHÚ')}
              </div>
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: blackInk,
                  fontVariantNumeric: bodyTabular,
                  minWidth: 0,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, blackInk)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'uk-editorial') {
          const topCol = isWarning
            ? isBwPhotocopy
              ? '#111111'
              : '#B45309'
            : isBwPhotocopy
            ? '#222222'
            : '#163A32';
          const boxBorder = isBwPhotocopy ? '#222222' : '#334155';
          const boxBg = isBwPhotocopy ? '#FFFFFF' : '#F8FAFC';
          const bodyInk = isBwPhotocopy ? '#000000' : '#1E293B';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: boxBg,
                border: `${1 * effectiveScale}px solid ${boxBorder}`,
                borderTop: `${3 * effectiveScale}px ${isWarning && isBwPhotocopy ? 'double' : 'solid'} ${topCol}`,
                borderRadius: mm(0.55),
                padding: `${mm(3)} ${mm(3.8)}`,
                marginTop: mm(3.6),
                marginBottom: mm(3.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.4),
                    fontWeight: 700,
                    fontStyle: isWarning ? 'italic' : 'normal',
                    color: topCol,
                    marginBottom: mm(1),
                  }}
                >
                  {isWarning ? '⚠ ' : ''}
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, bodyInk)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'th-shortnote') {
          const dashedCol = isBwPhotocopy
            ? '#111111'
            : isWarning
            ? '#EC4899'
            : '#8B5CF6';
          const pillBg = isBwPhotocopy
            ? '#FFFFFF'
            : isWarning
            ? '#EC4899'
            : '#6D28D9';
          const pillText = isBwPhotocopy ? '#111111' : '#FFFFFF';
          const cardBg = isBwPhotocopy ? '#FFFFFF' : '#FAF5FF';
          const bodyInk = isBwPhotocopy ? '#111111' : '#1F2937';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: cardBg,
                border: `${1.5 * effectiveScale}px dashed ${dashedCol}`,
                borderRadius: mm(2.7),
                padding: `${calloutHeadingText ? mm(4.4) : mm(3.2)} ${mm(4)} ${mm(3.2)}`,
                marginTop: calloutHeadingText ? mm(4.8) : mm(3.6),
                marginBottom: mm(4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    position: 'absolute',
                    top: `-${mm(2.1)}`,
                    left: mm(3.4),
                    backgroundColor: pillBg,
                    color: pillText,
                    border: isBwPhotocopy ? `${1.5 * effectiveScale}px solid #111111` : 'none',
                    borderRadius: '9999px',
                    padding: `${mm(0.5)} ${mm(3)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt + 0.1),
                    fontWeight: 700,
                  }}
                >
                  {isWarning ? '⚠ ' : '★ '}
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, bodyInk)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'th-comic') {
          const badgeKey = `thComicCalloutBadge:${key}`;
          const badgeDef = isWarning ? '!' : '★';
          const badgeVal = getFmt(badgeKey, badgeDef);
          const prefixKey = thComicPrefixKey;
          const prefixDef = thComicPrefixDef;
          const prefixVal = thComicPrefixVal;
          const activeComicPrefix = frag.block.customKind ? frag.block.kind : prefixVal;
          const comicSep = /[:!?·]$/.test(activeComicPrefix.trim()) ? ' ' : ': ';
          const comicHeadingVisible = Boolean(
            activeComicPrefix.trim() || frag.block.title.trim()
          );

          const editComicPrefix = (e: React.MouseEvent) => {
            if (!canEdit) return;
            if (!onUpdateBlockLines) {
              startFormatLabelEdit(e, prefixKey, prefixDef, 'Nhãn dẫn (để trống để ẩn)');
              return;
            }
            startEdit(e, {
              key: `fmt-${prefixKey}`,
              body: activeComicPrefix,
              fieldLabels: { body: 'Nhãn dẫn (để trống để ẩn)' },
              multiline: false,
              allowColorTag: false,
              extraActions:
                frag.block.customKind || config.formatLabels?.[prefixKey] !== undefined
                  ? [
                      {
                        label: 'Khôi phục mặc định',
                        onClick: () => {
                          setFmt(prefixKey, undefined);
                          saveCalloutLines(
                            prefixDef,
                            frag.block.title,
                            frag.block.lines.join('\n'),
                            isWarning,
                            frag.block.align,
                            true
                          );
                        },
                      },
                    ]
                  : undefined,
              onSave: ({ body }) => {
                saveCalloutLines(
                  body.trim(),
                  frag.block.title,
                  frag.block.lines.join('\n'),
                  isWarning,
                  frag.block.align,
                  true
                );
              },
            });
          };

          const avatarSlot = isWarning ? 'warningAvatar' : 'teacherAvatar';
          const comicAvatarUrl = config.comicIllustrations?.[avatarSlot];

          const openComicAvatarEdit = (e: React.MouseEvent) => {
            if (!canEdit || !onUpdateConfig) return;
            const current = getFmt(badgeKey, badgeDef);
            const hasCustomText = config.formatLabels?.[badgeKey] !== undefined;
            startEdit(e, {
              key: `fmt-${badgeKey}`,
              body: current,
              fieldLabels: { body: 'Ký hiệu vòng tròn (hoặc tải ảnh minh họa)' },
              multiline: false,
              allowColorTag: false,
              extraActions: [
                {
                  label: comicAvatarUrl ? 'Đổi hình minh họa' : 'Tải hình minh họa lên',
                  onClick: () => {
                    triggerImageUpload((dataUrl) => setComicAvatar(avatarSlot, dataUrl));
                  },
                },
                ...(comicAvatarUrl
                  ? [
                      {
                        label: 'Xóa hình minh họa',
                        danger: true,
                        onClick: () => setComicAvatar(avatarSlot, undefined),
                      },
                    ]
                  : []),
                ...(hasCustomText
                  ? [
                      {
                        label: 'Khôi phục mặc định',
                        onClick: () => setFmt(badgeKey, undefined),
                      },
                    ]
                  : []),
              ],
              onSave: ({ body }) => {
                const trimmed = body.trim();
                if (trimmed === badgeDef) {
                  setFmt(badgeKey, undefined);
                } else {
                  setFmt(badgeKey, trimmed);
                }
              },
            });
          };

          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`group/comic-callout flex items-start gap-2.5 ${hoverEditClass}`}
              style={{
                marginTop: mm(3.4),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {(comicAvatarUrl || badgeVal || (!isPrintMode && canEdit)) && (
                <div
                  title={
                    canEdit
                      ? 'Nhấp để tải hình minh họa giáo viên / sửa hoặc ẩn ký hiệu tròn'
                      : undefined
                  }
                  onClick={openComicAvatarEdit}
                  className={`relative ${hoverEditClass} ${
                    !comicAvatarUrl && !badgeVal
                      ? 'opacity-0 group-hover/comic-callout:opacity-40 hover:!opacity-100'
                      : ''
                  }`}
                  style={{
                    minWidth: mm(comicAvatarUrl ? 12 : 8.5),
                    width: comicAvatarUrl ? mm(12) : undefined,
                    height: mm(comicAvatarUrl ? 12 : 8.5),
                    padding: comicAvatarUrl ? 0 : `0 ${mm(0.8)}`,
                    borderRadius: '9999px',
                    backgroundColor: comicAvatarUrl
                      ? '#FFFFFF'
                      : isWarning
                      ? '#EF4444'
                      : '#3B82F6',
                    border: `${2 * effectiveScale}px solid #0F172A`,
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: mm(0.8),
                    fontFamily: pairing.headingCss,
                    fontSize: pt(10),
                    fontWeight: 800,
                    cursor: canEdit ? 'pointer' : undefined,
                  }}
                >
                  {comicAvatarUrl ? (
                    <img
                      src={comicAvatarUrl}
                      alt={isWarning ? 'Hình minh họa cảnh báo' : 'Hình minh họa giáo viên'}
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: '9999px',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  ) : (
                    badgeVal || '+'
                  )}
                  {renderFmtPopover(badgeKey, 'left')}
                </div>
              )}
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  backgroundColor: isWarning ? '#FEE2E2' : '#FEF9C3',
                  border: `${2 * effectiveScale}px solid #0F172A`,
                  borderRadius: mm(3.2),
                  boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px #0F172A`,
                  padding: `${mm(2.8)} ${mm(3.6)}`,
                }}
              >
                {comicHeadingVisible && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.boxPt + 0.5),
                      fontWeight: 800,
                      color: isWarning ? '#DC2626' : '#0F172A',
                      textTransform: 'uppercase',
                      marginBottom: mm(0.8),
                    }}
                  >
                    {activeComicPrefix.trim() && (
                      <span
                        title={canEdit ? 'Nhấp để sửa hoặc ẩn nhãn dẫn' : undefined}
                        onClick={editComicPrefix}
                        className={`relative inline-block ${hoverEditClass}`}
                      >
                        {activeComicPrefix.trim()}
                        {frag.block.title.trim() && comicSep === ': ' ? ':' : ''}
                        {renderFmtPopover(prefixKey, 'left')}
                      </span>
                    )}
                    {frag.block.title.trim() ? (
                      <>
                        {activeComicPrefix.trim() ? ' ' : ''}
                        {renderText(
                          frag.block.title,
                          isWarning ? '#DC2626' : '#0F172A',
                          true
                        )}
                      </>
                    ) : null}
                  </div>
                )}
                <div
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.boxPt),
                    lineHeight: 1.42,
                    color: '#0F172A',
                    fontVariantNumeric: bodyTabular,
                  }}
                >
                  {frag.block.lines.map((line, lIdx) => (
                    <div key={lIdx}>{renderText(line, '#0F172A')}</div>
                  ))}
                </div>
              </div>
            </aside>
          );
        }

        if (tpl === 'th-kawaii') {
          const pillBg = isWarning ? '#8B5CF6' : '#EC4899';
          const cardBg = isWarning ? '#E0F2FE' : '#FCE7F3';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: cardBg,
                borderRadius: mm(4.8),
                padding: `${calloutHeadingText ? mm(4.6) : mm(3.4)} ${mm(4.2)} ${mm(3.4)}`,
                marginTop: calloutHeadingText ? mm(5.2) : mm(3.2),
                marginBottom: mm(4.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    position: 'absolute',
                    top: `-${mm(2.1)}`,
                    left: mm(4),
                    backgroundColor: pillBg,
                    color: '#FFFFFF',
                    borderRadius: '9999px',
                    padding: `${mm(0.5)} ${mm(2.8)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt),
                    fontWeight: 700,
                  }}
                >
                  ✦ {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#475569',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#BE185D')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'th-cheatsheet') {
          const darkInk = '#0F172A';
          const barBg = isWarning
            ? isBwPhotocopy
              ? '#4D4D4D'
              : '#EA580C'
            : darkInk;
          const surfaceBg = isBwPhotocopy ? '#FFFFFF' : '#FFF7ED';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: surfaceBg,
                border: `${1.5 * effectiveScale}px solid ${darkInk}`,
                borderRadius: mm(1.1),
                boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px ${darkInk}`,
                overflow: 'hidden',
                marginTop: mm(3.2),
                marginBottom: mm(3.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  backgroundColor: barBg,
                  color: '#FFFFFF',
                  borderBottom: `${1.5 * effectiveScale}px solid ${darkInk}`,
                  padding: `${mm(1.2)} ${mm(3.4)}`,
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.metaPt + 0.4),
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                }}
              >
                {isWarning ? '⚠ ' : '★ '}
                {calloutHeadingText || (isWarning ? 'CẢNH BÁO BẪY THI' : 'MẸO NHANH')}
              </div>
              <div
                style={{
                  padding: `${mm(2.6)} ${mm(3.4)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.44,
                  color: darkInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i}>{renderText(l, darkInk)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'toeic-1012') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ghi chú' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: isFirstOnPage ? 0 : `${16 * effectiveScale}px`,
                marginBottom: `${16 * effectiveScale}px`,
                padding: `${2 * effectiveScale}px 0`,
                textAlign: frag.block.align ?? 'left',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.bodyPt),
                    fontWeight: 700,
                    color: '#111111',
                    marginBottom: `${4 * effectiveScale}px`,
                    lineHeight: 1.45,
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(Math.max(9.2, typo.bodyPt - 0.3)),
                  lineHeight: Math.max(1.65, config.lineHeight),
                  color: '#111111',
                  paddingLeft: `${10 * effectiveScale}px`,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i} style={{ marginBottom: `${2.5 * effectiveScale}px` }}>
                    {renderText(l, '#111111')}
                  </div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'vn-textbook') {
          const isWarn = frag.block.semanticTone === 'warning';
          const hdrBg = isBwPhotocopy
            ? isWarn
              ? '#333333'
              : '#1F1F1F'
            : isWarn
            ? '#D9480F'
            : '#0B5ED7';
          const boxBg = isBwPhotocopy ? '#F6F6F6' : isWarn ? '#FFF7ED' : '#F0F7FF';
          const boxBorder = isBwPhotocopy ? '#444444' : isWarn ? '#D9480F' : '#BFDBFE';
          const bodyInk = isBwPhotocopy ? '#000000' : '#1E293B';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa hộp kiến thức' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(2.6),
                marginBottom: mm(3),
                border: `${1 * effectiveScale}px ${isWarn ? 'dashed' : 'solid'} ${boxBorder}`,
                borderRadius: `${5 * effectiveScale}px`,
                backgroundColor: boxBg,
                overflow: 'hidden',
                textAlign: frag.block.align ?? 'left',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    backgroundColor: hdrBg,
                    color: '#FFFFFF',
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8.8, typo.bodyPt - 0.8)),
                    fontWeight: 700,
                    padding: `${mm(1.3)} ${mm(3)}`,
                    letterSpacing: '0.02em',
                  }}
                >
                  {isWarn ? `⚠ ${calloutHeadingText}` : calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.2)} ${mm(3)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(Math.max(9.4, typo.bodyPt - 0.3)),
                  lineHeight: config.lineHeight,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i} style={{ marginBottom: mm(0.7) }}>
                    {renderText(l, bodyInk)}
                  </div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'vn-university') {
          const isWarn = frag.block.semanticTone === 'warning';
          const vnRed = isBwPhotocopy ? '#111111' : '#8C1D18';
          const boxBg = isBwPhotocopy ? '#F7F7F7' : isWarn ? '#FEF2F2' : '#FAF8F5';
          const boxBorder = isBwPhotocopy ? '#444444' : isWarn ? '#8C1D18' : '#D6CEC2';
          const ink = isBwPhotocopy ? '#000000' : '#1C1917';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung học thuật' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(2.8),
                marginBottom: mm(3.2),
                backgroundColor: boxBg,
                border: `${0.9 * effectiveScale}px ${isWarn ? 'dashed' : 'solid'} ${boxBorder}`,
                borderTop: `${2.2 * effectiveScale}px solid ${vnRed}`,
                borderRadius: 0,
                padding: `${mm(2.4)} ${mm(3.4)}`,
                textAlign: frag.block.align ?? 'left',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(9.2, typo.bodyPt - 0.5)),
                    fontWeight: 700,
                    color: vnRed,
                    marginBottom: mm(1.1),
                    letterSpacing: '0.02em',
                  }}
                >
                  {isWarn ? `⚠ ${calloutHeadingText}` : calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(Math.max(9.4, typo.bodyPt - 0.2)),
                  lineHeight: config.lineHeight,
                  color: ink,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i} style={{ marginBottom: mm(0.7) }}>
                    {renderText(l, ink)}
                  </div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'vn-exam') {
          const isWarn = frag.block.semanticTone === 'warning';
          const accentCol = isBwPhotocopy
            ? '#1A1A1A'
            : isWarn
            ? '#B91C1C'
            : '#0F5132';
          const boxBg = isBwPhotocopy ? '#F6F6F6' : isWarn ? '#FEF2F2' : '#F2FAF6';
          const ink = isBwPhotocopy ? '#000000' : '#111827';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung phương pháp / bẫy đề' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(2.4),
                marginBottom: mm(2.8),
                backgroundColor: boxBg,
                border: `${1.2 * effectiveScale}px ${isWarn ? 'dashed' : 'solid'} ${accentCol}`,
                borderRadius: `${3.5 * effectiveScale}px`,
                padding: `${mm(2)} ${mm(3)}`,
                textAlign: frag.block.align ?? 'left',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8.8, typo.bodyPt - 0.6)),
                    fontWeight: 800,
                    color: accentCol,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    marginBottom: mm(1),
                  }}
                >
                  {isWarn ? `⚠ ${calloutHeadingText}` : calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(Math.max(9.2, typo.bodyPt - 0.3)),
                  lineHeight: config.lineHeight,
                  color: ink,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i} style={{ marginBottom: mm(0.6) }}>
                    {renderText(l, ink)}
                  </div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'th-comic-green') {
          const ink = isBwPhotocopy ? '#111111' : '#14532D';
          const warnInk = isBwPhotocopy ? '#111111' : '#B45309';
          const cardBg = isBwPhotocopy
            ? '#FFFFFF'
            : isWarning
            ? '#FFFBEB'
            : '#F0FDF4';
          const cardBorder = isWarning ? warnInk : ink;
          const cardShadow = isBwPhotocopy
            ? '#999999'
            : isWarning
            ? '#FDE68A'
            : '#86EFAC';
          const leftBar = isWarning
            ? undefined
            : `${5 * effectiveScale}px solid ${isBwPhotocopy ? '#222222' : '#16A34A'}`;
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: cardBg,
                backgroundImage:
                  !isBwPhotocopy && !isWarning
                    ? 'radial-gradient(#CBD5E1 0.75px, transparent 0.75px)'
                    : undefined,
                backgroundSize:
                  !isBwPhotocopy && !isWarning
                    ? `${14 * effectiveScale}px ${14 * effectiveScale}px`
                    : undefined,
                border: `${1.8 * effectiveScale}px solid ${cardBorder}`,
                ...(leftBar ? { borderLeft: leftBar } : {}),
                borderRadius: `${10 * effectiveScale}px`,
                boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px ${cardShadow}`,
                padding: `${6.5 * effectiveScale}px ${9 * effectiveScale}px`,
                marginTop: 0,
                marginBottom: inCompactGrid ? 0 : `${8 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
                height: inCompactGrid ? '100%' : undefined,
                boxSizing: 'border-box',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8.5, typo.boxPt)),
                    fontWeight: 800,
                    color: isWarning ? warnInk : isBwPhotocopy ? '#111111' : '#15803D',
                    marginBottom: `${3 * effectiveScale}px`,
                    lineHeight: 1.25,
                    display: 'flex',
                    alignItems: 'center',
                    gap: `${4 * effectiveScale}px`,
                  }}
                >
                  <span aria-hidden="true">{isWarning ? '⚠' : '✎'}</span>
                  <span>{calloutHeadingText}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.32,
                  color: ink,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((l, i) => (
                  <div key={i}>{renderText(l, ink)}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'th-classroom') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: isWarning ? '#FEE2E2' : '#FEF9C3',
                border: `${1.2 * effectiveScale}px solid ${isWarning ? '#DC2626' : '#D97706'}`,
                borderRadius: mm(1.6),
                padding: `${mm(3)} ${mm(3.8)} ${mm(3)} ${mm(7)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: mm(1.8),
                  bottom: mm(1.8),
                  left: mm(1.8),
                  width: mm(2.6),
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-around',
                  alignItems: 'center',
                }}
              >
                {Array.from({ length: 4 }).map((_, dotIdx) => (
                  <span
                    key={dotIdx}
                    style={{
                      width: mm(2),
                      height: mm(2),
                      borderRadius: '9999px',
                      backgroundColor: '#FFFFFF',
                      border: `1px solid #94A3B8`,
                    }}
                  />
                ))}
              </div>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: mm(5.4),
                  width: '1px',
                  backgroundColor: 'rgba(220, 38, 38, 0.35)',
                }}
              />
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.4),
                    fontWeight: 700,
                    color: isWarning ? '#B91C1C' : '#92400E',
                    marginBottom: mm(1),
                  }}
                >
                  ✎ {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.45,
                  color: '#1E293B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E293B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'finland') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FFF7ED' : '#F0F7F8',
                border: `${1 * effectiveScale}px solid ${isWarning ? '#FDBA74' : '#C5E0E5'}`,
                borderRadius: mm(2.6),
                padding: `${mm(3.4)} ${mm(4.2)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  className="flex items-center gap-1.5"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.3),
                    fontWeight: 700,
                    color: isWarning ? '#C25E1A' : '#2A6F7B',
                    marginBottom: mm(1.2),
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: pt(typo.boxPt - 1) }}>
                    {isWarning ? '▲' : '◉'}
                  </span>
                  <span>{calloutHeadingText}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#1E293B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E293B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'denmark') {
          const bracketCol = isWarning ? '#A4644B' : '#3E5641';
          const bracketLen = mm(3.4);
          const bracketW = `${1.1 * effectiveScale}pt solid ${bracketCol}`;
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: isWarning ? '#F8EFEA' : '#F3F1EA',
                padding: `${mm(3.2)} ${mm(3.8)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: bracketLen,
                  height: bracketLen,
                  borderTop: bracketW,
                  borderLeft: bracketW,
                }}
              />
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  bottom: 0,
                  right: 0,
                  width: bracketLen,
                  height: bracketLen,
                  borderBottom: bracketW,
                  borderRight: bracketW,
                }}
              />
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.3),
                    fontWeight: 700,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: bracketCol,
                    marginBottom: mm(1.2),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#222220',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#222220')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'belgium') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                border: `${1.25 * effectiveScale}pt solid #18181B`,
                borderRadius: mm(1.2),
                backgroundColor: isWarning ? '#FDF3DC' : '#EEF4F9',
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    backgroundColor: isWarning ? '#E09F3E' : '#2B5B84',
                    color: isWarning ? '#18181B' : '#FFFFFF',
                    borderBottom: `${1.25 * effectiveScale}pt solid #18181B`,
                    borderTopLeftRadius: mm(0.8),
                    borderTopRightRadius: mm(0.8),
                    padding: `${mm(1.4)} ${mm(3.6)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt),
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.8)} ${mm(3.6)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#18181B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#18181B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'brazil') {
          const ruleCol = isWarning ? '#D97706' : '#0E5A46';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: isWarning ? '#FFFBEB' : '#ECFDF5',
                borderTop: `${0.85 * effectiveScale}pt solid ${ruleCol}`,
                borderBottom: `${0.85 * effectiveScale}pt solid ${ruleCol}`,
                padding: `${mm(3.2)} ${mm(4)} ${mm(3.2)} ${mm(6.5)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: mm(0.8),
                  left: mm(1.8),
                  fontFamily: pairing.headingCss,
                  fontSize: pt(24),
                  lineHeight: 1,
                  fontWeight: 700,
                  color: '#D97706',
                }}
              >
                “
              </span>
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    color: ruleCol,
                    marginBottom: mm(1.1),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#171717',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#171717')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'uk') {
          const ruleCol = isWarning ? '#8C2D19' : '#002147';
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FAF0EC' : '#F4F1EA',
                borderTop: `${1.5 * effectiveScale}pt solid ${ruleCol}`,
                borderBottom: `${0.75 * effectiveScale}pt solid ${ruleCol}`,
                padding: `${mm(3.4)} ${mm(4.2)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.3),
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: ruleCol,
                    marginBottom: mm(1.2),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.52,
                  color: '#1A1D21',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1A1D21')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'france') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FDF2F2' : '#F5EFE4',
                border: `${0.75 * effectiveScale}pt solid #1E1B18`,
                borderTop: `${1.5 * effectiveScale}pt solid #B91C1C`,
                padding: `${mm(3.4)} ${mm(4.4)}`,
                marginTop: mm(3.4),
                marginBottom: mm(3.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 1),
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    textAlign: 'center',
                    color: '#B91C1C',
                    marginBottom: mm(1.4),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.56,
                  color: '#1E1B18',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E1B18')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'germany') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                border: `${1.5 * effectiveScale}px solid #111111`,
                backgroundColor: isWarning ? '#FEF9C3' : '#F5F5F4',
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    backgroundColor: isWarning ? '#D92B2B' : '#111111',
                    color: isWarning ? '#FFFFFF' : '#FACC15',
                    padding: `${mm(1.3)} ${mm(3.4)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.8)} ${mm(3.4)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#111111',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#111111')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'switzerland') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FEF2F2' : '#F4F4F5',
                borderTop: `${2 * effectiveScale}px solid #E11D2E`,
                padding: `${mm(2.8)} ${mm(3.2)}`,
                marginTop: mm(2.6),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.5),
                    fontWeight: 800,
                    letterSpacing: '0.09em',
                    textTransform: 'uppercase',
                    color: '#E11D2E',
                    marginBottom: mm(1),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt - 0.3),
                  lineHeight: 1.44,
                  color: '#09090B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#09090B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'singapore') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                border: `${1 * effectiveScale}px solid ${isWarning ? '#EA580C' : '#0F766E'}`,
                borderRadius: mm(1.6),
                overflow: 'hidden',
                backgroundColor: isWarning ? '#FFF7ED' : '#F0FDFA',
                marginTop: mm(3.2),
                marginBottom: mm(3.5),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    backgroundColor: isWarning ? '#FFEDD5' : '#CCFBF1',
                    color: isWarning ? '#C2410C' : '#0F766E',
                    borderBottom: `${1 * effectiveScale}px solid ${isWarning ? '#FDBA74' : '#99F6E4'}`,
                    padding: `${mm(1.4)} ${mm(3.4)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.8)} ${mm(3.4)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#0F172A',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#0F172A')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'sweden') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#F7EDE8' : '#F2EFE9',
                border: `${1 * effectiveScale}px solid ${isWarning ? '#DFC3B5' : '#DDD6CA'}`,
                borderRadius: mm(2.6),
                padding: `${mm(3.4)} ${mm(4.2)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: isWarning ? '#B56345' : '#4A665A',
                    marginBottom: mm(1.2),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.56,
                  color: '#2D312E',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#2D312E')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'italy') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#F9EBE6' : '#F2EDE6',
                borderTop: `${1 * effectiveScale}pt solid #B45338`,
                padding: `${mm(2.8)} ${mm(3.4)}`,
                marginTop: mm(2.6),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.5),
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: '#B45338',
                    marginBottom: mm(1),
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt - 0.3),
                  lineHeight: 1.46,
                  color: '#1C1917',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1C1917')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'spain') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FDF1EC' : '#EEF4FB',
                border: `${1 * effectiveScale}px solid ${isWarning ? '#F0C2B0' : '#CBD8E8'}`,
                borderRadius: mm(1.2),
                padding: `${mm(3.2)} ${mm(4.2)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  className="flex items-center gap-1.5"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.5),
                    fontWeight: 700,
                    color: isWarning ? '#C85A32' : '#1E4E8C',
                    marginBottom: mm(1.2),
                  }}
                >
                  <span aria-hidden="true" style={{ color: '#C85A32', fontSize: pt(typo.boxPt - 0.4) }}>
                    ◇
                  </span>
                  <span>{calloutHeadingText}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#1E242B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E242B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'australia') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FDF3F0' : '#EFF8F8',
                border: `${1 * effectiveScale}px solid ${isWarning ? '#F3C4B8' : '#BFE0E2'}`,
                borderRadius: mm(2.6),
                padding: `${mm(3.4)} ${mm(4.2)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  className="flex items-center gap-1.5"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: isWarning ? '#C85A40' : '#0B6E75',
                    marginBottom: mm(1.2),
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: mm(1.6),
                      height: mm(1.6),
                      borderRadius: '9999px',
                      backgroundColor: isWarning ? '#E07A5F' : '#2A9D8F',
                      display: 'inline-block',
                    }}
                  />
                  <span>{calloutHeadingText}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.52,
                  color: '#1B2A30',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1B2A30')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'netherlands') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#FFF7ED' : '#F4F4F5',
                border: `${0.9 * effectiveScale}pt solid ${isWarning ? '#EA580C' : '#18181B'}`,
                padding: `${mm(2.6)} ${mm(3.2)}`,
                marginTop: mm(2.6),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.6),
                    fontWeight: 700,
                    color: '#EA580C',
                    marginBottom: mm(1),
                  }}
                >
                  [{isWarning ? 'ALERT' : 'NOTE'}] {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt - 0.3),
                  lineHeight: 1.44,
                  color: '#18181B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#18181B')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'taiwan') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isWarning ? '#F8EEEA' : '#F4F0E8',
                border: `${0.75 * effectiveScale}pt solid ${isWarning ? '#DFC3B8' : '#DCD4C6'}`,
                borderRadius: mm(0.8),
                padding: `${mm(3.4)} ${mm(4.4)}`,
                marginTop: mm(3.4),
                marginBottom: mm(3.8),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  className="flex items-center gap-1.5"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.3),
                    fontWeight: 600,
                    color: isWarning ? '#9B5B44' : '#2F4858',
                    marginBottom: mm(1.3),
                  }}
                >
                  <span aria-hidden="true" style={{ color: '#9B5B44', fontSize: pt(7.5) }}>
                    ●
                  </span>
                  <span>{calloutHeadingText}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.58,
                  color: '#2C2F30',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#2C2F30')}</div>
                ))}
              </div>
            </aside>
          );
        }

        if (tpl === 'india') {
          return (
            <aside
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
              onClick={editCalloutHandler}
              className={hoverEditClass}
              style={{
                border: `${1 * effectiveScale}px solid ${isWarning ? '#FCD34D' : '#C7D2FE'}`,
                backgroundColor: isWarning ? '#FFFBEB' : '#EEF2FF',
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {calloutHeadingText && (
                <div
                  style={{
                    backgroundColor: isWarning ? '#D97706' : '#1E3A8A',
                    color: '#FFFFFF',
                    padding: `${mm(1.3)} ${mm(3.4)}`,
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  {calloutHeadingText}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.8)} ${mm(3.4)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#111827',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#111827')}</div>
                ))}
              </div>
            </aside>
          );
        }

        return (
          <aside
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa khung nội dung & nhãn' : undefined}
            onClick={editCalloutHandler}
            className={hoverEditClass}
            style={{
              backgroundColor: toneBg,
              border: `${0.75 * effectiveScale}pt ${isWarning && isBwPhotocopy ? 'dashed' : 'solid'} ${borderCol}`,
              borderLeft: `${(isWarning ? 3 : 2.5) * effectiveScale}pt solid ${toneColor}`,
              borderRadius: 0,
              padding: `${mm(3.2)} ${mm(4)}`,
              marginTop: mm(3.2),
              marginBottom: mm(3.4),
              textAlign: frag.block.align ?? 'left',
            }}
          >
            {calloutHeadingText && (
              <div
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.boxPt + 0.3),
                  fontWeight: 700,
                  color: toneColor,
                  marginBottom: mm(1.2),
                }}
              >
                {calloutHeadingText}
              </div>
            )}
            <div
              style={{
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.boxPt),
                lineHeight: 1.35,
                color: textCol,
                fontVariantNumeric: bodyTabular,
              }}
            >
              {frag.block.lines.map((line, lIdx) => (
                <div key={lIdx}>{renderText(line, textCol)}</div>
              ))}
            </div>
          </aside>
        );
      }

      case 'quote': {
        const key = frag.block.id;
        const qBlock = frag.block;
        const styleVariant = qBlock.styleVariant || 'classic';
        const tagLabel = qBlock.tagLabel || 'Châm ngôn';

        const variantToMetaToken = (v: 'classic' | 'script' | 'minimal') =>
          v === 'script' ? 'thư pháp' : v === 'minimal' ? 'tối giản' : '';

        const buildQuoteHeader = (
          attrText: string | undefined,
          variant: 'classic' | 'script' | 'minimal'
        ) => {
          const cleanAttr = (attrText || '').trim();
          const styleTok = variantToMetaToken(variant);
          const parts = [cleanAttr, styleTok].filter(Boolean);
          return parts.length > 0 ? `[${tagLabel}: ${parts.join(' | ')}]` : `[${tagLabel}]`;
        };

        const applyQuoteStyle = (nextVariant: 'classic' | 'script' | 'minimal') => {
          if (!onUpdateBlockLines) return;
          const alignLine = qBlock.align ? [alignmentToTag(qBlock.align)] : [];
          const attrSrc = editing?.key === key ? editing.title : qBlock.attribution;
          const bodyLines =
            editing?.key === key
              ? editing.body.replace(/\r\n/g, '\n').split('\n')
              : qBlock.lines;
          onUpdateBlockLines(qBlock.lineStart, qBlock.lineEnd, [
            ...alignLine,
            buildQuoteHeader(attrSrc, nextVariant),
            ...bodyLines,
          ]);
        };

        if (editing?.key === key) {
          return (
            <div key={`${key}-${idx}`} style={{ width: '100%', boxSizing: 'border-box' }}>
              <div
                className="no-print mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                style={{ fontFamily: pairing.labelSansCss }}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="font-semibold text-[#1E3A5F]">Kiểu chữ nghiêng cách điệu:</span>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'classic', label: 'Cổ điển' },
                      { id: 'script', label: 'Thư pháp' },
                      { id: 'minimal', label: 'Tối giản' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => applyQuoteStyle(opt.id)}
                      className={`px-2 py-0.5 rounded font-medium border transition-colors cursor-pointer ${
                        styleVariant === opt.id
                          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {renderInlineEditorBox(editing)}
            </div>
          );
        }

        const isScript = styleVariant === 'script';
        const isMinimal = styleVariant === 'minimal';
        const inkColor = isBwPhotocopy ? '#111111' : primaryCol;
        const bodyInkColor = isBwPhotocopy ? '#111111' : textCol;
        const subtleRuleColor = isBwPhotocopy ? '#333333' : borderCol;
        const accentRuleColor = isBwPhotocopy ? '#111111' : primaryCol;
        const surfaceBg = isBwPhotocopy ? '#FAFAFA' : boxBgCol;
        const resolvedAlign = qBlock.align ?? (isMinimal ? 'left' : 'center');

        const quoteFontFamily = isScript
          ? `'Dancing Script', 'Cormorant Garamond', Georgia, cursive`
          : isMinimal
          ? `'Playfair Display', 'Lora', Georgia, serif`
          : `'Cormorant Garamond', 'Playfair Display', 'Lora', Georgia, serif`;
        const quoteFontSizePt = isScript
          ? typo.bodyPt * 1.32
          : isMinimal
          ? typo.bodyPt * 1.08
          : typo.bodyPt * 1.22;

        const hoverStyleBar =
          canEdit && onUpdateBlockLines ? (
            <div
              className="no-print absolute right-1.5 top-1 z-20 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white/95 px-1 py-0.5 shadow-sm opacity-0 group-hover/quote:opacity-100 focus-within:opacity-100 transition-opacity"
              style={{ fontFamily: pairing.labelSansCss }}
              onClick={(e) => e.stopPropagation()}
            >
              {(
                [
                  { id: 'classic', label: 'Cổ điển' },
                  { id: 'script', label: 'Thư pháp' },
                  { id: 'minimal', label: 'Tối giản' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    applyQuoteStyle(opt.id);
                  }}
                  className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded transition-colors cursor-pointer ${
                    styleVariant === opt.id
                      ? 'bg-[#1E3A5F] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  title={`Chuyển sang kiểu ${opt.label}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null;

        return (
          <figure
            key={`${key}-${idx}`}
            title={
              canEdit
                ? 'Nhấp để sửa ca dao / tục ngữ / châm ngôn hoặc chọn kiểu Cổ điển · Thư pháp · Tối giản'
                : undefined
            }
            onClick={(e) =>
              startEdit(e, {
                key,
                title: qBlock.attribution || '',
                body: qBlock.lines.join('\n'),
                fieldLabels: {
                  title: 'Nguồn / Tác giả (để trống nếu không cần, vd: Ca dao Việt Nam)',
                  body: 'Nội dung nhiều hàng (mỗi dòng 1 câu ca dao / tục ngữ / châm ngôn; gõ --- để tạo vạch ngăn khổ)',
                },
                multiline: true,
                allowAlign: true,
                align: qBlock.align,
                onSave: ({ title, body, align }) => {
                  const alignLine = align ? [alignmentToTag(align)] : [];
                  const outLines = body
                    .replace(/\r\n/g, '\n')
                    .split('\n')
                    .map((l) => l.trim())
                    .filter((l) => l.length > 0);
                  onUpdateBlockLines?.(qBlock.lineStart, qBlock.lineEnd, [
                    ...alignLine,
                    buildQuoteHeader(title, styleVariant),
                    ...(outLines.length > 0 ? outLines : ['...']),
                  ]);
                },
              })
            }
            className={`relative group/quote ${hoverEditClass}`}
            style={{
              position: 'relative',
              marginTop: isFirstOnPage ? 0 : mm(3.6),
              marginBottom: mm(3.8),
              marginLeft: 0,
              marginRight: 0,
              backgroundColor: surfaceBg,
              borderTop: isMinimal
                ? `${0.5 * effectiveScale}pt solid ${subtleRuleColor}`
                : `${1.25 * effectiveScale}pt solid ${accentRuleColor}`,
              borderBottom: isMinimal
                ? `${0.5 * effectiveScale}pt solid ${subtleRuleColor}`
                : `${1.25 * effectiveScale}pt solid ${accentRuleColor}`,
              borderLeft: isMinimal
                ? `${2.8 * effectiveScale}pt solid ${accentRuleColor}`
                : `${0.6 * effectiveScale}pt solid ${subtleRuleColor}`,
              borderRight: isMinimal
                ? `${0.5 * effectiveScale}pt solid ${subtleRuleColor}`
                : `${0.6 * effectiveScale}pt solid ${subtleRuleColor}`,
              borderRadius: isMinimal ? `${2 * effectiveScale}px` : `${3 * effectiveScale}px`,
              padding: isMinimal
                ? `${mm(3.4)} ${mm(5)} ${mm(3.4)} ${mm(5.4)}`
                : `${mm(4.2)} ${mm(7.2)}`,
              boxSizing: 'border-box',
              overflow: 'hidden',
              breakInside: 'avoid',
              pageBreakInside: 'avoid',
            }}
          >
            {hoverStyleBar}

            {/* Subtle inner decorative frame for classic/script styles */}
            {!isMinimal && (
              <>
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: `${-2 * effectiveScale}px`,
                    left: mm(2.6),
                    fontFamily: `'Cormorant Garamond', Georgia, serif`,
                    fontStyle: 'italic',
                    fontWeight: 700,
                    fontSize: pt(typo.bodyPt * 3.1),
                    lineHeight: 1,
                    color: accentRuleColor,
                    opacity: isBwPhotocopy ? 0.16 : 0.14,
                    pointerEvents: 'none',
                    userSelect: 'none',
                  }}
                >
                  “
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    bottom: `${-11 * effectiveScale}px`,
                    right: mm(2.8),
                    fontFamily: `'Cormorant Garamond', Georgia, serif`,
                    fontStyle: 'italic',
                    fontWeight: 700,
                    fontSize: pt(typo.bodyPt * 3.1),
                    lineHeight: 1,
                    color: accentRuleColor,
                    opacity: isBwPhotocopy ? 0.16 : 0.14,
                    pointerEvents: 'none',
                    userSelect: 'none',
                  }}
                >
                  ”
                </span>
              </>
            )}

            {/* Multi-line stylized italic lines */}
            <div
              style={{
                position: 'relative',
                zIndex: 1,
                fontFamily: quoteFontFamily,
                fontStyle: isScript ? 'normal' : 'italic',
                fontWeight: isScript ? 600 : isMinimal ? 500 : 600,
                fontSize: pt(quoteFontSizePt),
                lineHeight: isScript ? 1.56 : 1.62,
                letterSpacing: isScript ? '0.015em' : '0.01em',
                color: bodyInkColor,
                textAlign: resolvedAlign,
              }}
            >
              {qBlock.lines.map((line, lIdx) =>
                /^-{3,}$/.test(line.trim()) ? (
                  <div
                    key={lIdx}
                    style={{
                      width: mm(14),
                      height: `${0.7 * effectiveScale}pt`,
                      backgroundColor: accentRuleColor,
                      opacity: 0.35,
                      margin:
                        resolvedAlign === 'center'
                          ? `${mm(2)} auto`
                          : resolvedAlign === 'right'
                          ? `${mm(2)} 0 ${mm(2)} auto`
                          : `${mm(2)} 0`,
                    }}
                  />
                ) : (
                  <div
                    key={lIdx}
                    style={{
                      marginBottom:
                        lIdx < qBlock.lines.length - 1 ? mm(0.95) : 0,
                    }}
                  >
                    {renderText(line, inkColor, true)}
                  </div>
                )
              )}
            </div>

            {/* Optional Attribution / Source line */}
            {qBlock.attribution && (
              <figcaption
                style={{
                  position: 'relative',
                  zIndex: 1,
                  marginTop: mm(2.4),
                  paddingTop: mm(1.6),
                  borderTop: isMinimal
                    ? 'none'
                    : `${0.5 * effectiveScale}pt solid ${subtleRuleColor}`,
                  fontFamily: pairing.labelSansCss,
                  fontStyle: 'italic',
                  fontWeight: 600,
                  fontSize: pt(Math.max(8, typo.metaPt)),
                  letterSpacing: '0.03em',
                  color: isBwPhotocopy ? '#222222' : inkColor,
                  opacity: isBwPhotocopy ? 1 : 0.86,
                  textAlign: resolvedAlign === 'left' ? 'left' : 'right',
                }}
              >
                — {renderText(qBlock.attribution, inkColor, true)}
              </figcaption>
            )}
          </figure>
        );
      }

      case 'formula': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        return (
          <div
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa công thức' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                title: frag.block.caption || 'Công thức',
                secondary: frag.block.labelNumber || '',
                body: frag.block.expression,
                multiline: false,
                allowColorTag: false,
                onSave: ({ title, secondary, body }) => {
                  const header = `[Công thức: ${(title || 'Công thức').trim()}${
                    secondary ? ` | ${secondary.trim()}` : ''
                  }]`;
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    header,
                    body.trim(),
                  ]);
                },
              })
            }
            className={hoverEditClass}
            style={{
              backgroundColor: tpl === 'th-classroom' ? '#1E463A' : tpl === 'th-kawaii' ? '#FCE7F3' : boxBgCol,
              border:
                tpl === 'th-classroom'
                  ? `${2 * effectiveScale}px solid #B45309`
                  : tpl === 'th-comic'
                  ? `${2 * effectiveScale}px solid #0F172A`
                  : tpl === 'th-kawaii'
                  ? `${1.5 * effectiveScale}px solid #FBCFE8`
                  : `${0.6 * effectiveScale}pt solid ${borderCol}`,
              borderRadius:
                tpl === 'th-classroom' || tpl === 'th-shortnote'
                  ? mm(2)
                  : tpl === 'th-kawaii'
                  ? mm(4)
                  : 0,
              boxShadow:
                tpl === 'th-comic'
                  ? `${3 * effectiveScale}px ${3 * effectiveScale}px 0px #0F172A`
                  : undefined,
              padding: `${mm(3)} ${mm(4)}`,
              marginTop: mm(3),
              marginBottom: mm(3.2),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: mm(3),
            }}
          >
            <div
              style={{
                flex: 1,
                textAlign: 'center',
                fontFamily:
                  tpl === 'th-classroom'
                    ? pairing.headingCss
                    : pairing.styleGroup === 'technical'
                    ? monoCss
                    : 'Georgia, serif',
                fontStyle:
                  tpl === 'th-classroom' || pairing.styleGroup === 'technical'
                    ? 'normal'
                    : 'italic',
                fontWeight: tpl === 'th-classroom' ? 700 : undefined,
                fontSize: pt(typo.bodyPt * 1.05),
                color: tpl === 'th-classroom' ? '#FDE047' : textCol,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {frag.block.expression}
            </div>
            {frag.block.labelNumber && (
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  color: tpl === 'th-classroom' ? '#FFFFFF' : secondaryCol,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {frag.block.labelNumber}
              </div>
            )}
          </div>
        );
      }

      case 'example': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const defaultExLabel = `Ví dụ ${frag.block.autoNumber}`;
        const exDisplayLabel =
          frag.block.customLabel !== undefined ? frag.block.customLabel : defaultExLabel;
        const editExampleHandler = (e: React.MouseEvent) =>
          startEdit(e, {
            key,
            title: exDisplayLabel,
            secondary: frag.block.title,
            body: frag.block.lines.join('\n'),
            fieldLabels: {
              title: 'Nhãn / STT ví dụ (để trống để ẩn)',
              secondary: 'Tiêu đề ví dụ',
              body: 'Nội dung ví dụ',
            },
            multiline: true,
            allowAlign: true,
            align: frag.block.align,
            extraActions:
              frag.block.customLabel !== undefined && onUpdateBlockLines
                ? [
                    {
                      label: 'Khôi phục STT tự động',
                      onClick: () => {
                        const alignLine = frag.block.align
                          ? [alignmentToTag(frag.block.align)]
                          : [];
                        onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
                          ...alignLine,
                          `[Ví dụ: ${frag.block.title}]`,
                          ...frag.block.lines,
                        ]);
                      },
                    },
                  ]
                : undefined,
            onSave: ({ title, secondary, body, align }) => {
              const enteredLabel = (title ?? '').trim();
              const enteredTitle = (secondary ?? '').trim();
              const contentLines = body
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const alignLine = align ? [alignmentToTag(align)] : [];
              const isDefault =
                frag.block.customLabel === undefined && enteredLabel === defaultExLabel;
              const tagLine = isDefault
                ? `[Ví dụ: ${enteredTitle}]`
                : `[Ví dụ: ${enteredLabel} | ${enteredTitle}]`;
              onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                ...alignLine,
                tagLine,
                ...contentLines,
              ]);
            },
          });

        if (tpl === 'usa') {
          const usaHead = joinKindTitle(exDisplayLabel, frag.block.title, ' — ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                borderLeft: `${2 * effectiveScale}px solid ${primaryCol}`,
                paddingLeft: mm(3.2),
                marginTop: mm(3),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {usaHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt + 0.3),
                    fontWeight: 800,
                    color: primaryCol,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    marginBottom: mm(0.8),
                  }}
                >
                  {usaHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.4,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div
                    key={lIdx}
                    style={{
                      fontWeight: lIdx === 0 ? 600 : 400,
                      fontStyle: lIdx > 0 ? 'italic' : 'normal',
                      color: lIdx === 0 ? textCol : '#475569',
                      marginBottom: mm(0.5),
                    }}
                  >
                    {renderText(line, lIdx === 0 ? textCol : '#475569')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'china-a') {
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                padding: `${mm(1.5)} ${mm(2)}`,
                marginTop: mm(3),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt + 0.2),
                  lineHeight: 1.65,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {exDisplayLabel && (
                  <>
                    <span style={{ color: '#B83227', fontWeight: 700, fontFamily: pairing.headingCss }}>
                      「{exDisplayLabel}」
                    </span>{' '}
                  </>
                )}
                {frag.block.title && (
                  <strong style={{ color: '#1C252C' }}>{frag.block.title}: </strong>
                )}
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx} style={{ paddingLeft: mm(3.5) }}>
                    {renderText(line, textCol)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'thailand') {
          const avatarKey = `thExAvatar:${key}`;
          const avatarText = getFmt(avatarKey, ':)');
          const thHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={`flex items-start gap-2.5 ${hoverEditClass}`}
              style={{
                marginTop: mm(3.4),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {(avatarText || (!isPrintMode && canEdit)) && (
                <div
                  title={canEdit ? 'Nhấp để sửa ký hiệu avatar' : undefined}
                  onClick={(e) => startFormatLabelEdit(e, avatarKey, ':)', 'Ký hiệu trong vòng tròn (để trống để ẩn)')}
                  className={`relative ${hoverEditClass} ${!avatarText ? 'opacity-25 hover:opacity-100' : ''}`}
                  style={{
                    minWidth: mm(7.5),
                    height: mm(7.5),
                    padding: `0 ${mm(0.8)}`,
                    borderRadius: '9999px',
                    backgroundColor: '#FFD166',
                    border: `${1.5 * effectiveScale}px solid #1E293B`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: mm(0.8),
                    fontFamily: pairing.headingCss,
                    fontSize: pt(9),
                    fontWeight: 800,
                    color: '#1E293B',
                    cursor: canEdit ? 'pointer' : undefined,
                  }}
                >
                  {avatarText || '•'}
                  {renderFmtPopover(avatarKey, 'left')}
                </div>
              )}
              <div
                className="relative flex-1"
                style={{
                  backgroundColor: '#FFFFFF',
                  border: `${1.5 * effectiveScale}px solid #1E293B`,
                  borderRadius: mm(3.2),
                  padding: `${mm(2.6)} ${mm(3.6)}`,
                  boxShadow: `${2 * effectiveScale}px ${2 * effectiveScale}px 0px #06D6A0`,
                }}
              >
                {thHead && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.boxPt + 0.3),
                      fontWeight: 800,
                      color: '#FF7A59',
                      textDecoration: 'underline wavy #06D6A0',
                      textUnderlineOffset: '3px',
                      marginBottom: mm(1),
                    }}
                  >
                    {thHead}
                  </div>
                )}
                <div
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.boxPt),
                    lineHeight: 1.42,
                    color: '#1E293B',
                    fontVariantNumeric: bodyTabular,
                  }}
                >
                  {frag.block.lines.map((line, lIdx) => (
                    <div key={lIdx}>{renderText(line, '#1E293B')}</div>
                  ))}
                </div>
              </div>
            </div>
          );
        }

        if (tpl === 'canada') {
          const canHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FAF9F6',
                border: `${0.75 * effectiveScale}pt solid #D6D0C4`,
                borderRadius: mm(2),
                padding: `${mm(3.2)} ${mm(4)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {canHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: '#1E4D3B',
                    marginBottom: mm(1.2),
                  }}
                >
                  {canHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.45,
                  color: textCol,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => {
                  const pipePos = line.indexOf('|');
                  if (pipePos !== -1) {
                    const leftStr = line.slice(0, pipePos).trim();
                    const rightStr = line.slice(pipePos + 1).trim();
                    return (
                      <div
                        key={lIdx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: mm(3.5),
                          paddingTop: lIdx > 0 ? mm(1) : 0,
                          marginTop: lIdx > 0 ? mm(1) : 0,
                          borderTop: lIdx > 0 ? '1px solid #E5E7EB' : undefined,
                        }}
                      >
                        <div style={{ fontWeight: 500 }}>{renderText(leftStr, textCol)}</div>
                        <div style={{ color: '#475569' }}>{renderText(rightStr, '#475569')}</div>
                      </div>
                    );
                  }
                  return <div key={lIdx}>{renderText(line, textCol)}</div>;
                })}
              </div>
            </div>
          );
        }

        if (tpl === 'us-academic') {
          const navyInk = isBwPhotocopy ? '#383838' : '#1E3A8A';
          const borderInk = isBwPhotocopy ? '#333333' : '#94A3B8';
          const bodyInk = isBwPhotocopy ? '#000000' : '#0F172A';
          const usTag = frag.block.customLabel !== undefined ? frag.block.customLabel : 'VÍ DỤ / EXAMPLE';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid ${borderInk}`,
                borderRadius: mm(1.1),
                padding: `${mm(4)} ${mm(3.8)} ${mm(3)}`,
                marginTop: mm(4.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: `-${mm(2)}`,
                  left: mm(3),
                  backgroundColor: navyInk,
                  color: '#FFFFFF',
                  borderRadius: mm(0.7),
                  padding: `${mm(0.45)} ${mm(2.4)}`,
                  fontFamily: pairing.headingCss,
                  fontSize: pt(7.6),
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                }}
              >
                {usTag || 'VÍ DỤ / EXAMPLE'}
              </div>
              {frag.block.title && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: navyInk,
                    marginBottom: mm(1),
                  }}
                >
                  {renderText(frag.block.title, navyInk, true)}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, bodyInk)}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'swiss-grid') {
          const blackInk = '#18181B';
          const accentBar = isBwPhotocopy ? '#18181B' : '#E11D48';
          const bgCol = isBwPhotocopy ? '#F2F2F2' : '#FAFAFA';
          const swHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: bgCol,
                borderRadius: 0,
                borderLeft: `${2 * effectiveScale}px solid ${accentBar}`,
                borderBottom: isBwPhotocopy ? `${0.5 * effectiveScale}px solid #18181B` : undefined,
                padding: `${mm(2.8)} ${mm(3.8)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {swHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt + 0.2),
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.07em',
                    color: accentBar,
                    marginBottom: mm(1),
                  }}
                >
                  {swHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: blackInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, blackInk)}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'uk-editorial') {
          const oxfordInk = isBwPhotocopy ? '#111111' : '#163A32';
          const bodyInk = isBwPhotocopy ? '#000000' : '#1E293B';
          const bgCol = isBwPhotocopy ? '#F7F7F7' : '#F8FAFC';
          const ukHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: bgCol,
                marginLeft: mm(4.2),
                border: `${0.75 * effectiveScale}px solid ${isBwPhotocopy ? '#333333' : '#CBD5E1'}`,
                borderRadius: mm(0.55),
                padding: `${mm(2.8)} ${mm(3.6)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {ukHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    fontStyle: 'italic',
                    color: oxfordInk,
                    marginBottom: mm(1),
                  }}
                >
                  {ukHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, bodyInk)}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-shortnote') {
          const borderColSn = isBwPhotocopy ? '#111111' : '#8B5CF6';
          const badgeBg = isBwPhotocopy ? '#FFFFFF' : '#EC4899';
          const badgeText = isBwPhotocopy ? '#111111' : '#FFFFFF';
          const titleCol = isBwPhotocopy ? '#111111' : '#6D28D9';
          const bodyInk = isBwPhotocopy ? '#111111' : '#1F2937';
          const snHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1.5 * effectiveScale}px solid ${borderColSn}`,
                borderRadius: mm(2.7),
                padding: `${mm(3)} ${mm(3.8)}`,
                marginTop: mm(3.4),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <div className="flex items-center gap-2" style={{ marginBottom: mm(1.2) }}>
                <span
                  style={{
                    width: mm(5.2),
                    height: mm(5.2),
                    borderRadius: '9999px',
                    backgroundColor: badgeBg,
                    color: badgeText,
                    border: isBwPhotocopy ? `${1.5 * effectiveScale}px solid #111111` : 'none',
                    fontFamily: pairing.headingCss,
                    fontSize: pt(7.8),
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  Ex
                </span>
                {snHead && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.boxPt + 0.2),
                      fontWeight: 700,
                      color: titleCol,
                    }}
                  >
                    {snHead}
                  </div>
                )}
              </div>
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, bodyInk)}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-comic') {
          const line0 = frag.block.lines[0] || '';
          const restLines = frag.block.lines.slice(1);
          const spAKey = `thExSpeakerA:${key}`;
          const spBKey = `thExSpeakerB:${key}`;
          const spAText = getFmt(spAKey, 'A');
          const spBText = getFmt(spBKey, 'B');
          const spAImg = config.comicIllustrations?.speakerAAvatar;
          const spBImg = config.comicIllustrations?.speakerBAvatar;
          const comicExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' · ').toUpperCase();

          const openSpeakerEdit = (
            e: React.MouseEvent,
            spKey: string,
            fallback: 'A' | 'B',
            slot: 'speakerAAvatar' | 'speakerBAvatar',
            imgUrl?: string
          ) => {
            if (!canEdit || !onUpdateConfig) return;
            const current = getFmt(spKey, fallback);
            startEdit(e, {
              key: `fmt-${spKey}`,
              body: current,
              fieldLabels: { body: `Ký hiệu nhân vật ${fallback} (hoặc tải hình minh họa)` },
              multiline: false,
              allowColorTag: false,
              extraActions: [
                {
                  label: imgUrl ? 'Đổi hình nhân vật' : 'Tải hình nhân vật lên',
                  onClick: () => triggerImageUpload((dataUrl) => setComicAvatar(slot, dataUrl)),
                },
                ...(imgUrl
                  ? [
                      {
                        label: 'Xóa hình nhân vật',
                        danger: true,
                        onClick: () => setComicAvatar(slot, undefined),
                      },
                    ]
                  : []),
              ],
              onSave: ({ body }) => {
                const trimmed = body.trim();
                setFmt(spKey, trimmed === fallback ? undefined : trimmed);
              },
            });
          };

          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                border: `${2 * effectiveScale}px solid #0F172A`,
                borderRadius: mm(2.4),
                backgroundColor: '#FFFFFF',
                padding: `${mm(2.8)} ${mm(3.4)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {comicExHead && (
                <div
                  style={{
                    display: 'inline-block',
                    backgroundColor: '#FACC15',
                    border: `${1.4 * effectiveScale}px solid #0F172A`,
                    padding: `${mm(0.2)} ${mm(2)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(8),
                    fontWeight: 800,
                    color: '#0F172A',
                    marginBottom: mm(1.8),
                  }}
                >
                  {comicExHead}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: mm(1.8) }}>
                <div className="flex items-start gap-2">
                  {(spAImg || spAText || (!isPrintMode && canEdit)) && (
                    <div
                      title={canEdit ? 'Nhấp để tải hình minh họa hoặc sửa ký hiệu nhân vật A' : undefined}
                      onClick={(e) => openSpeakerEdit(e, spAKey, 'A', 'speakerAAvatar', spAImg)}
                      className={`relative ${hoverEditClass} ${!spAImg && !spAText ? 'opacity-25 hover:opacity-100' : ''}`}
                      style={{
                        minWidth: mm(spAImg ? 10.5 : 6.8),
                        width: spAImg ? mm(10.5) : undefined,
                        height: mm(spAImg ? 10.5 : 6.8),
                        padding: spAImg ? 0 : `0 ${mm(0.8)}`,
                        borderRadius: '9999px',
                        backgroundColor: spAImg ? '#FFFFFF' : '#3B82F6',
                        border: `${1.6 * effectiveScale}px solid #0F172A`,
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(8),
                        fontWeight: 800,
                        flexShrink: 0,
                        cursor: canEdit ? 'pointer' : undefined,
                      }}
                    >
                      {spAImg ? (
                        <img
                          src={spAImg}
                          alt="Nhân vật A"
                          style={{
                            width: '100%',
                            height: '100%',
                            borderRadius: '9999px',
                            objectFit: 'cover',
                            display: 'block',
                          }}
                        />
                      ) : (
                        spAText || '•'
                      )}
                      {renderFmtPopover(spAKey, 'left')}
                    </div>
                  )}
                  <div
                    style={{
                      backgroundColor: '#EFF6FF',
                      border: `${1.5 * effectiveScale}px solid #0F172A`,
                      borderRadius: `${mm(0.6)} ${mm(3)} ${mm(3)} ${mm(3)}`,
                      padding: `${mm(1.5)} ${mm(2.8)}`,
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(typo.boxPt),
                      fontWeight: 600,
                      color: '#0F172A',
                      flex: 1,
                    }}
                  >
                    {renderText(line0, '#0F172A')}
                  </div>
                </div>
                {restLines.length > 0 && (
                  <div className="flex items-start gap-2" style={{ justifyContent: 'flex-end' }}>
                    <div
                      style={{
                        backgroundColor: '#FEF9C3',
                        border: `${1.5 * effectiveScale}px solid #0F172A`,
                        borderRadius: `${mm(3)} ${mm(0.6)} ${mm(3)} ${mm(3)}`,
                        padding: `${mm(1.5)} ${mm(2.8)}`,
                        fontFamily: pairing.bodyCss,
                        fontSize: pt(typo.boxPt * 0.96),
                        color: '#0F172A',
                        flex: 1,
                      }}
                    >
                      {restLines.map((rl, rIdx) => (
                        <div key={rIdx}>{renderText(rl, '#0F172A')}</div>
                      ))}
                    </div>
                    {(spBImg || spBText || (!isPrintMode && canEdit)) && (
                      <div
                        title={canEdit ? 'Nhấp để tải hình minh họa hoặc sửa ký hiệu nhân vật B' : undefined}
                        onClick={(e) => openSpeakerEdit(e, spBKey, 'B', 'speakerBAvatar', spBImg)}
                        className={`relative ${hoverEditClass} ${!spBImg && !spBText ? 'opacity-25 hover:opacity-100' : ''}`}
                        style={{
                          minWidth: mm(spBImg ? 10.5 : 6.8),
                          width: spBImg ? mm(10.5) : undefined,
                          height: mm(spBImg ? 10.5 : 6.8),
                          padding: spBImg ? 0 : `0 ${mm(0.8)}`,
                          borderRadius: '9999px',
                          backgroundColor: spBImg ? '#FFFFFF' : '#EF4444',
                          border: `${1.6 * effectiveScale}px solid #0F172A`,
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontFamily: pairing.headingCss,
                          fontSize: pt(8),
                          fontWeight: 800,
                          flexShrink: 0,
                          cursor: canEdit ? 'pointer' : undefined,
                        }}
                      >
                        {spBImg ? (
                          <img
                            src={spBImg}
                            alt="Nhân vật B"
                            style={{
                              width: '100%',
                              height: '100%',
                              borderRadius: '9999px',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                          />
                        ) : (
                          spBText || '•'
                        )}
                        {renderFmtPopover(spBKey, 'right')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        }

        if (tpl === 'th-kawaii') {
          const kwHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${2 * effectiveScale}px solid #BAE6FD`,
                borderRadius: mm(4.5),
                padding: `${mm(3)} ${mm(4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {kwHead && (
                <div
                  style={{
                    display: 'inline-block',
                    backgroundColor: '#E0F2FE',
                    color: '#0284C7',
                    borderRadius: '9999px',
                    padding: `${mm(0.3)} ${mm(2.4)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(8.2),
                    fontWeight: 700,
                    marginBottom: mm(1.2),
                  }}
                >
                  ☁ {kwHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#475569',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#EC4899')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-cheatsheet') {
          const darkInk = '#0F172A';
          const orangeAccent = isBwPhotocopy ? '#333333' : '#EA580C';
          const csLabel =
            frag.block.customLabel !== undefined
              ? frag.block.customLabel
              : 'MẸO ÁP DỤNG / VÍ DỤ';
          const csHead = joinKindTitle(csLabel, frag.block.title, ' — ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1.5 * effectiveScale}px solid ${darkInk}`,
                borderLeft: `${6 * effectiveScale}px solid ${orangeAccent}`,
                borderRadius: mm(1.1),
                boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px ${darkInk}`,
                padding: `${mm(2.8)} ${mm(3.6)}`,
                marginTop: mm(3),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {csHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.metaPt + 0.4),
                    fontWeight: 800,
                    color: orangeAccent,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: mm(1.2),
                  }}
                >
                  {csHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.44,
                  color: darkInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, darkInk)}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'toeic-1012') {
          const exHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: isFirstOnPage ? 0 : `${16 * effectiveScale}px`,
                marginBottom: `${16 * effectiveScale}px`,
                padding: `${2 * effectiveScale}px 0`,
                textAlign: frag.block.align ?? 'left',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {exHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.bodyPt),
                    fontWeight: 700,
                    color: '#111111',
                    marginBottom: `${4 * effectiveScale}px`,
                    lineHeight: 1.45,
                  }}
                >
                  {exHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.bodyPt),
                  lineHeight: Math.max(1.65, config.lineHeight),
                  color: '#111111',
                  paddingLeft: `${10 * effectiveScale}px`,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx} style={{ marginBottom: `${2.5 * effectiveScale}px` }}>
                    {renderText(line, '#111111')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'vn-textbook' || tpl === 'vn-university' || tpl === 'vn-exam') {
          const exHead = joinKindTitle(exDisplayLabel, frag.block.title);
          const isUni = tpl === 'vn-university';
          const isExam = tpl === 'vn-exam';
          const titleInk = isBwPhotocopy
            ? '#111111'
            : isUni
            ? '#1B4965'
            : isExam
            ? '#0F5132'
            : '#0B5ED7';
          const borderC = isBwPhotocopy
            ? '#555555'
            : isUni
            ? '#D6CEC2'
            : isExam
            ? '#99D5B8'
            : '#CBD5E1';
          const hdrBg = isExam ? (isBwPhotocopy ? '#F2F2F2' : '#F2FAF6') : '#FFFFFF';
          const bodyInk = isBwPhotocopy ? '#000000' : isUni ? '#1C1917' : '#1E293B';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                marginTop: isFirstOnPage ? 0 : mm(2.5),
                marginBottom: mm(3),
                backgroundColor: '#FFFFFF',
                border: isUni ? 'none' : `${1 * effectiveScale}px solid ${borderC}`,
                borderTop: isUni ? `${0.85 * effectiveScale}px solid ${borderC}` : undefined,
                borderBottom: isUni ? `${0.85 * effectiveScale}px solid ${borderC}` : undefined,
                borderRadius: isUni ? 0 : `${4 * effectiveScale}px`,
                overflow: 'hidden',
                textAlign: frag.block.align ?? 'left',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {exHead && (
                <div
                  style={{
                    backgroundColor: hdrBg,
                    borderBottom: isUni ? 'none' : `${0.75 * effectiveScale}px solid ${borderC}`,
                    padding: isUni ? `${mm(1.6)} 0 ${mm(0.8)}` : `${mm(1.3)} ${mm(2.8)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(9.2, typo.bodyPt - 0.4)),
                    fontWeight: 700,
                    fontStyle: isUni ? 'italic' : 'normal',
                    color: titleInk,
                  }}
                >
                  {exHead}
                </div>
              )}
              <div
                style={{
                  padding: isUni ? `0 0 ${mm(1.6)} ${mm(2.5)}` : `${mm(2)} ${mm(2.8)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.bodyPt),
                  lineHeight: config.lineHeight,
                  color: bodyInk,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx} style={{ marginBottom: mm(0.6) }}>
                    {renderText(line, bodyInk)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-comic-green') {
          const ink = isBwPhotocopy ? '#111111' : '#14532D';
          const exHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: isBwPhotocopy ? '#FFFFFF' : '#F0FDF4',
                border: `${1.8 * effectiveScale}px solid ${ink}`,
                borderLeft: `${5 * effectiveScale}px solid ${isBwPhotocopy ? '#222222' : '#16A34A'}`,
                borderRadius: `${10 * effectiveScale}px`,
                boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px ${isBwPhotocopy ? '#999999' : '#86EFAC'}`,
                padding: `${6.5 * effectiveScale}px ${9 * effectiveScale}px`,
                marginTop: 0,
                marginBottom: inCompactGrid ? 0 : `${8 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
                height: inCompactGrid ? '100%' : undefined,
                boxSizing: 'border-box',
              }}
            >
              {exHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(Math.max(8.5, typo.boxPt)),
                    fontWeight: 800,
                    color: isBwPhotocopy ? '#111111' : '#15803D',
                    marginBottom: `${3 * effectiveScale}px`,
                    lineHeight: 1.25,
                  }}
                >
                  ★ {exHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.32,
                  color: ink,
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, ink)}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-classroom') {
          const crHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: '#FFFFFF',
                backgroundImage:
                  'repeating-linear-gradient(to bottom, transparent 0px, transparent 19px, rgba(148, 163, 184, 0.25) 19px, rgba(148, 163, 184, 0.25) 20px)',
                border: `${1 * effectiveScale}px solid #CBD5E1`,
                borderRadius: mm(2),
                padding: `${mm(2.8)} ${mm(3.8)}`,
                marginTop: mm(3),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 42 28"
                fill="none"
                style={{
                  position: 'absolute',
                  right: mm(3),
                  top: mm(2),
                  width: mm(9),
                  height: mm(6),
                  pointerEvents: 'none',
                }}
              >
                <path
                  d="M4,6 Q22,2 34,20"
                  stroke="#DC2626"
                  strokeWidth="2"
                  strokeDasharray="3 3"
                  strokeLinecap="round"
                />
                <path
                  d="M28,20 L35,22 L36,14"
                  stroke="#DC2626"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {crHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.4),
                    fontWeight: 700,
                    color: '#1E463A',
                    marginBottom: mm(1),
                  }}
                >
                  {crHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#1E293B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#DC2626')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'finland') {
          const finExHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid #C5E0E5`,
                borderRadius: mm(2.2),
                padding: `${mm(3.2)} ${mm(4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {finExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: '#2A6F7B',
                    marginBottom: mm(1.2),
                  }}
                >
                  {finExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#1E293B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E293B')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'denmark') {
          const dkExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' · ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F3F1EA',
                borderTop: `${0.85 * effectiveScale}pt solid #3E5641`,
                borderBottom: `${0.5 * effectiveScale}pt solid #D6D1C4`,
                padding: `${mm(3)} ${mm(3.8)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {dkExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.5),
                    fontWeight: 600,
                    color: '#3E5641',
                    marginBottom: mm(1.2),
                  }}
                >
                  {dkExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#222220',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#222220')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'belgium') {
          const beExHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1.25 * effectiveScale}pt solid #18181B`,
                borderRadius: mm(1.2),
                padding: `${mm(3)} ${mm(3.8)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {beExHead && (
                <div
                  style={{
                    display: 'inline-block',
                    backgroundColor: '#2B5B84',
                    color: '#FFFFFF',
                    padding: `${mm(0.4)} ${mm(2.2)}`,
                    borderRadius: mm(0.6),
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.metaPt - 0.1),
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    marginBottom: mm(1.6),
                  }}
                >
                  {beExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#18181B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#18181B')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'brazil') {
          const brExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' — ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={`relative ${hoverEditClass}`}
              style={{
                backgroundColor: '#ECFDF5',
                borderTop: `${0.85 * effectiveScale}pt solid #0E5A46`,
                borderBottom: `${0.85 * effectiveScale}pt solid #0E5A46`,
                padding: `${mm(3)} ${mm(3.8)} ${mm(3)} ${mm(6.4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: mm(0.8),
                  left: mm(1.8),
                  fontFamily: pairing.headingCss,
                  fontSize: pt(22),
                  lineHeight: 1,
                  fontWeight: 700,
                  color: '#D97706',
                }}
              >
                “
              </span>
              {brExHead && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    color: '#0E5A46',
                    marginBottom: mm(1.1),
                  }}
                >
                  {brExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#171717',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#171717')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'uk') {
          const ukExHead = joinKindTitle(exDisplayLabel, frag.block.title, '. ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                borderTop: `${0.6 * effectiveScale}pt solid #C8C2B4`,
                borderBottom: `${0.6 * effectiveScale}pt solid #C8C2B4`,
                padding: `${mm(2.8)} ${mm(3.6)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {ukExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.5),
                    fontStyle: 'italic',
                    fontWeight: 700,
                    color: '#002147',
                    marginBottom: mm(1),
                  }}
                >
                  {ukExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.52,
                  color: '#1A1D21',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1A1D21')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'france') {
          const frExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' — ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                padding: `${mm(2.6)} ${mm(5)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {frExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.8),
                    fontWeight: 600,
                    color: '#B91C1C',
                    marginBottom: mm(1),
                  }}
                >
                  « {frExHead} »
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontStyle: 'italic',
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.58,
                  color: '#1E1B18',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E1B18')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'germany') {
          const deExHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F5F5F4',
                border: `${1.5 * effectiveScale}px solid #111111`,
                padding: `${mm(3)} ${mm(3.6)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {deExHead && (
                <div
                  className="flex items-center gap-2"
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt),
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    color: '#111111',
                    marginBottom: mm(1.2),
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: mm(2.4),
                      height: mm(2.4),
                      backgroundColor: '#1D4ED8',
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />
                  <span>{deExHead}</span>
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#111111',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#111111')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'switzerland') {
          const chExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' / ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                borderTop: `${1.2 * effectiveScale}px solid #09090B`,
                paddingTop: mm(2.4),
                paddingBottom: mm(1.6),
                marginTop: mm(3),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {chExHead && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.metaPt),
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: '#E11D2E',
                    marginBottom: mm(1),
                  }}
                >
                  {chExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.46,
                  color: '#09090B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#09090B')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'singapore') {
          const sgExHead = joinKindTitle(exDisplayLabel || 'WORKED EXAMPLE', frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                border: `${1 * effectiveScale}px solid #0369A1`,
                borderRadius: mm(1.6),
                overflow: 'hidden',
                backgroundColor: '#FFFFFF',
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {sgExHead && (
                <div
                  style={{
                    backgroundColor: '#E0F2FE',
                    color: '#0369A1',
                    borderBottom: `${1 * effectiveScale}px solid #BAE6FD`,
                    padding: `${mm(1.3)} ${mm(3.4)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  {sgExHead}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.8)} ${mm(3.4)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#0F172A',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#0F172A')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'sweden') {
          const seExHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid #DDD6CA`,
                borderRadius: mm(2.6),
                padding: `${mm(3.2)} ${mm(4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {seExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: '#4A665A',
                    marginBottom: mm(1.2),
                  }}
                >
                  {seExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.56,
                  color: '#2D312E',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#2D312E')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'italy') {
          const itExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' · ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${0.75 * effectiveScale}pt solid #D6CEC2`,
                padding: `${mm(3)} ${mm(3.8)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {itExHead && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.metaPt - 0.1),
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: '#B45338',
                    marginBottom: mm(1.2),
                  }}
                >
                  {itExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#1C1917',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1C1917')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'spain') {
          const esExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' — ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid #E5D4B3`,
                borderRadius: mm(1.2),
                padding: `${mm(3.2)} ${mm(4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {esExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.6),
                    fontWeight: 700,
                    color: '#C85A32',
                    marginBottom: mm(1.2),
                  }}
                >
                  {esExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.5,
                  color: '#1E242B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1E242B')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'australia') {
          const auExHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#F9F5EE',
                border: `${1 * effectiveScale}px solid #E8DFD1`,
                borderRadius: mm(2.2),
                padding: `${mm(3.2)} ${mm(4)}`,
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {auExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.2),
                    fontWeight: 700,
                    color: '#0B6E75',
                    marginBottom: mm(1.2),
                  }}
                >
                  {auExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.52,
                  color: '#1B2A30',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#1B2A30')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'netherlands') {
          const nlExHead = joinKindTitle(exDisplayLabel, frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${0.9 * effectiveScale}pt dashed #71717A`,
                padding: `${mm(2.8)} ${mm(3.6)}`,
                marginTop: mm(3),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {nlExHead && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.3),
                    fontWeight: 700,
                    color: '#18181B',
                    marginBottom: mm(1),
                  }}
                >
                  <span style={{ color: '#EA580C' }}>[EX]</span> {nlExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.46,
                  color: '#18181B',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#18181B')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'taiwan') {
          const twExHead = joinKindTitle(exDisplayLabel, frag.block.title, ' · ');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                border: `${0.75 * effectiveScale}pt solid #DCD4C6`,
                padding: `${mm(3.2)} ${mm(4.2)}`,
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {twExHead && (
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.boxPt + 0.3),
                    fontWeight: 600,
                    color: '#5C7667',
                    marginBottom: mm(1.2),
                  }}
                >
                  {twExHead}
                </div>
              )}
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.58,
                  color: '#2C2F30',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#2C2F30')}</div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'india') {
          const inExHead = joinKindTitle(exDisplayLabel || 'SOLVED EXAMPLE', frag.block.title);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
              onClick={editExampleHandler}
              className={hoverEditClass}
              style={{
                border: `${1 * effectiveScale}px solid #99F6E4`,
                backgroundColor: '#FFFFFF',
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {inExHead && (
                <div
                  style={{
                    backgroundColor: '#F0FDFA',
                    color: '#0F766E',
                    borderBottom: `${1 * effectiveScale}px solid #99F6E4`,
                    padding: `${mm(1.3)} ${mm(3.4)}`,
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.boxPt - 0.1),
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  {inExHead}
                </div>
              )}
              <div
                style={{
                  padding: `${mm(2.8)} ${mm(3.4)}`,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.boxPt),
                  lineHeight: 1.48,
                  color: '#111827',
                  fontVariantNumeric: bodyTabular,
                }}
              >
                {frag.block.lines.map((line, lIdx) => (
                  <div key={lIdx}>{renderText(line, '#111827')}</div>
                ))}
              </div>
            </div>
          );
        }

        const defLabelWithDot =
          exDisplayLabel && tpl === 'russia' && frag.block.customLabel === undefined
            ? `${exDisplayLabel}.`
            : exDisplayLabel;
        const defHead = joinKindTitle(defLabelWithDot, frag.block.title);
        return (
          <div
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa ví dụ & STT' : undefined}
            onClick={editExampleHandler}
            className={hoverEditClass}
            style={{
              border: `${0.75 * effectiveScale}pt solid ${borderCol}`,
              borderRadius: tpl === 'korea' ? mm(2.6) : 0,
              backgroundColor: tpl === 'korea' ? '#F8FAFC' : '#FFFFFF',
              padding: `${mm(3)} ${mm(4)}`,
              marginTop: mm(3),
              marginBottom: mm(3.2),
              textAlign: frag.block.align ?? 'left',
            }}
          >
            {defHead && (
              <div
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.boxPt + 0.2),
                  fontWeight: 700,
                  color: tpl === 'russia' ? '#1A2634' : secondaryCol,
                  marginBottom: mm(1.2),
                }}
              >
                {defHead}
              </div>
            )}
            <div
              style={{
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.boxPt),
                lineHeight: 1.35,
                color: textCol,
                fontVariantNumeric: bodyTabular,
              }}
            >
              {frag.block.lines.map((line, lIdx) => (
                <div key={lIdx}>{renderText(line, textCol)}</div>
              ))}
            </div>
          </div>
        );
      }

      case 'figure': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const defaultFigLabel = `Hình ${frag.block.autoNumber}`;
        const figDisplayLabel =
          frag.block.customLabel !== undefined ? frag.block.customLabel : defaultFigLabel;
        const figBoxKey = `figureBoxTag:${key}`;
        const defaultFigBoxTag = figDisplayLabel
          ? `Khung hình minh họa · ${figDisplayLabel}`
          : 'Khung hình minh họa';
        const figBoxTagText = getFmt(figBoxKey, defaultFigBoxTag);
        const figImg = config.figureImages?.[frag.block.autoNumber];
        const figHeightMm = figImg?.heightMm ?? 52;
        const isComicTpl = tpl === 'th-comic';
        const uploadThisFigure = (e: React.MouseEvent) => {
          e.stopPropagation();
          triggerImageUpload((dataUrl) =>
            setFigureImage(frag.block.autoNumber, {
              dataUrl,
              heightMm: figImg?.heightMm ?? 52,
            })
          );
        };
        return (
          <figure
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa STT, chú thích và mô tả hình' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                title: figDisplayLabel,
                secondary: frag.block.caption,
                body: frag.block.description,
                fieldLabels: {
                  title: 'Nhãn / STT hình (để trống để ẩn)',
                  secondary: 'Chú thích hình',
                  body: 'Mô tả khung hình',
                },
                multiline: true,
                allowColorTag: false,
                allowAlign: true,
                align: frag.block.align,
                extraActions: [
                  ...(onUpdateConfig
                    ? [
                        {
                          label: figImg?.dataUrl ? 'Đổi hình tải lên' : 'Tải hình lên',
                          onClick: () =>
                            triggerImageUpload((dataUrl) =>
                              setFigureImage(frag.block.autoNumber, {
                                dataUrl,
                                heightMm: figImg?.heightMm ?? 52,
                              })
                            ),
                        },
                        ...(figImg?.dataUrl
                          ? [
                              {
                                label: 'Xóa hình ảnh',
                                danger: true,
                                onClick: () => setFigureImage(frag.block.autoNumber, null),
                              },
                            ]
                          : []),
                      ]
                    : []),
                  ...(frag.block.customLabel !== undefined && onUpdateBlockLines
                    ? [
                        {
                          label: 'Khôi phục STT tự động',
                          onClick: () => {
                            const line = `[Hình: ${frag.block.caption} | ${frag.block.description}]`;
                            onUpdateBlockLines(
                              frag.block.lineStart,
                              frag.block.lineEnd,
                              frag.block.align ? [alignmentToTag(frag.block.align), line] : [line]
                            );
                          },
                        },
                      ]
                    : []),
                ],
                onSave: ({ title, secondary, body, align }) => {
                  const enteredLabel = (title ?? '').trim();
                  const enteredCaption = (secondary ?? '').trim();
                  const isDefault =
                    frag.block.customLabel === undefined && enteredLabel === defaultFigLabel;
                  const line = isDefault
                    ? `[Hình: ${enteredCaption} | ${body.trim()}]`
                    : `[Hình: ${enteredLabel} | ${enteredCaption} | ${body.trim()}]`;
                  onUpdateBlockLines?.(
                    frag.block.lineStart,
                    frag.block.lineEnd,
                    align ? [alignmentToTag(align), line] : [line]
                  );
                },
              })
            }
            className={`group/fig ${hoverEditClass}`}
            style={{
              marginTop: mm(3.2),
              marginBottom: mm(3.4),
              textAlign: frag.block.align ?? 'left',
            }}
          >
            <div
              className="relative"
              style={
                tpl === 'toeic-1012'
                  ? {
                      border: figImg?.dataUrl
                        ? 'none'
                        : `${1 * effectiveScale}px solid #D4D4D4`,
                      backgroundColor: '#FFFFFF',
                      padding: figImg?.dataUrl ? 0 : `${mm(4)} ${mm(4)}`,
                      minHeight: figImg?.dataUrl ? undefined : mm(26),
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                    }
                  : isComicTpl
                  ? {
                      border: `${2 * effectiveScale}px solid #0F172A`,
                      borderRadius: mm(2.6),
                      boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px #0F172A`,
                      backgroundColor: '#FFFFFF',
                      padding: `${mm(3.4)} ${mm(3.6)}`,
                      minHeight: mm(26),
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                    }
                  : {
                      border: `${0.75 * effectiveScale}pt solid ${borderCol}`,
                      backgroundColor: figImg?.dataUrl ? '#FFFFFF' : boxBgCol,
                      padding: `${mm(3.8)} ${mm(4)}`,
                      minHeight: mm(24),
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                    }
              }
            >
              {isComicTpl && (figDisplayLabel || (!isPrintMode && canEdit)) && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignSelf: 'flex-start',
                    backgroundColor: '#FACC15',
                    border: `${1.4 * effectiveScale}px solid #0F172A`,
                    padding: `${mm(0.25)} ${mm(2.2)}`,
                    fontFamily: pairing.headingCss,
                    fontSize: pt(7.8),
                    fontWeight: 800,
                    color: '#0F172A',
                    textTransform: 'uppercase',
                    marginBottom: mm(2),
                  }}
                >
                  {figDisplayLabel || 'HÌNH MINH HỌA'}
                </div>
              )}

              {figImg?.dataUrl ? (
                <div className="flex flex-col items-center">
                  <img
                    src={figImg.dataUrl}
                    alt={frag.block.caption || frag.block.description || 'Hình minh họa'}
                    style={{
                      maxHeight: mm(figHeightMm),
                      maxWidth: '100%',
                      objectFit: 'contain',
                      display: 'block',
                      borderRadius: isComicTpl ? mm(1.4) : undefined,
                    }}
                  />
                  {!isPrintMode && canEdit && onUpdateConfig && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2 flex flex-wrap items-center justify-center gap-1.5 opacity-0 group-hover/fig:opacity-100 focus-within:opacity-100 transition-opacity"
                      style={{ fontFamily: pairing.labelSansCss }}
                    >
                      <button
                        type="button"
                        onClick={uploadThisFigure}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-white bg-[#1E3A5F] hover:bg-[#2B5B84] rounded cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        Đổi hình
                      </button>
                      {(
                        [
                          { label: 'Nhỏ', val: 38 },
                          { label: 'Vừa', val: 55 },
                          { label: 'Lớn', val: 80 },
                        ] as const
                      ).map((sz) => (
                        <button
                          key={sz.val}
                          type="button"
                          onClick={() =>
                            setFigureImage(frag.block.autoNumber, {
                              dataUrl: figImg.dataUrl,
                              heightMm: sz.val,
                            })
                          }
                          className={`px-1.5 py-0.5 text-[10px] font-medium rounded border cursor-pointer ${
                            Math.abs(figHeightMm - sz.val) < 6
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setFigureImage(frag.block.autoNumber, null)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Xóa hình
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {!isComicTpl && (figBoxTagText || (!isPrintMode && canEdit)) && (
                    <div
                      title={canEdit ? 'Nhấp để sửa nhãn khung hình' : undefined}
                      onClick={(e) =>
                        startFormatLabelEdit(
                          e,
                          figBoxKey,
                          defaultFigBoxTag,
                          'Nhãn khung hình (để trống để ẩn)'
                        )
                      }
                      className={`relative ${hoverEditClass} ${!figBoxTagText ? 'opacity-25 hover:opacity-100' : ''}`}
                      style={{
                        fontFamily: pairing.labelSansCss,
                        fontSize: pt(typo.metaPt),
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: secondaryCol,
                        marginBottom: mm(1),
                      }}
                    >
                      {figBoxTagText || 'Khung hình'}
                      {renderFmtPopover(figBoxKey, 'left')}
                    </div>
                  )}
                  <div
                    style={{
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(typo.boxPt),
                      lineHeight: 1.35,
                      color: isComicTpl ? '#0F172A' : textCol,
                    }}
                  >
                    {frag.block.description}
                  </div>
                  {!isPrintMode && canEdit && onUpdateConfig && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2.5 flex items-center"
                      style={{ fontFamily: pairing.labelSansCss }}
                    >
                      <button
                        type="button"
                        onClick={uploadThisFigure}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer transition-colors ${
                          isComicTpl
                            ? 'bg-[#FACC15] text-[#0F172A] border border-[#0F172A] hover:bg-[#FDE047]'
                            : 'bg-white text-[#1E3A5F] border border-zinc-300 hover:bg-zinc-100'
                        }`}
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        Tải hình minh họa lên
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
            {(figDisplayLabel || frag.block.caption) && (
              <figcaption
                style={{
                  marginTop: mm(1.6),
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(typo.metaPt),
                  fontStyle: isComicTpl ? 'normal' : 'italic',
                  fontWeight: isComicTpl ? 600 : 400,
                  color: isComicTpl ? '#334155' : subTextCol,
                  lineHeight: 1.35,
                }}
              >
                {figDisplayLabel && (
                  <>
                    <strong
                      style={{
                        fontStyle: 'normal',
                        color: isComicTpl ? '#0F172A' : primaryCol,
                      }}
                    >
                      {figDisplayLabel}
                      {frag.block.caption ? ':' : ''}
                    </strong>{' '}
                  </>
                )}
                {frag.block.caption}
              </figcaption>
            )}
          </figure>
        );
      }

      case 'table-slice': {
        const key = `${frag.block.id}-${idx}`;
        const tableKey = frag.block.autoNumber;
        const colCount = Math.max(1, frag.block.headers.length);
        const layout = resolveTableLayout(
          tableKey,
          colCount,
          frag.block.headers,
          frag.block.rows
        );
        const isTableHovered = canEdit && hoveredTableKey === tableKey;
        const activeHud = dragHud?.tableKey === tableKey ? dragHud.label : null;

        const defaultLabel = `Bảng ${frag.block.autoNumber}`;
        const displayLabel =
          frag.block.customLabel !== undefined ? frag.block.customLabel : defaultLabel;
        const fullTitleText =
          displayLabel && frag.block.caption
            ? `${displayLabel}: ${frag.block.caption}`
            : displayLabel || frag.block.caption;

        const serializeTable = (
          customLabel: string | undefined,
          caption: string,
          headers: string[],
          rows: string[][]
        ): string[] => {
          const tagHeader =
            customLabel !== undefined
              ? `[Bảng: ${customLabel} | ${caption}]`
              : `[Bảng: ${caption}]`;
          return [
            tagHeader,
            `| ${headers.join(' | ')} |`,
            ...rows.map((r) => `| ${r.join(' | ')} |`),
          ];
        };

        const deleteTableColumn = (colIdx: number) => {
          if (!onUpdateBlockLines || colCount <= 1) return;
          const nextHeaders = frag.block.headers.filter((_, idx) => idx !== colIdx);
          const nextRows = frag.block.rows.map((r) => r.filter((_, idx) => idx !== colIdx));
          setEditing(null);
          onUpdateBlockLines(
            frag.block.lineStart,
            frag.block.lineEnd,
            serializeTable(
              frag.block.customLabel,
              frag.block.caption,
              nextHeaders,
              nextRows
            )
          );
          const existingLayout = config.tableLayouts?.[tableKey];
          if (existingLayout) {
            let nextWidths = existingLayout.colWidthsPct;
            if (nextWidths && nextWidths.length === colCount) {
              const remaining = nextWidths.filter((_, idx) => idx !== colIdx);
              const sum = remaining.reduce((a, b) => a + b, 0) || 100;
              nextWidths = remaining.map((w) => Math.round((w / sum) * 1000) / 10);
            }
            let nextColAligns: Record<number, 'left' | 'center' | 'right'> | undefined =
              existingLayout.colAligns;
            if (existingLayout.colAligns) {
              const remapped: Record<number, 'left' | 'center' | 'right'> = {};
              for (const [kStr, val] of Object.entries(existingLayout.colAligns)) {
                const k = Number(kStr);
                if (k < colIdx) remapped[k] = val;
                else if (k > colIdx) remapped[k - 1] = val;
              }
              nextColAligns = Object.keys(remapped).length > 0 ? remapped : undefined;
            }
            commitTableLayout(tableKey, {
              ...existingLayout,
              colWidthsPct: nextWidths,
              colAligns: nextColAligns,
            });
          }
        };

        const deleteTableRow = (rowIdx: number) => {
          if (!onUpdateBlockLines || rowIdx < 0 || rowIdx >= frag.block.rows.length) return;
          const nextRows = frag.block.rows.filter((_, idx) => idx !== rowIdx);
          setEditing(null);
          onUpdateBlockLines(
            frag.block.lineStart,
            frag.block.lineEnd,
            serializeTable(
              frag.block.customLabel,
              frag.block.caption,
              frag.block.headers,
              nextRows
            )
          );
          const existingLayout = config.tableLayouts?.[tableKey];
          if (
            existingLayout?.rowHeightsMm &&
            Object.keys(existingLayout.rowHeightsMm).length > 0
          ) {
            const nextRowHeights: Record<number, number> = {};
            for (const [kStr, val] of Object.entries(existingLayout.rowHeightsMm)) {
              const k = Number(kStr);
              if (k === -1) {
                nextRowHeights[-1] = val;
              } else if (k < rowIdx) {
                nextRowHeights[k] = val;
              } else if (k > rowIdx) {
                nextRowHeights[k - 1] = val;
              }
            }
            commitTableLayout(tableKey, {
              ...existingLayout,
              rowHeightsMm: nextRowHeights,
            });
          }
        };

        const openTableTitleEditor = (e: React.MouseEvent) => {
          const rawTableBody = [
            `| ${frag.block.headers.join(' | ')} |`,
            ...frag.block.rows.map((r) => `| ${r.join(' | ')} |`),
          ].join('\n');
          startEdit(e, {
            key: frag.block.id,
            title: displayLabel,
            secondary: frag.block.caption,
            body: rawTableBody,
            fieldLabels: {
              title: 'Nhãn / STT bảng (để trống để ẩn)',
              secondary: 'Tiêu đề bảng',
              body: 'Dữ liệu bảng (dạng | cột |)',
            },
            multiline: true,
            allowColorTag: false,
            extraActions:
              frag.block.customLabel !== undefined && onUpdateBlockLines
                ? [
                    {
                      label: 'Khôi phục STT tự động',
                      onClick: () =>
                        onUpdateBlockLines(
                          frag.block.lineStart,
                          frag.block.lineEnd,
                          serializeTable(
                            undefined,
                            frag.block.caption,
                            frag.block.headers,
                            frag.block.rows
                          )
                        ),
                    },
                  ]
                : undefined,
            onSave: ({ title, secondary, body }) => {
              const enteredLabel = (title ?? '').trim();
              const enteredCaption = (secondary ?? '').trim();
              const nextCustomLabel =
                enteredLabel === defaultLabel ? undefined : enteredLabel;
              const rows = body
                .split('\n')
                .map((l) => l.trim())
                .filter((l) => l.startsWith('|'));
              if (rows.length > 0) {
                const tagHeader =
                  nextCustomLabel !== undefined
                    ? `[Bảng: ${nextCustomLabel} | ${enteredCaption}]`
                    : `[Bảng: ${enteredCaption}]`;
                onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                  tagHeader,
                  ...rows,
                ]);
              } else {
                onUpdateBlockLines?.(
                  frag.block.lineStart,
                  frag.block.lineEnd,
                  serializeTable(
                    nextCustomLabel,
                    enteredCaption,
                    frag.block.headers,
                    frag.block.rows
                  )
                );
              }
            },
          });
        };

        if (editing?.key === frag.block.id) {
          return <div key={key}>{renderInlineEditorBox(editing)}</div>;
        }

        const headerHeightMm = layout.rowHeightsMm[-1];
        const isFramedSeparateTable =
          tpl === 'thailand' ||
          tpl === 'th-shortnote' ||
          tpl === 'th-comic' ||
          tpl === 'th-comic-green' ||
          tpl === 'th-kawaii' ||
          tpl === 'finland' ||
          tpl === 'belgium' ||
          tpl === 'australia' ||
          tpl === 'sweden';
        const framedInnerRadius =
          tpl === 'thailand'
            ? mm(3.2)
            : tpl === 'th-shortnote'
            ? `${8.5 * effectiveScale}px`
            : tpl === 'th-comic-green'
            ? `${8.2 * effectiveScale}px`
            : tpl === 'th-kawaii'
            ? mm(4.2)
            : tpl === 'finland' || tpl === 'australia' || tpl === 'sweden'
            ? mm(1.9)
            : tpl === 'belgium'
            ? mm(0.8)
            : undefined;

        return (
          <div
            key={key}
            onMouseEnter={() => canEdit && setHoveredTableKey(tableKey)}
            onMouseLeave={() => canEdit && setHoveredTableKey((prev) => (prev === tableKey ? null : prev))}
            className="relative"
            style={{
              marginTop: isFirstOnPage ? 0 : tpl === 'th-comic-green' ? `${5 * effectiveScale}px` : mm(3),
              marginBottom: tpl === 'th-comic-green' ? `${8 * effectiveScale}px` : mm(3.2),
            }}
          >
            {/* Floating table manipulation toolbar on hover or during drag */}
            {canEdit && (isTableHovered || activeHud) && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 -top-[26px] pb-1 z-20"
              >
                <div
                  className="flex items-center gap-1 bg-white border border-slate-300 shadow-sm rounded px-1.5 py-0.5 text-[10px]"
                  style={{ fontFamily: pairing.labelSansCss }}
                >
                {activeHud ? (
                  <span className="font-mono font-semibold text-[#1E3A5F] tabular-nums px-1">
                    {activeHud}
                  </span>
                ) : (
                  <>
                    <span className="text-slate-400 px-1 hidden sm:inline">
                      Kéo viền chỉnh ô · Nhấp × xóa cột/hàng
                    </span>
                    {onUpdateBlockLines && (
                      <>
                        <button
                          type="button"
                          onClick={openTableTitleEditor}
                          className="px-1.5 py-0.5 font-medium text-[#1E3A5F] hover:bg-blue-50 rounded cursor-pointer"
                          title="Đổi tên bảng (ví dụ: Bảng 22) và tiêu đề mô tả"
                        >
                          Đổi tên bảng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const newRow = frag.block.headers.map(() => 'Nội dung');
                            onUpdateBlockLines(
                              frag.block.lineStart,
                              frag.block.lineEnd,
                              serializeTable(
                                frag.block.customLabel,
                                frag.block.caption,
                                frag.block.headers,
                                [...frag.block.rows, newRow]
                              )
                            );
                          }}
                          className="px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                          title="Thêm 1 hàng mới vào cuối bảng"
                        >
                          + Hàng
                        </button>
                        {frag.block.rows.length > 0 && (
                          <button
                            type="button"
                            onClick={() => deleteTableRow(frag.block.rows.length - 1)}
                            className="px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            title="Xóa hàng cuối cùng của bảng"
                          >
                            - Hàng
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const nextHeaders = [
                              ...frag.block.headers,
                              `Cột ${frag.block.headers.length + 1}`,
                            ];
                            const nextRows = frag.block.rows.map((r) => [...r, '—']);
                            onUpdateBlockLines(
                              frag.block.lineStart,
                              frag.block.lineEnd,
                              serializeTable(
                                frag.block.customLabel,
                                frag.block.caption,
                                nextHeaders,
                                nextRows
                              )
                            );
                          }}
                          className="px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer"
                          title="Thêm 1 cột mới vào bảng"
                        >
                          + Cột
                        </button>
                        {colCount > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteTableColumn(colCount - 1)}
                            className="px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            title="Xóa cột cuối cùng của bảng"
                          >
                            - Cột
                          </button>
                        )}
                      </>
                    )}
                    {layout.hasCustom && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            commitTableLayout(tableKey, {
                              tableWidthPct: layout.tableWidthPct,
                              rowHeightsMm: layout.rowHeightsMm,
                              colAligns:
                                Object.keys(layout.colAligns).length > 0
                                  ? layout.colAligns
                                  : undefined,
                            })
                          }
                          className="px-1.5 py-0.5 font-medium text-[#2B5B84] hover:bg-blue-50 rounded cursor-pointer"
                          title="Chia đều chiều rộng các cột"
                        >
                          Cân đều cột
                        </button>
                        <button
                          type="button"
                          onClick={() => commitTableLayout(tableKey, null)}
                          className="px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-50 rounded cursor-pointer"
                          title="Khôi phục kích thước mặc định của bảng"
                        >
                          Đặt lại
                        </button>
                      </>
                    )}
                  </>
                )}
                </div>
              </div>
            )}

            <div
              title={canEdit ? 'Nhấp để đổi tên bảng (vd: Bảng 22) hoặc sửa nội dung bảng' : undefined}
              onClick={openTableTitleEditor}
              className={hoverEditClass}
              style={{
                fontFamily: pairing.headingCss,
                fontSize: pt(config.fontSizePt * 0.9),
                fontWeight: 700,
                color: primaryCol,
                marginBottom: mm(1.6),
              }}
            >
              {frag.isContinuation ? (
                <span style={{ fontStyle: 'italic', color: secondaryCol }}>
                  {displayLabel ? `${displayLabel} (tiếp theo)` : 'Tiếp theo'}
                  {frag.block.caption ? `: ${frag.block.caption}` : ''}
                </span>
              ) : (
                <span>{fullTitleText}</span>
              )}
            </div>
            <div>
              <table
                style={{
                  width: `${layout.tableWidthPct}%`,
                  tableLayout: layout.hasCustomCols ? 'fixed' : 'auto',
                  borderCollapse: isFramedSeparateTable ? 'separate' : 'collapse',
                  borderSpacing: isFramedSeparateTable ? 0 : undefined,
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(
                    tpl === 'th-comic-green'
                      ? Math.max(8, Math.min(9.5, typo.bodyPt - 0.8))
                      : tpl === 'china-b'
                      ? Math.min(9.5, typo.boxPt)
                      : typo.boxPt
                  ),
                  lineHeight: tpl === 'th-comic-green' ? 1.25 : 1.35,
                  textAlign: 'left',
                  fontVariantNumeric: 'tabular-nums',
                  ...(tpl === 'thailand'
                    ? {
                        border: `${1.5 * effectiveScale}px solid #1E293B`,
                        borderRadius: mm(3.6),
                      }
                    : tpl === 'th-shortnote'
                    ? {
                        border: `${1.5 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#8B5CF6'}`,
                        borderRadius: `${10 * effectiveScale}px`,
                      }
                    : tpl === 'th-comic'
                    ? {
                        border: `${2 * effectiveScale}px solid #0F172A`,
                        boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px #0F172A`,
                        backgroundColor: '#FFFFFF',
                      }
                    : tpl === 'th-comic-green'
                    ? {
                        border: `${2 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#14532D'}`,
                        borderRadius: `${10 * effectiveScale}px`,
                        boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px ${isBwPhotocopy ? '#999999' : '#BBF7D0'}`,
                        backgroundColor: '#FFFFFF',
                      }
                    : tpl === 'th-kawaii'
                    ? {
                        borderRadius: mm(4.2),
                      }
                    : tpl === 'finland'
                    ? {
                        border: `${1 * effectiveScale}px solid #C5E0E5`,
                        borderRadius: mm(2.2),
                      }
                    : tpl === 'belgium'
                    ? {
                        border: `${1.25 * effectiveScale}pt solid #18181B`,
                        borderRadius: mm(1.2),
                        backgroundColor: '#FFFFFF',
                      }
                    : tpl === 'australia'
                    ? {
                        border: `${1 * effectiveScale}px solid #BFE0E2`,
                        borderRadius: mm(2.2),
                      }
                    : tpl === 'sweden'
                    ? {
                        border: `${1 * effectiveScale}px solid #DDD6CA`,
                        borderRadius: mm(2.2),
                      }
                    : {}),
                  ...(tpl === 'china-a'
                    ? {
                        borderTop: `${1.2 * effectiveScale}pt solid #1C252C`,
                        borderBottom: `${1.2 * effectiveScale}pt solid #1C252C`,
                      }
                    : tpl === 'us-academic'
                    ? {
                        borderBottom: `${1.2 * effectiveScale}px solid ${isBwPhotocopy ? '#333333' : '#1E3A8A'}`,
                      }
                    : tpl === 'swiss-grid'
                    ? {
                        borderTop: `${1 * effectiveScale}px solid #18181B`,
                        borderBottom: `${1 * effectiveScale}px solid #18181B`,
                      }
                    : tpl === 'uk-editorial'
                    ? {
                        border: `${1 * effectiveScale}px solid ${isBwPhotocopy ? '#222222' : '#334155'}`,
                      }
                    : tpl === 'th-cheatsheet'
                    ? {
                        border: `${1.5 * effectiveScale}px solid #0F172A`,
                      }
                    : tpl === 'denmark'
                    ? {
                        borderTop: `${1.2 * effectiveScale}pt solid #3E5641`,
                        borderBottom: `${1.2 * effectiveScale}pt solid #3E5641`,
                      }
                    : tpl === 'uk'
                    ? {
                        borderTop: `${1.5 * effectiveScale}pt solid #002147`,
                        borderBottom: `${1.5 * effectiveScale}pt solid #002147`,
                      }
                    : tpl === 'france'
                    ? {
                        borderTop: `${1 * effectiveScale}pt solid #1E1B18`,
                        borderBottom: `${1 * effectiveScale}pt solid #1E1B18`,
                      }
                    : tpl === 'italy'
                    ? {
                        borderTop: `${1.25 * effectiveScale}pt solid #1C1917`,
                        borderBottom: `${1.25 * effectiveScale}pt solid #1C1917`,
                      }
                    : tpl === 'taiwan'
                    ? {
                        borderTop: `${1 * effectiveScale}pt solid #2F4858`,
                        borderBottom: `${1 * effectiveScale}pt solid #2F4858`,
                      }
                    : tpl === 'brazil'
                    ? {
                        borderBottom: `${1.2 * effectiveScale}pt solid #0E5A46`,
                      }
                    : tpl === 'spain'
                    ? {
                        borderBottom: `${1.2 * effectiveScale}pt solid #1E4E8C`,
                      }
                    : tpl === 'germany'
                    ? {
                        border: `${1.2 * effectiveScale}px solid #111111`,
                      }
                    : tpl === 'china-b' ||
                      tpl === 'russia' ||
                      tpl === 'usa' ||
                      tpl === 'th-classroom' ||
                      tpl === 'singapore' ||
                      tpl === 'netherlands' ||
                      tpl === 'india'
                    ? {
                        border: `${0.75 * effectiveScale}pt solid ${
                          tpl === 'russia'
                            ? '#1A2634'
                            : tpl === 'th-classroom'
                            ? '#1E463A'
                            : tpl === 'singapore'
                            ? '#99F6E4'
                            : tpl === 'india'
                            ? '#C7D2FE'
                            : borderCol
                        }`,
                      }
                    : {}),
                }}
              >
                <colgroup>
                  {layout.colWidthsPct.map((wPct, cIdx) => (
                    <col key={cIdx} style={{ width: `${wPct}%` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {frag.block.headers.map((h, hIdx) => {
                      const isLastCol = hIdx === colCount - 1;
                      const colAlign =
                        tpl === 'russia'
                          ? 'center'
                          : layout.colAligns[hIdx] ?? layout.smart.defaultAligns[hIdx] ?? 'left';
                      const isCompactRole =
                        layout.smart.roles[hIdx] === 'stt' || layout.smart.roles[hIdx] === 'pos';
                      const thNoWrap =
                        !layout.hasCustomCols &&
                        (isCompactRole || layout.smart.noWrapCols[hIdx]);
                      const thBg =
                        tpl === 'us-academic'
                          ? isBwPhotocopy
                            ? '#383838'
                            : '#1E3A8A'
                          : tpl === 'swiss-grid'
                          ? 'transparent'
                          : tpl === 'uk-editorial'
                          ? isBwPhotocopy
                            ? '#222222'
                            : '#163A32'
                          : tpl === 'th-shortnote'
                          ? isBwPhotocopy
                            ? '#262626'
                            : '#6D28D9'
                          : tpl === 'th-cheatsheet'
                          ? '#0F172A'
                          : tpl === 'th-comic-green'
                          ? isBwPhotocopy
                            ? '#262626'
                            : '#15803D'
                          : tpl === 'usa'
                          ? '#0F2942'
                          : tpl === 'thailand'
                          ? '#FFD166'
                          : tpl === 'th-comic'
                          ? '#FACC15'
                          : tpl === 'th-kawaii'
                          ? '#FCE7F3'
                          : tpl === 'th-classroom'
                          ? '#1E463A'
                          : tpl === 'korea'
                          ? '#F1F5F9'
                          : tpl === 'finland'
                          ? '#E6F2F4'
                          : tpl === 'belgium'
                          ? '#E09F3E'
                          : tpl === 'brazil'
                          ? '#0E5A46'
                          : tpl === 'germany'
                          ? '#111111'
                          : tpl === 'singapore'
                          ? '#0F766E'
                          : tpl === 'sweden'
                          ? '#F2EFE9'
                          : tpl === 'spain'
                          ? '#1E4E8C'
                          : tpl === 'australia'
                          ? '#0B6E75'
                          : tpl === 'netherlands'
                          ? '#F4F4F5'
                          : tpl === 'india'
                          ? '#1E3A8A'
                          : tpl === 'vn-textbook'
                          ? isBwPhotocopy
                            ? '#1F1F1F'
                            : '#0B5ED7'
                          : tpl === 'vn-exam'
                          ? isBwPhotocopy
                            ? '#1F1F1F'
                            : '#0F5132'
                          : tpl === 'china-a' ||
                            tpl === 'canada' ||
                            tpl === 'denmark' ||
                            tpl === 'uk' ||
                            tpl === 'france' ||
                            tpl === 'switzerland' ||
                            tpl === 'italy' ||
                            tpl === 'taiwan' ||
                            tpl === 'toeic-1012' ||
                            tpl === 'vn-university'
                          ? 'transparent'
                          : boxBgCol;
                      const thTextCol =
                        tpl === 'us-academic' ||
                        tpl === 'uk-editorial' ||
                        tpl === 'th-shortnote' ||
                        tpl === 'th-cheatsheet' ||
                        tpl === 'th-comic-green' ||
                        tpl === 'vn-textbook' ||
                        tpl === 'vn-exam' ||
                        tpl === 'usa' ||
                        tpl === 'brazil' ||
                        tpl === 'germany' ||
                        tpl === 'singapore' ||
                        tpl === 'spain' ||
                        tpl === 'australia' ||
                        tpl === 'india'
                          ? '#FFFFFF'
                          : tpl === 'vn-university'
                          ? isBwPhotocopy
                            ? '#111111'
                            : '#8C1D18'
                          : tpl === 'toeic-1012'
                          ? '#111111'
                          : tpl === 'swiss-grid'
                          ? '#18181B'
                          : tpl === 'th-classroom'
                          ? '#FDE047'
                          : tpl === 'th-comic'
                          ? '#0F172A'
                          : tpl === 'belgium' || tpl === 'netherlands'
                          ? '#18181B'
                          : tpl === 'switzerland'
                          ? '#09090B'
                          : tpl === 'uk'
                          ? '#002147'
                          : tpl === 'france'
                          ? '#B91C1C'
                          : tpl === 'sweden'
                          ? '#4A665A'
                          : tpl === 'italy'
                          ? '#B45338'
                          : tpl === 'taiwan'
                          ? '#2F4858'
                          : tpl === 'finland'
                          ? '#1F5660'
                          : tpl === 'denmark'
                          ? '#3E5641'
                          : tpl === 'th-kawaii'
                          ? '#BE185D'
                          : primaryCol;
                      return (
                        <th
                          key={hIdx}
                          title={canEdit ? 'Nhấp để sửa tiêu đề hoặc canh lề cột' : undefined}
                          onClick={(e) => {
                            const cellKey = `${frag.block.id}-th-${hIdx}`;
                            startEdit(e, {
                              key: cellKey,
                              body: h.replace(/<br\s*\/?>|\[br\]/gi, '\n'),
                              multiline: true,
                              allowAlign: true,
                              allowJustify: false,
                              align: layout.colAligns[hIdx],
                              extraActions:
                                onUpdateBlockLines && colCount > 1
                                  ? [
                                      {
                                        label: 'Xóa cột',
                                        title: 'Xóa cột này khỏi bảng',
                                        danger: true,
                                        onClick: () => deleteTableColumn(hIdx),
                                      },
                                    ]
                                  : undefined,
                              onSave: ({ body, align }) => {
                                const nextHeaders = [...frag.block.headers];
                                nextHeaders[hIdx] = body
                                  .trim()
                                  .replace(/\r?\n/g, '<br>');
                                onUpdateBlockLines?.(
                                  frag.block.lineStart,
                                  frag.block.lineEnd,
                                  serializeTable(
                                    frag.block.customLabel,
                                    frag.block.caption,
                                    nextHeaders,
                                    frag.block.rows
                                  )
                                );
                                const nextColAligns: Record<number, 'left' | 'center' | 'right'> = {
                                  ...layout.colAligns,
                                };
                                if (align && align !== 'justify') {
                                  nextColAligns[hIdx] = align;
                                } else {
                                  delete nextColAligns[hIdx];
                                }
                                if (nextColAligns[hIdx] !== layout.colAligns[hIdx]) {
                                  const existing = config.tableLayouts?.[tableKey];
                                  const hasAligns = Object.keys(nextColAligns).length > 0;
                                  const hasWidths = Boolean(existing?.colWidthsPct);
                                  const hasTableW =
                                    existing?.tableWidthPct !== undefined &&
                                    existing.tableWidthPct !== 100;
                                  const hasRowH = Boolean(
                                    existing?.rowHeightsMm &&
                                      Object.keys(existing.rowHeightsMm).length > 0
                                  );
                                  if (!hasAligns && !hasWidths && !hasTableW && !hasRowH) {
                                    commitTableLayout(tableKey, null);
                                  } else {
                                    commitTableLayout(tableKey, {
                                      ...existing,
                                      colAligns: hasAligns ? nextColAligns : undefined,
                                    });
                                  }
                                }
                              },
                            });
                          }}
                          className={`relative group/cell ${hoverEditClass}`}
                          style={{
                            borderTop:
                              tpl === 'korea'
                                ? `${0.75 * effectiveScale}pt solid #E2E8F0`
                                : tpl === 'us-academic' ||
                                  tpl === 'swiss-grid' ||
                                  tpl === 'uk-editorial' ||
                                  tpl === 'th-cheatsheet' ||
                                  tpl === 'canada' ||
                                  tpl === 'china-a' ||
                                  tpl === 'thailand' ||
                                  tpl === 'th-shortnote' ||
                                  tpl === 'th-comic' ||
                                  tpl === 'th-comic-green' ||
                                  tpl === 'th-kawaii' ||
                                  tpl === 'finland' ||
                                  tpl === 'denmark' ||
                                  tpl === 'belgium' ||
                                  tpl === 'brazil' ||
                                  tpl === 'uk' ||
                                  tpl === 'france' ||
                                  tpl === 'germany' ||
                                  tpl === 'switzerland' ||
                                  tpl === 'singapore' ||
                                  tpl === 'sweden' ||
                                  tpl === 'italy' ||
                                  tpl === 'spain' ||
                                  tpl === 'australia' ||
                                  tpl === 'netherlands' ||
                                  tpl === 'taiwan' ||
                                  tpl === 'india'
                                ? 'none'
                                : `${1 * effectiveScale}pt solid ${primaryCol}`,
                            borderBottom:
                              tpl === 'us-academic'
                                ? `${1.2 * effectiveScale}px solid ${isBwPhotocopy ? '#222222' : '#1E3A8A'}`
                                : tpl === 'swiss-grid'
                                ? `${2 * effectiveScale}px solid #18181B`
                                : tpl === 'uk-editorial'
                                ? `${3 * effectiveScale}px double ${isBwPhotocopy ? '#111111' : '#B45309'}`
                                : tpl === 'th-shortnote'
                                ? `${1.2 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#8B5CF6'}`
                                : tpl === 'th-cheatsheet'
                                ? `${3 * effectiveScale}px solid ${isBwPhotocopy ? '#4D4D4D' : '#EA580C'}`
                                : tpl === 'th-comic-green'
                                ? `${1.5 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#14532D'}`
                                : tpl === 'canada'
                                ? `${1.8 * effectiveScale}pt solid #1E4D3B`
                                : tpl === 'thailand' || tpl === 'th-comic'
                                ? `${1.5 * effectiveScale}px solid #0F172A`
                                : tpl === 'th-kawaii'
                                ? `${3 * effectiveScale}px solid #FFFFFF`
                                : tpl === 'th-classroom'
                                ? `${1.2 * effectiveScale}px solid #B45309`
                                : tpl === 'korea'
                                ? `${1 * effectiveScale}pt solid #CBD5E1`
                                : tpl === 'finland'
                                ? `${1 * effectiveScale}pt solid #C5E0E5`
                                : tpl === 'denmark'
                                ? `${0.75 * effectiveScale}pt solid #3E5641`
                                : tpl === 'belgium'
                                ? `${1.25 * effectiveScale}pt solid #18181B`
                                : tpl === 'brazil' || tpl === 'india'
                                ? `${2 * effectiveScale}px solid #D97706`
                                : tpl === 'uk'
                                ? `${0.75 * effectiveScale}pt solid #002147`
                                : tpl === 'france'
                                ? `${0.75 * effectiveScale}pt solid #1E1B18`
                                : tpl === 'germany'
                                ? `${2.5 * effectiveScale}px solid #D92B2B`
                                : tpl === 'switzerland'
                                ? `${1.5 * effectiveScale}px solid #09090B`
                                : tpl === 'singapore'
                                ? `${1.2 * effectiveScale}px solid #0F766E`
                                : tpl === 'sweden'
                                ? `${1 * effectiveScale}px solid #DDD6CA`
                                : tpl === 'italy'
                                ? `${0.75 * effectiveScale}pt solid #1C1917`
                                : tpl === 'spain'
                                ? `${2 * effectiveScale}px solid #D99B26`
                                : tpl === 'australia'
                                ? `${1.5 * effectiveScale}px solid #2A9D8F`
                                : tpl === 'netherlands'
                                ? `${1.5 * effectiveScale}px solid #EA580C`
                                : tpl === 'taiwan'
                                ? `${0.75 * effectiveScale}pt solid #2F4858`
                                : tpl === 'china-a'
                                ? `${0.75 * effectiveScale}pt solid #1C252C`
                                : `${1 * effectiveScale}pt solid ${primaryCol}`,
                            borderRight:
                              isTableHovered && !isLastCol
                                ? '1px dashed rgba(43, 91, 132, 0.35)'
                                : tpl === 'th-comic-green' && !isLastCol
                                ? `${1 * effectiveScale}px dashed ${isBwPhotocopy ? 'rgba(255,255,255,0.4)' : '#86EFAC'}`
                                : (tpl === 'uk-editorial' ||
                                    tpl === 'th-cheatsheet' ||
                                    tpl === 'china-b' ||
                                    tpl === 'russia' ||
                                    tpl === 'usa' ||
                                    tpl === 'thailand' ||
                                    tpl === 'th-comic' ||
                                    tpl === 'th-classroom' ||
                                    tpl === 'belgium' ||
                                    tpl === 'germany' ||
                                    tpl === 'singapore' ||
                                    tpl === 'netherlands' ||
                                    tpl === 'india') &&
                                  !isLastCol
                                ? `${(tpl === 'belgium' || tpl === 'germany' || tpl === 'th-cheatsheet' ? 0.9 : 0.6) * effectiveScale}pt solid ${
                                    tpl === 'uk-editorial'
                                      ? isBwPhotocopy
                                        ? '#444444'
                                        : 'rgba(255,255,255,0.28)'
                                      : tpl === 'th-cheatsheet'
                                      ? 'rgba(255,255,255,0.28)'
                                      : tpl === 'thailand' || tpl === 'th-comic'
                                      ? '#0F172A'
                                      : tpl === 'belgium'
                                      ? '#18181B'
                                      : tpl === 'germany'
                                      ? '#3F3F46'
                                      : tpl === 'russia'
                                      ? '#1A2634'
                                      : tpl === 'th-classroom'
                                      ? '#B45309'
                                      : borderCol
                                  }`
                                : undefined,
                            backgroundColor: thBg,
                            padding:
                              tpl === 'th-comic-green'
                                ? `${4 * effectiveScale}px ${6 * effectiveScale}px`
                                : `${6 * effectiveScale}px ${10 * effectiveScale}px`,
                            height: headerHeightMm ? mm(headerHeightMm) : undefined,
                            fontFamily: tpl === 'th-comic-green' ? pairing.headingCss : undefined,
                            fontWeight: tpl === 'swiss-grid' || tpl === 'th-cheatsheet' ? 800 : 700,
                            letterSpacing: tpl === 'swiss-grid' ? '0.09em' : undefined,
                            textTransform:
                              tpl === 'swiss-grid' ||
                              tpl === 'th-cheatsheet' ||
                              tpl === 'th-comic' ||
                              tpl === 'belgium' ||
                              tpl === 'germany' ||
                              tpl === 'switzerland' ||
                              tpl === 'italy' ||
                              tpl === 'netherlands'
                                ? 'uppercase'
                                : undefined,
                            fontVariant: tpl === 'russia' ? 'small-caps' : undefined,
                            color: tpl === 'thailand' ? '#1E293B' : thTextCol,
                            textAlign: colAlign,
                            verticalAlign: 'middle',
                            whiteSpace: thNoWrap ? 'nowrap' : 'normal',
                            overflowWrap: thNoWrap ? 'normal' : 'break-word',
                            wordBreak: 'normal',
                            borderTopLeftRadius:
                              framedInnerRadius && hIdx === 0 ? framedInnerRadius : undefined,
                            borderTopRightRadius:
                              framedInnerRadius && isLastCol ? framedInnerRadius : undefined,
                            borderBottomLeftRadius:
                              framedInnerRadius && frag.rows.length === 0 && hIdx === 0
                                ? framedInnerRadius
                                : undefined,
                            borderBottomRightRadius:
                              framedInnerRadius && frag.rows.length === 0 && isLastCol
                                ? framedInnerRadius
                                : undefined,
                          }}
                        >
                          {editing?.key === `${frag.block.id}-th-${hIdx}`
                            ? renderInlineEditorBox(editing)
                            : renderText(h, tpl === 'thailand' ? '#1E293B' : thTextCol, true)}

                          {/* Direct delete-column button */}
                          {canEdit && onUpdateBlockLines && colCount > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteTableColumn(hIdx);
                              }}
                              onMouseEnter={() => setHoveredTableKey(tableKey)}
                              title={`Xóa cột "${h}"`}
                              className={`absolute -top-[9px] left-1/2 -translate-x-1/2 w-[16px] h-[16px] rounded-full bg-white border border-red-300 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 shadow-sm flex items-center justify-center text-[10px] font-bold leading-none z-20 transition-opacity cursor-pointer ${
                                isTableHovered
                                  ? 'opacity-70 group-hover/cell:opacity-100 hover:!opacity-100'
                                  : 'opacity-0 pointer-events-none group-hover/cell:opacity-100 group-hover/cell:pointer-events-auto'
                              }`}
                            >
                              ×
                            </button>
                          )}

                          {/* Column width resize handle */}
                          {canEdit && (
                            <div
                              onPointerDown={(e) =>
                                isLastCol
                                  ? beginTableWidthResize(
                                      e,
                                      tableKey,
                                      colCount,
                                      frag.block.headers,
                                      frag.block.rows
                                    )
                                  : beginColumnResize(
                                      e,
                                      tableKey,
                                      hIdx,
                                      colCount,
                                      frag.block.headers,
                                      frag.block.rows
                                    )
                              }
                              onClick={(e) => e.stopPropagation()}
                              title={
                                isLastCol
                                  ? 'Kéo để chỉnh độ rộng toàn bảng'
                                  : 'Kéo để chỉnh độ rộng cột'
                              }
                              className="absolute top-0 bottom-0 -right-[3px] w-[6px] cursor-col-resize z-10 group/colhandle"
                            >
                              <div
                                className={`mx-auto h-full w-[2px] transition-colors ${
                                  isTableHovered
                                    ? 'bg-[#2B5B84]/35 group-hover/colhandle:bg-[#1E3A5F]'
                                    : 'bg-transparent group-hover/colhandle:bg-[#1E3A5F]'
                                }`}
                              />
                            </div>
                          )}

                          {/* Row height resize handle */}
                          {canEdit && (
                            <div
                              onPointerDown={(e) =>
                                beginRowResize(
                                  e,
                                  tableKey,
                                  -1,
                                  colCount,
                                  frag.block.headers,
                                  frag.block.rows
                                )
                              }
                              onClick={(e) => e.stopPropagation()}
                              title="Kéo để chỉnh chiều cao hàng tiêu đề"
                              className="absolute left-0 right-0 -bottom-[3px] h-[6px] cursor-row-resize z-10 group/rowhandle"
                            >
                              <div className="my-auto w-full h-[2px] bg-transparent group-hover/rowhandle:bg-[#1E3A5F] transition-colors" />
                            </div>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {frag.rows.map((row, rIdx) => {
                    const globalRowIdx = frag.block.rows.indexOf(row);
                    const actualRowIdx = globalRowIdx >= 0 ? globalRowIdx : rIdx;
                    const customRowH = layout.rowHeightsMm[actualRowIdx];
                    const isLastRow = rIdx === frag.rows.length - 1;
                    const rowBgColor =
                      tpl === 'us-academic' && rIdx % 2 === 1
                        ? isBwPhotocopy
                          ? '#F3F3F3'
                          : '#F1F5F9'
                        : tpl === 'th-shortnote' && rIdx % 2 === 1
                        ? isBwPhotocopy
                          ? '#FFFFFF'
                          : '#FAF5FF'
                        : tpl === 'th-cheatsheet' && rIdx % 2 === 1
                        ? isBwPhotocopy
                          ? '#F4F4F4'
                          : '#FFF7ED'
                        : tpl === 'th-comic-green' && rIdx % 2 === 1
                        ? isBwPhotocopy
                          ? '#F5F5F5'
                          : '#F7FEE7'
                        : tpl === 'uk-editorial' && rIdx % 2 === 1
                        ? isBwPhotocopy
                          ? '#FFFFFF'
                          : '#F8FAFC'
                        : tpl === 'korea' && rIdx % 2 === 1
                        ? '#F8FAFC'
                        : tpl === 'finland' && rIdx % 2 === 1
                        ? '#F8FBFD'
                        : tpl === 'belgium' && rIdx % 2 === 1
                        ? '#FBF9F5'
                        : tpl === 'brazil' && rIdx % 2 === 1
                        ? '#F0FDF9'
                        : tpl === 'singapore' && rIdx % 2 === 1
                        ? '#F0FDFA'
                        : tpl === 'spain' && rIdx % 2 === 1
                        ? '#F5F8FC'
                        : tpl === 'australia' && rIdx % 2 === 1
                        ? '#F4FAFA'
                        : tpl === 'india' && rIdx % 2 === 1
                        ? '#F8FAFC'
                        : tpl === 'th-kawaii'
                        ? rIdx % 2 === 0
                          ? '#FDF2F8'
                          : '#F0F9FF'
                        : undefined;
                    return (
                      <tr
                        key={rIdx}
                        className={canEdit ? 'group/row transition-colors hover:bg-slate-50/70' : undefined}
                        style={{
                          backgroundColor: isFramedSeparateTable ? undefined : rowBgColor,
                        }}
                      >
                        {row.map((cell, cIdx) => {
                          const cellKey = `${frag.block.id}-td-${actualRowIdx}-${cIdx}`;
                          const isLastCol = cIdx === colCount - 1;
                          return (
                            <td
                              key={cIdx}
                              title={canEdit ? 'Nhấp để sửa ô dữ liệu' : undefined}
                              onClick={(e) =>
                                startEdit(e, {
                                  key: cellKey,
                                  body: cell.replace(/<br\s*\/?>|\[br\]/gi, '\n'),
                                  multiline: true,
                                  extraActions: onUpdateBlockLines
                                    ? [
                                        {
                                          label: 'Xóa hàng',
                                          title: 'Xóa hàng này khỏi bảng',
                                          danger: true,
                                          onClick: () => deleteTableRow(actualRowIdx),
                                        },
                                        ...(colCount > 1
                                          ? [
                                              {
                                                label: 'Xóa cột',
                                                title: 'Xóa cột này khỏi bảng',
                                                danger: true,
                                                onClick: () => deleteTableColumn(cIdx),
                                              },
                                            ]
                                          : []),
                                      ]
                                    : undefined,
                                  onSave: ({ body }) => {
                                    const nextRows = frag.block.rows.map((r) => [...r]);
                                    if (nextRows[actualRowIdx]) {
                                      nextRows[actualRowIdx][cIdx] = body
                                        .trim()
                                        .replace(/\r?\n/g, '<br>');
                                    }
                                    onUpdateBlockLines?.(
                                      frag.block.lineStart,
                                      frag.block.lineEnd,
                                      serializeTable(
                                        frag.block.customLabel,
                                        frag.block.caption,
                                        frag.block.headers,
                                        nextRows
                                      )
                                    );
                                  },
                                })
                              }
                              className={`relative ${hoverEditClass}`}
                              style={{
                                borderBottom:
                                  (tpl === 'swiss-grid' ||
                                    tpl === 'th-shortnote' ||
                                    tpl === 'uk-editorial' ||
                                    tpl === 'th-cheatsheet' ||
                                    tpl === 'th-comic-green' ||
                                    tpl === 'china-a' ||
                                    tpl === 'denmark' ||
                                    tpl === 'finland' ||
                                    tpl === 'belgium' ||
                                    tpl === 'uk' ||
                                    tpl === 'france' ||
                                    tpl === 'italy' ||
                                    tpl === 'taiwan' ||
                                    tpl === 'sweden' ||
                                    tpl === 'australia' ||
                                    tpl === 'germany') &&
                                  isLastRow
                                    ? 'none'
                                    : tpl === 'us-academic'
                                    ? `${(isBwPhotocopy ? 0.75 : 0.65) * effectiveScale}px solid ${isBwPhotocopy ? '#333333' : '#94A3B8'}`
                                    : tpl === 'swiss-grid'
                                    ? `${1 * effectiveScale}px solid #18181B`
                                    : tpl === 'uk-editorial'
                                    ? `${0.85 * effectiveScale}px solid ${isBwPhotocopy ? '#222222' : '#334155'}`
                                    : tpl === 'th-shortnote'
                                    ? `${1 * effectiveScale}px dashed ${isBwPhotocopy ? '#444444' : '#8B5CF6'}`
                                    : tpl === 'th-cheatsheet'
                                    ? `${1 * effectiveScale}px solid #0F172A`
                                    : tpl === 'th-comic-green'
                                    ? `${1 * effectiveScale}px dashed ${isBwPhotocopy ? '#777777' : '#86EFAC'}`
                                    : tpl === 'china-a' || tpl === 'france' || tpl === 'taiwan'
                                    ? `${0.45 * effectiveScale}pt solid #E5DFD3`
                                    : tpl === 'denmark' || tpl === 'uk' || tpl === 'italy' || tpl === 'sweden'
                                    ? `${0.45 * effectiveScale}pt solid #D6D1C4`
                                    : tpl === 'finland' || tpl === 'australia'
                                    ? `${0.6 * effectiveScale}pt solid #DCEBED`
                                    : tpl === 'belgium' || tpl === 'germany'
                                    ? `${0.85 * effectiveScale}pt solid #18181B`
                                    : tpl === 'switzerland' || tpl === 'netherlands'
                                    ? `${0.5 * effectiveScale}pt solid #D4D4D8`
                                    : tpl === 'spain'
                                    ? isLastRow
                                      ? 'none'
                                      : `${0.5 * effectiveScale}pt solid #CBD8E8`
                                    : tpl === 'brazil'
                                    ? isLastRow
                                      ? 'none'
                                      : `${0.5 * effectiveScale}pt solid #D1FAE5`
                                    : (tpl === 'thailand' || tpl === 'th-comic') && isLastRow
                                    ? 'none'
                                    : tpl === 'thailand' || tpl === 'th-comic'
                                    ? `${1 * effectiveScale}px solid ${tpl === 'th-comic' ? '#0F172A' : '#CBD5E1'}`
                                    : tpl === 'th-kawaii'
                                    ? isLastRow
                                      ? 'none'
                                      : `${3 * effectiveScale}px solid #FFFFFF`
                                    : tpl === 'korea'
                                    ? `${0.75 * effectiveScale}pt solid #E2E8F0`
                                    : `${0.5 * effectiveScale}pt solid ${
                                        tpl === 'russia'
                                          ? '#1A2634'
                                          : tpl === 'th-classroom'
                                          ? '#CBD5E1'
                                          : '#CBD5E1'
                                      }`,
                                borderRight:
                                  isTableHovered && !isLastCol
                                    ? '1px dashed rgba(43, 91, 132, 0.28)'
                                    : tpl === 'th-comic-green' && !isLastCol
                                    ? `${1 * effectiveScale}px dashed ${isBwPhotocopy ? '#777777' : '#86EFAC'}`
                                    : (tpl === 'uk-editorial' ||
                                        tpl === 'th-cheatsheet' ||
                                        tpl === 'china-b' ||
                                        tpl === 'russia' ||
                                        tpl === 'usa' ||
                                        tpl === 'thailand' ||
                                        tpl === 'th-comic' ||
                                        tpl === 'th-classroom' ||
                                        tpl === 'belgium' ||
                                        tpl === 'germany' ||
                                        tpl === 'singapore' ||
                                        tpl === 'netherlands' ||
                                        tpl === 'india') &&
                                      !isLastCol
                                    ? `${(tpl === 'belgium' || tpl === 'germany' || tpl === 'th-cheatsheet' ? 0.85 : 0.65) * effectiveScale}pt solid ${
                                        tpl === 'uk-editorial'
                                          ? isBwPhotocopy
                                            ? '#222222'
                                            : '#334155'
                                          : tpl === 'th-cheatsheet'
                                          ? '#0F172A'
                                          : tpl === 'russia'
                                          ? '#1A2634'
                                          : tpl === 'belgium' || tpl === 'germany'
                                          ? '#18181B'
                                          : tpl === 'th-comic'
                                          ? '#0F172A'
                                          : '#CBD5E1'
                                      }`
                                    : undefined,
                                padding:
                                  tpl === 'th-comic-green'
                                    ? `${4 * effectiveScale}px ${6 * effectiveScale}px`
                                    : `${6 * effectiveScale}px ${10 * effectiveScale}px`,
                                height: customRowH ? mm(customRowH) : undefined,
                                color:
                                  tpl === 'th-shortnote' && cIdx === 0
                                    ? isBwPhotocopy
                                      ? '#000000'
                                      : '#6D28D9'
                                    : tpl === 'th-cheatsheet' && cIdx === 0
                                    ? '#0F172A'
                                    : textCol,
                                fontWeight:
                                  (tpl === 'th-shortnote' || tpl === 'th-cheatsheet') && cIdx === 0
                                    ? 700
                                    : undefined,
                                textAlign:
                                  layout.colAligns[cIdx] ??
                                  layout.smart.defaultAligns[cIdx] ??
                                  'left',
                                verticalAlign: 'middle',
                                whiteSpace:
                                  !layout.hasCustomCols && layout.smart.noWrapCols[cIdx]
                                    ? 'nowrap'
                                    : 'normal',
                                overflowWrap:
                                  !layout.hasCustomCols && layout.smart.noWrapCols[cIdx]
                                    ? 'normal'
                                    : 'break-word',
                                wordBreak: 'normal',
                                backgroundColor: isFramedSeparateTable ? rowBgColor : undefined,
                                borderBottomLeftRadius:
                                  framedInnerRadius && isLastRow && cIdx === 0
                                    ? framedInnerRadius
                                    : undefined,
                                borderBottomRightRadius:
                                  framedInnerRadius && isLastRow && isLastCol
                                    ? framedInnerRadius
                                    : undefined,
                              }}
                            >
                              {editing?.key === cellKey
                                ? renderInlineEditorBox(editing)
                                : renderText(
                                    cell,
                                    tpl === 'th-shortnote' && cIdx === 0
                                      ? isBwPhotocopy
                                        ? '#000000'
                                        : '#6D28D9'
                                      : tpl === 'th-cheatsheet' && cIdx === 0
                                      ? '#0F172A'
                                      : textCol
                                  )}

                              {/* Direct delete-row button at right edge of row */}
                              {canEdit && onUpdateBlockLines && isLastCol && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteTableRow(actualRowIdx);
                                  }}
                                  onMouseEnter={() => setHoveredTableKey(tableKey)}
                                  title={`Xóa hàng ${actualRowIdx + 1}`}
                                  className={`absolute -right-[17px] top-1/2 -translate-y-1/2 w-[15px] h-[15px] rounded-full bg-white border border-red-300 text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 shadow-sm flex items-center justify-center text-[10px] font-bold leading-none z-20 transition-opacity cursor-pointer before:content-[''] before:absolute before:-left-[6px] before:inset-y-0 before:w-[8px] ${
                                    isTableHovered
                                      ? 'opacity-65 group-hover/row:opacity-100 hover:!opacity-100'
                                      : 'opacity-0 pointer-events-none group-hover/row:opacity-100 group-hover/row:pointer-events-auto'
                                  }`}
                                >
                                  ×
                                </button>
                              )}

                              {/* Column width resize handle */}
                              {canEdit && (
                                <div
                                  onPointerDown={(e) =>
                                    isLastCol
                                      ? beginTableWidthResize(
                                          e,
                                          tableKey,
                                          colCount,
                                          frag.block.headers,
                                          frag.block.rows
                                        )
                                      : beginColumnResize(
                                          e,
                                          tableKey,
                                          cIdx,
                                          colCount,
                                          frag.block.headers,
                                          frag.block.rows
                                        )
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                  title={
                                    isLastCol
                                      ? 'Kéo để chỉnh độ rộng toàn bảng'
                                      : 'Kéo để chỉnh độ rộng cột'
                                  }
                                  className="absolute top-0 bottom-0 -right-[3px] w-[6px] cursor-col-resize z-10 group/colhandle"
                                >
                                  <div className="mx-auto h-full w-[2px] bg-transparent group-hover/colhandle:bg-[#1E3A5F] transition-colors" />
                                </div>
                              )}

                              {/* Row height resize handle */}
                              {canEdit && (
                                <div
                                  onPointerDown={(e) =>
                                    beginRowResize(
                                      e,
                                      tableKey,
                                      actualRowIdx,
                                      colCount,
                                      frag.block.headers,
                                      frag.block.rows
                                    )
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                  title="Kéo để chỉnh chiều cao hàng"
                                  className="absolute left-0 right-0 -bottom-[3px] h-[6px] cursor-row-resize z-10 group/rowhandle"
                                >
                                  <div className="my-auto w-full h-[2px] bg-transparent group-hover/rowhandle:bg-[#1E3A5F] transition-colors" />
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      }

      case 'mcq': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const qNumMatch = frag.block.question.match(/^(?:Câu|Câu hỏi)\s+([^\s:.]+)\s*[:.]\s*(.+)$/i);
        const qDefaultNum = qNumMatch ? qNumMatch[1] : String(idx + 1);
        const qHasCustom = frag.block.customLabel !== undefined;
        const qLabelStr = qHasCustom ? frag.block.customLabel! : qDefaultNum;
        const qBodyStr =
          frag.block.questionBody !== undefined
            ? frag.block.questionBody
            : qNumMatch
            ? qNumMatch[2]
            : frag.block.question;
        const initialMcqLabel = qHasCustom
          ? frag.block.customLabel!
          : qNumMatch
          ? qNumMatch[1]
          : String(idx + 1);

        const serializedMcqOptions = [
          ...(frag.block.translation ? [frag.block.translation] : []),
          ...frag.block.options.flatMap((o) => [
            `(${o.label}) ${o.text}`,
            ...(o.note ? [o.note] : []),
          ]),
        ].join('\n');

        const editMcqHandler = (e: React.MouseEvent) =>
          startEdit(e, {
            key,
            title: initialMcqLabel,
            secondary: qBodyStr,
            body: serializedMcqOptions,
            fieldLabels: {
              title: 'STT / Nhãn câu hỏi (vd: 1., 101., để trống để ẩn)',
              secondary: 'Nội dung câu hỏi (Part 1 có thể để trống)',
              body: 'Dịch (tuỳ chọn) + Các đáp án (A).../(B)... và dòng giải thích → ... bên dưới',
            },
            multiline: true,
            allowAlign: true,
            align: frag.block.align,
            extraActions:
              qHasCustom && onUpdateBlockLines
                ? [
                    {
                      label: 'Khôi phục nhãn gốc',
                      onClick: () => {
                        const optLines = frag.block.options.flatMap((o) => [
                          `(${o.label}) ${o.text}`,
                          ...(o.note ? [o.note] : []),
                        ]);
                        const nextLines = [
                          `Câu ${idx + 1}: ${qBodyStr}`,
                          ...(frag.block.translation ? [frag.block.translation] : []),
                          ...optLines,
                        ];
                        if (frag.block.align) {
                          nextLines.unshift(alignmentToTag(frag.block.align));
                        }
                        onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, nextLines);
                      },
                    },
                  ]
                : undefined,
            onSave: ({ title, secondary, body, align }) => {
              const optLines = body
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const enteredLabel = (title ?? '').trim();
              const enteredBody = (secondary ?? '').trim();
              let qLine: string;
              if (/^\d{1,3}\.$/.test(enteredLabel)) {
                qLine = enteredBody ? `${enteredLabel} ${enteredBody}` : enteredLabel;
              } else if (qHasCustom || enteredLabel !== initialMcqLabel) {
                qLine = `[Câu hỏi: ${enteredLabel} | ${enteredBody}]`;
              } else if (qNumMatch) {
                const prefixMatch = frag.block.question.match(
                  /^((?:Câu|Câu hỏi)\s+[^\s:.]+\s*[:.])\s*/i
                );
                qLine = prefixMatch ? `${prefixMatch[1]} ${enteredBody}` : enteredBody;
              } else {
                qLine = enteredBody;
              }
              const nextLines = [qLine, ...optLines];
              if (align) {
                nextLines.unshift(alignmentToTag(align));
              }
              onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, nextLines);
            },
          });

        if (tpl === 'toeic-1012') {
          const cleanToeicNum =
            qLabelStr === ''
              ? ''
              : /^\d+$/.test(qLabelStr)
              ? `${qLabelStr}.`
              : qLabelStr;
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi, dịch nghĩa và ghi chú từng đáp án' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: 0,
                marginBottom: `${16 * effectiveScale}px`,
                padding: 0,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt),
                lineHeight: Math.max(1.65, config.lineHeight),
                fontVariantNumeric: bodyTabular,
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {/* Question stem — bold separate line */}
              {(cleanToeicNum !== '' || qBodyStr !== '') && (
                <div
                  style={{
                    fontWeight: 700,
                    color: '#111111',
                    marginBottom: frag.block.translation
                      ? `${2 * effectiveScale}px`
                      : `${5 * effectiveScale}px`,
                  }}
                >
                  {cleanToeicNum && (
                    <span
                      style={{
                        fontVariantNumeric: 'tabular-nums',
                        marginRight: qBodyStr ? `${5 * effectiveScale}px` : 0,
                      }}
                    >
                      {cleanToeicNum}
                    </span>
                  )}
                  {qBodyStr && renderText(qBodyStr, '#111111', true)}
                </div>
              )}

              {/* Optional Part 2 concise Vietnamese translation directly under the question */}
              {frag.block.translation && (
                <div
                  style={{
                    fontSize: pt(Math.max(8.8, typo.bodyPt - 1)),
                    lineHeight: 1.5,
                    color: '#444444',
                    paddingLeft: `${12 * effectiveScale}px`,
                    marginBottom: `${6 * effectiveScale}px`,
                  }}
                >
                  {renderText(frag.block.translation, '#444444')}
                </div>
              )}

              {/* Options strictly stacked vertically — 1 option per line, uniform left indent */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: `${4 * effectiveScale}px`,
                  paddingLeft: `${14 * effectiveScale}px`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ display: 'block' }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `${mm(7.2)} minmax(0, 1fr)`,
                        alignItems: 'baseline',
                        color: '#111111',
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          color: '#111111',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        ({opt.label})
                      </span>
                      <span style={{ minWidth: 0, wordBreak: 'break-word' }}>
                        {renderText(opt.text, '#111111')}
                      </span>
                    </div>
                    {opt.note && (
                      <div
                        style={{
                          fontSize: pt(Math.max(8.5, typo.bodyPt - 1.2)),
                          lineHeight: 1.5,
                          color: '#333333',
                          paddingLeft: mm(7.2),
                          marginTop: `${1.5 * effectiveScale}px`,
                          marginBottom: `${3 * effectiveScale}px`,
                        }}
                      >
                        {renderText(opt.note, '#333333')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'korea') {
          const allShort = frag.block.options.every((o) => o.text.length <= 16);
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3.2),
                marginBottom: mm(3.6),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2" style={{ marginBottom: mm(1.8) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      minWidth: mm(5.8),
                      height: mm(5.8),
                      padding: `0 ${mm(1.2)}`,
                      borderRadius: '9999px',
                      backgroundColor: primaryCol,
                      color: '#FFFFFF',
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8.5),
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {qLabelStr}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: textCol, flex: 1 }}>
                  {renderText(qBodyStr, textCol)}
                </div>
              </div>
              <div
                style={{
                  paddingLeft: qLabelStr !== '' ? mm(7.4) : 0,
                  display: 'grid',
                  gridTemplateColumns:
                    allShort && frag.block.options.length === 4
                      ? 'repeat(4, minmax(0, 1fr))'
                      : 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.2)} ${mm(3)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: textCol }}>
                    <strong style={{ color: primaryCol }}>({opt.label})</strong>{' '}
                    {renderText(opt.text, textCol)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'china-b') {
          const paddedNum = /^\d+$/.test(qLabelStr) ? qLabelStr.padStart(2, '0') : qLabelStr;
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(1.6),
                marginBottom: mm(2.2),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(Math.min(10, typo.bodyPt * 0.95)),
                lineHeight: 1.35,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-1.5" style={{ marginBottom: mm(1) }}>
                {paddedNum !== '' && (
                  <span
                    style={{
                      backgroundColor: primaryCol,
                      color: '#FFFFFF',
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8),
                      fontWeight: 800,
                      padding: `${mm(0.2)} ${mm(1.2)}`,
                      borderRadius: '2px',
                      flexShrink: 0,
                    }}
                  >
                    {paddedNum}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: textCol, flex: 1 }}>
                  {renderText(qBodyStr, textCol)}
                </div>
              </div>
              <div
                style={{
                  paddingLeft: paddedNum !== '' ? mm(5.5) : 0,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.6)} ${mm(2)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: textCol }}>
                    <strong style={{ color: primaryCol }}>{opt.label}.</strong>{' '}
                    {renderText(opt.text, textCol)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'thailand') {
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.8),
                marginBottom: mm(3.2),
                padding: `${mm(2.4)} ${mm(3)}`,
                backgroundColor: '#FFFFFF',
                border: `${1.3 * effectiveScale}px solid #1E293B`,
                borderRadius: mm(2.8),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div style={{ fontWeight: 700, color: '#1E293B', marginBottom: mm(1.4) }}>
                {renderText(frag.block.question, '#1E293B')}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.2)} ${mm(2.5)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} className="flex items-center gap-2" style={{ color: '#1E293B' }}>
                    <span
                      style={{
                        width: mm(4.5),
                        height: mm(4.5),
                        borderRadius: '9999px',
                        border: `${1.4 * effectiveScale}px solid #1E293B`,
                        backgroundColor: '#FFFDF5',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(8),
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {opt.label}
                    </span>
                    <span>{renderText(opt.text, '#1E293B')}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'us-academic') {
          const navyInk = isBwPhotocopy ? '#383838' : '#1E3A8A';
          const textInk = isBwPhotocopy ? '#000000' : '#0F172A';
          const padQ = /^\d+$/.test(qLabelStr) ? qLabelStr.padStart(2, '0') : qLabelStr;
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.6),
                marginBottom: mm(3),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                color: textInk,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2.5" style={{ marginBottom: mm(1.5) }}>
                {padQ !== '' && (
                  <span
                    style={{
                      minWidth: mm(6.2),
                      height: mm(5.6),
                      padding: `0 ${mm(1.4)}`,
                      borderRadius: `${4 * effectiveScale}px`,
                      backgroundColor: navyInk,
                      color: '#FFFFFF',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(8.5),
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {padQ}
                  </span>
                )}
                <div style={{ fontWeight: 600, color: textInk, flex: 1 }}>
                  {renderText(qBodyStr, textInk)}
                </div>
              </div>
              <div
                style={{
                  paddingLeft: padQ !== '' ? mm(8.4) : 0,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.2)} ${mm(3)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} className="flex items-baseline gap-1.5" style={{ color: textInk }}>
                    <strong
                      style={{
                        fontFamily: pairing.headingCss,
                        color: isBwPhotocopy ? '#000000' : '#1E3A8A',
                        fontWeight: 800,
                      }}
                    >
                      {opt.label}.
                    </strong>
                    <span>{renderText(opt.text, textInk)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'swiss-grid') {
          const padQ = /^\d+$/.test(qLabelStr) ? qLabelStr.padStart(2, '0') : qLabelStr;
          const numColor = isBwPhotocopy ? '#18181B' : '#E11D48';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.6),
                marginBottom: mm(3),
                paddingTop: mm(2.2),
                borderTop: `${1 * effectiveScale}px solid #18181B`,
                display: 'grid',
                gridTemplateColumns: '25% 1fr',
                gap: mm(4),
                alignItems: 'start',
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                color: '#18181B',
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div>
                {padQ !== '' && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(19),
                      fontWeight: 800,
                      lineHeight: 0.95,
                      color: numColor,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {padQ}
                  </div>
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: '#18181B', marginBottom: mm(1.6) }}>
                  {renderText(qBodyStr, '#18181B')}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: `${mm(1.2)} ${mm(2.8)}`,
                  }}
                >
                  {frag.block.options.map((opt) => (
                    <div key={opt.label} className="flex items-baseline gap-1.5" style={{ color: '#18181B' }}>
                      <strong
                        style={{
                          fontFamily: pairing.headingCss,
                          fontWeight: 800,
                          color: '#18181B',
                          letterSpacing: '0.03em',
                        }}
                      >
                        {opt.label}.
                      </strong>
                      <span>{renderText(opt.text, '#18181B')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        }

        if (tpl === 'uk-editorial') {
          const oxfordInk = isBwPhotocopy ? '#111111' : '#163A32';
          const bodyInk = isBwPhotocopy ? '#000000' : '#1E293B';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.6),
                marginBottom: mm(3),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                color: bodyInk,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2.5" style={{ marginBottom: mm(1.5) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      minWidth: mm(6.2),
                      height: mm(5.6),
                      padding: `0 ${mm(1.2)}`,
                      backgroundColor: '#FFFFFF',
                      border: `${1 * effectiveScale}px solid ${oxfordInk}`,
                      color: oxfordInk,
                      fontFamily: pairing.headingCss,
                      fontSize: pt(8.6),
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {qLabelStr}.
                  </span>
                )}
                <div style={{ fontWeight: 600, color: bodyInk, flex: 1 }}>
                  {renderText(qBodyStr, bodyInk)}
                </div>
              </div>
              <div
                style={{
                  paddingLeft: qLabelStr !== '' ? mm(8.4) : 0,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.2)} ${mm(3)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: bodyInk }}>
                    <strong style={{ color: oxfordInk, fontFamily: pairing.headingCss }}>
                      ({opt.label})
                    </strong>{' '}
                    {renderText(opt.text, bodyInk)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'vn-textbook' || tpl === 'vn-university' || tpl === 'vn-exam') {
          const isExam = tpl === 'vn-exam';
          const isUni = tpl === 'vn-university';
          const qAccent = isBwPhotocopy
            ? '#111111'
            : isExam
            ? '#0F5132'
            : isUni
            ? '#8C1D18'
            : '#0B5ED7';
          const bodyInk = isBwPhotocopy ? '#000000' : isUni ? '#1C1917' : '#1E293B';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và đáp án' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.6),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt),
                lineHeight: config.lineHeight,
                color: bodyInk,
                fontVariantNumeric: bodyTabular,
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              <div className="flex items-start gap-2" style={{ marginBottom: mm(1.4) }}>
                {qLabelStr !== '' &&
                  (isExam ? (
                    <span
                      style={{
                        backgroundColor: qAccent,
                        color: '#FFFFFF',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(Math.max(8.2, typo.bodyPt - 1.4)),
                        fontWeight: 700,
                        padding: `${mm(0.35)} ${mm(1.6)}`,
                        borderRadius: `${2.5 * effectiveScale}px`,
                        flexShrink: 0,
                        lineHeight: 1.35,
                      }}
                    >
                      {qLabelStr}
                    </span>
                  ) : (
                    <span
                      style={{
                        color: qAccent,
                        fontFamily: pairing.headingCss,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {qLabelStr.endsWith('.') || qLabelStr.endsWith(':')
                        ? qLabelStr
                        : `${qLabelStr}.`}
                    </span>
                  ))}
                <div style={{ fontWeight: 600, color: bodyInk, flex: 1 }}>
                  {renderText(qBodyStr, bodyInk)}
                </div>
              </div>
              {frag.block.translation && (
                <div
                  style={{
                    color: '#475569',
                    fontSize: pt(Math.max(8.8, typo.bodyPt - 0.8)),
                    fontStyle: 'italic',
                    marginBottom: mm(1.2),
                    paddingLeft: mm(3),
                  }}
                >
                  {renderText(frag.block.translation, '#475569')}
                </div>
              )}
              <div
                style={{
                  paddingLeft: mm(3.6),
                  display: 'grid',
                  gridTemplateColumns:
                    frag.block.options.some((o) => o.text.length > 36 || o.note)
                      ? '1fr'
                      : 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1)} ${mm(3.5)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: bodyInk }}>
                    <div>
                      <strong style={{ color: qAccent, fontFamily: pairing.headingCss }}>
                        {opt.label}.
                      </strong>{' '}
                      {renderText(opt.text, bodyInk)}
                    </div>
                    {opt.note && (
                      <div
                        style={{
                          paddingLeft: mm(3.5),
                          fontSize: pt(Math.max(8.5, typo.bodyPt - 1)),
                          color: '#475569',
                          marginTop: mm(0.4),
                        }}
                      >
                        {renderText(opt.note, '#475569')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-shortnote') {
          const purpleInk = isBwPhotocopy ? '#111111' : '#6D28D9';
          const borderPurple = isBwPhotocopy ? '#111111' : '#8B5CF6';
          const cardBg = isBwPhotocopy ? '#FFFFFF' : '#FAF5FF';
          const bodyInk = isBwPhotocopy ? '#111111' : '#1F2937';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.8),
                marginBottom: mm(3.2),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                color: bodyInk,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2.5" style={{ marginBottom: mm(1.8) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      minWidth: mm(6.2),
                      height: mm(6.2),
                      padding: `0 ${mm(1.2)}`,
                      borderRadius: `${8 * effectiveScale}px`,
                      backgroundColor: isBwPhotocopy ? '#FFFFFF' : purpleInk,
                      border: isBwPhotocopy ? `${1.5 * effectiveScale}px solid #111111` : 'none',
                      color: isBwPhotocopy ? '#111111' : '#FFFFFF',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(8.8),
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {qLabelStr}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: bodyInk, flex: 1 }}>
                  {renderText(qBodyStr, bodyInk)}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: mm(2),
                }}
              >
                {frag.block.options.map((opt) => (
                  <div
                    key={opt.label}
                    className="flex items-start gap-2"
                    style={{
                      backgroundColor: cardBg,
                      border: `${1.2 * effectiveScale}px solid ${borderPurple}`,
                      borderRadius: `${8 * effectiveScale}px`,
                      padding: `${mm(1.5)} ${mm(2.2)}`,
                      color: bodyInk,
                    }}
                  >
                    <strong
                      style={{
                        color: purpleInk,
                        fontFamily: pairing.headingCss,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {opt.label}.
                    </strong>
                    <span>{renderText(opt.text, bodyInk)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-comic') {
          const prefix = getFmt('thComicMissionPrefix', 'MISSION CHECK · #');
          const badgeText = `${prefix}${qLabelStr}`.trim();
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.2),
                padding: `${mm(2.6)} ${mm(3.2)}`,
                backgroundColor: '#FFFFFF',
                border: `${2 * effectiveScale}px solid #0F172A`,
                boxShadow: `${3 * effectiveScale}px ${3 * effectiveScale}px 0px #0F172A`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              {(badgeText !== '' || canEdit) && (
                <div className="relative flex items-center justify-between gap-2" style={{ marginBottom: mm(1.4) }}>
                  <span
                    title={canEdit ? 'Nhấp để sửa tiền tố huy hiệu câu hỏi' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        'thComicMissionPrefix',
                        'MISSION CHECK · #',
                        'Tiền tố huy hiệu câu hỏi (để trống để ẩn)'
                      )
                    }
                    className={hoverEditClass}
                    style={{
                      backgroundColor: '#EF4444',
                      color: '#FFFFFF',
                      border: `${1.3 * effectiveScale}px solid #0F172A`,
                      padding: `${mm(0.2)} ${mm(2)}`,
                      fontFamily: pairing.headingCss,
                      fontSize: pt(7.6),
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      opacity: badgeText === '' ? 0.45 : 1,
                    }}
                  >
                    {badgeText || '(ẩn nhãn)'}
                  </span>
                  {renderFmtPopover('thComicMissionPrefix')}
                </div>
              )}
              <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: mm(1.8) }}>
                {renderText(qBodyStr, '#0F172A')}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.4)} ${mm(2)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div
                    key={opt.label}
                    className="flex items-center gap-1.5"
                    style={{
                      backgroundColor: '#FEF9C3',
                      border: `${1.5 * effectiveScale}px solid #0F172A`,
                      borderRadius: '9999px',
                      padding: `${mm(0.8)} ${mm(2.2)}`,
                      color: '#0F172A',
                    }}
                  >
                    <span
                      style={{
                        backgroundColor: '#0F172A',
                        color: '#FACC15',
                        borderRadius: '9999px',
                        width: mm(4.2),
                        height: mm(4.2),
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(7.6),
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {opt.label}
                    </span>
                    <span style={{ fontWeight: 600 }}>{renderText(opt.text, '#0F172A')}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-kawaii') {
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.8),
                marginBottom: mm(3.2),
                padding: `${mm(2.8)} ${mm(3.6)}`,
                backgroundColor: '#FFFFFF',
                border: `${2 * effectiveScale}px solid #FBCFE8`,
                borderRadius: mm(4.5),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div style={{ fontWeight: 700, color: '#BE185D', marginBottom: mm(1.6) }}>
                {renderText(frag.block.question, '#BE185D')}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.2)} ${mm(2.4)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} className="flex items-center gap-2" style={{ color: '#475569' }}>
                    <span
                      style={{
                        width: mm(4.6),
                        height: mm(4.6),
                        borderRadius: '9999px',
                        backgroundColor: '#FCE7F3',
                        color: '#EC4899',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(8),
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {opt.label}
                    </span>
                    <span>{renderText(opt.text, '#475569')}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-cheatsheet') {
          const badgeDisplay = qHasCustom ? qLabelStr : `Q${/^\d+$/.test(qLabelStr) ? qLabelStr.padStart(2, '0') : qLabelStr}`;
          const badgeBg = isBwPhotocopy ? '#4D4D4D' : '#EA580C';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.2),
                marginBottom: mm(2.6),
                padding: `${mm(2.4)} ${mm(3)}`,
                backgroundColor: '#FFFFFF',
                border: `${1.5 * effectiveScale}px solid #0F172A`,
                borderRadius: `${4 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.94),
                lineHeight: 1.4,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2" style={{ marginBottom: mm(1.6) }}>
                {badgeDisplay !== '' && (
                  <span
                    style={{
                      backgroundColor: badgeBg,
                      color: '#FFFFFF',
                      border: `${1.5 * effectiveScale}px solid #0F172A`,
                      borderRadius: `${4 * effectiveScale}px`,
                      padding: `${mm(0.2)} ${mm(1.6)}`,
                      fontFamily: pairing.headingCss,
                      fontSize: pt(7.8),
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    {badgeDisplay}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: '#0F172A', flex: 1 }}>
                  {renderText(qBodyStr, '#0F172A')}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1.1)} ${mm(2.2)}`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} className="flex items-start gap-1.5" style={{ color: '#0F172A' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: mm(4.4),
                        height: mm(4.4),
                        border: `${1.3 * effectiveScale}px solid #0F172A`,
                        backgroundColor: '#FFFFFF',
                        color: '#0F172A',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(7.4),
                        fontWeight: 800,
                        flexShrink: 0,
                        marginTop: mm(0.2),
                      }}
                    >
                      {opt.label}
                    </span>
                    <span>{renderText(opt.text, '#0F172A')}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-comic-green') {
          const ink = isBwPhotocopy ? '#111111' : '#14532D';
          const badgeBg = isBwPhotocopy ? '#262626' : '#16A34A';
          const optBg = isBwPhotocopy ? '#FFFFFF' : '#F0FDF4';
          const shCol = isBwPhotocopy ? '#999999' : '#BBF7D0';
          const badgeDisplay = qHasCustom
            ? qLabelStr
            : `Câu ${qLabelStr}`;
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: 0,
                marginBottom: inCompactGrid ? 0 : `${7 * effectiveScale}px`,
                padding: `${5.5 * effectiveScale}px ${7.5 * effectiveScale}px`,
                backgroundColor: '#FFFFFF',
                border: `${1.5 * effectiveScale}px solid ${ink}`,
                borderRadius: `${10 * effectiveScale}px`,
                boxShadow: `${2.5 * effectiveScale}px ${2.5 * effectiveScale}px 0px ${shCol}`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(Math.max(8.5, typo.boxPt - 0.3)),
                lineHeight: 1.3,
                fontVariantNumeric: bodyTabular,
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
                height: inCompactGrid ? '100%' : undefined,
                boxSizing: 'border-box',
              }}
            >
              <div className="flex items-start gap-1.5" style={{ marginBottom: `${4 * effectiveScale}px` }}>
                {badgeDisplay !== '' && (
                  <span
                    style={{
                      backgroundColor: badgeBg,
                      color: '#FFFFFF',
                      border: `${1.2 * effectiveScale}px solid ${ink}`,
                      borderRadius: '9999px',
                      padding: `${0.5 * effectiveScale}px ${6 * effectiveScale}px`,
                      fontFamily: pairing.headingCss,
                      fontSize: pt(Math.max(7.4, typo.metaPt)),
                      fontWeight: 800,
                      flexShrink: 0,
                      lineHeight: 1.25,
                    }}
                  >
                    {badgeDisplay}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: ink, flex: 1 }}>
                  {renderText(qBodyStr, ink)}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${3 * effectiveScale}px ${6 * effectiveScale}px`,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} className="flex items-start gap-1" style={{ color: ink }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: `${15 * effectiveScale}px`,
                        height: `${15 * effectiveScale}px`,
                        border: `${1.2 * effectiveScale}px solid ${ink}`,
                        borderRadius: '9999px',
                        backgroundColor: optBg,
                        color: ink,
                        fontFamily: pairing.headingCss,
                        fontSize: pt(Math.max(7.2, typo.metaPt - 0.3)),
                        fontWeight: 800,
                        flexShrink: 0,
                        marginTop: `${0.8 * effectiveScale}px`,
                      }}
                    >
                      {opt.label}
                    </span>
                    <span>{renderText(opt.text, ink)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'th-classroom') {
          const isFirstQuizOnPage =
            page.fragments.findIndex((f) => f.kind === 'mcq') === idx;
          const miniQuizKey = `thClassMiniQuiz:${key}`;
          const studentMetaKey = `thClassStudentMeta:${key}`;
          const miniQuizLabel = getFmt(miniQuizKey, 'MINI QUIZ · 15 PHÚT');
          const studentMetaLabel = getFmt(studentMetaKey, 'Tên: __________ · Điểm: ___');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(2.8),
                marginBottom: mm(3),
                padding: `${mm(2.6)} ${mm(3.2)}`,
                backgroundColor: '#FFFFFF',
                border: `${1.2 * effectiveScale}px solid #1E463A`,
                borderRadius: mm(1.8),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              {isFirstQuizOnPage && (miniQuizLabel !== '' || studentMetaLabel !== '' || canEdit) && (
                <div
                  className="flex items-center justify-between gap-2"
                  style={{
                    borderBottom: `${1 * effectiveScale}px dashed #CBD5E1`,
                    paddingBottom: mm(1.4),
                    marginBottom: mm(1.6),
                  }}
                >
                  {(miniQuizLabel !== '' || canEdit) && (
                    <span
                      className={`relative ${hoverEditClass}`}
                      title={canEdit ? 'Nhấp để sửa tiêu đề bài kiểm tra' : undefined}
                      onClick={(e) =>
                        startFormatLabelEdit(
                          e,
                          miniQuizKey,
                          'MINI QUIZ · 15 PHÚT',
                          'Nhãn bài kiểm tra (để trống để ẩn)'
                        )
                      }
                      style={{
                        backgroundColor: '#1E463A',
                        color: '#FDE047',
                        padding: `${mm(0.3)} ${mm(2.2)}`,
                        borderRadius: mm(1),
                        fontFamily: pairing.headingCss,
                        fontSize: pt(8),
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        opacity: miniQuizLabel === '' ? 0.45 : 1,
                      }}
                    >
                      {miniQuizLabel || '(ẩn nhãn)'}
                      {renderFmtPopover(miniQuizKey)}
                    </span>
                  )}
                  {(studentMetaLabel !== '' || canEdit) && (
                    <span
                      className={`relative ${hoverEditClass}`}
                      title={canEdit ? 'Nhấp để sửa khung Tên / Điểm' : undefined}
                      onClick={(e) =>
                        startFormatLabelEdit(
                          e,
                          studentMetaKey,
                          'Tên: __________ · Điểm: ___',
                          'Khung thông tin học viên (để trống để ẩn)'
                        )
                      }
                      style={{
                        border: '1px solid #94A3B8',
                        borderRadius: mm(1),
                        padding: `${mm(0.2)} ${mm(2)}`,
                        fontSize: pt(7.8),
                        color: '#475569',
                        opacity: studentMetaLabel === '' ? 0.45 : 1,
                      }}
                    >
                      {studentMetaLabel || '(ẩn khung tên)'}
                      {renderFmtPopover(studentMetaKey, 'right')}
                    </span>
                  )}
                </div>
              )}
              <div style={{ fontWeight: 700, color: '#1E293B', marginBottom: mm(1.2) }}>
                {renderText(frag.block.question, '#1E463A')}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.8)} ${mm(2.4)}`,
                  paddingLeft: mm(2),
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#1E293B' }}>
                    <strong style={{ color: '#1E463A' }}>{opt.label}.</strong>{' '}
                    {renderText(opt.text, '#1E293B')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'finland') {
          const selfCheckKey = 'finlandSelfCheck';
          const selfCheckLabel = getFmt(selfCheckKey, 'Mức hiểu bài: ○ ○ ○');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.4),
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid #C5E0E5`,
                borderRadius: mm(2.2),
                padding: `${mm(2.8)} ${mm(3.6)}`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div
                className="flex items-start justify-between gap-2"
                style={{ marginBottom: mm(1.5) }}
              >
                <div className="flex items-start gap-2 flex-1 min-w-0">
                  {qLabelStr !== '' && (
                    <span
                      style={{
                        padding: `${mm(0.2)} ${mm(1.8)}`,
                        borderRadius: mm(1),
                        backgroundColor: '#E6F2F4',
                        color: '#2A6F7B',
                        fontFamily: pairing.labelSansCss,
                        fontSize: pt(8.2),
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                      }}
                    >
                      {qLabelStr}
                    </span>
                  )}
                  <div style={{ fontWeight: 700, color: '#1E293B', flex: 1 }}>
                    {renderText(qBodyStr, '#1E293B')}
                  </div>
                </div>
                {(selfCheckLabel !== '' || canEdit) && (
                  <span
                    className={`relative shrink-0 ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa nhãn tự đánh giá (để trống để ẩn)' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        selfCheckKey,
                        'Mức hiểu bài: ○ ○ ○',
                        'Nhãn tự đánh giá Phần Lan (để trống để ẩn)'
                      )
                    }
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.4),
                      fontWeight: 600,
                      color: '#64748B',
                      opacity: selfCheckLabel === '' ? 0.45 : 1,
                    }}
                  >
                    {selfCheckLabel || '(ẩn mức hiểu)'}
                    {renderFmtPopover(selfCheckKey, 'right')}
                  </span>
                )}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1)} ${mm(3)}`,
                  paddingLeft: mm(1),
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#1E293B' }}>
                    <strong style={{ color: '#2A6F7B' }}>{opt.label}.</strong>{' '}
                    {renderText(opt.text, '#1E293B')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'denmark') {
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.2),
                paddingTop: mm(2.2),
                borderTop: `${0.5 * effectiveScale}pt solid #D6D1C4`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-baseline gap-2" style={{ marginBottom: mm(1.4) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8.5),
                      fontWeight: 700,
                      color: '#A4644B',
                      fontVariantNumeric: 'tabular-nums',
                      flexShrink: 0,
                    }}
                  >
                    {qLabelStr}.
                  </span>
                )}
                <div style={{ fontWeight: 600, color: '#222220', flex: 1 }}>
                  {renderText(qBodyStr, '#222220')}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.9)} ${mm(3)}`,
                  paddingLeft: qLabelStr !== '' ? mm(4) : 0,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#222220' }}>
                    <strong style={{ color: '#3E5641' }}>{opt.label}.</strong>{' '}
                    {renderText(opt.text, '#222220')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'belgium') {
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.4),
                backgroundColor: '#FFFFFF',
                border: `${1.25 * effectiveScale}pt solid #18181B`,
                borderRadius: mm(1.2),
                padding: `${mm(2.6)} ${mm(3.4)}`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2.5" style={{ marginBottom: mm(1.5) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      backgroundColor: '#E09F3E',
                      border: `${1 * effectiveScale}pt solid #18181B`,
                      borderRadius: mm(0.6),
                      padding: `${mm(0.15)} ${mm(1.6)}`,
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(8.2),
                      fontWeight: 800,
                      color: '#18181B',
                      fontVariantNumeric: 'tabular-nums',
                      flexShrink: 0,
                    }}
                  >
                    {qLabelStr}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: '#18181B', flex: 1 }}>
                  {renderText(qBodyStr, '#18181B')}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.9)} ${mm(2.6)}`,
                  paddingLeft: mm(1),
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#18181B' }}>
                    <strong style={{ color: '#2B5B84' }}>{opt.label}.</strong>{' '}
                    {renderText(opt.text, '#18181B')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'brazil') {
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3.2),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-baseline gap-2.5" style={{ marginBottom: mm(1.4) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(12),
                      fontWeight: 700,
                      color: '#0E5A46',
                      borderBottom: `${1.5 * effectiveScale}px solid #D97706`,
                      paddingBottom: mm(0.2),
                      fontVariantNumeric: 'tabular-nums',
                      flexShrink: 0,
                    }}
                  >
                    {String(qLabelStr).padStart(2, '0')}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: '#171717', flex: 1 }}>
                  {renderText(qBodyStr, '#171717')}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(1)} ${mm(3.2)}`,
                  paddingLeft: qLabelStr !== '' ? mm(6) : 0,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#171717' }}>
                    <strong style={{ color: '#D97706' }}>{opt.label}.</strong>{' '}
                    {renderText(opt.text, '#171717')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'uk' || tpl === 'france' || tpl === 'taiwan') {
          const numCol = tpl === 'uk' ? '#002147' : tpl === 'france' ? '#B91C1C' : '#9B5B44';
          const optCol = tpl === 'uk' ? '#8C2D19' : tpl === 'france' ? '#B91C1C' : '#2F4858';
          const bodyInk = tpl === 'uk' ? '#1A1D21' : tpl === 'france' ? '#1E1B18' : '#2C2F30';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.4),
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-baseline gap-2" style={{ marginBottom: mm(1.3) }}>
                {qLabelStr !== '' && (
                  <span
                    style={{
                      fontFamily: pairing.headingCss,
                      fontWeight: 700,
                      color: numCol,
                      fontVariantNumeric: 'tabular-nums',
                      flexShrink: 0,
                      ...(tpl === 'taiwan'
                        ? {
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minWidth: mm(5.2),
                            height: mm(5.2),
                            borderRadius: '9999px',
                            border: `${0.75 * effectiveScale}pt solid #9B5B44`,
                            fontSize: pt(8),
                          }
                        : {}),
                    }}
                  >
                    {tpl === 'taiwan' ? qLabelStr : `${qLabelStr}.`}
                  </span>
                )}
                <div style={{ fontWeight: 600, color: bodyInk, flex: 1 }}>
                  {renderText(qBodyStr, bodyInk)}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.9)} ${mm(3.2)}`,
                  paddingLeft: qLabelStr !== '' ? mm(5) : 0,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: bodyInk }}>
                    <strong style={{ color: optCol }}>({opt.label})</strong>{' '}
                    {renderText(opt.text, bodyInk)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'germany' || tpl === 'switzerland' || tpl === 'netherlands') {
          const isDe = tpl === 'germany';
          const isCh = tpl === 'switzerland';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.2),
                paddingTop: isCh ? mm(2) : 0,
                borderTop: isCh ? `${0.6 * effectiveScale}pt solid #D4D4D8` : undefined,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2.5" style={{ marginBottom: mm(1.3) }}>
                {qLabelStr !== '' && (
                  <span
                    style={
                      isDe
                        ? {
                            backgroundColor: '#111111',
                            color: '#FACC15',
                            padding: `${mm(0.25)} ${mm(1.8)}`,
                            fontFamily: pairing.headingCss,
                            fontSize: pt(8.2),
                            fontWeight: 800,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }
                        : isCh
                        ? {
                            color: '#E11D2E',
                            fontFamily: pairing.headingCss,
                            fontSize: pt(9.5),
                            fontWeight: 800,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }
                        : {
                            color: '#EA580C',
                            fontFamily: pairing.labelSansCss,
                            fontSize: pt(8.5),
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }
                    }
                  >
                    {isDe
                      ? String(qLabelStr).padStart(2, '0')
                      : isCh
                      ? `${String(qLabelStr).padStart(2, '0')}.`
                      : `[Q${String(qLabelStr).padStart(2, '0')}]`}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: '#111111', flex: 1 }}>
                  {renderText(qBodyStr, '#111111')}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.9)} ${mm(2.8)}`,
                  paddingLeft: qLabelStr !== '' ? mm(5.6) : 0,
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#111111' }}>
                    <strong style={{ color: isDe ? '#D92B2B' : isCh ? '#E11D2E' : '#EA580C' }}>
                      {opt.label}.
                    </strong>{' '}
                    {renderText(opt.text, '#111111')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'singapore') {
          const sgMarkKey = 'singaporeMarkBracket';
          const sgMarkLabel = getFmt(sgMarkKey, '[ 2 điểm ]');
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.4),
                backgroundColor: '#FFFFFF',
                border: `${1 * effectiveScale}px solid #99F6E4`,
                borderRadius: mm(1.6),
                padding: `${mm(2.6)} ${mm(3.4)}`,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start justify-between gap-2" style={{ marginBottom: mm(1.4) }}>
                <div className="flex items-start gap-2 flex-1 min-w-0">
                  {qLabelStr !== '' && (
                    <span
                      style={{
                        backgroundColor: '#0F766E',
                        color: '#FFFFFF',
                        borderRadius: mm(0.8),
                        padding: `${mm(0.2)} ${mm(1.6)}`,
                        fontFamily: pairing.labelSansCss,
                        fontSize: pt(8),
                        fontWeight: 800,
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                      }}
                    >
                      Q{qLabelStr}
                    </span>
                  )}
                  <div style={{ fontWeight: 700, color: '#0F172A', flex: 1 }}>
                    {renderText(qBodyStr, '#0F172A')}
                  </div>
                </div>
                {(sgMarkLabel !== '' || canEdit) && (
                  <span
                    className={`relative shrink-0 ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa khung điểm (để trống để ẩn)' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        sgMarkKey,
                        '[ 2 điểm ]',
                        'Khung điểm câu hỏi Singapore SAP (để trống để ẩn)'
                      )
                    }
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(7.6),
                      fontWeight: 700,
                      color: '#EA580C',
                      opacity: sgMarkLabel === '' ? 0.45 : 1,
                    }}
                  >
                    {sgMarkLabel || '(ẩn điểm)'}
                    {renderFmtPopover(sgMarkKey, 'right')}
                  </span>
                )}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.9)} ${mm(2.8)}`,
                  paddingLeft: mm(1),
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: '#0F172A' }}>
                    <span style={{ color: '#0F766E', fontWeight: 700 }}>☐ {opt.label}.</span>{' '}
                    {renderText(opt.text, '#0F172A')}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (tpl === 'sweden' || tpl === 'australia' || tpl === 'spain' || tpl === 'italy' || tpl === 'india') {
          const isIn = tpl === 'india';
          const isIt = tpl === 'italy';
          const isEs = tpl === 'spain';
          const isAu = tpl === 'australia';
          const badgeBg = isIn
            ? '#1E3A8A'
            : isEs
            ? '#1E4E8C'
            : isAu
            ? '#2A9D8F'
            : '#4A665A';
          const optAccent = isIn
            ? '#1E3A8A'
            : isIt
            ? '#B45338'
            : isEs
            ? '#C85A32'
            : isAu
            ? '#0B6E75'
            : '#4A665A';
          const txtInk = isIn ? '#111827' : isIt ? '#1C1917' : isEs ? '#1E242B' : isAu ? '#1B2A30' : '#2D312E';
          return (
            <div
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
              onClick={editMcqHandler}
              className={hoverEditClass}
              style={{
                marginTop: mm(3),
                marginBottom: mm(3.4),
                backgroundColor: tpl === 'sweden' ? '#F2EFE9' : isIn ? '#FFFFFF' : undefined,
                border:
                  tpl === 'sweden'
                    ? `${1 * effectiveScale}px solid #DDD6CA`
                    : isIn
                    ? `${1 * effectiveScale}px solid #C7D2FE`
                    : undefined,
                borderRadius: tpl === 'sweden' ? mm(2.4) : 0,
                padding: tpl === 'sweden' || isIn ? `${mm(2.6)} ${mm(3.4)}` : 0,
                textAlign: frag.block.align ?? 'left',
                fontFamily: pairing.bodyCss,
                fontSize: pt(typo.bodyPt * 0.96),
                lineHeight: config.lineHeight,
                fontVariantNumeric: bodyTabular,
              }}
            >
              <div className="flex items-start gap-2.5" style={{ marginBottom: mm(1.4) }}>
                {qLabelStr !== '' && (
                  <span
                    style={
                      isIt
                        ? {
                            fontFamily: pairing.headingCss,
                            fontSize: pt(12),
                            fontStyle: 'italic',
                            fontWeight: 700,
                            color: '#B45338',
                            lineHeight: 1.1,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }
                        : {
                            backgroundColor: badgeBg,
                            color: '#FFFFFF',
                            borderRadius: tpl === 'sweden' ? '9999px' : isAu ? mm(1.2) : mm(0.6),
                            padding: `${mm(0.2)} ${mm(1.8)}`,
                            fontFamily: pairing.labelSansCss,
                            fontSize: pt(8),
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }
                    }
                  >
                    {isIn
                      ? `Q.${String(qLabelStr).padStart(2, '0')}`
                      : String(qLabelStr).padStart(2, '0')}
                  </span>
                )}
                <div style={{ fontWeight: 700, color: txtInk, flex: 1 }}>
                  {renderText(qBodyStr, txtInk)}
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: `${mm(0.9)} ${mm(3)}`,
                  paddingLeft: qLabelStr !== '' && !isIn && tpl !== 'sweden' ? mm(5.6) : mm(1),
                }}
              >
                {frag.block.options.map((opt) => (
                  <div key={opt.label} style={{ color: txtInk }}>
                    <strong style={{ color: optAccent }}>
                      {isIn ? `(${opt.label})` : `${opt.label}.`}
                    </strong>{' '}
                    {renderText(opt.text, txtInk)}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        return (
          <div
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa câu hỏi và STT' : undefined}
            onClick={editMcqHandler}
            className={hoverEditClass}
            style={{
              marginTop: mm(2.6),
              marginBottom: mm(3),
              textAlign: frag.block.align ?? 'left',
              fontFamily: pairing.bodyCss,
              fontSize: pt(typo.bodyPt * 0.96),
              lineHeight: config.lineHeight,
              fontVariantNumeric: bodyTabular,
            }}
          >
            <div style={{ fontWeight: 700, color: textCol, marginBottom: mm(1.2) }}>
              {tpl === 'russia' && !qHasCustom && !/^Bài tập/i.test(frag.block.question)
                ? `Bài tập ${frag.block.chapterIndex}.${qLabelStr}. `
                : ''}
              {renderText(
                tpl === 'russia' && !qHasCustom && !/^Bài tập/i.test(frag.block.question)
                  ? qBodyStr
                  : frag.block.question,
                textCol
              )}
            </div>
            <div style={{ paddingLeft: mm(4) }}>
              {frag.block.options.map((opt) => (
                <div key={opt.label} style={{ marginBottom: mm(0.6), color: textCol }}>
                  <strong style={{ color: primaryCol }}>{opt.label}.</strong>{' '}
                  {renderText(opt.text, textCol)}
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'list': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const bulletStyle = config.listBulletStyle ?? 'dash';
        const displayItems = frag.items ?? frag.block.items;
        const offset = frag.startOffset ?? 0;
        const hasCustomMarkers = Boolean(
          frag.block.customMarkers && frag.block.customMarkers.length > 0
        );
        const effectiveStart = (frag.block.startNumber ?? 1) + offset;
        const Tag = frag.block.ordered && !hasCustomMarkers ? 'ol' : 'ul';
        const listStyleType = hasCustomMarkers
          ? 'none'
          : frag.block.ordered
          ? 'decimal'
          : bulletStyle === 'disc'
          ? 'disc'
          : 'none';
        const listPaddingLeft = hasCustomMarkers
          ? mm(1.5)
          : frag.block.ordered
          ? mm(5.5)
          : bulletStyle === 'disc'
          ? mm(5.5)
          : bulletStyle === 'dash'
          ? mm(2)
          : 0;
        const isAutoRecognizedMarker = (m: string) =>
          /^(?:[-•*▪◦▫‣⁃★➔✓▸]|\d+[a-zA-Z]?[.)]|[a-zA-Z]\)|(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.)$/.test(
            m
          );
        return (
          <Tag
            key={`${key}-${idx}`}
            {...(Tag === 'ol' && effectiveStart !== 1 ? { start: effectiveStart } : {})}
            title={canEdit ? 'Nhấp để chỉnh sửa hoặc đổi STT / ký hiệu đầu dòng' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                body: frag.block.items
                  .map((item, i) => {
                    const customM = frag.block.customMarkers?.[i];
                    if (customM !== undefined) {
                      if (!customM) return `[Mục: | ${item}]`;
                      return isAutoRecognizedMarker(customM)
                        ? `${customM} ${item}`
                        : `[Mục: ${customM} | ${item}]`;
                    }
                    return frag.block.ordered
                      ? `${(frag.block.startNumber ?? 1) + i}. ${item}`
                      : `- ${item}`;
                  })
                  .join('\n'),
                fieldLabels: {
                  body: 'Các mục (sửa STT như 1., 1a., a), I., ★, hoặc [Mục: ký hiệu | chữ], [Mục: | chữ] để ẩn)',
                },
                multiline: true,
                allowAlign: true,
                align: frag.block.align,
                extraActions: onUpdateBlockLines
                  ? [
                      {
                        label: 'Bỏ dấu / STT đầu dòng',
                        title: 'Chuyển các dòng này thành đoạn văn thường, không có dấu • / – / STT',
                        onClick: () => {
                          const plainLines = frag.block.items
                            .map((it) => it.replace(/^[-•*▪◦▫‣⁃★➔✓▸]\s+/, '').trim())
                            .filter(Boolean);
                          const asParagraphs: string[] = [];
                          plainLines.forEach((line, pIdx) => {
                            if (pIdx > 0) asParagraphs.push('');
                            asParagraphs.push(
                              pIdx === 0 && frag.block.align
                                ? `${alignmentToTag(frag.block.align)} ${line}`
                                : line
                            );
                          });
                          onUpdateBlockLines(
                            frag.block.lineStart,
                            frag.block.lineEnd,
                            asParagraphs
                          );
                        },
                      },
                    ]
                  : undefined,
                onSave: ({ body, align }) => {
                  const rawLines = body
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  if (rawLines.length === 0) {
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, ['']);
                    return;
                  }
                  const LIST_LINE_RE =
                    /^(\[Mục:\s*[^|\]]*\|[^\]]*\]|[-•*▪◦▫‣⁃★➔✓▸]\s+|\d+[a-zA-Z]?[.)]\s+|[a-zA-Z]\)\s+|(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.\s+)/i;
                  const anyList = rawLines.some((l) => LIST_LINE_RE.test(l));
                  if (!anyList) {
                    const asParagraphs: string[] = [];
                    rawLines.forEach((line, pIdx) => {
                      if (pIdx > 0) asParagraphs.push('');
                      asParagraphs.push(
                        pIdx === 0 && align ? `${alignmentToTag(align)} ${line}` : line
                      );
                    });
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, asParagraphs);
                    return;
                  }
                  const nextLines = rawLines.map((l, i) => {
                    if (i === 0) {
                      const nonOneRoman = l.match(/^(II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.\s+(.+)$/);
                      if (nonOneRoman) {
                        return `[Mục: ${nonOneRoman[1]}. | ${nonOneRoman[2]}]`;
                      }
                    }
                    return LIST_LINE_RE.test(l) ? l : `[Mục: | ${l}]`;
                  });
                  if (align && nextLines.length > 0) {
                    nextLines.unshift(alignmentToTag(align));
                  }
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, nextLines);
                },
              })
            }
            className={hoverEditClass}
            style={{
              fontFamily: pairing.bodyCss,
              fontSize: pt(typo.bodyPt),
              lineHeight: config.lineHeight,
              color: textCol,
              textAlign: frag.block.align ?? 'left',
              paddingLeft:
                frag.block.align === 'center' || frag.block.align === 'right'
                  ? 0
                  : tpl === 'th-kawaii'
                  ? mm(4)
                  : tpl === 'th-shortnote'
                  ? mm(1.5)
                  : listPaddingLeft,
              marginTop: mm(1.8),
              marginBottom: mm(2.8),
              listStyleType:
                tpl === 'th-shortnote' || tpl === 'th-kawaii' || tpl === 'th-cheatsheet'
                  ? 'none'
                  : listStyleType,
              fontVariantNumeric: bodyTabular,
              ...(tpl === 'th-kawaii'
                ? {
                    backgroundColor: '#FFFFFF',
                    border: `${2 * effectiveScale}px solid #FBCFE8`,
                    borderRadius: mm(4.5),
                    padding: `${mm(2.6)} ${mm(3.6)}`,
                  }
                : {}),
            }}
          >
            {tpl === 'th-cheatsheet' && !frag.block.ordered && displayItems.length >= 2 && displayItems.length <= 4 ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${displayItems.length}, minmax(0, 1fr))`,
                  gap: mm(2),
                }}
              >
                {displayItems.map((item, itIdx) => {
                  const accentCol = isBwPhotocopy ? '#111111' : itIdx % 2 === 0 ? '#0F172A' : '#EA580C';
                  const cardBg = isBwPhotocopy ? '#FFFFFF' : itIdx % 2 === 0 ? '#FFFFFF' : '#FFF7ED';
                  const customM = frag.block.customMarkers?.[offset + itIdx];
                  const ideaFmtKey = `thCheatListIdea:${key}:${offset + itIdx}`;
                  const ideaLabel =
                    customM !== undefined && customM !== '-'
                      ? customM
                      : getFmt(ideaFmtKey, `Ý ${offset + itIdx + 1}`);
                  return (
                    <li
                      key={itIdx}
                      style={{
                        backgroundColor: cardBg,
                        border: `${1.5 * effectiveScale}px solid #0F172A`,
                        borderRadius: `${4 * effectiveScale}px`,
                        padding: `${mm(1.8)} ${mm(2.2)}`,
                        fontSize: pt(typo.boxPt * 0.94),
                        lineHeight: 1.38,
                      }}
                    >
                      {(ideaLabel !== '' || canEdit) && (
                        <div
                          className={`relative ${hoverEditClass}`}
                          title={canEdit ? 'Nhấp để sửa nhãn thẻ ý' : undefined}
                          onClick={(e) => {
                            if (customM !== undefined && customM !== '-') return;
                            startFormatLabelEdit(
                              e,
                              ideaFmtKey,
                              `Ý ${offset + itIdx + 1}`,
                              'Nhãn thẻ (để trống để ẩn)'
                            );
                          }}
                          style={{
                            fontFamily: pairing.headingCss,
                            fontSize: pt(7.2),
                            fontWeight: 800,
                            color: accentCol,
                            marginBottom: mm(0.4),
                            opacity: ideaLabel === '' ? 0.45 : 1,
                          }}
                        >
                          {ideaLabel || '(ẩn nhãn)'}
                          {renderFmtPopover(ideaFmtKey)}
                        </div>
                      )}
                      {renderText(item, '#0F172A')}
                    </li>
                  );
                })}
              </div>
            ) : (
              displayItems.map((item, itIdx) => {
                const absIdx = offset + itIdx;
                const customM = frag.block.customMarkers?.[absIdx];
                if (hasCustomMarkers) {
                  const markerText = customM === '-' ? '–' : customM ?? '';
                  const isInlineMarker =
                    frag.block.align === 'center' || frag.block.align === 'right';
                  if (!markerText) {
                    return (
                      <li key={itIdx} style={{ marginBottom: mm(0.9) }}>
                        {renderText(item, textCol)}
                      </li>
                    );
                  }
                  return (
                    <li
                      key={itIdx}
                      style={{
                        marginBottom: mm(0.9),
                        ...(isInlineMarker
                          ? {}
                          : { display: 'flex', alignItems: 'flex-start', gap: mm(1.6) }),
                      }}
                    >
                      <span
                        style={{
                          color: frag.block.ordered ? primaryCol : secondaryCol,
                          fontWeight: 700,
                          flexShrink: 0,
                          userSelect: 'none',
                          ...(isInlineMarker ? { marginRight: mm(1.4) } : {}),
                        }}
                      >
                        {markerText}
                      </span>
                      {isInlineMarker ? (
                        renderText(item, textCol)
                      ) : (
                        <span style={{ flex: 1, minWidth: 0 }}>{renderText(item, textCol)}</span>
                      )}
                    </li>
                  );
                }

                const useShortnoteStar = tpl === 'th-shortnote' && !frag.block.ordered;
                const useKawaiiHeart = tpl === 'th-kawaii' && !frag.block.ordered;
                const useInlineDash =
                  !frag.block.ordered &&
                  !useShortnoteStar &&
                  !useKawaiiHeart &&
                  bulletStyle === 'dash' &&
                  (frag.block.align === 'center' || frag.block.align === 'right');
                return (
                  <li
                    key={itIdx}
                    style={{
                      marginBottom: mm(0.9),
                      ...(useShortnoteStar ||
                      useKawaiiHeart ||
                      (!frag.block.ordered && bulletStyle === 'dash' && !useInlineDash)
                        ? { display: 'flex', alignItems: 'flex-start', gap: mm(1.6) }
                        : {}),
                    }}
                  >
                    {useShortnoteStar ? (
                      <>
                        <span
                          style={{
                            color: isBwPhotocopy
                              ? '#111111'
                              : itIdx % 2 === 0
                              ? '#6D28D9'
                              : '#EC4899',
                            fontWeight: 700,
                            flexShrink: 0,
                            userSelect: 'none',
                          }}
                        >
                          {itIdx % 2 === 0 ? '★' : '➔'}
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>{renderText(item, textCol)}</span>
                      </>
                    ) : useKawaiiHeart ? (
                      <>
                        <span
                          style={{
                            color: itIdx % 2 === 0 ? '#EC4899' : '#8B5CF6',
                            fontWeight: 700,
                            flexShrink: 0,
                            userSelect: 'none',
                          }}
                        >
                          ✦
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>{renderText(item, '#BE185D')}</span>
                      </>
                    ) : !frag.block.ordered && bulletStyle === 'dash' ? (
                      useInlineDash ? (
                        <>
                          <span
                            style={{
                              color: secondaryCol,
                              fontWeight: 600,
                              marginRight: mm(1.4),
                              userSelect: 'none',
                            }}
                          >
                            –
                          </span>
                          {renderText(item, textCol)}
                        </>
                      ) : (
                        <>
                          <span
                            style={{
                              color: secondaryCol,
                              fontWeight: 600,
                              flexShrink: 0,
                              userSelect: 'none',
                            }}
                          >
                            –
                          </span>
                          <span style={{ flex: 1, minWidth: 0 }}>{renderText(item, textCol)}</span>
                        </>
                      )
                    ) : (
                      renderText(item, textCol)
                    )}
                  </li>
                );
              })
            )}
          </Tag>
        );
      }

      case 'parallel': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const isCanada = tpl === 'canada';
        const isComicGreen = tpl === 'th-comic-green';
        const leftColKey = `parallelLeftCol:${key}`;
        const rightColKey = `parallelRightCol:${key}`;
        const leftColLabel = getFmt(leftColKey, 'English (Original)');
        const rightColLabel = getFmt(rightColKey, 'Tiếng Việt (Đối chiếu)');
        const greenInk = isBwPhotocopy ? '#111111' : '#14532D';
        return (
          <section
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa khối Song ngữ đối chiếu' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                title: frag.block.title || '',
                body: frag.block.pairs
                  .map((p) => (p.right ? `${p.left} | ${p.right}` : p.left))
                  .join('\n'),
                fieldLabels: {
                  title: 'Tiêu đề khối song ngữ',
                  body: 'Các cặp câu (ngăn cách hai cột bằng |)',
                },
                multiline: true,
                allowAlign: true,
                align: frag.block.align,
                onSave: ({ title, body, align }) => {
                  const contentLines = body
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const header = title?.trim() ? `[Song ngữ: ${title.trim()}]` : '[Song ngữ]';
                  const alignLine = align ? [alignmentToTag(align)] : [];
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    ...alignLine,
                    header,
                    ...contentLines,
                  ]);
                },
              })
            }
            className={hoverEditClass}
            style={
              tpl === 'toeic-1012'
                ? {
                    backgroundColor: '#FFFFFF',
                    border: 'none',
                    borderTop: `${0.75 * effectiveScale}px solid #D4D4D4`,
                    borderBottom: `${0.75 * effectiveScale}px solid #D4D4D4`,
                    padding: `${8 * effectiveScale}px 0`,
                    marginTop: `${16 * effectiveScale}px`,
                    marginBottom: `${16 * effectiveScale}px`,
                    textAlign: frag.block.align ?? 'left',
                  }
                : isComicGreen
                ? {
                    backgroundColor: '#FFFFFF',
                    borderRadius: `${10 * effectiveScale}px`,
                    border: `${1.5 * effectiveScale}px solid ${isBwPhotocopy ? '#111111' : '#15803D'}`,
                    boxShadow: `${2.5 * effectiveScale}px ${2.5 * effectiveScale}px 0px ${isBwPhotocopy ? '#999999' : '#BBF7D0'}`,
                    padding: `${6 * effectiveScale}px ${8 * effectiveScale}px`,
                    marginTop: 0,
                    marginBottom: `${8 * effectiveScale}px`,
                    textAlign: frag.block.align ?? 'left',
                  }
                : {
                    backgroundColor: isCanada ? '#F4F0EA' : boxBgCol,
                    borderRadius: isCanada ? mm(2.2) : 0,
                    border: isCanada ? 'none' : `${0.75 * effectiveScale}pt solid ${borderCol}`,
                    padding: `${mm(3.4)} ${mm(4)}`,
                    marginTop: mm(3.2),
                    marginBottom: mm(3.6),
                    textAlign: frag.block.align ?? 'left',
                  }
            }
          >
            {frag.block.title && (
              <div
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(isComicGreen ? Math.max(8.6, typo.boxPt) : typo.boxPt + 0.3),
                  fontWeight: isComicGreen ? 800 : 700,
                  color: isComicGreen
                    ? isBwPhotocopy
                      ? '#111111'
                      : '#15803D'
                    : isCanada
                    ? '#1E4D3B'
                    : primaryCol,
                  marginBottom: isComicGreen ? `${4 * effectiveScale}px` : mm(2),
                }}
              >
                {frag.block.title}
              </div>
            )}
            {(leftColLabel !== '' || rightColLabel !== '' || canEdit) && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: isComicGreen ? `${8 * effectiveScale}px` : mm(3.5),
                  paddingBottom: isComicGreen ? `${3 * effectiveScale}px` : mm(1),
                  marginBottom: isComicGreen ? `${4 * effectiveScale}px` : mm(1.4),
                  borderBottom: isComicGreen
                    ? `${1.2 * effectiveScale}px dashed ${isBwPhotocopy ? '#444444' : '#4ADE80'}`
                    : `${1 * effectiveScale}pt solid ${isCanada ? '#1E4D3B' : primaryCol}`,
                  fontFamily: pairing.labelSansCss,
                  fontSize: pt(typo.metaPt),
                  fontWeight: 700,
                  color: isComicGreen
                    ? greenInk
                    : isCanada
                    ? '#1E4D3B'
                    : primaryCol,
                }}
              >
                <span
                  className={`relative ${hoverEditClass}`}
                  title={canEdit ? 'Nhấp để sửa tiêu đề cột trái' : undefined}
                  onClick={(e) =>
                    startFormatLabelEdit(e, leftColKey, 'English (Original)', 'Nhãn cột trái')
                  }
                  style={{ opacity: leftColLabel === '' ? 0.45 : 1 }}
                >
                  {leftColLabel || '(ẩn tiêu đề cột)'}
                  {renderFmtPopover(leftColKey)}
                </span>
                <span
                  className={`relative ${hoverEditClass}`}
                  title={canEdit ? 'Nhấp để sửa tiêu đề cột phải' : undefined}
                  onClick={(e) =>
                    startFormatLabelEdit(e, rightColKey, 'Tiếng Việt (Đối chiếu)', 'Nhãn cột phải')
                  }
                  style={{ opacity: rightColLabel === '' ? 0.45 : 1 }}
                >
                  {rightColLabel || '(ẩn tiêu đề cột)'}
                  {renderFmtPopover(rightColKey, 'right')}
                </span>
              </div>
            )}
            <div
              style={{
                fontFamily: pairing.bodyCss,
                fontSize: pt(isComicGreen ? Math.max(8.5, typo.boxPt - 0.2) : typo.boxPt),
                lineHeight: isComicGreen ? 1.3 : 1.45,
                color: isComicGreen ? greenInk : textCol,
              }}
            >
              {frag.block.pairs.map((pair, pIdx) => (
                <div
                  key={pIdx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: isComicGreen ? `${8 * effectiveScale}px` : mm(3.5),
                    paddingTop: pIdx > 0 ? (isComicGreen ? `${3 * effectiveScale}px` : mm(1.4)) : 0,
                    marginTop: pIdx > 0 ? (isComicGreen ? `${3 * effectiveScale}px` : mm(1.4)) : 0,
                    borderTop:
                      pIdx > 0
                        ? isComicGreen
                          ? `${1 * effectiveScale}px dashed ${isBwPhotocopy ? '#888888' : '#BBF7D0'}`
                          : `1px solid ${isCanada ? '#D6D0C4' : borderCol}`
                        : undefined,
                  }}
                >
                  <div
                    style={{
                      fontWeight: 600,
                      ...(isComicGreen
                        ? {
                            paddingRight: `${7 * effectiveScale}px`,
                            borderRight: `${1.5 * effectiveScale}px dashed ${isBwPhotocopy ? '#555555' : '#4ADE80'}`,
                          }
                        : {}),
                    }}
                  >
                    {renderText(pair.left, isComicGreen ? greenInk : textCol)}
                  </div>
                  <div style={{ color: isComicGreen ? greenInk : '#475569' }}>
                    {pair.right ? renderText(pair.right, isComicGreen ? greenInk : '#475569') : '—'}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'part6-header': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const isComic = tpl === 'th-comic';
        const isPlayful =
          tpl === 'th-shortnote' ||
          tpl === 'th-kawaii' ||
          tpl === 'th-classroom' ||
          tpl === 'thailand' ||
          tpl === 'korea';
        const isSwissSharp =
          tpl === 'swiss-grid' ||
          tpl === 'switzerland' ||
          tpl === 'germany' ||
          tpl === 'netherlands' ||
          tpl === 'china-b' ||
          tpl === 'th-cheatsheet';
        const isUsAcademic = tpl === 'us-academic' || tpl === 'usa' || tpl === 'singapore';

        const headerInk = isBwPhotocopy ? '#000000' : isComic ? '#0F172A' : primaryCol;
        const ruleCol = isBwPhotocopy ? '#111111' : isComic ? '#111111' : primaryCol;
        const badgeBg = isBwPhotocopy
          ? '#111111'
          : isComic
          ? '#FACC15'
          : isSwissSharp || isUsAcademic
          ? primaryCol
          : boxBgCol;
        const badgeInk = isBwPhotocopy
          ? '#FFFFFF'
          : isComic
          ? '#0F172A'
          : isSwissSharp || isUsAcademic
          ? '#FFFFFF'
          : primaryCol;
        const badgeBorder = isBwPhotocopy
          ? `1px solid #111111`
          : isComic
          ? `${1.4 * effectiveScale}px solid #111111`
          : `1px solid ${primaryCol}`;
        const dirMatch = frag.block.directions.match(/^(Directions\s*:)\s*([\s\S]*)$/i);

        if (tpl === 'toeic-1012') {
          return (
            <section
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa phần mở đầu Part 6' : undefined}
              onClick={(e) =>
                startEdit(e, {
                  key,
                  title: frag.block.testLabel || '',
                  body: frag.block.directions,
                  fieldLabels: {
                    title: 'Nhãn đề thi (vd: TEST 01 — để trống nếu chỉ hiện PART 6)',
                    body: 'Đoạn hướng dẫn (Directions)',
                  },
                  multiline: true,
                  onSave: ({ title, body }) => {
                    const tagLine = title?.trim() ? `[Part 6: ${title.trim()}]` : '[Part 6]';
                    const trimmedDir = body.trim();
                    const defaultDir =
                      'Directions: Read the texts that follow. A word, phrase, or sentence is missing in parts of each text. Four answer choices for each question are given below the text. Select the best answer to complete the text. Then mark the letter (A), (B), (C), or (D) on your answer sheet.';
                    const outLines =
                      trimmedDir && trimmedDir !== defaultDir
                        ? [tagLine, trimmedDir.startsWith('Directions:') ? trimmedDir : `Directions: ${trimmedDir}`]
                        : [tagLine];
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, outLines);
                  },
                })
              }
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: isFirstOnPage ? 0 : `${18 * effectiveScale}px`,
                marginBottom: `${16 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
                breakAfter: 'avoid',
                pageBreakAfter: 'avoid',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: mm(3),
                  marginBottom: `${6 * effectiveScale}px`,
                }}
              >
                <div
                  style={{
                    fontFamily: pairing.headingCss,
                    fontSize: pt(typo.h2Pt + 1.5),
                    fontWeight: 800,
                    color: '#111111',
                    lineHeight: 1.25,
                  }}
                >
                  PART 6
                </div>
                {frag.block.testLabel && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.5),
                      fontWeight: 700,
                      color: '#333333',
                    }}
                  >
                    {frag.block.testLabel}
                  </div>
                )}
              </div>
              <div
                style={{
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(Math.max(9.2, typo.bodyPt - 0.5)),
                  lineHeight: 1.65,
                  color: '#111111',
                }}
              >
                {dirMatch ? (
                  <>
                    <strong style={{ fontWeight: 700, color: '#111111' }}>{dirMatch[1]}</strong>{' '}
                    {renderText(dirMatch[2], '#111111', true)}
                  </>
                ) : (
                  renderText(frag.block.directions, '#111111', true)
                )}
              </div>
            </section>
          );
        }

        return (
          <section
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa phần mở đầu Part 6' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                title: frag.block.testLabel || '',
                body: frag.block.directions,
                fieldLabels: {
                  title: 'Nhãn đề thi (vd: TEST 01 — để trống nếu chỉ hiện PART 6)',
                  body: 'Đoạn hướng dẫn (Directions)',
                },
                multiline: true,
                onSave: ({ title, body }) => {
                  const tagLine = title?.trim() ? `[Part 6: ${title.trim()}]` : '[Part 6]';
                  const trimmedDir = body.trim();
                  const defaultDir =
                    'Directions: Read the texts that follow. A word, phrase, or sentence is missing in parts of each text. Four answer choices for each question are given below the text. Select the best answer to complete the text. Then mark the letter (A), (B), (C), or (D) on your answer sheet.';
                  const outLines =
                    trimmedDir && trimmedDir !== defaultDir
                      ? [tagLine, trimmedDir.startsWith('Directions:') ? trimmedDir : `Directions: ${trimmedDir}`]
                      : [tagLine];
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, outLines);
                },
              })
            }
            className={hoverEditClass}
            style={{
              marginTop: isFirstOnPage ? 0 : mm(3.5),
              marginBottom: mm(4.2),
              paddingBottom: mm(2.6),
              borderBottom: `${(isSwissSharp || isComic ? 1.5 : 1) * effectiveScale}pt solid ${ruleCol}`,
              textAlign: frag.block.align ?? 'left',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: mm(3),
                marginBottom: mm(1.8),
                borderLeft: isSwissSharp
                  ? `${3 * effectiveScale}px solid ${isBwPhotocopy ? '#000000' : accentCol}`
                  : undefined,
                paddingLeft: isSwissSharp ? mm(2.4) : 0,
              }}
            >
              <div
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.h2Pt + 2.2),
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: headerInk,
                  lineHeight: 1.15,
                }}
              >
                PART 6
              </div>
              {frag.block.testLabel && (
                <div
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(typo.metaPt + 0.3),
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: badgeInk,
                    backgroundColor: badgeBg,
                    border: badgeBorder,
                    borderRadius: isPlayful ? mm(1.8) : isComic ? mm(1.2) : isUsAcademic ? mm(0.8) : 0,
                    padding: `${mm(0.7)} ${mm(2.4)}`,
                    lineHeight: 1.2,
                  }}
                >
                  {frag.block.testLabel}
                </div>
              )}
            </div>
            <div
              style={{
                fontFamily: pairing.bodyCss,
                fontSize: pt(Math.max(8.8, config.fontSizePt * 0.91)),
                lineHeight: 1.46,
                color: isBwPhotocopy ? '#111111' : textCol,
              }}
            >
              {dirMatch ? (
                <>
                  <strong style={{ fontWeight: 700, color: isBwPhotocopy ? '#000000' : headerInk }}>
                    {dirMatch[1]}
                  </strong>{' '}
                  {renderText(dirMatch[2], isBwPhotocopy ? '#000000' : textCol, true)}
                </>
              ) : (
                renderText(frag.block.directions, isBwPhotocopy ? '#000000' : textCol, true)
              )}
            </div>
          </section>
        );
      }

      case 'part6-passage': {
        const key = frag.block.id;
        const isPart7 = frag.block.passageMode === 'part7';
        const defaultPassageLh =
          tpl === 'toeic-1012'
            ? isPart7
              ? (config.part7LineHeight ?? Math.max(1.65, config.lineHeight))
              : (config.part6LineHeight ?? 1.65)
            : isPart7
            ? (config.part7LineHeight ?? config.part6LineHeight ?? 2.45)
            : (config.part6LineHeight ?? 2.45);
        const effectivePassageLh = frag.block.lineHeight ?? defaultPassageLh;
        const hasCustomFrameLh = frag.block.lineHeight !== undefined;

        const stripLhToken = (metaStr: string) =>
          metaStr
            .split('|')
            .map((s) => s.trim())
            .filter(
              (part) =>
                part &&
                !/^(?:lh|line-?height|gi[aã]n\s*d[oò]ng|d[aã]n\s*d[oò]ng|gi[aã]n|dd)\s*[:=]\s*[0-9]+(?:[.,][0-9]+)?\s*x?$/i.test(
                  part
                ) &&
                !/^[1-3](?:[.,][0-9]{1,2})?x$/i.test(part)
            )
            .join(' | ');

        const buildHeaderMeta = (baseMeta: string, lhVal: number | undefined) => {
          const clean = stripLhToken(baseMeta);
          if (lhVal === undefined) return clean;
          const fmtLh = Number(lhVal.toFixed(2)).toString();
          return clean ? `${clean} | lh=${fmtLh}` : `lh=${fmtLh}`;
        };

        const baseMetaText = frag.block.questionRange
          ? `${frag.block.questionRange} | ${frag.block.textType}`
          : frag.block.textType;
        const tagPrefix = isPart7 ? 'Văn bản' : 'Đoạn Part 6';

        const applyPart6LineHeight = (nextVal: number | undefined) => {
          if (!onUpdateBlockLines) return;
          const clamped =
            nextVal === undefined
              ? undefined
              : Math.round(Math.min(3.2, Math.max(1.15, nextVal)) * 100) / 100;
          const metaSource =
            editing?.key === key && editing.title ? editing.title : baseMetaText;
          const nextMeta = buildHeaderMeta(metaSource, clamped);
          const alignLine = frag.block.align ? [alignmentToTag(frag.block.align)] : [];
          const bodyLines =
            editing?.key === key
              ? editing.body.replace(/\r\n/g, '\n').split('\n')
              : frag.block.rawBodyLines;
          onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, [
            ...alignLine,
            `[${tagPrefix}: ${nextMeta}]`,
            ...bodyLines,
          ]);
          if (editing?.key === key) {
            setEditing((prev) =>
              prev && prev.key === key ? { ...prev, title: nextMeta } : prev
            );
          }
        };

        if (editing?.key === key) {
          const p6FramePresets = [1.5, 1.8, 2.1, 2.45, 2.8];
          return (
            <div key={`${key}-${idx}`} style={{ width: '100%', boxSizing: 'border-box' }}>
              <div
                className="no-print mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                style={{ fontFamily: pairing.labelSansCss }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#1E3A5F] whitespace-nowrap">
                    Giãn dòng riêng khung này:
                  </span>
                  <input
                    type="range"
                    min={1.15}
                    max={3.2}
                    step={0.05}
                    value={effectivePassageLh}
                    onChange={(e) => applyPart6LineHeight(parseFloat(e.target.value))}
                    className="w-24 accent-[#1E3A5F] cursor-pointer"
                  />
                  <span className="font-mono tabular-nums font-bold text-[#1E3A5F] min-w-[36px]">
                    {effectivePassageLh.toFixed(2)}×
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {p6FramePresets.map((v) => {
                    const active = hasCustomFrameLh && Math.abs(effectivePassageLh - v) < 0.02;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => applyPart6LineHeight(v)}
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {v}×
                      </button>
                    );
                  })}
                  {hasCustomFrameLh && (
                    <button
                      type="button"
                      onClick={() => applyPart6LineHeight(undefined)}
                      className="px-1.5 py-0.5 rounded text-[10px] font-medium border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer"
                      title="Quay về mức giãn dòng Part 6 chung"
                    >
                      Theo chung
                    </button>
                  )}
                </div>
              </div>
              {renderInlineEditorBox(editing)}
            </div>
          );
        }

        const hoverLineHeightBar =
          canEdit && onUpdateBlockLines ? (
            <div
              className="no-print absolute right-1.5 top-0 z-20 flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-1.5 py-0.5 shadow-sm opacity-0 group-hover/p6:opacity-100 focus-within:opacity-100 transition-opacity"
              style={{ fontFamily: pairing.labelSansCss }}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-[9.5px] font-semibold text-slate-500 whitespace-nowrap">
                Dãn dòng:
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  applyPart6LineHeight(effectivePassageLh - 0.1);
                }}
                className="w-4 h-4 flex items-center justify-center rounded border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="Thu hẹp giãn dòng khung này (-0.10)"
              >
                −
              </button>
              <span className="font-mono tabular-nums text-[10px] font-bold text-[#1E3A5F] min-w-[30px] text-center">
                {effectivePassageLh.toFixed(2)}×
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  applyPart6LineHeight(effectivePassageLh + 0.1);
                }}
                className="w-4 h-4 flex items-center justify-center rounded border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="Tăng giãn dòng khung này (+0.10)"
              >
                +
              </button>
              <div className="h-3 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
              {[1.5, 1.8, 2.1, 2.45, 2.8].map((v) => {
                const active = hasCustomFrameLh && Math.abs(effectivePassageLh - v) < 0.02;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      applyPart6LineHeight(v);
                    }}
                    className={`px-1 py-0.5 text-[9.5px] font-mono tabular-nums font-semibold rounded transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1E3A5F] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title={`Đặt giãn dòng riêng khung này thành ${v}×`}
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
                    applyPart6LineHeight(undefined);
                  }}
                  className="ml-0.5 px-1 py-0.5 text-[9.5px] font-semibold rounded text-amber-700 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                  title="Đặt lại về giãn dòng Part 6 chung"
                >
                  ↺
                </button>
              )}
            </div>
          ) : null;

        const formattedRange = frag.block.questionRange.replace(/\s*[-–—]\s*/g, '–');
        const isComic = tpl === 'th-comic';
        const isPlayful =
          tpl === 'th-shortnote' ||
          tpl === 'th-kawaii' ||
          tpl === 'th-classroom' ||
          tpl === 'thailand' ||
          tpl === 'korea';
        const isSwissSharp =
          tpl === 'swiss-grid' ||
          tpl === 'switzerland' ||
          tpl === 'germany' ||
          tpl === 'netherlands' ||
          tpl === 'china-b' ||
          tpl === 'th-cheatsheet';
        const isUsAcademic = tpl === 'us-academic' || tpl === 'usa' || tpl === 'singapore';

        const frameBorderCol = isBwPhotocopy
          ? '#111111'
          : isComic
          ? '#111111'
          : isSwissSharp || isUsAcademic
          ? primaryCol
          : '#27272A';
        const frameRadius = isPlayful
          ? mm(2.2)
          : isComic
          ? mm(1.8)
          : isUsAcademic
          ? mm(1)
          : 0;
        const frameBg = isBwPhotocopy ? '#FFFFFF' : '#FFFFFF';
        const headerBarBg = isBwPhotocopy ? '#F3F4F6' : boxBgCol;
        const dividerCol = isBwPhotocopy ? '#333333' : borderCol;
        const leadInCol = isBwPhotocopy ? '#000000' : textCol;
        const bodyInk = isBwPhotocopy ? '#000000' : textCol;

        const editPassageHandler = (e: React.MouseEvent) =>
          startEdit(e, {
            key,
            title: buildHeaderMeta(baseMetaText, frag.block.lineHeight),
            body: frag.block.rawBodyLines.join('\n'),
            fieldLabels: {
              title: isPart7
                ? 'Phạm vi câu, Tiêu đề & giãn dòng riêng (vd: 176-180 | Email 1 | lh=1.85)'
                : 'Phạm vi câu, Loại văn bản & giãn dòng riêng (vd: 139-142 | e-mail | lh=1.85)',
              body: 'Nội dung văn bản (hỗ trợ To:/From:/Date:/Subject:, [Tiêu đề:...], [Web:...], [blank:131])',
            },
            multiline: true,
            allowAlign: true,
            align: frag.block.align,
            onSave: ({ title, body, align }) => {
              const meta =
                title?.trim() || buildHeaderMeta(baseMetaText, frag.block.lineHeight);
              const bodyLines = body.replace(/\r\n/g, '\n').split('\n');
              const alignLine = align ? [alignmentToTag(align)] : [];
              onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                ...alignLine,
                `[${tagPrefix}: ${meta}]`,
                ...bodyLines,
              ]);
            },
          });

        if (tpl === 'toeic-1012') {
          const prevFrag = idx > 0 ? page.fragments[idx - 1] : null;
          const isSecondOrLaterPart7 =
            isPart7 &&
            prevFrag?.kind === 'part6-passage' &&
            prevFrag.block.passageMode === 'part7' &&
            prevFrag.block.questionRange === frag.block.questionRange;
          return (
            <section
              key={`${key}-${idx}`}
              title={
                canEdit
                  ? isPart7
                    ? 'Nhấp để chỉnh sửa văn bản đọc hiểu Part 7'
                    : 'Nhấp để chỉnh sửa đoạn văn Part 6'
                  : undefined
              }
              onClick={editPassageHandler}
              className={`relative group/p6 ${hoverEditClass}`}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: isFirstOnPage
                  ? 0
                  : isSecondOrLaterPart7
                  ? `${20 * effectiveScale}px`
                  : `${16 * effectiveScale}px`,
                marginBottom: `${18 * effectiveScale}px`,
                textAlign: frag.block.align ?? 'left',
              }}
            >
              {hoverLineHeightBar}
              {/* Part 6 lead-in OR Part 7 bold black document type heading */}
              {!isPart7 ? (
                <div
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.bodyPt),
                    fontWeight: 700,
                    color: '#111111',
                    marginBottom: `${8 * effectiveScale}px`,
                    lineHeight: 1.5,
                    fontVariantNumeric: 'tabular-nums',
                    breakAfter: 'avoid',
                    pageBreakAfter: 'avoid',
                  }}
                >
                  Questions {formattedRange} refer to the following {frag.block.textType}.
                </div>
              ) : (
                <div
                  style={{
                    marginBottom: `${8 * effectiveScale}px`,
                    breakAfter: 'avoid',
                    pageBreakAfter: 'avoid',
                  }}
                >
                  {frag.block.questionRange && !isSecondOrLaterPart7 && (
                    <div
                      style={{
                        fontFamily: pairing.bodyCss,
                        fontSize: pt(Math.max(9.2, typo.bodyPt - 0.5)),
                        fontWeight: 600,
                        color: '#444444',
                        marginBottom: `${4 * effectiveScale}px`,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      Questions {formattedRange}
                    </div>
                  )}
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.bodyPt + 0.5),
                      fontWeight: 700,
                      color: '#111111',
                      lineHeight: 1.4,
                    }}
                  >
                    {frag.block.passageHeading || frag.block.textType}
                  </div>
                </div>
              )}

              {/* Clean pure-white passage container — zero tint, zero shadow */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  border: `${0.75 * effectiveScale}px solid #D4D4D4`,
                  padding: `${mm(3.6)} ${mm(4.5)}`,
                }}
              >
                {frag.block.webBreadcrumb && (
                  <div
                    style={{
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(Math.max(8.5, typo.bodyPt - 1.5)),
                      fontWeight: 600,
                      color: '#333333',
                      paddingBottom: `${6 * effectiveScale}px`,
                      marginBottom: `${8 * effectiveScale}px`,
                      borderBottom: `${0.75 * effectiveScale}px solid #E5E5E5`,
                    }}
                  >
                    {renderText(frag.block.webBreadcrumb, '#333333', true)}
                  </div>
                )}

                {frag.block.docTitle && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.bodyPt + 1),
                      fontWeight: 700,
                      textAlign: 'left',
                      color: '#111111',
                      marginBottom: `${8 * effectiveScale}px`,
                      lineHeight: 1.4,
                    }}
                  >
                    {renderText(frag.block.docTitle, '#111111', true)}
                  </div>
                )}

                {frag.block.emailHeaders.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'max-content minmax(0, 1fr)',
                      columnGap: mm(3.2),
                      rowGap: `${2.5 * effectiveScale}px`,
                      paddingBottom: `${8 * effectiveScale}px`,
                      marginBottom: `${10 * effectiveScale}px`,
                      borderBottom: `${0.75 * effectiveScale}px solid #E5E5E5`,
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(Math.max(9.2, typo.bodyPt - 0.5)),
                      lineHeight: 1.55,
                      color: '#111111',
                    }}
                  >
                    {frag.block.emailHeaders.map((hdr, hIdx) => (
                      <React.Fragment key={hIdx}>
                        <div style={{ fontWeight: 700, color: '#111111', whiteSpace: 'nowrap' }}>
                          {hdr.label}
                        </div>
                        <div style={{ minWidth: 0, wordBreak: 'break-word' }}>
                          {renderText(hdr.value, '#111111', true)}
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.bodyPt),
                    lineHeight: effectivePassageLh,
                    color: '#111111',
                  }}
                >
                  {frag.block.paragraphs.map((para, pIdx) => (
                    <p
                      key={pIdx}
                      style={{
                        marginTop: 0,
                        marginBottom:
                          pIdx < frag.block.paragraphs.length - 1 ? `${10 * effectiveScale}px` : 0,
                        textAlign: frag.block.align ?? 'left',
                      }}
                    >
                      {renderText(para, '#111111', true)}
                    </p>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        return (
          <section
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa khung đoạn văn Part 6' : undefined}
            onClick={editPassageHandler}
            className={`relative group/p6 ${hoverEditClass}`}
            style={{
              marginTop: isFirstOnPage ? 0 : mm(3),
              marginBottom: mm(3.6),
              textAlign: frag.block.align ?? 'left',
            }}
          >
            {hoverLineHeightBar}
            {/* Lead-in ETS sentence */}
            <div
              style={{
                fontFamily: pairing.bodyCss,
                fontSize: pt(Math.max(9.2, config.fontSizePt * 0.95)),
                fontWeight: 700,
                color: leadInCol,
                marginBottom: mm(2),
                lineHeight: 1.4,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              Questions {formattedRange} refer to the following {frag.block.textType}.
              {canEdit && hasCustomFrameLh && (
                <span
                  className="no-print ml-2 inline-block align-middle rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[#1E3A5F] group-hover/p6:opacity-0 transition-opacity"
                  style={{ fontFamily: pairing.labelSansCss, lineHeight: 1.1 }}
                >
                  Dãn dòng: {effectivePassageLh.toFixed(2)}×
                </span>
              )}
            </div>

            {/* Passage Frame */}
            <div
              style={{
                backgroundColor: frameBg,
                border: `${(isComic ? 1.5 : 0.95) * effectiveScale}pt solid ${frameBorderCol}`,
                borderTop:
                  isUsAcademic && !isBwPhotocopy
                    ? `${2.2 * effectiveScale}pt solid ${primaryCol}`
                    : `${(isComic ? 1.5 : 0.95) * effectiveScale}pt solid ${frameBorderCol}`,
                borderRadius: frameRadius,
                boxShadow:
                  isComic && !isBwPhotocopy
                    ? `${2 * effectiveScale}px ${2 * effectiveScale}px 0 #111111`
                    : undefined,
                overflow: 'hidden',
              }}
            >
              {/* Optional Web Breadcrumb Header */}
              {frag.block.webBreadcrumb && (
                <div
                  style={{
                    backgroundColor: headerBarBg,
                    borderBottom: `${0.75 * effectiveScale}pt solid ${dividerCol}`,
                    padding: `${mm(1.5)} ${mm(4)}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: mm(2),
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(Math.max(8, config.fontSizePt * 0.82)),
                    fontWeight: 600,
                    color: isBwPhotocopy ? '#111111' : primaryCol,
                    lineHeight: 1.3,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-flex',
                      gap: `${2.2 * effectiveScale}px`,
                      flexShrink: 0,
                    }}
                  >
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        style={{
                          width: `${4 * effectiveScale}px`,
                          height: `${4 * effectiveScale}px`,
                          borderRadius: '999px',
                          border: `${0.8 * effectiveScale}px solid ${
                            isBwPhotocopy ? '#111111' : primaryCol
                          }`,
                          display: 'inline-block',
                        }}
                      />
                    ))}
                  </span>
                  <span style={{ wordBreak: 'break-word' }}>
                    {renderText(frag.block.webBreadcrumb, isBwPhotocopy ? '#000000' : primaryCol, true)}
                  </span>
                </div>
              )}

              <div style={{ padding: `${mm(3.4)} ${mm(4.5)}` }}>
                {/* Optional Centered Document Title */}
                {frag.block.docTitle && (
                  <div
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(Math.max(10.5, config.fontSizePt * 1.08)),
                      fontWeight: 800,
                      textAlign: 'center',
                      color: isBwPhotocopy ? '#000000' : primaryCol,
                      marginBottom: mm(2.6),
                      lineHeight: 1.32,
                    }}
                  >
                    {renderText(frag.block.docTitle, isBwPhotocopy ? '#000000' : primaryCol, true)}
                  </div>
                )}

                {/* Optional E-mail / Memo 2-Column Aligned Header */}
                {frag.block.emailHeaders.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'max-content minmax(0, 1fr)',
                      columnGap: mm(3.4),
                      rowGap: mm(1.15),
                      paddingBottom: mm(2.8),
                      marginBottom: mm(3.2),
                      borderBottom: `${0.75 * effectiveScale}pt solid ${dividerCol}`,
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(Math.max(9, config.fontSizePt * 0.93)),
                      lineHeight: 1.55,
                      color: bodyInk,
                    }}
                  >
                    {frag.block.emailHeaders.map((hdr, hIdx) => (
                      <React.Fragment key={hIdx}>
                        <div
                          style={{
                            fontWeight: 700,
                            color: isBwPhotocopy ? '#000000' : primaryCol,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {hdr.label}
                        </div>
                        <div style={{ minWidth: 0, wordBreak: 'break-word' }}>
                          {renderText(hdr.value, bodyInk, true)}
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* Passage Body Paragraphs with wide teaching & note-taking line spacing */}
                <div
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(Math.max(9.2, config.fontSizePt * 0.96)),
                    lineHeight: effectivePassageLh,
                    paddingTop: mm(1.2),
                    paddingBottom: mm(1.2),
                    color: bodyInk,
                  }}
                >
                  {frag.block.paragraphs.map((para, pIdx) => (
                    <p
                      key={pIdx}
                      style={{
                        marginTop: 0,
                        marginBottom:
                          pIdx < frag.block.paragraphs.length - 1 ? mm(3.8) : mm(1.4),
                        textAlign: frag.block.align ?? 'left',
                      }}
                    >
                      {renderText(para, bodyInk, true)}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );
      }

      case 'part6-questions': {
        const key = frag.block.id;
        if (editing?.key === key) {
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const splitIdx = Math.ceil(frag.block.items.length / 2);
        const leftCol = frag.block.items.slice(0, splitIdx);
        const rightCol = frag.block.items.slice(splitIdx);
        const qNumCol = isBwPhotocopy ? '#000000' : primaryCol;
        const optLabelCol = isBwPhotocopy ? '#000000' : textCol;
        const optTextCol = isBwPhotocopy ? '#000000' : textCol;
        const qFontPt = Math.max(8.8, config.fontSizePt * 0.93);

        const renderPart6QuestionItem = (
          item: { number: string; options: { label: string; text: string }[] },
          qIdx: number
        ) => (
          <div
            key={`${item.number}-${qIdx}`}
            style={{
              display: 'grid',
              gridTemplateColumns: `${mm(8.5)} minmax(0, 1fr)`,
              alignItems: 'baseline',
              fontFamily: pairing.bodyCss,
              fontSize: pt(qFontPt),
              lineHeight: config.part6QuestionLineHeight ?? 1.5,
              color: optTextCol,
            }}
          >
            {/* Axis 1: Question number aligned strictly on line 1 with (A) */}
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

            {/* Axis 2 & 3: Option labels vertically aligned + hanging indent on wrapped text */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: mm(1.15),
                minWidth: 0,
              }}
            >
              {item.options.map((opt, oIdx) => (
                <div
                  key={`${opt.label}-${oIdx}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `${mm(6.8)} minmax(0, 1fr)`,
                    alignItems: 'baseline',
                  }}
                >
                  <div
                    style={{
                      fontWeight: 600,
                      color: optLabelCol,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    ({opt.label})
                  </div>
                  <div style={{ minWidth: 0, wordBreak: 'break-word' }}>
                    {renderText(opt.text, optTextCol, true)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

        const serializedQuestions = frag.block.items
          .map((item) =>
            item.options
              .map((opt, oIdx) =>
                oIdx === 0
                  ? `${item.number}. (${opt.label}) ${opt.text}`
                  : `(${opt.label}) ${opt.text}`
              )
              .join('\n')
          )
          .join('\n\n');

        if (tpl === 'toeic-1012') {
          return (
            <section
              key={`${key}-${idx}`}
              title={canEdit ? 'Nhấp để chỉnh sửa khối câu hỏi Part 6' : undefined}
              onClick={(e) =>
                startEdit(e, {
                  key,
                  body: serializedQuestions,
                  fieldLabels: {
                    body: 'Danh sách câu hỏi Part 6 (hỗ trợ 131. (A) ... hoặc 131. riêng dòng)',
                  },
                  multiline: true,
                  onSave: ({ body }) => {
                    const rawLinesOut = body.replace(/\r\n/g, '\n').split('\n');
                    onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                      '[Câu hỏi Part 6]',
                      ...rawLinesOut,
                    ]);
                  },
                })
              }
              className={hoverEditClass}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#111111',
                marginTop: `${6 * effectiveScale}px`,
                marginBottom: `${18 * effectiveScale}px`,
                display: 'flex',
                flexDirection: 'column',
                gap: `${15 * effectiveScale}px`,
                textAlign: 'left',
              }}
            >
              {frag.block.items.map((item, qIdx) => (
                <div
                  key={`${item.number}-${qIdx}`}
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.bodyPt),
                    lineHeight: config.part6QuestionLineHeight ?? Math.max(1.65, config.lineHeight),
                    color: '#111111',
                    breakInside: 'avoid',
                    pageBreakInside: 'avoid',
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: '#111111',
                      fontVariantNumeric: 'tabular-nums',
                      marginBottom: `${4 * effectiveScale}px`,
                    }}
                  >
                    {item.number}.
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: `${4 * effectiveScale}px`,
                      paddingLeft: `${14 * effectiveScale}px`,
                    }}
                  >
                    {item.options.map((opt, oIdx) => (
                      <div
                        key={`${opt.label}-${oIdx}`}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: `${mm(7.2)} minmax(0, 1fr)`,
                          alignItems: 'baseline',
                        }}
                      >
                        <span style={{ fontWeight: 600, color: '#111111', whiteSpace: 'nowrap' }}>
                          ({opt.label})
                        </span>
                        <span style={{ minWidth: 0, wordBreak: 'break-word' }}>
                          {renderText(opt.text, '#111111', true)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          );
        }

        return (
          <section
            key={`${key}-${idx}`}
            title={canEdit ? 'Nhấp để chỉnh sửa khối câu hỏi Part 6' : undefined}
            onClick={(e) =>
              startEdit(e, {
                key,
                body: serializedQuestions,
                fieldLabels: {
                  body: 'Danh sách câu hỏi Part 6 (hỗ trợ 139. (A) ... hoặc 139. riêng dòng)',
                },
                multiline: true,
                onSave: ({ body }) => {
                  const rawLinesOut = body.replace(/\r\n/g, '\n').split('\n');
                  onUpdateBlockLines?.(frag.block.lineStart, frag.block.lineEnd, [
                    '[Câu hỏi Part 6]',
                    ...rawLinesOut,
                  ]);
                },
              })
            }
            className={hoverEditClass}
            style={{
              marginTop: mm(1),
              marginBottom: mm(4.8),
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              columnGap: mm(7.5),
              alignItems: 'start',
              textAlign: 'left',
            }}
          >
            {/* Left independent vertical column (e.g. 139, 140) */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: mm(3.6),
                minWidth: 0,
              }}
            >
              {leftCol.map((item, qIdx) => renderPart6QuestionItem(item, qIdx))}
            </div>

            {/* Right independent vertical column (e.g. 141, 142) */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: mm(3.6),
                minWidth: 0,
              }}
            >
              {rightCol.map((item, qIdx) => renderPart6QuestionItem(item, qIdx + splitIdx))}
            </div>
          </section>
        );
      }

      case 'part7-header':
      case 'part7-cluster':
      case 'part7-passage':
      case 'part7-questions':
      case 'part7-end': {
        const key = frag.block.id;
        if (editing?.key === key) {
          if (frag.kind === 'part7-passage') {
            const p7Block = frag.block;
            const defaultP7Lh =
              config.part7LineHeight ?? Math.max(1.42, config.lineHeight * 0.95);
            const effP7Lh = p7Block.lineHeight ?? defaultP7Lh;
            const hasCustomP7Lh = p7Block.lineHeight !== undefined;

            const stripP7LhToken = (metaStr: string) =>
              metaStr
                .split('|')
                .map((s) => s.trim())
                .filter(
                  (part) =>
                    part &&
                    !/^(?:lh|line-?height|gi[aã]n\s*d[oò]ng|d[aã]n\s*d[oò]ng|gi[aã]n|dd)\s*[:=]\s*[0-9]+(?:[.,][0-9]+)?\s*x?$/i.test(
                      part
                    ) &&
                    !/^[1-3](?:[.,][0-9]{1,2})?x$/i.test(part)
                )
                .join(' | ');

            const applyP7EditorLineHeight = (nextVal: number | undefined) => {
              if (!onUpdateBlockLines) return;
              const clamped =
                nextVal === undefined
                  ? undefined
                  : Math.round(Math.min(2.8, Math.max(1.15, nextVal)) * 100) / 100;
              const baseMeta = stripP7LhToken(
                editing.title ||
                  [
                    p7Block.questionRange,
                    p7Block.textType,
                    p7Block.twoColumn ? '2cot' : undefined,
                  ]
                    .filter(Boolean)
                    .join(' | ')
              );
              const nextMeta =
                clamped === undefined
                  ? baseMeta
                  : baseMeta
                  ? `${baseMeta} | lh=${Number(clamped.toFixed(2))}`
                  : `lh=${Number(clamped.toFixed(2))}`;
              const alignLine = p7Block.align ? [alignmentToTag(p7Block.align)] : [];
              const tag = nextMeta ? `[Đoạn Part 7: ${nextMeta}]` : '[Đoạn Part 7]';
              const bodyLines = editing.body.replace(/\r\n/g, '\n').split('\n');
              onUpdateBlockLines(p7Block.lineStart, p7Block.lineEnd, [
                ...alignLine,
                tag,
                ...bodyLines,
              ]);
              setEditing((prev) =>
                prev && prev.key === key ? { ...prev, title: nextMeta } : prev
              );
            };

            return (
              <div key={`${key}-${idx}`} style={{ width: '100%', boxSizing: 'border-box' }}>
                <div
                  className="no-print mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                  style={{ fontFamily: pairing.labelSansCss }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#1E3A5F] whitespace-nowrap">
                      Giãn dòng riêng khung Part 7 này:
                    </span>
                    <input
                      type="range"
                      min={1.15}
                      max={2.8}
                      step={0.05}
                      value={effP7Lh}
                      onChange={(e) => applyP7EditorLineHeight(parseFloat(e.target.value))}
                      className="w-24 accent-[#1E3A5F] cursor-pointer"
                    />
                    <span className="font-mono tabular-nums font-bold text-[#1E3A5F] min-w-[36px]">
                      {effP7Lh.toFixed(2)}×
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {[1.25, 1.45, 1.65, 1.9, 2.2].map((v) => {
                      const active = hasCustomP7Lh && Math.abs(effP7Lh - v) < 0.02;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => applyP7EditorLineHeight(v)}
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {v}×
                        </button>
                      );
                    })}
                    {hasCustomP7Lh && (
                      <button
                        type="button"
                        onClick={() => applyP7EditorLineHeight(undefined)}
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer"
                        title="Quay về mức giãn dòng Part 7 chung"
                      >
                        Theo chung
                      </button>
                    )}
                  </div>
                </div>
                {renderInlineEditorBox(editing)}
              </div>
            );
          }
          return <div key={`${key}-${idx}`}>{renderInlineEditorBox(editing)}</div>;
        }
        const p7Ctx: Part7RenderContext = {
          tpl: (tpl ?? 'default') as InternationalTemplateId,
          config,
          bodyCss: pairing.bodyCss,
          headingCss: pairing.headingCss,
          monoCss,
          effectiveScale,
          mm,
          pt,
          isBwPhotocopy,
          primaryCol,
          accentCol,
          textCol,
          mutedCol: subTextCol,
          boxBgCol,
          canEdit,
          hoverEditClass,
          renderText,
          startEdit: (e, spec) => startEdit(e, spec),
          onUpdateBlockLines,
          isFirstOnPage,
        };
        if (frag.kind === 'part7-header') {
          return <Part7HeaderView key={`${key}-${idx}`} block={frag.block} ctx={p7Ctx} />;
        }
        if (frag.kind === 'part7-cluster') {
          return <Part7ClusterView key={`${key}-${idx}`} block={frag.block} ctx={p7Ctx} />;
        }
        if (frag.kind === 'part7-passage') {
          return <Part7PassageView key={`${key}-${idx}`} block={frag.block} ctx={p7Ctx} />;
        }
        if (frag.kind === 'part7-questions') {
          return <Part7QuestionsView key={`${key}-${idx}`} block={frag.block} ctx={p7Ctx} />;
        }
        return <Part7EndView key={`${key}-${idx}`} block={frag.block} ctx={p7Ctx} />;
      }

      case 'footnote-words': {
        // Rendered in the dedicated bottom-anchored ETS WORDS zone below the flex-1 body area
        return null;
      }

      case 'pagebreak-marker': {
        if (isPrintMode || !canEdit) return null;
        return (
          <div
            key={`${frag.block.id}-${idx}`}
            className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-dashed border-sky-300 text-[10px] text-sky-700 select-none"
            style={{ fontFamily: pairing.labelSansCss }}
          >
            <span className="font-medium">↳ Ngắt trang thủ công ([Ngắt trang])</span>
            {onUpdateBlockLines && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateBlockLines(frag.block.lineStart, frag.block.lineEnd, []);
                }}
                className="px-1.5 py-0.5 text-[10px] font-medium text-red-600 hover:bg-red-50 rounded cursor-pointer"
                title="Xóa lệnh ngắt trang này để nội dung nối tiếp tự nhiên"
              >
                × Bỏ ngắt trang
              </button>
            )}
          </div>
        );
      }
    }
  };

  const renderFootnoteWordsBlock = (
    block: FootnoteWordsBlock,
    keySuffix: string,
    isFirstWordsBlock: boolean,
    sourceBlocks?: FootnoteWordsBlock[]
  ) => {
    const sourceList = sourceBlocks && sourceBlocks.length > 0 ? sourceBlocks : [block];
    const isMergedMulti = sourceList.length > 1;
    const safeSubIdx = Math.min(activeMergedFwIdx, sourceList.length - 1);
    const activeEditSource = sourceList[safeSubIdx] ?? block;

    const key = block.id;
    const activeLayout: FootnoteWordsLayout = block.layout ?? 'inline';
    const showDividerSetting = config.footnoteWordsDivider !== false;

    // Always keep fresh layout & active source line bounds in ref so inline editor's onSave never uses a stale closure
    footnoteWordsLatestRef.current[key] = {
      layout: activeLayout,
      lineStart: activeEditSource.lineStart,
      lineEnd: activeEditSource.lineEnd,
    };

    const buildHeaderLine = (rawLabel: string, layout: FootnoteWordsLayout): string => {
      const strippedLabel = rawLabel
        .replace(/\|\s*(?:2\s*c(?:ộ|o)t|3\s*c(?:ộ|o)t|1\s*c(?:ộ|o)t|2\s*col(?:s|umns?)?|3\s*col(?:s|umns?)?|ngang|inline)\s*$/i, '')
        .trim();
      const isDefaultLabel = !strippedLabel || strippedLabel.toUpperCase() === 'WORDS';
      const suffix = layout === '2col' ? ' | 2cot' : layout === '3col' ? ' | 3cot' : '';
      if (isDefaultLabel) {
        return suffix ? `[Từ vựng cuối trang${suffix}]` : '[Từ vựng cuối trang]';
      }
      return `[Từ vựng cuối trang: ${strippedLabel}${suffix}]`;
    };

    const applyLayoutSwitch = (nextLayout: FootnoteWordsLayout) => {
      if (!onUpdateBlockLines) return;
      const latest = footnoteWordsLatestRef.current[key];
      const lStart = latest?.lineStart ?? activeEditSource.lineStart;
      const lEnd = latest?.lineEnd ?? activeEditSource.lineEnd;
      footnoteWordsLatestRef.current[key] = {
        layout: nextLayout,
        lineStart: lStart,
        lineEnd: lEnd,
      };

      if (isMergedMulti) {
        // Update ONLY the header line of each merged source block in reverse line order
        // so questions sitting between source blocks are never touched.
        const sortedDesc = [...sourceList].sort((a, b) => b.lineStart - a.lineStart);
        for (const src of sortedDesc) {
          const lbl =
            editing?.key === key && src.id === activeEditSource.id
              ? (editing.title ?? src.label)
              : src.label;
          onUpdateBlockLines(src.lineStart, src.lineStart, [
            buildHeaderLine(lbl, nextLayout),
          ]);
        }
        return;
      }

      const currentLabel = editing?.key === key ? (editing.title ?? block.label) : block.label;
      const currentBody = editing?.key === key ? editing.body : block.rawLines.join('\n');
      const bodyLines = currentBody
        .split('\n')
        .map((l) => l.trimEnd())
        .filter((l) => l.trim().length > 0);
      onUpdateBlockLines(lStart, lEnd, [
        buildHeaderLine(currentLabel, nextLayout),
        ...bodyLines,
      ]);
    };

    const switchMergedEditorSource = (nextIdx: number) => {
      const targetSrc = sourceList[nextIdx];
      if (!targetSrc || !editing || editing.key !== key) return;
      setActiveMergedFwIdx(nextIdx);
      footnoteWordsLatestRef.current[key] = {
        layout: activeLayout,
        lineStart: targetSrc.lineStart,
        lineEnd: targetSrc.lineEnd,
      };
      setEditing({
        ...editing,
        title: targetSrc.label || 'WORDS',
        body: targetSrc.rawLines.join('\n'),
      });
    };

    if (editing?.key === key) {
      return (
        <div
          key={`fw-edit-${key}-${keySuffix}`}
          style={{ width: '100%', boxSizing: 'border-box' }}
        >
          {/* Quick layout, merged sub-block selector & divider switcher bar */}
          <div
            className="no-print mb-1.5 flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
            style={{ fontFamily: pairing.labelSansCss }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-semibold text-slate-600 mr-1">Bố cục:</span>
              {(
                [
                  { id: 'inline', label: 'Dàn ngang' },
                  { id: '2col', label: '2 cột' },
                  { id: '3col', label: '3 cột' },
                ] as { id: FootnoteWordsLayout; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyLayoutSwitch(opt.id)}
                  className={`px-2 py-0.5 rounded font-medium border transition-colors cursor-pointer ${
                    activeLayout === opt.id
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              {isMergedMulti && (
                <div className="flex items-center gap-1 ml-2 pl-2 border-l border-slate-200">
                  <span className="font-semibold text-slate-600">
                    Đang gộp {sourceList.length} khung:
                  </span>
                  {sourceList.map((src, sIdx) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => switchMergedEditorSource(sIdx)}
                      className={`px-1.5 py-0.5 rounded font-medium border transition-colors cursor-pointer ${
                        safeSubIdx === sIdx
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Khối {sIdx + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {onUpdateConfig && (
              <div className="flex items-center gap-2 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ footnoteWordsDivider: !showDividerSetting })}
                  className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                    showDividerSetting
                      ? 'bg-blue-50 text-[#1E3A5F] border-blue-200 font-medium'
                      : 'bg-white text-slate-500 border-slate-200'
                  }`}
                >
                  Đường kẻ: {showDividerSetting ? 'Bật' : 'Tắt'}
                </button>
              </div>
            )}
          </div>
          {renderInlineEditorBox(editing)}
        </div>
      );
    }

    const hexToSoftRgba = (hex: string, alpha = 0.08): string => {
      const clean = hex.replace('#', '').trim();
      if (clean.length === 3) {
        const r = parseInt(clean[0] + clean[0], 16);
        const g = parseInt(clean[1] + clean[1], 16);
        const b = parseInt(clean[2] + clean[2], 16);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
          return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
      } else if (clean.length === 6) {
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
          return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
      }
      return `rgba(30, 58, 95, ${alpha})`;
    };

    const splitTermSynonyms = (term: string): string[] => {
      const parts: string[] = [];
      let cur = '';
      let depth = 0;
      for (let c = 0; c < term.length; c++) {
        const ch = term[c];
        if (ch === '[') depth++;
        else if (ch === ']' && depth > 0) depth--;
        if (depth === 0 && ch === '=') {
          parts.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      parts.push(cur.trim());
      return parts.filter((p) => p.length > 0);
    };

    const splitFirstWordOutsideTags = (segment: string): { first: string; rest: string } => {
      let depth = 0;
      for (let c = 0; c < segment.length; c++) {
        const ch = segment[c];
        if (ch === '[') depth++;
        else if (ch === ']' && depth > 0) depth--;
        if (depth === 0 && /\s/.test(ch)) {
          return {
            first: segment.slice(0, c),
            rest: segment.slice(c),
          };
        }
      }
      return { first: segment, rest: '' };
    };

    const isBwStyle = isBwPhotocopy || tpl === 'toeic-1012';
    const pillBorderCol = isBwStyle ? '#1E293B' : primaryCol;
    const pillTextCol = isBwStyle ? '#111827' : primaryCol;
    const qNumBg = isBwStyle ? '#E2E8F0' : hexToSoftRgba(primaryCol, 0.08);
    const qNumCol = isBwStyle ? '#000000' : primaryCol;
    const termCol = isBwStyle ? '#111827' : '#0F172A';
    const eqCol = isBwStyle ? '#475569' : '#64748B';
    const metaCol = isBwStyle ? '#374151' : '#64748B';
    const meaningCol = '#334155';
    const dividerCol = isBwStyle ? '#64748B' : '#CBD5E1';
    const showDivider = showDividerSetting && isFirstWordsBlock;

    const openWordsEditor = (e: React.MouseEvent) => {
      if (!canEdit || !onUpdateBlockLines) return;
      const firstSrc = sourceList[0] ?? block;
      setActiveMergedFwIdx(0);
      footnoteWordsLatestRef.current[key] = {
        layout: activeLayout,
        lineStart: firstSrc.lineStart,
        lineEnd: firstSrc.lineEnd,
      };
      startEdit(e, {
        key,
        title: firstSrc.label || 'WORDS',
        body: firstSrc.rawLines.join('\n'),
        fieldLabels: {
          title: 'Nhãn bo tròn (mặc định: WORDS)',
          body: 'Nội dung từ vựng (VD: 10 | stack = pile (v): xếp chồng | occupy (v): chiếm chỗ)',
        },
        multiline: true,
        allowColorTag: true,
        extraActions: [
          {
            label: 'Xóa khối',
            danger: true,
            title: 'Xóa khối từ vựng cuối trang này',
            onClick: () => {
              const latest = footnoteWordsLatestRef.current[key];
              onUpdateBlockLines(
                latest?.lineStart ?? firstSrc.lineStart,
                latest?.lineEnd ?? firstSrc.lineEnd,
                []
              );
            },
          },
        ],
        onSave: ({ title, body }) => {
          const latest = footnoteWordsLatestRef.current[key];
          const rawTitle = title ?? '';
          const titleDirMatch = rawTitle.match(
            /\|\s*(2\s*c(?:ộ|o)t|3\s*c(?:ộ|o)t|1\s*c(?:ộ|o)t|2\s*col(?:s|umns?)?|3\s*col(?:s|umns?)?|ngang|inline)\s*$/i
          );
          let targetLayout: FootnoteWordsLayout = latest?.layout ?? activeLayout;
          if (titleDirMatch) {
            const tok = titleDirMatch[1].toLowerCase();
            if (/^2/.test(tok)) targetLayout = '2col';
            else if (/^3/.test(tok)) targetLayout = '3col';
            else targetLayout = 'inline';
          }
          const bodyLines = body
            .split('\n')
            .map((l) => l.trimEnd())
            .filter((l) => l.trim().length > 0);
          onUpdateBlockLines(
            latest?.lineStart ?? firstSrc.lineStart,
            latest?.lineEnd ?? firstSrc.lineEnd,
            [buildHeaderLine(rawTitle, targetLayout), ...bodyLines]
          );
        },
      });
    };

    const renderQuestionBadge = (qNum: string, inGridCol = false) => (
      <span
        style={{
          display: 'inline-block',
          backgroundColor: qNumBg,
          color: qNumCol,
          borderRadius: `${2.5 * effectiveScale}px`,
          padding: `0 ${3.5 * effectiveScale}px`,
          marginRight: inGridCol ? 0 : `${3.5 * effectiveScale}px`,
          fontWeight: 700,
          fontSize: pt(7.0),
          lineHeight: 1.3,
          fontVariantNumeric: 'tabular-nums',
          verticalAlign: 'baseline',
          textAlign: 'center',
          whiteSpace: 'nowrap',
        }}
      >
        {qNum}
      </span>
    );

    // Renders [qBadge (optional) + English term/synonyms + POS + IPA + Vietnamese meaning]
    // Guarantees English phrases & POS (e.g. `13 plug in (phr)` or `enclose (v)`) NEVER break mid-phrase,
    // while long `=` synonym chains can break cleanly around `=` and Vietnamese meanings wrap naturally.
    const renderEntryDetails = (
      entry: FootnoteWordsBlock['groups'][number]['entries'][number],
      qNum: string | undefined,
      keyPrefix: string
    ) => {
      const synParts = splitTermSynonyms(entry.term);
      const posNode = entry.pos ? (
        <span
          style={{
            fontWeight: 400,
            fontStyle: 'italic',
            fontSize: '0.92em',
            color: metaCol,
            marginLeft: `${2.5 * effectiveScale}px`,
          }}
        >
          {entry.pos}
        </span>
      ) : null;
      const ipaNode = entry.ipa ? (
        <span
          style={{
            fontWeight: 400,
            fontSize: '0.92em',
            color: metaCol,
            marginLeft: `${2.5 * effectiveScale}px`,
          }}
        >
          {entry.ipa}
        </span>
      ) : null;

      let termBlock: React.ReactNode;
      if (synParts.length === 0) {
        termBlock = (
          <>
            {qNum ? renderQuestionBadge(qNum) : null}
            {posNode}
            {ipaNode}
          </>
        );
      } else if (synParts.length === 1) {
        const single = synParts[0];
        if (single.length <= 42) {
          termBlock = (
            <span style={{ whiteSpace: 'nowrap' }}>
              {qNum ? renderQuestionBadge(qNum) : null}
              <span style={{ fontWeight: 700, color: termCol }}>
                {renderText(single)}
              </span>
              {posNode}
              {ipaNode}
            </span>
          );
        } else {
          const { first, rest } = splitFirstWordOutsideTags(single);
          termBlock = (
            <>
              <span style={{ whiteSpace: 'nowrap' }}>
                {qNum ? renderQuestionBadge(qNum) : null}
                <span style={{ fontWeight: 700, color: termCol }}>
                  {renderText(first)}
                </span>
              </span>
              {rest && (
                <span style={{ fontWeight: 700, color: termCol }}>
                  {renderText(rest)}
                </span>
              )}
              {posNode}
              {ipaNode}
            </>
          );
        }
      } else {
        // Multi-synonym chain (e.g. `10 stack = pile (v)` or `surround = encircle = enclose (v)`):
        // Keep `[qBadge + firstSyn]` nowrap, each synonym phrase nowrap, and `[lastSyn + POS + IPA]` nowrap,
        // allowing natural line wraps around `=`.
        termBlock = (
          <>
            {synParts.map((syn, sIdx) => {
              const isFirstSyn = sIdx === 0;
              const isLastSyn = sIdx === synParts.length - 1;
              const wrapSynNoWrap = syn.length <= 34;
              return (
                <React.Fragment key={`${keyPrefix}-s-${sIdx}`}>
                  {!isFirstSyn && (
                    <>
                      {' '}
                      <span
                        style={{
                          fontWeight: 400,
                          color: eqCol,
                        }}
                      >
                        =
                      </span>{' '}
                    </>
                  )}
                  <span style={wrapSynNoWrap ? { whiteSpace: 'nowrap' } : undefined}>
                    {isFirstSyn && qNum ? renderQuestionBadge(qNum) : null}
                    <span style={{ fontWeight: 700, color: termCol }}>
                      {renderText(syn)}
                    </span>
                    {isLastSyn ? posNode : null}
                    {isLastSyn ? ipaNode : null}
                  </span>
                </React.Fragment>
              );
            })}
          </>
        );
      }

      return (
        <>
          {termBlock}
          {entry.meaning && (
            <>
              {' '}
              <span
                style={{
                  fontWeight: 400,
                  color: meaningCol,
                  marginLeft: `${1.5 * effectiveScale}px`,
                }}
              >
                {renderText(entry.meaning)}
              </span>
            </>
          )}
        </>
      );
    };

    const pillBadgeNode = (
      <span
        style={{
          flexShrink: 0,
          alignSelf: 'flex-start',
          marginTop: activeLayout === 'inline' ? `${1 * effectiveScale}px` : 0,
          borderRadius: '999px',
          backgroundColor: 'transparent',
          border: `${0.9 * effectiveScale}px solid ${pillBorderCol}`,
          color: pillTextCol,
          fontFamily: pairing.labelSansCss,
          fontSize: pt(6.8),
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          padding: `${1.5 * effectiveScale}px ${8 * effectiveScale}px`,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
        }}
      >
        {block.label || 'WORDS'}
      </span>
    );

    const hoverQuickSwitchBar = canEdit && onUpdateBlockLines ? (
      <div
        className="no-print absolute right-1 top-1 z-20 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white/95 px-1 py-0.5 shadow-sm opacity-0 group-hover/fw:opacity-100 transition-opacity"
        style={{ fontFamily: pairing.labelSansCss }}
        onClick={(e) => e.stopPropagation()}
      >
        {(
          [
            { id: 'inline', label: 'Ngang' },
            { id: '2col', label: '2 cột' },
            { id: '3col', label: '3 cột' },
          ] as { id: FootnoteWordsLayout; label: string }[]
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              applyLayoutSwitch(opt.id);
            }}
            className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded transition-colors cursor-pointer ${
              activeLayout === opt.id
                ? 'bg-[#1E3A5F] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            title={`Chuyển sang chế độ ${opt.label}`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    ) : null;

    // 2-Column or 3-Column Grid Layout with hanging indent per question (1, 2, 3...)
    if (activeLayout === '2col' || activeLayout === '3col') {
      const colCount = activeLayout === '3col' ? 3 : 2;
      const usePerQuestionCells =
        block.groups.some((g) => Boolean(g.questionNumber)) &&
        block.groups.length >= colCount;
      const maxQNumLen = block.groups.reduce(
        (mx, g) => Math.max(mx, (g.questionNumber ?? '').length),
        1
      );
      const qTrackWidthPx = (maxQNumLen >= 3 ? 23 : maxQNumLen === 2 ? 19 : 16) * effectiveScale;

      return (
        <section
          key={`fw-${key}-${keySuffix}`}
          className={`relative group/fw ${hoverEditClass}`}
          title={canEdit ? 'Nhấp để sửa nhãn/từ vựng hoặc chọn nhanh Ngang / 2 cột / 3 cột' : undefined}
          onClick={openWordsEditor}
          style={{
            boxSizing: 'border-box',
            width: '100%',
            maxWidth: '100%',
            marginTop: isFirstWordsBlock ? 0 : `${6 * effectiveScale}px`,
            marginLeft: 0,
            marginRight: 0,
            borderTop: showDivider ? `${0.75 * effectiveScale}px solid ${dividerCol}` : undefined,
            paddingTop: showDivider ? `${7 * effectiveScale}px` : 0,
            paddingLeft: `${1 * effectiveScale}px`,
            paddingRight: `${4 * effectiveScale}px`,
            paddingBottom: `${2 * effectiveScale}px`,
            breakInside: 'avoid',
            pageBreakInside: 'avoid',
          }}
        >
          {hoverQuickSwitchBar}
          <div style={{ marginBottom: `${5 * effectiveScale}px`, display: 'flex', alignItems: 'center' }}>
            {pillBadgeNode}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
              columnGap: `${(colCount === 3 ? 11 : 16) * effectiveScale}px`,
              rowGap: `${3.5 * effectiveScale}px`,
              alignItems: 'start',
              fontFamily: pairing.bodyCss,
              fontSize: pt(colCount === 3 ? 7.2 : 7.5),
              lineHeight: 1.46,
              textAlign: 'left',
              wordSpacing: 'normal',
              color: meaningCol,
            }}
          >
            {usePerQuestionCells
              ? block.groups.map((group, gIdx) => (
                  <div
                    key={`fw-qcell-${gIdx}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `${qTrackWidthPx}px minmax(0, 1fr)`,
                      columnGap: `${3.5 * effectiveScale}px`,
                      alignItems: 'baseline',
                      minWidth: 0,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                      {group.questionNumber ? renderQuestionBadge(group.questionNumber, true) : null}
                    </div>
                    <div style={{ minWidth: 0, overflowWrap: 'break-word' }}>
                      {group.entries.map((entry, eIdx) => {
                        const isLastInQ = eIdx === group.entries.length - 1;
                        return (
                          <React.Fragment key={`fw-qc-${gIdx}-${eIdx}`}>
                            <span
                              style={{
                                marginRight: isLastInQ ? 0 : `${10 * effectiveScale}px`,
                              }}
                            >
                              {renderEntryDetails(entry, undefined, `fw-qc-${gIdx}-${eIdx}`)}
                            </span>
                            {!isLastInQ && ' '}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                ))
              : block.groups.flatMap((group, gIdx) =>
                  group.entries.map((entry, eIdx) => (
                    <div
                      key={`fw-ucell-${gIdx}-${eIdx}`}
                      style={{ minWidth: 0, overflowWrap: 'break-word' }}
                    >
                      {renderEntryDetails(
                        entry,
                        eIdx === 0 ? group.questionNumber : undefined,
                        `fw-uc-${gIdx}-${eIdx}`
                      )}
                    </div>
                  ))
                )}
          </div>
        </section>
      );
    }

    // Default: Natural Left-Aligned Horizontal Inline Flow (pure ETS spacing, zero | or · clutter)
    const totalGroups = block.groups.length;

    return (
      <section
        key={`fw-${key}-${keySuffix}`}
        className={`relative group/fw ${hoverEditClass}`}
        title={canEdit ? 'Nhấp để sửa nhãn/từ vựng hoặc chọn nhanh Ngang / 2 cột / 3 cột' : undefined}
        onClick={openWordsEditor}
        style={{
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: '100%',
          marginTop: isFirstWordsBlock ? 0 : `${6 * effectiveScale}px`,
          marginLeft: 0,
          marginRight: 0,
          borderTop: showDivider ? `${0.75 * effectiveScale}px solid ${dividerCol}` : undefined,
          paddingTop: showDivider ? `${7 * effectiveScale}px` : 0,
          paddingLeft: `${1 * effectiveScale}px`,
          paddingRight: `${4 * effectiveScale}px`,
          paddingBottom: `${2 * effectiveScale}px`,
          display: 'flex',
          alignItems: 'flex-start',
          gap: `${10 * effectiveScale}px`,
          breakInside: 'avoid',
          pageBreakInside: 'avoid',
        }}
      >
        {hoverQuickSwitchBar}
        {/* Left column: Compact pill badge (WORDS / TỪ VỰNG) */}
        {pillBadgeNode}

        {/* Right column: Natural left-aligned horizontal flow */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: pairing.bodyCss,
            fontSize: pt(7.5),
            lineHeight: 1.48,
            textAlign: 'left',
            wordSpacing: 'normal',
            color: meaningCol,
          }}
        >
          {block.groups.map((group, gIdx) => {
            const isLastGroup = gIdx === totalGroups - 1;
            if (group.entries.length === 0 && group.questionNumber) {
              return (
                <React.Fragment key={`fwg-${gIdx}`}>
                  <span style={{ marginRight: isLastGroup ? 0 : `${14 * effectiveScale}px` }}>
                    {renderQuestionBadge(group.questionNumber)}
                  </span>
                  {!isLastGroup && ' '}
                </React.Fragment>
              );
            }

            return group.entries.map((entry, eIdx) => {
              const isFirstInGroup = eIdx === 0;
              const isLastInGroup = eIdx === group.entries.length - 1;
              const isVeryLast = isLastGroup && isLastInGroup;
              const trailingSpacePx = isVeryLast
                ? 0
                : isLastInGroup
                ? 14 * effectiveScale
                : 10 * effectiveScale;

              return (
                <React.Fragment key={`fwg-${gIdx}-e-${eIdx}`}>
                  <span
                    style={{
                      marginRight: trailingSpacePx > 0 ? `${trailingSpacePx}px` : undefined,
                    }}
                  >
                    {renderEntryDetails(
                      entry,
                      isFirstInGroup ? group.questionNumber : undefined,
                      `fwg-${gIdx}-e-${eIdx}`
                    )}
                  </span>
                  {!isVeryLast && ' '}
                </React.Fragment>
              );
            });
          })}
        </div>
      </section>
    );
  };

  const isDedicatedCoverPage = page.kind === 'cover' && page.fragments.length === 0;
  const showWatermarkOnPage =
    Boolean(config.watermarkEnabled) &&
    page.kind !== 'blank-verso' &&
    (!isDedicatedCoverPage || Boolean(config.watermarkOnCover));
  const wmOpacity = config.watermarkOpacity ?? 0.08;
  const wmRotation = config.watermarkRotationDeg ?? -26;
  const wmScalePct = config.watermarkScalePct ?? 58;
  const wmPattern = config.watermarkPattern ?? 'center';
  const wmMode = config.watermarkMode ?? 'image';
  const wmImageSrc =
    config.watermarkImageUrl || config.logoDataUrl || '/assets/toeic1012-logo.png';
  const wmText = config.watermarkText || config.brandName || 'TOEIC 1012';
  const showLogoInCover =
    Boolean(config.logoEnabled && config.logoDataUrl) &&
    (config.logoPlacement ?? 'cover-and-header') !== 'header-right';
  const showLogoInHeader =
    Boolean(config.logoEnabled && config.logoDataUrl) &&
    (config.logoPlacement ?? 'cover-and-header') !== 'cover-only';

  const isManualPageBreak = (config.pageBreakMode ?? 'manual') === 'manual';
  const pageBgColor =
    tpl === 'china-a'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FCFBF7'
      : tpl === 'finland'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FAFBFD'
      : tpl === 'denmark'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#F9F8F4'
      : tpl === 'belgium'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FBF9F5'
      : tpl === 'uk'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FDFCF9'
      : tpl === 'france'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FAF6EE'
      : tpl === 'sweden'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FBF9F5'
      : tpl === 'italy'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FAF8F5'
      : tpl === 'spain'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FFFDFA'
      : tpl === 'taiwan'
      ? isPrintMode && config.printPurpose !== 'screen-color'
        ? '#FFFFFF'
        : '#FBF9F4'
      : tpl === 'thailand'
      ? isBwPhotocopy
        ? '#FFFFFF'
        : '#FFFDF5'
      : tpl === 'th-shortnote'
      ? '#FFFFFF'
      : tpl === 'th-kawaii'
      ? isBwPhotocopy
        ? '#FFFFFF'
        : '#FFF9FB'
      : '#FFFFFF';
  const thailandPattern =
    (tpl === 'thailand' || tpl === 'th-shortnote' || tpl === 'th-comic-green') && !isBwPhotocopy
      ? config.thailandGridPattern ?? 'dot-grid'
      : 'none';
  const pageBgImage =
    thailandPattern === 'dot-grid'
      ? tpl === 'th-comic-green'
        ? `radial-gradient(#CBD5E1 ${0.8 * effectiveScale}px, transparent ${0.8 * effectiveScale}px)`
        : tpl === 'th-shortnote'
        ? 'radial-gradient(rgba(139, 92, 246, 0.16) 1px, transparent 1px)'
        : 'radial-gradient(rgba(30, 41, 59, 0.14) 1px, transparent 1px)'
      : thailandPattern === 'grid'
      ? 'linear-gradient(to right, rgba(30, 41, 59, 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 41, 59, 0.06) 1px, transparent 1px)'
      : undefined;
  const pageBgSize =
    thailandPattern === 'dot-grid' || thailandPattern === 'grid'
      ? tpl === 'th-comic-green'
        ? `${14 * effectiveScale}px ${14 * effectiveScale}px`
        : `${mm(tpl === 'th-shortnote' ? 4.2 : 4.5)} ${mm(tpl === 'th-shortnote' ? 4.2 : 4.5)}`
      : undefined;

  const pageHasFootnoteWords = page.fragments.some((f) => f.kind === 'footnote-words');
  const customFolioCheck = config.customPageNumbers?.[page.pageNumber];
  const isFolioVisibleOnPage =
    page.showFooterNumber &&
    page.folioNumber !== null &&
    !(customFolioCheck !== undefined && customFolioCheck.trim() === '');
  // Pages with [Từ vựng cuối trang] use an ultra-thin bottom margin so vocabulary can sit
  // cleanly near the bottom edge without crossing the A4 page cut line.
  const effectiveBottomMm = pageHasFootnoteWords
    ? Math.min(dimensions.bottomMm, isFolioVisibleOnPage ? 8.0 : 3.5)
    : dimensions.bottomMm;
  const folioBottomRefMm = pageHasFootnoteWords
    ? Math.min(dimensions.bottomMm, 5.2)
    : dimensions.bottomMm;

  return (
    <div
      ref={pageRootRef}
      data-template-id={tpl ?? 'standard'}
      className={`relative select-text shrink-0 flex flex-col ${
        isBwPhotocopy ? 'bw-print-safe' : ''
      } ${
        isManualPageBreak && !isDedicatedCoverPage ? 'overflow-x-hidden' : 'overflow-hidden'
      } ${
        isPrintMode ? 'print-book-page' : 'shadow-md border border-slate-200'
      }`}
      style={{
        backgroundColor: pageBgColor,
        backgroundImage: pageBgImage,
        backgroundSize: pageBgSize,
        width: isPrintMode ? `${dimensions.widthMm}mm` : `${pageWidthPx}px`,
        ...(isManualPageBreak && !isDedicatedCoverPage
          ? {
              minHeight: isPrintMode
                ? `${dimensions.heightMm - 0.4}mm`
                : `${pageHeightPx}px`,
            }
          : {
              height: isPrintMode
                ? `${dimensions.heightMm - 0.4}mm`
                : `${pageHeightPx}px`,
            }),
      }}
    >
      {/* Background Watermark Layer */}
      {showWatermarkOnPage && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center"
        >
          {wmPattern === 'tile' ? (
            <div
              className="grid grid-cols-2 gap-y-12 gap-x-8 items-center justify-items-center"
              style={{
                width: '130%',
                height: '130%',
                transform: `rotate(${wmRotation}deg)`,
                opacity: wmOpacity,
              }}
            >
              {Array.from({ length: 8 }).map((_, tileIdx) =>
                wmMode === 'image' ? (
                  <img
                    key={tileIdx}
                    src={wmImageSrc}
                    alt=""
                    style={{
                      width: `${Math.max(22, wmScalePct * 0.52)}%`,
                      height: 'auto',
                      objectFit: 'contain',
                    }}
                  />
                ) : (
                  <span
                    key={tileIdx}
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(Math.max(12, wmScalePct * 0.42)),
                      fontWeight: 800,
                      letterSpacing: '0.14em',
                      color: primaryCol,
                      whiteSpace: 'nowrap',
                      textTransform: 'uppercase',
                    }}
                  >
                    {wmText}
                  </span>
                )
              )}
            </div>
          ) : (
            <div
              className="flex items-center justify-center w-full h-full"
              style={{
                transform: `rotate(${wmRotation}deg)`,
                opacity: wmOpacity,
              }}
            >
              {wmMode === 'image' ? (
                <img
                  src={wmImageSrc}
                  alt=""
                  style={{
                    width: `${wmScalePct}%`,
                    maxHeight: '75%',
                    height: 'auto',
                    objectFit: 'contain',
                  }}
                />
              ) : (
                <span
                  style={{
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(Math.max(18, wmScalePct * 0.78)),
                    fontWeight: 800,
                    letterSpacing: '0.16em',
                    color: primaryCol,
                    whiteSpace: 'nowrap',
                    textTransform: 'uppercase',
                  }}
                >
                  {wmText}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Paper-Size Frame (A4/B5/A5), Margin & Page-Break Cutoff Guides Overlay */}
      {showGuides && !isPrintMode && (() => {
        const effectiveMeasuredPx = Math.max(pageHeightPx, measuredHeightPx);
        const overflowPx =
          isManualPageBreak && !isDedicatedCoverPage
            ? Math.max(0, effectiveMeasuredPx - pageHeightPx)
            : 0;
        const overflowMm = Math.round(overflowPx / (MM_TO_PX * effectiveScale));
        const hasOverflow = overflowMm > 1;
        const sheetCount =
          isManualPageBreak && !isDedicatedCoverPage
            ? Math.max(1, Math.min(12, Math.ceil((effectiveMeasuredPx - 2) / pageHeightPx)))
            : 1;
        const printableHeightMm = Math.max(
          20,
          dimensions.heightMm - dimensions.topMm - effectiveBottomMm
        );
        const printableBottomMm = dimensions.heightMm - effectiveBottomMm;

        return (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 z-20"
            style={{ fontFamily: pairing.labelSansCss }}
          >
            {/* Subtle tint over content that spilled past 1 paper sheet in manual mode */}
            {hasOverflow && (
              <div
                className="absolute left-0 right-0 bottom-0 bg-red-500/[0.035]"
                style={{ top: `${pageHeightPx}px` }}
              />
            )}

            {Array.from({ length: sheetCount }).map((_, sIdx) => {
              const sheetTopPx = sIdx * pageHeightPx;
              return (
                <div
                  key={`frame-sheet-${sIdx}`}
                  className="absolute left-0 right-0"
                  style={{
                    top: `${sheetTopPx}px`,
                    height: `${pageHeightPx}px`,
                  }}
                >
                  {/* Exact Paper Frame Outline */}
                  <div
                    className={`absolute inset-0 border ${
                      sIdx === 0
                        ? hasOverflow
                          ? 'border-red-400/70'
                          : 'border-[#2B5B84]/45'
                        : 'border-red-400/50 border-dashed'
                    }`}
                  />

                  {/* Printable Margin Frame inside exact sheet height */}
                  <div
                    className="absolute border border-dashed border-[#2B5B84]/55"
                    style={{
                      top: mm(dimensions.topMm),
                      height: mm(printableHeightMm),
                      left: mm(leftMarginMm),
                      right: mm(rightMarginMm),
                    }}
                  />

                  {/* Duplex Gutter Band */}
                  {isDuplex && (
                    <div
                      className="absolute top-0 bottom-0 bg-[#1E3A5F]/[0.045] border-[#2B5B84]/45"
                      style={{
                        width: mm(dimensions.innerMm),
                        left: page.side === 'recto' ? 0 : undefined,
                        right: page.side === 'verso' ? 0 : undefined,
                        borderRightWidth: page.side === 'recto' ? '1px' : 0,
                        borderLeftWidth: page.side === 'verso' ? '1px' : 0,
                        borderStyle: 'dashed',
                      }}
                    />
                  )}

                  {/* Top-Right Frame Status Indicator */}
                  <div
                    className="absolute flex items-center gap-1.5 tabular-nums"
                    style={{
                      top: mm(2.6),
                      right: mm(rightMarginMm),
                      fontSize: `${Math.max(8, 8.5 * effectiveScale)}px`,
                      lineHeight: 1.2,
                    }}
                  >
                    {sIdx === 0 ? (
                      <>
                        <span className="text-[#2B5B84]/80 font-medium">
                          Khung {config.paperSize} ({dimensions.widthMm}×{dimensions.heightMm}mm)
                        </span>
                        {isManualPageBreak && !isDedicatedCoverPage && (
                          <span
                            className={
                              hasOverflow
                                ? 'text-red-600 font-semibold'
                                : 'text-emerald-700/85 font-medium'
                            }
                          >
                            {hasOverflow
                              ? `· Tràn +${overflowMm}mm`
                              : '· Vừa khít 1 trang'}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-red-600/85 font-semibold">
                        Khung {config.paperSize} tràn #{sIdx + 1}
                      </span>
                    )}
                  </div>

                  {/* Bottom Printable Safe-Line (where text should stop before footer) */}
                  <div
                    className="absolute left-0 right-0 flex justify-end"
                    style={{
                      top: mm(printableBottomMm),
                      paddingRight: mm(rightMarginMm),
                    }}
                  >
                    <span
                      className="text-[#2B5B84]/75 bg-white/85 px-1 tabular-nums"
                      style={{
                        fontSize: `${Math.max(7.5, 8 * effectiveScale)}px`,
                        transform: 'translateY(-50%)',
                      }}
                    >
                      {pageHasFootnoteWords
                        ? `Lề dưới siêu mỏng · Từ vựng (${effectiveBottomMm}mm)`
                        : `Giới hạn lề dưới ${config.paperSize}`}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Hard Paper-Edge Cutoff Lines at 297mm, 594mm, ... for manual page-breaking */}
            {Array.from({ length: Math.max(0, sheetCount - 1) }).map((_, idxCut) => {
              const sheetNum = idxCut + 1;
              return (
                <div
                  key={`cutoff-${sheetNum}`}
                  className="absolute left-0 right-0 border-t-2 border-dashed border-red-500 flex justify-center"
                  style={{ top: `${sheetNum * pageHeightPx}px` }}
                >
                  <span
                    className="bg-red-600 text-white font-semibold px-2 py-0.5 rounded-sm shadow-sm tabular-nums whitespace-nowrap"
                    style={{
                      fontSize: `${Math.max(8, 8.8 * effectiveScale)}px`,
                      transform: 'translateY(-50%)',
                    }}
                  >
                    Hết trang {config.paperSize} #{sheetNum} ({dimensions.heightMm}mm) — Chèn [Ngắt trang] phía trên đường này
                  </span>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Dedicated Cover Page (Page 1 when showCoverPage is enabled) */}
      {isDedicatedCoverPage && (
        <div
          className="relative z-10 flex-1 flex flex-col justify-between"
          style={{
            paddingTop: mm(dimensions.topMm + 16),
            paddingBottom: mm(dimensions.bottomMm + 6),
            paddingLeft: mm(leftMarginMm),
            paddingRight: mm(rightMarginMm),
          }}
        >
          {editing?.key === 'cover-top' ? (
            renderInlineEditorBox(editing)
          ) : (
            <div
              title={canEdit ? 'Nhấp để chỉnh sửa tiêu đề trang bìa' : undefined}
              onClick={(e) =>
                startEdit(e, {
                  key: 'cover-top',
                  title: config.bookTitle,
                  secondary: config.subtitle,
                  body: config.seriesTitle,
                  fieldLabels: {
                    title: 'Tên ấn phẩm / Tên sách',
                    secondary: 'Phụ đề',
                    body: 'Tên bộ sách / Series',
                  },
                  multiline: false,
                  allowColorTag: false,
                  onSave: ({ title, secondary, body }) =>
                    onUpdateConfig?.({
                      bookTitle: title ?? config.bookTitle,
                      subtitle: secondary ?? config.subtitle,
                      seriesTitle: body,
                    }),
                })
              }
              className={hoverEditClass}
            >
              {showLogoInCover && config.logoDataUrl && (
                <div style={{ marginBottom: mm(6) }}>
                  <img
                    src={config.logoDataUrl}
                    alt="Logo thương hiệu"
                    style={{
                      height: mm(Math.min(28, (config.logoHeightMm ?? 7.5) * 2.3)),
                      width: 'auto',
                      objectFit: 'contain',
                    }}
                  />
                </div>
              )}
              {(() => {
                const pubTypeLabel = getFmt('coverPubType', config.publicationType);
                return (
                  <div
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(9),
                      fontWeight: 700,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: secondaryCol,
                    }}
                  >
                    {(pubTypeLabel !== '' || canEdit) && (
                      <span
                        className={`relative ${hoverEditClass}`}
                        title={canEdit ? 'Nhấp để sửa nhãn loại ấn phẩm' : undefined}
                        onClick={(e) =>
                          startFormatLabelEdit(
                            e,
                            'coverPubType',
                            config.publicationType,
                            'Loại ấn phẩm trên bìa (để trống để ẩn)'
                          )
                        }
                        style={{ opacity: pubTypeLabel === '' ? 0.45 : 1 }}
                      >
                        {pubTypeLabel || '(ẩn loại)'}
                        {renderFmtPopover('coverPubType')}
                      </span>
                    )}
                    {pubTypeLabel !== '' && config.seriesTitle ? ' · ' : ''}
                    {config.seriesTitle}
                  </div>
                );
              })()}
              <h1
                style={{
                  fontFamily: pairing.headingCss,
                  fontSize: pt(typo.coverTitlePt),
                  lineHeight: 1.2,
                  fontWeight: 700,
                  color: chapterTitleCol,
                  marginTop: mm(6),
                  marginBottom: mm(4),
                }}
              >
                {config.bookTitle || 'Tên ấn phẩm'}
              </h1>
              {config.subtitle && (
                <p
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.bodyPt * 1.12),
                    lineHeight: 1.45,
                    color: subTextCol,
                    margin: 0,
                  }}
                >
                  {config.subtitle}
                </p>
              )}
            </div>
          )}

          {(() => {
            const showSocial = config.coverSocialVisible !== false;
            const fbVal = config.coverFacebook ?? '';
            const ttVal = config.coverTiktok ?? '';
            const qrSrc = config.coverQrImageUrl ?? '';
            const qrCap = config.coverQrCaption ?? '';
            const hasSocialContent = showSocial && Boolean(fbVal || ttVal || qrSrc);
            const fbLabel = getFmt('coverFacebookLabel', 'Facebook:');
            const ttLabel = getFmt('coverTiktokLabel', 'TikTok:');

            const openCoverSocialEditor = (e: React.MouseEvent) => {
              if (!canEdit || !onUpdateConfig) return;
              startEdit(e, {
                key: 'cover-social',
                title: fbVal,
                secondary: ttVal,
                body: qrCap,
                fieldLabels: {
                  title: 'Link Facebook (để trống để ẩn)',
                  secondary: 'Kênh TikTok (để trống để ẩn)',
                  body: 'Chú thích dưới mã QR Zalo (để trống để ẩn)',
                },
                multiline: false,
                allowColorTag: false,
                extraActions: [
                  {
                    label: showSocial ? 'Ẩn liên hệ & QR' : 'Hiện liên hệ & QR',
                    onClick: () =>
                      onUpdateConfig({
                        coverSocialVisible: !showSocial,
                      }),
                  },
                ],
                onSave: ({ title, secondary, body }) =>
                  onUpdateConfig({
                    coverSocialVisible: true,
                    coverFacebook: (title ?? '').trim(),
                    coverTiktok: (secondary ?? '').trim(),
                    coverQrCaption: body.trim(),
                  }),
              });
            };

            return (
              <div
                style={{
                  borderTop: `${1.2 * effectiveScale}pt solid ${primaryCol}`,
                  paddingTop: mm(4.5),
                  fontFamily: pairing.bodyCss,
                  fontSize: pt(config.fontSizePt * 0.96),
                  lineHeight: 1.5,
                  color: textCol,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: mm(5),
                }}
              >
                <div className="flex-1 min-w-0">
                  <div
                    title={canEdit ? 'Nhấp để chỉnh sửa thông tin tác giả / đơn vị xuất bản' : undefined}
                    onClick={(e) =>
                      startEdit(e, {
                        key: 'cover-footer',
                        title: config.author,
                        secondary: config.publisher,
                        body: config.publishDate,
                        fieldLabels: {
                          title: 'Tác giả / Giảng viên',
                          secondary: 'Đơn vị xuất bản',
                          body: 'Thời gian / Phiên bản',
                        },
                        multiline: false,
                        allowColorTag: false,
                        onSave: ({ title, secondary, body }) =>
                          onUpdateConfig?.({
                            author: title ?? config.author,
                            publisher: secondary ?? config.publisher,
                            publishDate: body,
                          }),
                      })
                    }
                    className={hoverEditClass}
                  >
                    {editing?.key === 'cover-footer' ? (
                      renderInlineEditorBox(editing)
                    ) : (
                      <>
                        {config.author && (
                          <div style={{ fontWeight: 700, color: primaryCol }}>{config.author}</div>
                        )}
                        {config.publisher && (
                          <div style={{ color: '#475569', marginTop: mm(1) }}>{config.publisher}</div>
                        )}
                        {config.publishDate && (
                          <div
                            style={{
                              color: '#64748B',
                              fontSize: pt(config.fontSizePt * 0.88),
                              marginTop: mm(0.8),
                            }}
                          >
                            {config.publishDate}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {editing?.key === 'cover-social' ? (
                    <div style={{ marginTop: mm(2.5) }}>{renderInlineEditorBox(editing)}</div>
                  ) : (
                    hasSocialContent && (
                      <div
                        title={canEdit ? 'Nhấp để chỉnh sửa Facebook, TikTok & chú thích QR' : undefined}
                        onClick={openCoverSocialEditor}
                        className={hoverEditClass}
                        style={{
                          marginTop: mm(2.8),
                          paddingTop: mm(2),
                          borderTop: `${0.5 * effectiveScale}pt dashed ${borderCol}`,
                          fontFamily: pairing.labelSansCss,
                          fontSize: pt(Math.max(8, config.fontSizePt * 0.8)),
                          lineHeight: 1.45,
                          color: subTextCol,
                        }}
                      >
                        {fbVal && (
                          <div style={{ wordBreak: 'break-all' }}>
                            {(fbLabel !== '' || canEdit) && (
                              <span
                                className={`relative ${hoverEditClass}`}
                                title={canEdit ? 'Nhấp để sửa nhãn Facebook' : undefined}
                                onClick={(e) =>
                                  startFormatLabelEdit(
                                    e,
                                    'coverFacebookLabel',
                                    'Facebook:',
                                    'Nhãn mục Facebook (để trống để ẩn)'
                                  )
                                }
                                style={{
                                  fontWeight: 700,
                                  color: primaryCol,
                                  marginRight: mm(1),
                                  opacity: fbLabel === '' ? 0.45 : 1,
                                }}
                              >
                                {fbLabel || '(ẩn nhãn)'}
                                {renderFmtPopover('coverFacebookLabel', 'left', true)}
                              </span>
                            )}
                            <span>{fbVal}</span>
                          </div>
                        )}
                        {ttVal && (
                          <div style={{ marginTop: mm(0.5) }}>
                            {(ttLabel !== '' || canEdit) && (
                              <span
                                className={`relative ${hoverEditClass}`}
                                title={canEdit ? 'Nhấp để sửa nhãn TikTok' : undefined}
                                onClick={(e) =>
                                  startFormatLabelEdit(
                                    e,
                                    'coverTiktokLabel',
                                    'TikTok:',
                                    'Nhãn mục TikTok (để trống để ẩn)'
                                  )
                                }
                                style={{
                                  fontWeight: 700,
                                  color: primaryCol,
                                  marginRight: mm(1),
                                  opacity: ttLabel === '' ? 0.45 : 1,
                                }}
                              >
                                {ttLabel || '(ẩn nhãn)'}
                                {renderFmtPopover('coverTiktokLabel', 'left', true)}
                              </span>
                            )}
                            <span style={{ fontWeight: 600, color: textCol }}>{ttVal}</span>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                {showSocial && qrSrc && editing?.key !== 'cover-social' && (() => {
                  const qrWidthMm = config.coverQrWidthMm ?? 44;
                  return (
                    <div
                      title={canEdit ? 'Nhấp để chỉnh sửa chú thích QR / liên hệ' : undefined}
                      onClick={openCoverSocialEditor}
                      className={`shrink-0 flex flex-col items-center ${hoverEditClass}`}
                      style={{
                        padding: mm(1.6),
                        backgroundColor: '#FFFFFF',
                        border: `${0.7 * effectiveScale}pt solid ${borderCol}`,
                        borderRadius: mm(2.2),
                      }}
                    >
                      <img
                        src={qrSrc}
                        alt="Danh thiếp Zalo QR"
                        style={{
                          width: mm(qrWidthMm),
                          height: 'auto',
                          maxHeight: mm(qrWidthMm * 1.35),
                          objectFit: 'contain',
                          borderRadius: mm(1.5),
                          display: 'block',
                        }}
                      />
                      {qrCap && (
                        <div
                          style={{
                            fontFamily: pairing.labelSansCss,
                            fontSize: pt(8.4),
                            fontWeight: 700,
                            color: primaryCol,
                            marginTop: mm(1.1),
                            textAlign: 'center',
                            letterSpacing: '0.03em',
                          }}
                        >
                          {qrCap}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </div>
      )}

      {/* Intentional Blank Verso Page */}
      {page.kind === 'blank-verso' && (
        <div className="flex-1 flex items-center justify-center">
          {!isPrintMode && (
            <span className="text-[11px] text-slate-400 italic">
              Trang trắng chủ đích (để mở đầu ở trang lẻ)
            </span>
          )}
        </div>
      )}

      {/* Content / Chapter Opener / Academic Opening Page */}
      {!isDedicatedCoverPage && page.kind !== 'blank-verso' && (
        <div
          className="flex-1 relative z-10 flex flex-col"
          style={{
            paddingTop: mm(dimensions.topMm),
            paddingBottom: mm(effectiveBottomMm),
            paddingLeft: mm(leftMarginMm),
            paddingRight: mm(rightMarginMm),
          }}
        >
          {page.showRunningHeader && (
            <div
              className="absolute left-0 right-0"
              style={{
                top: mm(dimensions.topMm * 0.34),
                paddingLeft: mm(leftMarginMm),
                paddingRight: mm(rightMarginMm),
              }}
            >
              {editing?.key === `rh-${page.pageNumber}` ? (
                renderInlineEditorBox(editing)
              ) : (
                <div
                  title={canEdit ? 'Nhấp để chỉnh sửa Running Header' : undefined}
                  onClick={(e) =>
                    startEdit(e, {
                      key: `rh-${page.pageNumber}`,
                      title: config.seriesTitle,
                      secondary: config.seriesSubline,
                      body: config.brandName,
                      multiline: false,
                      allowColorTag: false,
                      onSave: ({ title, secondary, body }) =>
                        onUpdateConfig?.({
                          seriesTitle: title ?? config.seriesTitle,
                          seriesSubline: secondary ?? config.seriesSubline,
                          brandName: body,
                        }),
                    })
                  }
                  className={`pb-1 ${hoverEditClass} ${
                    tpl === 'uk-editorial'
                      ? 'flex flex-col items-center text-center'
                      : tpl === 'swiss-grid'
                      ? 'grid items-end'
                      : 'flex items-end justify-between gap-3'
                  }`}
                  style={{
                    ...(tpl === 'swiss-grid'
                      ? {
                          gridTemplateColumns: '25% 1fr',
                          gap: mm(4),
                          borderBottom: `${1 * effectiveScale}px solid #18181B`,
                        }
                      : tpl === 'us-academic'
                      ? {
                          borderBottom: `${1 * effectiveScale}px solid ${isBwPhotocopy ? '#222222' : '#1E3A8A'}`,
                        }
                      : tpl === 'uk-editorial'
                      ? {
                          borderBottom: `${0.75 * effectiveScale}px solid ${isBwPhotocopy ? '#333333' : '#334155'}`,
                        }
                      : tpl === 'th-cheatsheet'
                      ? {
                          borderBottom: `${1.5 * effectiveScale}px solid #0F172A`,
                        }
                      : tpl === 'th-comic-green'
                      ? {
                          borderBottom: `${1.2 * effectiveScale}px dashed ${isBwPhotocopy ? '#555555' : '#86EFAC'}`,
                        }
                      : tpl === 'th-shortnote'
                      ? {
                          borderBottom: `${1.2 * effectiveScale}px dotted ${isBwPhotocopy ? '#333333' : '#8B5CF6'}`,
                        }
                      : tpl === 'toeic-1012'
                      ? {
                          borderBottom: 'none',
                        }
                      : {
                          borderBottom: `${0.6 * effectiveScale}pt solid #CBD5E1`,
                        }),
                  }}
                >
                  {tpl === 'uk-editorial' ? (
                    <div
                      className="truncate max-w-full"
                      style={{
                        fontFamily: pairing.headingCss,
                        fontSize: pt(typo.metaPt),
                        fontStyle: 'italic',
                        color: isBwPhotocopy ? '#111111' : '#334155',
                        letterSpacing: '0.02em',
                      }}
                    >
                      {config.seriesTitle}
                      {config.seriesSubline ? ` — ${config.seriesSubline}` : ''}
                    </div>
                  ) : tpl === 'swiss-grid' ? (
                    <>
                      <span
                        className="truncate"
                        style={{
                          fontFamily: pairing.headingCss,
                          fontSize: pt(typo.metaPt - 0.8),
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.1em',
                          color: '#18181B',
                          lineHeight: 1.2,
                        }}
                      >
                        {config.seriesTitle}
                      </span>
                      <div className="flex items-end justify-between gap-2 min-w-0">
                        <span
                          className="truncate"
                          style={{
                            fontFamily: pairing.bodyCss,
                            fontSize: pt(typo.metaPt - 0.4),
                            color: '#52525B',
                            lineHeight: 1.2,
                          }}
                        >
                          {config.seriesSubline}
                        </span>
                        {config.brandName && (
                          <span
                            className="shrink-0 whitespace-nowrap"
                            style={{
                              fontFamily: pairing.headingCss,
                              fontSize: pt(typo.metaPt - 0.8),
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.08em',
                              color: isBwPhotocopy ? '#18181B' : '#E11D48',
                            }}
                          >
                            {config.brandName}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-col min-w-0">
                        <span
                          className="truncate"
                          style={{
                            fontFamily: pairing.labelSansCss,
                            fontSize: pt(typo.metaPt - 0.8),
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.07em',
                            color: primaryCol,
                            lineHeight: 1.2,
                          }}
                        >
                          {config.seriesTitle}
                        </span>
                        <span
                          className="truncate"
                          style={{
                            fontFamily: pairing.bodyCss,
                            fontSize: pt(typo.metaPt),
                            fontStyle: 'italic',
                            color: subTextCol,
                            lineHeight: 1.25,
                          }}
                        >
                          {config.seriesSubline}
                        </span>
                      </div>
                      <div
                        className="shrink-0 whitespace-nowrap flex items-center gap-2"
                        style={{
                          fontFamily: pairing.labelSansCss,
                          fontSize: pt(typo.metaPt),
                          fontWeight: 700,
                          letterSpacing: '0.05em',
                          color: primaryCol,
                        }}
                      >
                        {showLogoInHeader && config.logoDataUrl && (
                          <img
                            src={config.logoDataUrl}
                            alt="Logo"
                            style={{
                              height: mm(config.logoHeightMm ?? 7.5),
                              width: 'auto',
                              objectFit: 'contain',
                            }}
                          />
                        )}
                        {config.brandName && <span>{config.brandName}</span>}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div className={isManualPageBreak ? 'flex-1' : 'flex-1 overflow-hidden'}>
            {(() => {
              // Helper to render fragments with China B 2-column consecutive MCQ grouping & Thai Cheat Sheet Bento 2-column grouping
              const renderFragmentStream = (
                items: { frag: RenderedFragment; origIdx: number }[]
              ) => {
                if (tpl === 'th-comic-green') {
                  const nodes: React.ReactNode[] = [];
                  let k = 0;
                  while (k < items.length) {
                    if (items[k].frag.kind === 'mcq') {
                      const mcqGroup: { frag: RenderedFragment; origIdx: number }[] = [];
                      while (k < items.length && items[k].frag.kind === 'mcq') {
                        mcqGroup.push(items[k]);
                        k++;
                      }
                      if (mcqGroup.length >= 2) {
                        nodes.push(
                          <div
                            key={`comic-green-mcq-${mcqGroup[0].origIdx}`}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: `${10 * effectiveScale}px`,
                              marginTop: 0,
                              marginBottom: `${8 * effectiveScale}px`,
                              alignItems: 'stretch',
                            }}
                          >
                            {mcqGroup.map((entry) =>
                              renderFragment(entry.frag, entry.origIdx, false, true)
                            )}
                          </div>
                        );
                      } else {
                        nodes.push(
                          renderFragment(
                            mcqGroup[0].frag,
                            mcqGroup[0].origIdx,
                            mcqGroup[0].origIdx === 0
                          )
                        );
                      }
                    } else if (
                      (items[k].frag.kind === 'callout' || items[k].frag.kind === 'example') &&
                      k + 1 < items.length &&
                      (items[k + 1].frag.kind === 'callout' || items[k + 1].frag.kind === 'example')
                    ) {
                      const pair = [items[k], items[k + 1]];
                      nodes.push(
                        <div
                          key={`comic-green-pair-${pair[0].origIdx}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: `${10 * effectiveScale}px`,
                            marginBottom: `${8 * effectiveScale}px`,
                            alignItems: 'stretch',
                          }}
                        >
                          {pair.map((entry) =>
                            renderFragment(entry.frag, entry.origIdx, false, true)
                          )}
                        </div>
                      );
                      k += 2;
                    } else {
                      const entry = items[k];
                      nodes.push(
                        renderFragment(
                          entry.frag,
                          entry.origIdx,
                          entry.origIdx === 0 ||
                            (entry.origIdx === 1 && page.fragments[0]?.kind === 'pagebreak-marker')
                        )
                      );
                      k++;
                    }
                  }
                  return nodes;
                }
                if (tpl === 'th-cheatsheet') {
                  const nodes: React.ReactNode[] = [];
                  let k = 0;
                  while (k < items.length) {
                    if (items[k].frag.kind === 'mcq') {
                      const mcqGroup: { frag: RenderedFragment; origIdx: number }[] = [];
                      while (k < items.length && items[k].frag.kind === 'mcq') {
                        mcqGroup.push(items[k]);
                        k++;
                      }
                      if (mcqGroup.length >= 2) {
                        nodes.push(
                          <div
                            key={`bento-mcq-${mcqGroup[0].origIdx}`}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: mm(2.5),
                              marginTop: mm(2),
                              marginBottom: mm(2),
                            }}
                          >
                            {mcqGroup.map((entry) =>
                              renderFragment(entry.frag, entry.origIdx, false)
                            )}
                          </div>
                        );
                      } else {
                        nodes.push(
                          renderFragment(
                            mcqGroup[0].frag,
                            mcqGroup[0].origIdx,
                            mcqGroup[0].origIdx === 0
                          )
                        );
                      }
                    } else if (
                      items[k].frag.kind === 'example' &&
                      k + 1 < items.length &&
                      items[k + 1].frag.kind === 'example'
                    ) {
                      const pair = [items[k], items[k + 1]];
                      nodes.push(
                        <div
                          key={`bento-ex-${pair[0].origIdx}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: mm(2.5),
                          }}
                        >
                          {pair.map((entry) =>
                            renderFragment(entry.frag, entry.origIdx, false)
                          )}
                        </div>
                      );
                      k += 2;
                    } else {
                      const entry = items[k];
                      nodes.push(
                        renderFragment(
                          entry.frag,
                          entry.origIdx,
                          entry.origIdx === 0 ||
                            (entry.origIdx === 1 && page.fragments[0]?.kind === 'pagebreak-marker')
                        )
                      );
                      k++;
                    }
                  }
                  return nodes;
                }
                if (tpl !== 'china-b') {
                  return items.map(({ frag, origIdx }) =>
                    renderFragment(
                      frag,
                      origIdx,
                      origIdx === 0 || (origIdx === 1 && page.fragments[0]?.kind === 'pagebreak-marker')
                    )
                  );
                }
                const nodes: React.ReactNode[] = [];
                let k = 0;
                while (k < items.length) {
                  if (items[k].frag.kind === 'mcq') {
                    const mcqGroup: { frag: RenderedFragment; origIdx: number }[] = [];
                    while (k < items.length && items[k].frag.kind === 'mcq') {
                      mcqGroup.push(items[k]);
                      k++;
                    }
                    if (mcqGroup.length >= 2) {
                      nodes.push(
                        <div
                          key={`mcq-grid-${mcqGroup[0].origIdx}`}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: `${mm(2)} ${mm(5)}`,
                            position: 'relative',
                            marginTop: mm(2),
                            marginBottom: mm(2.5),
                          }}
                        >
                          <div
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              top: 0,
                              bottom: 0,
                              left: '50%',
                              width: '1px',
                              backgroundColor: '#CBD5E1',
                            }}
                          />
                          {mcqGroup.map((entry) =>
                            renderFragment(entry.frag, entry.origIdx, false)
                          )}
                        </div>
                      );
                    } else {
                      nodes.push(
                        renderFragment(
                          mcqGroup[0].frag,
                          mcqGroup[0].origIdx,
                          mcqGroup[0].origIdx === 0
                        )
                      );
                    }
                  } else {
                    const entry = items[k];
                    nodes.push(
                      renderFragment(
                        entry.frag,
                        entry.origIdx,
                        entry.origIdx === 0 ||
                          (entry.origIdx === 1 && page.fragments[0]?.kind === 'pagebreak-marker')
                      )
                    );
                    k++;
                  }
                }
                return nodes;
              };

              const hasPart6OnPage = page.fragments.some(
                (f) =>
                  f.kind === 'part6-header' ||
                  f.kind === 'part6-passage' ||
                  f.kind === 'part6-questions' ||
                  f.kind === 'part7-header' ||
                  f.kind === 'part7-cluster' ||
                  f.kind === 'part7-passage' ||
                  f.kind === 'part7-questions' ||
                  f.kind === 'part7-end'
              );

              if (tpl === 'usa' && !hasPart6OnPage) {
                const topFullWidthFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                const bodyFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                page.fragments.forEach((frag, origIdx) => {
                  if (
                    origIdx <= 1 &&
                    (frag.kind === 'chapter' || frag.kind === 'opening-header' || frag.kind === 'pagebreak-marker')
                  ) {
                    topFullWidthFrags.push({ frag, origIdx });
                  } else {
                    bodyFrags.push({ frag, origIdx });
                  }
                });

                const mainFrags = bodyFrags.filter((e) => e.frag.kind !== 'callout');
                const sidebarCallouts = bodyFrags.filter((e) => e.frag.kind === 'callout');
                const cueHeadings = bodyFrags
                  .filter((e) => e.frag.kind === 'h2' || e.frag.kind === 'h3')
                  .map((e) => {
                    if (e.frag.kind !== 'h2' && e.frag.kind !== 'h3') return '';
                    const blk = e.frag.block;
                    if (blk.customNumber !== undefined) {
                      return blk.customNumber ? `${blk.customNumber} ${blk.cleanTitle}` : blk.cleanTitle;
                    }
                    return config.autoNumberHeadings !== false
                      ? `${blk.autoNumber} ${blk.cleanTitle}`
                      : blk.text;
                  })
                  .filter(Boolean);

                const sidebarOnLeft = isDuplex && page.side === 'verso';
                const cornellCuesLabel = getFmt('usaCornellCues', 'Cornell Cues');

                return (
                  <>
                    {topFullWidthFrags.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, origIdx === 0)
                    )}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: sidebarOnLeft ? '28% 1fr' : '1fr 28%',
                        gap: mm(4.5),
                        alignItems: 'start',
                      }}
                    >
                      {sidebarOnLeft && (
                        <div
                          style={{
                            borderRight: `1px solid #E2E8F0`,
                            paddingRight: mm(3),
                          }}
                        >
                          {sidebarCallouts.map(({ frag, origIdx }) =>
                            renderFragment(frag, origIdx, false)
                          )}
                          {cueHeadings.length > 0 && (
                            <div
                              style={{
                                marginTop: sidebarCallouts.length > 0 ? mm(3) : 0,
                                paddingTop: mm(2),
                                borderTop: `2px solid ${primaryCol}`,
                              }}
                            >
                              {(cornellCuesLabel !== '' || canEdit) && (
                                <div
                                  className={`relative ${hoverEditClass}`}
                                  title={canEdit ? 'Nhấp để sửa nhãn cột lề' : undefined}
                                  onClick={(e) =>
                                    startFormatLabelEdit(
                                      e,
                                      'usaCornellCues',
                                      'Cornell Cues',
                                      'Tiêu đề cột lề Cornell (để trống để ẩn)'
                                    )
                                  }
                                  style={{
                                    fontFamily: pairing.labelSansCss,
                                    fontSize: pt(7.5),
                                    fontWeight: 800,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.08em',
                                    color: accentCol,
                                    marginBottom: mm(1.2),
                                    opacity: cornellCuesLabel === '' ? 0.45 : 1,
                                  }}
                                >
                                  {cornellCuesLabel || '(ẩn tiêu đề)'}
                                  {renderFmtPopover('usaCornellCues', 'left')}
                                </div>
                              )}
                              {cueHeadings.map((cue, cIdx) => (
                                <div
                                  key={cIdx}
                                  style={{
                                    fontFamily: pairing.bodyCss,
                                    fontSize: pt(8.2),
                                    color: '#475569',
                                    lineHeight: 1.35,
                                    marginBottom: mm(1),
                                  }}
                                >
                                  {cue}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div style={{ minWidth: 0 }}>
                        {mainFrags.map(({ frag, origIdx }) =>
                          renderFragment(frag, origIdx, origIdx === 0)
                        )}
                      </div>

                      {!sidebarOnLeft && (
                        <div
                          style={{
                            borderLeft: `1px solid #E2E8F0`,
                            paddingLeft: mm(3),
                          }}
                        >
                          {sidebarCallouts.map(({ frag, origIdx }) =>
                            renderFragment(frag, origIdx, false)
                          )}
                          {cueHeadings.length > 0 && (
                            <div
                              style={{
                                marginTop: sidebarCallouts.length > 0 ? mm(3) : 0,
                                paddingTop: mm(2),
                                borderTop: `2px solid ${primaryCol}`,
                              }}
                            >
                              {(cornellCuesLabel !== '' || canEdit) && (
                                <div
                                  className={`relative ${hoverEditClass}`}
                                  title={canEdit ? 'Nhấp để sửa nhãn cột lề' : undefined}
                                  onClick={(e) =>
                                    startFormatLabelEdit(
                                      e,
                                      'usaCornellCues',
                                      'Cornell Cues',
                                      'Tiêu đề cột lề Cornell (để trống để ẩn)'
                                    )
                                  }
                                  style={{
                                    fontFamily: pairing.labelSansCss,
                                    fontSize: pt(7.5),
                                    fontWeight: 800,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.08em',
                                    color: accentCol,
                                    marginBottom: mm(1.2),
                                    opacity: cornellCuesLabel === '' ? 0.45 : 1,
                                  }}
                                >
                                  {cornellCuesLabel || '(ẩn tiêu đề)'}
                                  {renderFmtPopover('usaCornellCues', 'right')}
                                </div>
                              )}
                              {cueHeadings.map((cue, cIdx) => (
                                <div
                                  key={cIdx}
                                  style={{
                                    fontFamily: pairing.bodyCss,
                                    fontSize: pt(8.2),
                                    color: '#475569',
                                    lineHeight: 1.35,
                                    marginBottom: mm(1),
                                  }}
                                >
                                  {cue}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                );
              }

              if (tpl === 'denmark' && !hasPart6OnPage) {
                const topFullWidthFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                const bodyFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                page.fragments.forEach((frag, origIdx) => {
                  if (
                    origIdx <= 1 &&
                    (frag.kind === 'chapter' || frag.kind === 'opening-header' || frag.kind === 'pagebreak-marker')
                  ) {
                    topFullWidthFrags.push({ frag, origIdx });
                  } else {
                    bodyFrags.push({ frag, origIdx });
                  }
                });

                const mainFrags = bodyFrags.filter((e) => e.frag.kind !== 'callout');
                const sidebarCallouts = bodyFrags.filter((e) => e.frag.kind === 'callout');
                const marginAnchors = bodyFrags
                  .filter((e) => e.frag.kind === 'h2' || e.frag.kind === 'h3')
                  .map((e) => {
                    if (e.frag.kind !== 'h2' && e.frag.kind !== 'h3') return '';
                    const blk = e.frag.block;
                    return blk.cleanTitle || blk.text;
                  })
                  .filter(Boolean);

                const sidebarOnLeft = isDuplex && page.side === 'verso';
                const dkMarginLabel = getFmt('denmarkMarginLabel', 'Ghi chú lề');

                const renderDenmarkSidebar = (alignSide: 'left' | 'right') => (
                  <div
                    style={{
                      borderRight: alignSide === 'left' ? `${0.6 * effectiveScale}pt solid #D6D1C4` : undefined,
                      borderLeft: alignSide === 'right' ? `${0.6 * effectiveScale}pt solid #D6D1C4` : undefined,
                      paddingRight: alignSide === 'left' ? mm(3.2) : 0,
                      paddingLeft: alignSide === 'right' ? mm(3.2) : 0,
                    }}
                  >
                    {sidebarCallouts.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, false)
                    )}
                    {marginAnchors.length > 0 && (
                      <div
                        style={{
                          marginTop: sidebarCallouts.length > 0 ? mm(3.4) : mm(0.8),
                          paddingTop: mm(2),
                          borderTop: `${0.75 * effectiveScale}pt solid #3E5641`,
                        }}
                      >
                        {(dkMarginLabel !== '' || canEdit) && (
                          <div
                            className={`relative ${hoverEditClass}`}
                            title={canEdit ? 'Nhấp để sửa nhãn cột lề Đan Mạch' : undefined}
                            onClick={(e) =>
                              startFormatLabelEdit(
                                e,
                                'denmarkMarginLabel',
                                'Ghi chú lề',
                                'Tiêu đề cột lề Đan Mạch (để trống để ẩn)'
                              )
                            }
                            style={{
                              fontFamily: pairing.labelSansCss,
                              fontSize: pt(7.2),
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.12em',
                              color: '#A4644B',
                              marginBottom: mm(1.2),
                              opacity: dkMarginLabel === '' ? 0.45 : 1,
                            }}
                          >
                            {dkMarginLabel || '(ẩn tiêu đề)'}
                            {renderFmtPopover('denmarkMarginLabel', alignSide)}
                          </div>
                        )}
                        {marginAnchors.map((anchor, aIdx) => (
                          <div
                            key={aIdx}
                            style={{
                              fontFamily: pairing.bodyCss,
                              fontSize: pt(8),
                              color: '#5C5B55',
                              lineHeight: 1.4,
                              marginBottom: mm(1.2),
                            }}
                          >
                            {anchor}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );

                return (
                  <>
                    {topFullWidthFrags.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, origIdx === 0)
                    )}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: sidebarOnLeft ? '32% 1fr' : '1fr 32%',
                        gap: mm(5),
                        alignItems: 'start',
                      }}
                    >
                      {sidebarOnLeft && renderDenmarkSidebar('left')}
                      <div style={{ minWidth: 0 }}>
                        {renderFragmentStream(mainFrags)}
                      </div>
                      {!sidebarOnLeft && renderDenmarkSidebar('right')}
                    </div>
                  </>
                );
              }

              if (tpl === 'brazil' && !hasPart6OnPage) {
                const topFullWidthFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                const bodyFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                page.fragments.forEach((frag, origIdx) => {
                  if (
                    origIdx <= 1 &&
                    (frag.kind === 'chapter' || frag.kind === 'opening-header' || frag.kind === 'pagebreak-marker')
                  ) {
                    topFullWidthFrags.push({ frag, origIdx });
                  } else {
                    bodyFrags.push({ frag, origIdx });
                  }
                });

                const mainFrags = bodyFrags.filter((e) => e.frag.kind !== 'callout');
                const railCallouts = bodyFrags.filter((e) => e.frag.kind === 'callout');
                const railHeadings = bodyFrags
                  .filter((e) => e.frag.kind === 'h2')
                  .map((e) => (e.frag.kind === 'h2' ? e.frag.block.cleanTitle || e.frag.block.text : ''))
                  .filter(Boolean);

                const sidebarOnLeft = isDuplex && page.side === 'verso';
                const brRailLabel = getFmt('brazilMarginLabel', 'Điểm nhấn');

                const renderBrazilRail = (alignSide: 'left' | 'right') => (
                  <div
                    style={{
                      paddingRight: alignSide === 'left' ? mm(2.2) : 0,
                      paddingLeft: alignSide === 'right' ? mm(2.2) : 0,
                    }}
                  >
                    {railCallouts.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, false)
                    )}
                    {railCallouts.length === 0 && railHeadings.length > 0 && (
                      <div style={{ paddingTop: mm(1) }}>
                        <div
                          aria-hidden="true"
                          style={{
                            width: mm(5.5),
                            height: `${2 * effectiveScale}px`,
                            backgroundColor: '#D97706',
                            marginBottom: mm(1.4),
                          }}
                        />
                        {(brRailLabel !== '' || canEdit) && (
                          <div
                            className={`relative ${hoverEditClass}`}
                            title={canEdit ? 'Nhấp để sửa nhãn cột lề Brazil' : undefined}
                            onClick={(e) =>
                              startFormatLabelEdit(
                                e,
                                'brazilMarginLabel',
                                'Điểm nhấn',
                                'Tiêu đề cột điểm nhấn Brazil (để trống để ẩn)'
                              )
                            }
                            style={{
                              fontFamily: pairing.labelSansCss,
                              fontSize: pt(7.2),
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.1em',
                              color: '#0E5A46',
                              marginBottom: mm(1),
                              opacity: brRailLabel === '' ? 0.45 : 1,
                            }}
                          >
                            {brRailLabel || '(ẩn tiêu đề)'}
                            {renderFmtPopover('brazilMarginLabel', alignSide)}
                          </div>
                        )}
                        {railHeadings.map((hTitle, hIdx) => (
                          <div
                            key={hIdx}
                            style={{
                              fontFamily: pairing.headingCss,
                              fontSize: pt(9.5),
                              fontStyle: 'italic',
                              fontWeight: 600,
                              color: '#404040',
                              lineHeight: 1.32,
                              marginBottom: mm(1.5),
                            }}
                          >
                            {hTitle}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );

                return (
                  <>
                    {topFullWidthFrags.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, origIdx === 0)
                    )}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: sidebarOnLeft ? '22% 1fr' : '1fr 22%',
                        gap: mm(4.5),
                        alignItems: 'start',
                      }}
                    >
                      {sidebarOnLeft && renderBrazilRail('left')}
                      <div style={{ minWidth: 0 }}>
                        {renderFragmentStream(mainFrags)}
                      </div>
                      {!sidebarOnLeft && renderBrazilRail('right')}
                    </div>
                  </>
                );
              }

              if ((tpl === 'switzerland' || tpl === 'italy' || tpl === 'netherlands') && !hasPart6OnPage) {
                const topFullWidthFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                const bodyFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                page.fragments.forEach((frag, origIdx) => {
                  if (
                    origIdx <= 1 &&
                    (frag.kind === 'chapter' || frag.kind === 'opening-header' || frag.kind === 'pagebreak-marker')
                  ) {
                    topFullWidthFrags.push({ frag, origIdx });
                  } else {
                    bodyFrags.push({ frag, origIdx });
                  }
                });

                const mainFrags = bodyFrags.filter((e) => e.frag.kind !== 'callout');
                const railCallouts = bodyFrags.filter((e) => e.frag.kind === 'callout');
                const railIndexItems = bodyFrags
                  .filter((e) => e.frag.kind === 'h2' || e.frag.kind === 'h3')
                  .map((e) => {
                    if (e.frag.kind !== 'h2' && e.frag.kind !== 'h3') return '';
                    return e.frag.block.cleanTitle || e.frag.block.text;
                  })
                  .filter(Boolean);

                const sidebarOnLeft = isDuplex && page.side === 'verso';
                const railPct = tpl === 'switzerland' ? '28%' : tpl === 'netherlands' ? '26%' : '25%';
                const railKey =
                  tpl === 'switzerland'
                    ? 'swissIndexLabel'
                    : tpl === 'netherlands'
                    ? 'dutchIndexLabel'
                    : 'italyIndexLabel';
                const railDefault =
                  tpl === 'switzerland'
                    ? 'Index · Notes'
                    : tpl === 'netherlands'
                    ? '[INDEX]'
                    : 'Note · Tavola';
                const railLabel = getFmt(railKey, railDefault);
                const railAccent =
                  tpl === 'switzerland' ? '#E11D2E' : tpl === 'netherlands' ? '#EA580C' : '#B45338';
                const railBorderCol = tpl === 'italy' ? '#D6CEC2' : '#D4D4D8';

                const renderGridRail = (alignSide: 'left' | 'right') => (
                  <div
                    style={{
                      borderRight: alignSide === 'left' ? `${0.6 * effectiveScale}pt solid ${railBorderCol}` : undefined,
                      borderLeft: alignSide === 'right' ? `${0.6 * effectiveScale}pt solid ${railBorderCol}` : undefined,
                      paddingRight: alignSide === 'left' ? mm(3) : 0,
                      paddingLeft: alignSide === 'right' ? mm(3) : 0,
                    }}
                  >
                    {railCallouts.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, false)
                    )}
                    {railIndexItems.length > 0 && (
                      <div
                        style={{
                          marginTop: railCallouts.length > 0 ? mm(3.2) : mm(0.5),
                          paddingTop: mm(1.8),
                          borderTop: `${1.2 * effectiveScale}px solid ${railAccent}`,
                        }}
                      >
                        {(railLabel !== '' || canEdit) && (
                          <div
                            className={`relative ${hoverEditClass}`}
                            title={canEdit ? 'Nhấp để sửa nhãn cột lề' : undefined}
                            onClick={(e) =>
                              startFormatLabelEdit(
                                e,
                                railKey,
                                railDefault,
                                'Tiêu đề cột lề (để trống để ẩn)'
                              )
                            }
                            style={{
                              fontFamily: pairing.labelSansCss,
                              fontSize: pt(7.2),
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.1em',
                              color: railAccent,
                              marginBottom: mm(1.2),
                              opacity: railLabel === '' ? 0.45 : 1,
                            }}
                          >
                            {railLabel || '(ẩn tiêu đề)'}
                            {renderFmtPopover(railKey, alignSide)}
                          </div>
                        )}
                        {railIndexItems.map((item, iIdx) => (
                          <div
                            key={iIdx}
                            style={{
                              fontFamily: tpl === 'netherlands' ? pairing.labelSansCss : pairing.bodyCss,
                              fontSize: pt(tpl === 'netherlands' ? 7.5 : 8),
                              color: tpl === 'italy' ? '#6B5B4D' : '#52525B',
                              lineHeight: 1.38,
                              marginBottom: mm(1.1),
                            }}
                          >
                            {tpl === 'netherlands' && (
                              <span style={{ color: '#EA580C', fontWeight: 700, marginRight: mm(1) }}>
                                [{String(iIdx + 1).padStart(2, '0')}]
                              </span>
                            )}
                            {item}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );

                return (
                  <>
                    {topFullWidthFrags.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, origIdx === 0)
                    )}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: sidebarOnLeft ? `${railPct} 1fr` : `1fr ${railPct}`,
                        gap: mm(4.6),
                        alignItems: 'start',
                      }}
                    >
                      {sidebarOnLeft && renderGridRail('left')}
                      <div style={{ minWidth: 0 }}>
                        {renderFragmentStream(mainFrags)}
                      </div>
                      {!sidebarOnLeft && renderGridRail('right')}
                    </div>
                  </>
                );
              }

              if (tpl === 'us-academic' && !hasPart6OnPage) {
                const topFullWidthFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                const bodyFrags: { frag: RenderedFragment; origIdx: number }[] = [];
                page.fragments.forEach((frag, origIdx) => {
                  if (
                    origIdx <= 1 &&
                    (frag.kind === 'chapter' ||
                      frag.kind === 'opening-header' ||
                      frag.kind === 'pagebreak-marker')
                  ) {
                    topFullWidthFrags.push({ frag, origIdx });
                  } else {
                    bodyFrags.push({ frag, origIdx });
                  }
                });

                const railNotes = bodyFrags
                  .filter((e) => e.frag.kind === 'h2' || e.frag.kind === 'h3')
                  .map((e) => {
                    if (e.frag.kind !== 'h2' && e.frag.kind !== 'h3') return '';
                    return e.frag.block.cleanTitle || e.frag.block.text;
                  })
                  .filter(Boolean);
                const navyInk = isBwPhotocopy ? '#222222' : '#1E3A8A';
                const accentInk = isBwPhotocopy ? '#111111' : '#DC2626';
                const guideBorder = isBwPhotocopy ? '#444444' : '#94A3B8';
                const noteLbl = getFmt('usAcademicMarginTitle', 'GHI CHÚ MỤC');

                return (
                  <>
                    {topFullWidthFrags.map(({ frag, origIdx }) =>
                      renderFragment(frag, origIdx, origIdx === 0)
                    )}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '19% 1fr',
                        gap: mm(4.2),
                        alignItems: 'start',
                      }}
                    >
                      <aside
                        style={{
                          borderRight: `${0.75 * effectiveScale}px solid ${guideBorder}`,
                          paddingRight: mm(2.6),
                          paddingTop: mm(0.8),
                          minHeight: mm(18),
                        }}
                      >
                        {(noteLbl !== '' || canEdit) && (
                          <div
                            className={`relative ${hoverEditClass}`}
                            title={canEdit ? 'Nhấp để sửa nhãn cột lề trái' : undefined}
                            onClick={(e) =>
                              startFormatLabelEdit(
                                e,
                                'usAcademicMarginTitle',
                                'GHI CHÚ MỤC',
                                'Nhãn lề ghi chú bên trái (để trống để ẩn)'
                              )
                            }
                            style={{
                              fontFamily: pairing.headingCss,
                              fontSize: pt(6.8),
                              fontWeight: 800,
                              letterSpacing: '0.09em',
                              textTransform: 'uppercase',
                              color: navyInk,
                              borderTop: `${1.5 * effectiveScale}px solid ${accentInk}`,
                              paddingTop: mm(1),
                              marginBottom: mm(1.4),
                              opacity: noteLbl === '' ? 0.45 : 1,
                            }}
                          >
                            {noteLbl || '(ẩn nhãn)'}
                            {renderFmtPopover('usAcademicMarginTitle', 'left')}
                          </div>
                        )}
                        {railNotes.length > 0 ? (
                          railNotes.map((item, rIdx) => (
                            <div
                              key={rIdx}
                              style={{
                                fontFamily: pairing.bodyCss,
                                fontSize: pt(7.4),
                                lineHeight: 1.38,
                                color: isBwPhotocopy ? '#222222' : '#475569',
                                marginBottom: mm(1.4),
                              }}
                            >
                              <span
                                style={{
                                  fontFamily: pairing.headingCss,
                                  fontWeight: 800,
                                  color: accentInk,
                                  marginRight: mm(0.8),
                                }}
                              >
                                §{rIdx + 1}
                              </span>
                              {item}
                            </div>
                          ))
                        ) : (
                          <div
                            style={{
                              fontFamily: pairing.bodyCss,
                              fontSize: pt(7.2),
                              fontStyle: 'italic',
                              color: isBwPhotocopy ? '#444444' : '#64748B',
                              lineHeight: 1.4,
                            }}
                          >
                            Lề ghi chú học thuật (Marginalia)
                          </div>
                        )}
                      </aside>
                      <div style={{ minWidth: 0 }}>{renderFragmentStream(bodyFrags)}</div>
                    </div>
                  </>
                );
              }

              if (tpl === 'swiss-grid') {
                // 12-column asymmetric Swiss Grid: 25% left axis (labels/numbers) | 75% right axis (content).
                // chapter, callout, and mcq already render their own aligned 25% | 75% grid internally.
                return page.fragments.map((frag, origIdx) => {
                  const isFirst =
                    origIdx === 0 ||
                    (origIdx === 1 && page.fragments[0]?.kind === 'pagebreak-marker');
                  if (
                    frag.kind === 'chapter' ||
                    frag.kind === 'opening-header' ||
                    frag.kind === 'pagebreak-marker' ||
                    frag.kind === 'callout' ||
                    frag.kind === 'mcq' ||
                    frag.kind === 'part6-header' ||
                    frag.kind === 'part6-passage' ||
                    frag.kind === 'part6-questions' ||
                    frag.kind === 'part7-header' ||
                    frag.kind === 'part7-cluster' ||
                    frag.kind === 'part7-passage' ||
                    frag.kind === 'part7-questions' ||
                    frag.kind === 'part7-end' ||
                    frag.kind === 'footnote-words'
                  ) {
                    return renderFragment(frag, origIdx, isFirst);
                  }
                  const leftCue =
                    frag.kind === 'h2'
                      ? `MỤC ${String(origIdx + 1).padStart(2, '0')}`
                      : frag.kind === 'table-slice'
                      ? 'DỮ LIỆU'
                      : frag.kind === 'example'
                      ? 'VÍ DỤ'
                      : '';
                  return (
                    <div
                      key={`swiss-row-${origIdx}`}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '25% 1fr',
                        gap: mm(4),
                        alignItems: 'start',
                      }}
                    >
                      <div
                        style={{
                          paddingTop: frag.kind === 'h2' ? mm(4.2) : mm(2.6),
                          fontFamily: pairing.headingCss,
                          fontSize: pt(7.2),
                          fontWeight: 800,
                          letterSpacing: '0.1em',
                          textTransform: 'uppercase',
                          color: isBwPhotocopy ? '#18181B' : '#E11D48',
                        }}
                      >
                        {leftCue}
                      </div>
                      <div style={{ minWidth: 0 }}>{renderFragment(frag, origIdx, isFirst)}</div>
                    </div>
                  );
                });
              }

              return renderFragmentStream(
                page.fragments.map((frag, origIdx) => ({ frag, origIdx }))
              );
            })()}
          </div>

          {/* ETS Footnote Glossary / WORDS bar — merges ALL footnote-words on this page into ONE unified box */}
          {(() => {
            const footnoteWordFrags = page.fragments.filter(
              (f): f is Extract<RenderedFragment, { kind: 'footnote-words' }> =>
                f.kind === 'footnote-words'
            );
            if (footnoteWordFrags.length === 0) return null;
            const sourceBlocks = footnoteWordFrags.map((f) => f.block);
            const mergedWordsBlock = mergeFootnoteWordsBlocks(sourceBlocks);
            return (
              <div
                style={{
                  boxSizing: 'border-box',
                  flexShrink: 0,
                  marginTop: 'auto',
                  paddingTop: `${8 * effectiveScale}px`,
                  marginBottom: 0,
                  width: '100%',
                  maxWidth: '100%',
                  overflow: 'hidden',
                }}
              >
                {renderFootnoteWordsBlock(
                  mergedWordsBlock,
                  `${page.pageNumber}-merged`,
                  true,
                  sourceBlocks
                )}
              </div>
            );
          })()}

          {/* Thai Visual Cheat Sheet self-score strip on MCQ pages */}
          {tpl === 'th-cheatsheet' &&
            page.fragments.some((f) => f.kind === 'mcq') && (() => {
              const titleLbl = getFmt('thCheatSelfScoreTitle', '✓ TỰ ĐÁNH GIÁ NHANH');
              const scorePrefixLbl = getFmt('thCheatSelfScorePrefix', 'Điểm của bạn: ___');
              return (
                <div
                  style={{
                    marginTop: mm(2.4),
                    marginBottom: mm(2),
                    padding: `${mm(1.4)} ${mm(3)}`,
                    backgroundColor: isBwPhotocopy ? '#FFFFFF' : '#FFF7ED',
                    border: `${1.5 * effectiveScale}px solid #0F172A`,
                    borderRadius: `${4 * effectiveScale}px`,
                    color: '#0F172A',
                    fontFamily: pairing.headingCss,
                    fontSize: pt(8.4),
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span
                    className={`relative ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa tiêu đề thanh tự đánh giá' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        'thCheatSelfScoreTitle',
                        '✓ TỰ ĐÁNH GIÁ NHANH',
                        'Tiêu đề khung tự đánh giá'
                      )
                    }
                    style={{ opacity: titleLbl === '' ? 0.45 : 1 }}
                  >
                    {titleLbl || '(ẩn nhãn)'}
                    {renderFmtPopover('thCheatSelfScoreTitle', 'left', true)}
                  </span>
                  <span
                    className={`relative ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa nhãn điểm số' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        'thCheatSelfScorePrefix',
                        'Điểm của bạn: ___',
                        'Nhãn điểm tự đánh giá'
                      )
                    }
                    style={{ fontVariantNumeric: 'tabular-nums', opacity: scorePrefixLbl === '' ? 0.45 : 1 }}
                  >
                    {scorePrefixLbl || '(ẩn)'} / {page.fragments.filter((f) => f.kind === 'mcq').length}
                    {renderFmtPopover('thCheatSelfScorePrefix', 'right', true)}
                  </span>
                </div>
              );
            })()}

          {/* China B optional quick answer strip at bottom of MCQ pages */}
          {tpl === 'china-b' &&
            config.chinaBQuickAnswerKey !== false &&
            page.fragments.some((f) => f.kind === 'mcq') && (() => {
              const stripTitle = getFmt('chinaBAnswerTitle', 'PHIẾU TRẢ LỜI NHANH');
              return (
                <div
                  style={{
                    marginTop: mm(2.5),
                    marginBottom: mm(2),
                    padding: `${mm(1.1)} ${mm(2.5)}`,
                    backgroundColor: '#1E293B',
                    color: '#FFFFFF',
                    fontFamily: pairing.labelSansCss,
                    fontSize: pt(7.8),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: mm(2),
                  }}
                >
                  <span
                    className={`relative ${hoverEditClass}`}
                    title={canEdit ? 'Nhấp để sửa tiêu đề phiếu trả lời nhanh' : undefined}
                    onClick={(e) =>
                      startFormatLabelEdit(
                        e,
                        'chinaBAnswerTitle',
                        'PHIẾU TRẢ LỜI NHANH',
                        'Tiêu đề phiếu trả lời nhanh'
                      )
                    }
                    style={{ fontWeight: 700, letterSpacing: '0.04em', opacity: stripTitle === '' ? 0.45 : 1 }}
                  >
                    {stripTitle || '(ẩn tiêu đề)'}
                    {renderFmtPopover('chinaBAnswerTitle', 'left', true)}
                  </span>
                  <span style={{ color: '#CBD5E1', fontVariantNumeric: 'tabular-nums' }}>
                    {page.fragments
                      .filter((f): f is Extract<RenderedFragment, { kind: 'mcq' }> => f.kind === 'mcq')
                      .map((f, mIdx) => {
                        const m = f.block.question.match(/^(?:Câu|Câu hỏi)\s+([^\s:.]+)/i);
                        const rawLbl =
                          f.block.customLabel !== undefined
                            ? f.block.customLabel
                            : m
                            ? m[1]
                            : String(mIdx + 1);
                        const numLbl = rawLbl
                          ? /^\d+$/.test(rawLbl)
                            ? rawLbl.padStart(2, '0')
                            : rawLbl
                          : String(mIdx + 1).padStart(2, '0');
                        return `${numLbl} [___]`;
                      })
                      .join(' · ')}
                  </span>
                </div>
              );
            })()}

          {page.showFooterNumber && page.folioNumber !== null && (() => {
            const isOuterRight = !isDuplex || page.side === 'recto';
            const customFolioVal = config.customPageNumbers?.[page.pageNumber];
            const hasCustomFolio = customFolioVal !== undefined;
            const effectiveFolio = hasCustomFolio ? customFolioVal : String(page.folioNumber);
            const isFolioHidden = hasCustomFolio && customFolioVal === '';
            const folioEditKey = `page-folio-${page.pageNumber}`;
            const isEditingFolio = editing?.key === folioEditKey;

            if (isFolioHidden && isPrintMode) return null;

            const openFolioEditor = (e: React.MouseEvent) => {
              if (!canEdit || !onUpdateConfig) return;
              startEdit(e, {
                key: folioEditKey,
                title: String(config.pageNumberStart ?? 1),
                body: hasCustomFolio ? customFolioVal : String(page.folioNumber),
                fieldLabels: {
                  title: 'Số bắt đầu đánh trang toàn tài liệu',
                  body: 'Số trang riêng trang này (để trống để ẩn)',
                },
                multiline: false,
                allowColorTag: false,
                extraActions:
                  hasCustomFolio || (config.pageNumberStart ?? 1) !== 1
                    ? [
                        {
                          label: 'Khôi phục mặc định',
                          onClick: () => {
                            const nextCustom = { ...(config.customPageNumbers || {}) };
                            delete nextCustom[page.pageNumber];
                            onUpdateConfig({
                              pageNumberStart: 1,
                              customPageNumbers: nextCustom,
                            });
                          },
                        },
                      ]
                    : undefined,
                onSave: ({ title, body }) => {
                  const parsedStart = parseInt((title ?? '').trim(), 10);
                  const nextStart =
                    !Number.isNaN(parsedStart) && parsedStart >= 0
                      ? parsedStart
                      : config.pageNumberStart ?? 1;
                  const trimmedBody = body.trim();
                  const nextCustom = { ...(config.customPageNumbers || {}) };
                  if (
                    trimmedBody === String(page.folioNumber) &&
                    nextStart === (config.pageNumberStart ?? 1)
                  ) {
                    delete nextCustom[page.pageNumber];
                  } else if (hasCustomFolio || trimmedBody !== String(page.folioNumber)) {
                    nextCustom[page.pageNumber] = trimmedBody;
                  }
                  onUpdateConfig({
                    pageNumberStart: nextStart,
                    customPageNumbers: nextCustom,
                  });
                },
              });
            };

            const renderFolioPopover = (alignSide: 'left' | 'right' | 'center' = 'right') => {
              if (!isEditingFolio || !editing) return null;
              const posStyle: React.CSSProperties =
                alignSide === 'right'
                  ? { right: 0 }
                  : alignSide === 'center'
                  ? { left: '50%', transform: 'translateX(-50%)' }
                  : { left: 0 };
              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    bottom: '100%',
                    marginBottom: 4,
                    ...posStyle,
                    width: 260,
                    zIndex: 60,
                  }}
                >
                  {renderInlineEditorBox(editing)}
                </div>
              );
            };

            if (isFolioHidden) {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.36),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent:
                      tpl === 'china-a' || tpl === 'th-kawaii' || !tpl
                        ? 'center'
                        : isOuterRight
                        ? 'flex-end'
                        : 'flex-start',
                  }}
                >
                  <span
                    title="Nhấp để khôi phục hoặc đổi số trang"
                    onClick={openFolioEditor}
                    className={`relative opacity-45 hover:opacity-100 ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(typo.metaPt - 0.5),
                      color: subTextCol,
                      padding: `0 ${mm(1.5)}`,
                    }}
                  >
                    (ẩn số trang)
                    {renderFolioPopover(
                      tpl === 'china-a' || tpl === 'th-kawaii' || !tpl
                        ? 'center'
                        : isOuterRight
                        ? 'right'
                        : 'left'
                    )}
                  </span>
                </div>
              );
            }

            const folioTitle = canEdit ? 'Nhấp để sửa số trang hoặc số bắt đầu đánh trang' : undefined;

            if (tpl === 'korea') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.36),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      minWidth: mm(5.6),
                      height: mm(5.6),
                      padding: `0 ${mm(1.2)}`,
                      borderRadius: '9999px',
                      border: `1px solid ${borderCol}`,
                      backgroundColor: '#F8FAFC',
                      color: primaryCol,
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(typo.metaPt - 0.4),
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'usa') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.42),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.5),
                      fontWeight: 800,
                      color: primaryCol,
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'china-a') {
              return (
                <div
                  className="absolute left-0 right-0 flex justify-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.42),
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(typo.metaPt),
                      color: '#7C6A52',
                    }}
                  >
                    — {effectiveFolio} —
                    {renderFolioPopover('center')}
                  </span>
                </div>
              );
            }
            if (tpl === 'canada') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.42),
                    paddingLeft: mm(Math.max(6, leftMarginMm * 0.45)),
                    paddingRight: mm(Math.max(6, rightMarginMm * 0.45)),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.4),
                      fontWeight: 700,
                      color: '#1E4D3B',
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'thailand') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      padding: `${mm(0.5)} ${mm(2.2)}`,
                      borderRadius: '9999px',
                      border: `${1.3 * effectiveScale}px solid #1E293B`,
                      backgroundColor: '#FFD166',
                      color: '#1E293B',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt),
                      fontWeight: 800,
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'us-academic') {
              const displayUsFolio = /^\d+$/.test(effectiveFolio)
                ? effectiveFolio.padStart(2, '0')
                : effectiveFolio;
              return (
                <div
                  className="absolute left-0 right-0 flex justify-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.38),
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.4),
                      fontWeight: 800,
                      color: isBwPhotocopy ? '#000000' : '#1E3A8A',
                      letterSpacing: '0.06em',
                    }}
                  >
                    — {displayUsFolio} —
                    {renderFolioPopover('center')}
                  </span>
                </div>
              );
            }
            if (tpl === 'swiss-grid') {
              const displaySwFolio = /^\d+$/.test(effectiveFolio)
                ? effectiveFolio.padStart(2, '0')
                : effectiveFolio;
              return (
                <div
                  className="absolute left-0 right-0 tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                  }}
                >
                  <div
                    style={{
                      borderTop: `${1 * effectiveScale}px solid #18181B`,
                      paddingTop: mm(1),
                      display: 'grid',
                      gridTemplateColumns: '25% 1fr',
                      gap: mm(4),
                      alignItems: 'center',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: pairing.headingCss,
                        fontSize: pt(typo.metaPt - 1),
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#52525B',
                      }}
                    >
                      {config.brandName || 'SWISS GRID'}
                    </span>
                    <div className="flex justify-end">
                      <span
                        title={folioTitle}
                        onClick={openFolioEditor}
                        className={`relative ${hoverEditClass}`}
                        style={{
                          fontFamily: pairing.headingCss,
                          fontSize: pt(typo.metaPt + 0.2),
                          fontWeight: 800,
                          color: '#18181B',
                        }}
                      >
                        <span style={{ color: isBwPhotocopy ? '#18181B' : '#E11D48', marginRight: mm(0.8) }}>
                          /
                        </span>
                        {displaySwFolio}
                        {renderFolioPopover('right')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }
            if (tpl === 'uk-editorial') {
              const dashCol = isBwPhotocopy ? '#111111' : '#B45309';
              return (
                <div
                  className="absolute left-0 right-0 flex justify-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.4),
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative inline-flex items-center gap-2 ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.2),
                      fontWeight: 700,
                      color: isBwPhotocopy ? '#000000' : '#163A32',
                    }}
                  >
                    <span style={{ color: dashCol }}>—</span>
                    {effectiveFolio}
                    <span style={{ color: dashCol }}>—</span>
                    {renderFolioPopover('center')}
                  </span>
                </div>
              );
            }
            if (tpl === 'th-shortnote') {
              const purpleInk = isBwPhotocopy ? '#111111' : '#6D28D9';
              const dotLineCol = isBwPhotocopy ? '#333333' : '#8B5CF6';
              return (
                <div
                  className="absolute left-0 right-0 flex items-center gap-2.5 tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    flexDirection: isOuterRight ? 'row' : 'row-reverse',
                  }}
                >
                  <div
                    aria-hidden="true"
                    style={{
                      flex: 1,
                      borderBottom: `${1.5 * effectiveScale}px dotted ${dotLineCol}`,
                    }}
                  />
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative shrink-0 ${hoverEditClass}`}
                    style={{
                      padding: `${mm(0.45)} ${mm(2.6)}`,
                      borderRadius: '9999px',
                      border: isBwPhotocopy ? `${1.5 * effectiveScale}px solid #111111` : 'none',
                      backgroundColor: isBwPhotocopy ? '#FFFFFF' : purpleInk,
                      color: isBwPhotocopy ? '#111111' : '#FFFFFF',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt),
                      fontWeight: 700,
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'th-comic') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      padding: `${mm(0.4)} ${mm(2.2)}`,
                      border: `${1.5 * effectiveScale}px solid #0F172A`,
                      boxShadow: `${2 * effectiveScale}px ${2 * effectiveScale}px 0px #0F172A`,
                      backgroundColor: '#FACC15',
                      color: '#0F172A',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt),
                      fontWeight: 800,
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'th-kawaii') {
              return (
                <div
                  className="absolute left-0 right-0 flex justify-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.3),
                  }}
                >
                  <div
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative flex items-center justify-center ${hoverEditClass}`}
                    style={{
                      minWidth: mm(12),
                      padding: `0 ${mm(2)}`,
                      height: mm(7.5),
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 48 30"
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                    >
                      <path
                        d="M11,26 H37 C41.4,26 45,22.5 45,18.2 C45,14.2 42,11 38,10.6 C36.5,5.5 31.8,2 26.2,2 C20,2 15,6.6 14.5,12.5 C13.8,12.3 13.1,12.2 12.4,12.2 C7.8,12.2 4,15.9 4,20.5 C4,23.6 7.2,26 11,26 Z"
                        fill="#FCE7F3"
                        stroke="#F9A8D4"
                        strokeWidth="2"
                      />
                    </svg>
                    <span
                      style={{
                        position: 'relative',
                        zIndex: 1,
                        marginTop: mm(0.8),
                        fontFamily: pairing.headingCss,
                        fontSize: pt(typo.metaPt - 0.3),
                        fontWeight: 700,
                        color: '#BE185D',
                      }}
                    >
                      {effectiveFolio}
                    </span>
                    {renderFolioPopover('center')}
                  </div>
                </div>
              );
            }
            if (tpl === 'th-cheatsheet') {
              const displayCheatFolio = /^\d+$/.test(effectiveFolio)
                ? effectiveFolio.padStart(2, '0')
                : effectiveFolio;
              return (
                <div
                  className="absolute left-0 right-0 flex items-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.32),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    flexDirection: isOuterRight ? 'row' : 'row-reverse',
                  }}
                >
                  <div
                    aria-hidden="true"
                    style={{
                      flex: 1,
                      height: `${2 * effectiveScale}px`,
                      backgroundColor: '#0F172A',
                    }}
                  />
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative shrink-0 ${hoverEditClass}`}
                    style={{
                      padding: `${mm(0.45)} ${mm(2.2)}`,
                      border: `${1.5 * effectiveScale}px solid #0F172A`,
                      borderRadius: `${3 * effectiveScale}px`,
                      backgroundColor: isBwPhotocopy ? '#4D4D4D' : '#EA580C',
                      color: '#FFFFFF',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.2),
                      fontWeight: 800,
                    }}
                  >
                    {displayCheatFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'th-comic-green') {
              const ink = isBwPhotocopy ? '#111111' : '#14532D';
              const bg = isBwPhotocopy ? '#262626' : '#15803D';
              const sh = isBwPhotocopy ? '#999999' : '#86EFAC';
              return (
                <div
                  className="absolute left-0 right-0 flex items-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.22),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    flexDirection: isOuterRight ? 'row' : 'row-reverse',
                    gap: `${6 * effectiveScale}px`,
                  }}
                >
                  <div
                    aria-hidden="true"
                    style={{
                      flex: 1,
                      borderBottom: `${1.2 * effectiveScale}px dashed ${sh}`,
                    }}
                  />
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative shrink-0 ${hoverEditClass}`}
                    style={{
                      padding: `${1 * effectiveScale}px ${7 * effectiveScale}px`,
                      border: `${1.5 * effectiveScale}px solid ${ink}`,
                      borderRadius: `${7 * effectiveScale}px`,
                      backgroundColor: bg,
                      boxShadow: `${2 * effectiveScale}px ${2 * effectiveScale}px 0px ${sh}`,
                      color: '#FFFFFF',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(Math.max(7.6, typo.metaPt)),
                      fontWeight: 800,
                      lineHeight: 1.2,
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'toeic-1012') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.38),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: 'center',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      color: '#333333',
                      fontFamily: pairing.bodyCss,
                      fontSize: pt(typo.metaPt),
                      fontWeight: 500,
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover('center')}
                  </span>
                </div>
              );
            }
            if (tpl === 'vn-textbook' || tpl === 'vn-university' || tpl === 'vn-exam') {
              const fCol = isBwPhotocopy
                ? '#222222'
                : tpl === 'vn-university'
                ? '#8C1D18'
                : tpl === 'vn-exam'
                ? '#0F5132'
                : '#0B5ED7';
              return (
                <div
                  className="absolute left-0 right-0 flex items-center justify-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.36),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      color: fCol,
                      fontFamily:
                        tpl === 'vn-university' ? pairing.bodyCss : pairing.headingCss,
                      fontSize: pt(typo.metaPt),
                      fontWeight: tpl === 'vn-exam' ? 700 : 600,
                      letterSpacing: '0.04em',
                    }}
                  >
                    — {effectiveFolio} —
                    {renderFolioPopover('center')}
                  </span>
                </div>
              );
            }
            if (tpl === 'th-classroom') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      padding: `${mm(0.3)} ${mm(2.2)}`,
                      borderRadius: mm(1),
                      border: `${1 * effectiveScale}px solid #1E463A`,
                      color: '#1E463A',
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt),
                      fontWeight: 700,
                    }}
                  >
                    Trang {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'finland') {
              return (
                <div
                  className="absolute left-0 right-0 flex items-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.4),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative inline-flex items-center gap-1.5 ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.2),
                      fontWeight: 700,
                      color: '#2A6F7B',
                    }}
                  >
                    {!isOuterRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: mm(1.3),
                          height: mm(1.3),
                          borderRadius: '9999px',
                          backgroundColor: '#D97736',
                        }}
                      />
                    )}
                    {effectiveFolio}
                    {isOuterRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: mm(1.3),
                          height: mm(1.3),
                          borderRadius: '9999px',
                          backgroundColor: '#D97736',
                        }}
                      />
                    )}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'denmark') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.4),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative inline-flex items-center gap-2 ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 0.4),
                      fontWeight: 600,
                      color: '#3E5641',
                    }}
                  >
                    {!isOuterRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: mm(3.5),
                          height: `${0.75 * effectiveScale}pt`,
                          backgroundColor: '#A4644B',
                        }}
                      />
                    )}
                    {effectiveFolio}
                    {isOuterRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: mm(3.5),
                          height: `${0.75 * effectiveScale}pt`,
                          backgroundColor: '#A4644B',
                        }}
                      />
                    )}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'belgium') {
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative ${hoverEditClass}`}
                    style={{
                      minWidth: mm(6.4),
                      padding: `${mm(0.4)} ${mm(1.8)}`,
                      textAlign: 'center',
                      backgroundColor: '#FBF9F5',
                      border: `${1.1 * effectiveScale}pt solid #18181B`,
                      borderRadius: mm(0.8),
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(typo.metaPt - 0.1),
                      fontWeight: 800,
                      color: '#18181B',
                    }}
                  >
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'brazil') {
              const brCaption = (config.seriesTitle || config.bookTitle || '').toLowerCase();
              return (
                <div
                  className="absolute left-0 right-0 flex items-center justify-between gap-3 tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.38),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    flexDirection: isOuterRight ? 'row' : 'row-reverse',
                  }}
                >
                  <span
                    className="truncate"
                    style={{
                      fontFamily: pairing.labelSansCss,
                      fontSize: pt(typo.metaPt - 0.5),
                      color: '#737373',
                      letterSpacing: '0.03em',
                    }}
                  >
                    {brCaption}
                  </span>
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative inline-flex items-center gap-2 shrink-0 ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontSize: pt(typo.metaPt + 1),
                      fontWeight: 700,
                      color: '#0E5A46',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: mm(4.5),
                        height: `${1.5 * effectiveScale}px`,
                        backgroundColor: '#D97706',
                      }}
                    />
                    {effectiveFolio}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (tpl === 'uk' || tpl === 'france' || tpl === 'sweden') {
              const dashCol = tpl === 'uk' ? '#8C2D19' : tpl === 'france' ? '#B91C1C' : '#C07A5B';
              const numCol = tpl === 'uk' ? '#002147' : tpl === 'france' ? '#1E1B18' : '#7C8C80';
              return (
                <div
                  className="absolute left-0 right-0 flex justify-center tabular-nums"
                  style={{ bottom: mm(folioBottomRefMm * 0.42) }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative inline-flex items-center gap-1.5 ${hoverEditClass}`}
                    style={{
                      fontFamily: pairing.headingCss,
                      fontStyle: tpl === 'france' ? 'italic' : 'normal',
                      fontSize: pt(typo.metaPt + 0.4),
                      color: numCol,
                    }}
                  >
                    <span style={{ color: dashCol }}>{tpl === 'sweden' ? '·' : '—'}</span>
                    <span>{effectiveFolio}</span>
                    <span style={{ color: dashCol }}>{tpl === 'sweden' ? '·' : '—'}</span>
                    {renderFolioPopover('center')}
                  </span>
                </div>
              );
            }
            if (tpl === 'germany') {
              return (
                <div
                  className="absolute left-0 right-0 flex items-center tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.34),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    title={folioTitle}
                    onClick={openFolioEditor}
                    className={`relative inline-flex items-center gap-2 ${hoverEditClass}`}
                  >
                    {isOuterRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: mm(5),
                          height: `${2 * effectiveScale}px`,
                          backgroundColor: '#D92B2B',
                        }}
                      />
                    )}
                    <span
                      style={{
                        minWidth: mm(6.2),
                        padding: `${mm(0.4)} ${mm(1.8)}`,
                        backgroundColor: '#111111',
                        color: '#FACC15',
                        fontFamily: pairing.headingCss,
                        fontSize: pt(typo.metaPt),
                        fontWeight: 800,
                        textAlign: 'center',
                      }}
                    >
                      {effectiveFolio}
                    </span>
                    {!isOuterRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: mm(5),
                          height: `${2 * effectiveScale}px`,
                          backgroundColor: '#D92B2B',
                        }}
                      />
                    )}
                    {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                  </span>
                </div>
              );
            }
            if (
              tpl === 'switzerland' ||
              tpl === 'singapore' ||
              tpl === 'italy' ||
              tpl === 'spain' ||
              tpl === 'australia' ||
              tpl === 'netherlands' ||
              tpl === 'taiwan' ||
              tpl === 'india'
            ) {
              const fCol =
                tpl === 'switzerland'
                  ? '#09090B'
                  : tpl === 'singapore'
                  ? '#0F766E'
                  : tpl === 'italy'
                  ? '#1C1917'
                  : tpl === 'spain'
                  ? '#1E4E8C'
                  : tpl === 'australia'
                  ? '#0B6E75'
                  : tpl === 'netherlands'
                  ? '#EA580C'
                  : tpl === 'taiwan'
                  ? '#2F4858'
                  : '#1E3A8A';
              const mark =
                tpl === 'switzerland'
                  ? '/'
                  : tpl === 'italy'
                  ? '+'
                  : tpl === 'spain' || tpl === 'india'
                  ? '◆'
                  : tpl === 'taiwan'
                  ? '|'
                  : '';
              const markCol =
                tpl === 'switzerland'
                  ? '#E11D2E'
                  : tpl === 'italy'
                  ? '#B45338'
                  : tpl === 'spain'
                  ? '#C85A32'
                  : tpl === 'taiwan'
                  ? '#9B5B44'
                  : '#D97706';
              const showTopRule = tpl === 'singapore' || tpl === 'italy' || tpl === 'india';
              const ruleCol = tpl === 'singapore' ? '#99F6E4' : tpl === 'italy' ? '#D6CEC2' : '#C7D2FE';
              return (
                <div
                  className="absolute left-0 right-0 flex tabular-nums"
                  style={{
                    bottom: mm(folioBottomRefMm * 0.38),
                    paddingLeft: mm(leftMarginMm),
                    paddingRight: mm(rightMarginMm),
                    justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    className="w-full flex items-center"
                    style={{
                      borderTop: showTopRule ? `${0.6 * effectiveScale}pt solid ${ruleCol}` : undefined,
                      paddingTop: showTopRule ? mm(1.4) : 0,
                      justifyContent: isOuterRight ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <span
                      title={folioTitle}
                      onClick={openFolioEditor}
                      className={`relative inline-flex items-center gap-1.5 ${hoverEditClass}`}
                      style={{
                        fontFamily:
                          tpl === 'netherlands' || tpl === 'switzerland'
                            ? pairing.labelSansCss
                            : pairing.headingCss,
                        fontSize: pt(typo.metaPt + (tpl === 'italy' || tpl === 'taiwan' ? 0.5 : 0.1)),
                        fontWeight: tpl === 'italy' || tpl === 'taiwan' ? 600 : 800,
                        color: fCol,
                      }}
                    >
                      {tpl === 'australia' && (
                        <span
                          aria-hidden="true"
                          style={{
                            width: mm(4),
                            height: `${2 * effectiveScale}px`,
                            backgroundColor: '#E07A5F',
                          }}
                        />
                      )}
                      {mark && <span style={{ color: markCol }}>{mark}</span>}
                      <span>{tpl === 'netherlands' ? `[ ${effectiveFolio} ]` : effectiveFolio}</span>
                      {renderFolioPopover(isOuterRight ? 'right' : 'left')}
                    </span>
                  </div>
                </div>
              );
            }
            return (
              <div
                className="absolute left-0 right-0 flex justify-center tabular-nums"
                style={{
                  bottom: mm(folioBottomRefMm * 0.42),
                }}
              >
                <span
                  title={folioTitle}
                  onClick={openFolioEditor}
                  className={`relative ${hoverEditClass}`}
                  style={{
                    fontFamily: pairing.bodyCss,
                    fontSize: pt(typo.metaPt),
                    color: subTextCol,
                  }}
                >
                  {effectiveFolio}
                  {renderFolioPopover('center')}
                </span>
              </div>
            );
          })()}
        </div>
      )}
      {!isPrintMode && (
        <input
          ref={imageUploadInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            const cb = pendingImageUploadCbRef.current;
            pendingImageUploadCbRef.current = null;
            if (file && cb) {
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  cb(reader.result);
                }
              };
              reader.readAsDataURL(file);
            }
            e.target.value = '';
          }}
        />
      )}
    </div>
  );
};
