import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Columns2,
  Eye,
  FileText,
  Minus,
  Palette,
  PanelLeft,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Ruler,
  SeparatorHorizontal,
  SlidersHorizontal,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AVAILABLE_FONTS, resolveEffectiveFontPairing } from '../data/presets';
import { BookConfig, PaginatedPage, PaginationResult, ParsedManuscript } from '../types/typesetting';
import { BookPageRenderer } from './BookPageRenderer';

export type StudioSplitMode = 'split' | 'editor' | 'preview';

interface PreviewCanvasProps {
  pagination: PaginationResult;
  parsed: ParsedManuscript;
  config: BookConfig;
  onUpdateConfig: (next: Partial<BookConfig>) => void;
  onUpdateBlockLines: (lineStart: number, lineEnd: number, newLines: string[]) => void;
  isSplitView?: boolean;
  splitMode?: StudioSplitMode;
  onChangeSplitMode?: (mode: StudioSplitMode) => void;
  onToggleConfig?: () => void;
  isConfigOpen?: boolean;
}

export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  pagination,
  parsed,
  config,
  onUpdateConfig,
  onUpdateBlockLines,
  isSplitView = false,
  splitMode = 'split',
  onChangeSplitMode,
  onToggleConfig,
  isConfigOpen = false,
}) => {
  const [viewLayout, setViewLayout] = useState<'single' | 'spread'>(
    isSplitView ? 'single' : 'spread'
  );
  const [zoom, setZoom] = useState<number>(isSplitView ? 0.68 : 0.78);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const isAutoPageBreak = (config.pageBreakMode ?? 'manual') === 'auto';
  const isBwPrintPreview = config.printPurpose === 'bw-photocopy';
  const effectivePairing = resolveEffectiveFontPairing(config);
  const fontCategories = [
    'Sans-serif (Hiện đại)',
    'Serif (Học thuật / Cổ điển)',
    'Viết tay / Sáng tạo',
    'Đơn cách (Kỹ thuật)',
  ] as const;
  const fontSizePresets = [8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 15, 16, 18, 20];
  const lineHeightPresets = [1.25, 1.3, 1.35, 1.4, 1.45, 1.5, 1.55, 1.6, 1.7, 1.8];
  const adjustFontSize = (delta: number) => {
    const next = Math.min(20, Math.max(8, Math.round((config.fontSizePt + delta) * 2) / 2));
    onUpdateConfig({ fontSizePt: next });
  };
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Build spreads: Page 1 (cover) solo on right, then pairs [2,3], [4,5], ...
  const spreads = useMemo(() => {
    const result: PaginatedPage[][] = [];
    const pages = pagination.pages;
    if (pages.length === 0) return result;
    result.push([pages[0]]);
    for (let i = 1; i < pages.length; i += 2) {
      if (i + 1 < pages.length) {
        result.push([pages[i], pages[i + 1]]);
      } else {
        result.push([pages[i]]);
      }
    }
    return result;
  }, [pagination.pages]);

  const jumpToChapter = (chapterIndex: number) => {
    const targetPage = pagination.pages.find(
      (p) => p.kind === 'chapter-opener' && p.chapterIndex === chapterIndex
    );
    if (targetPage && pageRefs.current[targetPage.pageNumber]) {
      pageRefs.current[targetPage.pageNumber]?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-zinc-100 h-full overflow-hidden no-print">
      {/* Workspace Toolbar */}
      <div className="bg-white border-b border-zinc-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 text-xs text-zinc-600 tabular-nums min-w-0">
          {splitMode === 'preview' && onToggleConfig && (
            <button
              type="button"
              onClick={onToggleConfig}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isConfigOpen
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
              }`}
              title="Mở hoặc đóng bảng thông số xuất bản"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Cấu hình
            </button>
          )}
          <span className="font-semibold text-zinc-900 whitespace-nowrap">
            Xem trước · {pagination.pages.length} trang
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="whitespace-nowrap hidden sm:inline">
            {config.paperSize} ({pagination.dimensions.widthMm}×{pagination.dimensions.heightMm}mm)
          </span>
          <span aria-hidden="true" className="hidden 2xl:inline">·</span>
          <span className="whitespace-nowrap hidden 2xl:inline">
            Khoảng trắng TB: {pagination.whitespaceRatioPct}%
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {parsed.chapters.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                const idx = parseInt(e.target.value, 10);
                if (!Number.isNaN(idx)) jumpToChapter(idx);
              }}
              className="px-2 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-800 max-w-[155px] truncate"
            >
              <option value="" disabled>
                Đi tới chương...
              </option>
              {parsed.chapters.map((ch) => (
                <option key={ch.blockId} value={ch.index}>
                  {ch.label}: {ch.title}
                </option>
              ))}
            </select>
          )}

          {/* Split / Focus Layout Switcher (Desktop) */}
          {onChangeSplitMode && (
            <div className="hidden lg:flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-md">
              <button
                type="button"
                onClick={() => onChangeSplitMode('split')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  splitMode === 'split'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="Chia đôi màn hình: Bên trái nhập, bên phải xem trước"
              >
                <PanelLeft className="w-3.5 h-3.5" />
                Chia đôi
              </button>
              <button
                type="button"
                onClick={() => onChangeSplitMode('editor')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  splitMode === 'editor'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="Mở rộng toàn màn hình khung nhập"
              >
                <PenLine className="w-3.5 h-3.5" />
                Chỉ nhập
              </button>
              <button
                type="button"
                onClick={() => onChangeSplitMode('preview')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  splitMode === 'preview'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="Mở rộng toàn màn hình khung xem trước"
              >
                <Eye className="w-3.5 h-3.5" />
                Chỉ xem
              </button>
            </div>
          )}

          {/* Page View Mode Segmented Control */}
          <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-md">
            <button
              type="button"
              onClick={() => setViewLayout('single')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewLayout === 'single'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
              title="Xem từng trang dọc"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">1 trang</span>
            </button>
            <button
              type="button"
              onClick={() => setViewLayout('spread')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewLayout === 'spread'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
              title="Xem 2 trang đối mặt"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Đối mặt</span>
            </button>
          </div>

          {/* Color <-> B&W Print-Safe Preview Switch */}
          <div
            className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-md"
            title="Chuyển đổi trực tiếp giữa Bản màu và Bản in trắng đen (B&W Print Safe) đồng bộ khi xuất PDF/In"
          >
            <button
              type="button"
              onClick={() => onUpdateConfig({ printPurpose: 'screen-color' })}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !isBwPrintPreview
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Màu</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateConfig({ printPurpose: 'bw-photocopy' })}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isBwPrintPreview
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">In B&amp;W</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateConfig({ pageBreakMode: isAutoPageBreak ? 'manual' : 'auto' })
            }
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isAutoPageBreak
                ? 'bg-blue-50 text-blue-900 border-blue-300'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
            title={
              isAutoPageBreak
                ? 'Đang bật tự động ngắt trang theo khổ giấy & đầu chương. Bấm để tắt về chế độ chỉ ngắt theo [Ngắt trang].'
                : 'Đang tắt tự động ngắt trang (chỉ ngắt khi có code [Ngắt trang]). Bấm để bật lại tính năng tự động ngắt trang.'
            }
          >
            <SeparatorHorizontal className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">
              Tự ngắt trang: {isAutoPageBreak ? 'Bật' : 'Tắt'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showGuides
                ? 'bg-blue-50 text-blue-900 border-blue-300'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
            title={`Hiện hoặc ẩn khung khổ giấy ${config.paperSize} và đường canh ngắt trang`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Khung {config.paperSize}</span>
          </button>

          {/* Zoom Controls */}
          <div className="flex items-center gap-0.5 border border-zinc-200 rounded-md bg-white px-1 py-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, Math.round((z - 0.08) * 100) / 100))}
              className="p-0.5 text-zinc-600 hover:text-zinc-900 cursor-pointer"
              title="Thu nhỏ"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-zinc-800 px-1 min-w-[40px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.25, Math.round((z + 0.08) * 100) / 100))}
              className="p-0.5 text-zinc-600 hover:text-zinc-900 cursor-pointer"
              title="Phóng to"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Always-Visible Quick Typography Bar (Font chữ, Cỡ chữ & Giãn dòng) */}
      <div className="bg-zinc-50 border-b border-zinc-200 px-4 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 shrink-0">
        {/* Heading Font */}
        <div className="flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" />
          <label
            htmlFor="quick-heading-font"
            className="text-[11px] font-semibold text-zinc-600 whitespace-nowrap"
          >
            Font tiêu đề:
          </label>
          <select
            id="quick-heading-font"
            value={effectivePairing.headingFont}
            onChange={(e) => onUpdateConfig({ customHeadingFont: e.target.value })}
            style={{ fontFamily: effectivePairing.headingCss }}
            className="px-2 py-1 text-xs font-medium text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] max-w-[165px] cursor-pointer"
            title="Đổi font chữ cho tiêu đề chương, đề mục và nhãn"
          >
            {fontCategories.map((cat) => (
              <optgroup key={cat} label={cat}>
                {AVAILABLE_FONTS.filter((f) => f.category === cat).map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Body Font */}
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="quick-body-font"
            className="text-[11px] font-semibold text-zinc-600 whitespace-nowrap"
          >
            Font nội dung:
          </label>
          <select
            id="quick-body-font"
            value={effectivePairing.bodyFont}
            onChange={(e) => onUpdateConfig({ customBodyFont: e.target.value })}
            style={{ fontFamily: effectivePairing.bodyCss }}
            className="px-2 py-1 text-xs font-medium text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] max-w-[165px] cursor-pointer"
            title="Đổi font chữ cho toàn bộ nội dung văn bản, bảng và đề thi"
          >
            {fontCategories.map((cat) => (
              <optgroup key={cat} label={cat}>
                {AVAILABLE_FONTS.filter((f) => f.category === cat).map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {(config.customHeadingFont || config.customBodyFont) && (
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({ customHeadingFont: undefined, customBodyFont: undefined })
              }
              className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded transition-colors cursor-pointer"
              title="Khôi phục cặp font mặc định của mẫu bố cục"
              aria-label="Khôi phục font mặc định"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="h-4 w-px bg-zinc-200 hidden sm:block" aria-hidden="true" />

        {/* Font Size Stepper + Direct Select */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-zinc-600 whitespace-nowrap">
            Cỡ chữ:
          </span>
          <div className="inline-flex items-center bg-white border border-zinc-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => adjustFontSize(-0.5)}
              disabled={config.fontSizePt <= 8}
              className="px-1.5 py-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              title="Giảm cỡ chữ 0.5pt"
              aria-label="Giảm cỡ chữ"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <select
              value={
                fontSizePresets.includes(config.fontSizePt)
                  ? String(config.fontSizePt)
                  : String(config.fontSizePt)
              }
              onChange={(e) => onUpdateConfig({ fontSizePt: parseFloat(e.target.value) })}
              className="px-1.5 py-1 text-xs font-mono tabular-nums font-semibold text-zinc-900 bg-white border-x border-zinc-200 focus:outline-none cursor-pointer"
              title="Chọn cỡ chữ nội dung (8pt – 20pt)"
              aria-label="Cỡ chữ"
            >
              {!fontSizePresets.includes(config.fontSizePt) && (
                <option value={String(config.fontSizePt)}>{config.fontSizePt}pt</option>
              )}
              {fontSizePresets.map((ptVal) => (
                <option key={ptVal} value={String(ptVal)}>
                  {ptVal}pt
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => adjustFontSize(0.5)}
              disabled={config.fontSizePt >= 20}
              className="px-1.5 py-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              title="Tăng cỡ chữ 0.5pt"
              aria-label="Tăng cỡ chữ"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Line Height Quick Select */}
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="quick-line-height"
            className="text-[11px] font-semibold text-zinc-600 whitespace-nowrap"
          >
            Giãn dòng:
          </label>
          <select
            id="quick-line-height"
            value={String(Number(config.lineHeight.toFixed(2)))}
            onChange={(e) => onUpdateConfig({ lineHeight: parseFloat(e.target.value) })}
            className="px-2 py-1 text-xs font-mono tabular-nums font-medium text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] cursor-pointer"
            title="Chỉnh độ giãn dòng cho toàn bộ văn bản"
          >
            {!lineHeightPresets.includes(Number(config.lineHeight.toFixed(2))) && (
              <option value={String(Number(config.lineHeight.toFixed(2)))}>
                {config.lineHeight.toFixed(2)}×
              </option>
            )}
            {lineHeightPresets.map((lh) => (
              <option key={lh} value={String(lh)}>
                {lh.toFixed(2)}×
              </option>
            ))}
          </select>
        </div>

        <div className="h-4 w-px bg-zinc-200 hidden sm:block" aria-hidden="true" />

        {/* Starting Page Number Control */}
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="quick-page-start"
            className="text-[11px] font-semibold text-zinc-600 whitespace-nowrap"
          >
            Trang bắt đầu:
          </label>
          <div className="inline-flex items-center bg-white border border-zinc-200 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  pageNumberStart: Math.max(1, (config.pageNumberStart ?? 1) - 1),
                })
              }
              disabled={(config.pageNumberStart ?? 1) <= 1}
              className="px-1.5 py-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer"
              title="Giảm số trang bắt đầu"
              aria-label="Giảm số trang bắt đầu"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              id="quick-page-start"
              type="number"
              min={0}
              max={9999}
              value={config.pageNumberStart ?? 1}
              onChange={(e) => {
                const raw = parseInt(e.target.value, 10);
                if (!Number.isNaN(raw)) {
                  onUpdateConfig({ pageNumberStart: Math.max(0, Math.min(9999, raw)) });
                }
              }}
              className="w-[50px] px-1 py-1 text-xs font-mono tabular-nums font-semibold text-center text-zinc-900 bg-white border-x border-zinc-200 focus:outline-none focus:bg-blue-50/40"
              title="Nhập số trang bắt đầu của giáo trình (vd: 1, 5, 21, 101...)"
              aria-label="Số trang bắt đầu của giáo trình"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateConfig({
                  pageNumberStart: Math.min(9999, (config.pageNumberStart ?? 1) + 1),
                })
              }
              className="px-1.5 py-1 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
              title="Tăng số trang bắt đầu"
              aria-label="Tăng số trang bắt đầu"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {(config.pageNumberStart ?? 1) !== 1 && (
            <button
              type="button"
              onClick={() => onUpdateConfig({ pageNumberStart: 1 })}
              className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded transition-colors cursor-pointer"
              title="Đặt lại số trang bắt đầu về 1"
              aria-label="Đặt lại số trang bắt đầu về 1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Dedicated Part 6 Teaching & Note-Taking Line Spacing Control */}
        {parsed.counts.part6Sets > 0 && (() => {
          const p6Val = Number((config.part6LineHeight ?? 2.45).toFixed(2));
          const p6Presets = [
            { v: 1.6, label: '1.60× (Gọn)' },
            { v: 1.85, label: '1.85× (Chuẩn đề)' },
            { v: 2.1, label: '2.10× (Thoáng nhẹ)' },
            { v: 2.45, label: '2.45× (Dạy & ghi chú)' },
            { v: 2.75, label: '2.75× (Ghi chú rộng)' },
            { v: 3.1, label: '3.10× (Ghi chú 2 dòng)' },
          ];
          const hasCustomP6 = !p6Presets.some((p) => Math.abs(p.v - p6Val) < 0.01);
          return (
            <>
              <div className="h-4 w-px bg-zinc-200 hidden sm:block" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="quick-part6-line-height"
                  className="text-[11px] font-semibold text-[#1E3A5F] whitespace-nowrap"
                >
                  Giãn dòng P6:
                </label>
                <select
                  id="quick-part6-line-height"
                  value={String(p6Val)}
                  onChange={(e) =>
                    onUpdateConfig({ part6LineHeight: parseFloat(e.target.value) })
                  }
                  className="px-2 py-1 text-xs font-mono tabular-nums font-semibold text-[#1E3A5F] bg-blue-50/70 border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] cursor-pointer"
                  title="Chỉnh khoảng giãn dòng riêng cho đoạn văn TOEIC Part 6 để tiện giảng dạy và ghi chú"
                >
                  {hasCustomP6 && (
                    <option value={String(p6Val)}>{p6Val.toFixed(2)}× (Tùy chỉnh)</option>
                  )}
                  {p6Presets.map((p) => (
                    <option key={p.v} value={String(p.v)}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          );
        })()}

        {/* Dedicated Part 7 Reading Line Spacing Control */}
        {parsed.counts.part7Sets > 0 && (() => {
          const p7Default = Math.round(Math.max(1.42, config.lineHeight * 0.95) * 100) / 100;
          const p7Val = Number((config.part7LineHeight ?? p7Default).toFixed(2));
          const p7Presets = [
            { v: 1.25, label: '1.25× (Gọn tiết kiệm trang)' },
            { v: 1.45, label: '1.45× (Chuẩn ETS)' },
            { v: 1.65, label: '1.65× (Thoáng dễ đọc)' },
            { v: 1.9, label: '1.90× (Dạy & ghi chú)' },
            { v: 2.2, label: '2.20× (Ghi chú rộng)' },
            { v: 2.5, label: '2.50× (Ghi chú rất rộng)' },
          ];
          const hasCustomP7 = !p7Presets.some((p) => Math.abs(p.v - p7Val) < 0.01);
          return (
            <>
              <div className="h-4 w-px bg-zinc-200 hidden sm:block" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="quick-part7-line-height"
                  className="text-[11px] font-semibold text-[#1E3A5F] whitespace-nowrap"
                >
                  Giãn dòng P7:
                </label>
                <select
                  id="quick-part7-line-height"
                  value={String(p7Val)}
                  onChange={(e) =>
                    onUpdateConfig({ part7LineHeight: parseFloat(e.target.value) })
                  }
                  className="px-2 py-1 text-xs font-mono tabular-nums font-semibold text-[#1E3A5F] bg-emerald-50/70 border border-emerald-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F] cursor-pointer"
                  title="Chỉnh khoảng giãn dòng riêng cho bài đọc TOEIC Part 7"
                >
                  {hasCustomP7 && (
                    <option value={String(p7Val)}>{p7Val.toFixed(2)}× (Tùy chỉnh)</option>
                  )}
                  {p7Presets.map((p) => (
                    <option key={p.v} value={String(p.v)}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          );
        })()}
      </div>

      {/* Scrollable Page Canvas */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto p-5 md:p-7 space-y-8"
      >
        {pagination.pages.length <= 1 && parsed.blocks.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-16">
            <BookOpen className="w-10 h-10 text-zinc-400 mb-3" />
            <h3 className="text-base font-semibold text-zinc-900">
              Chưa có nội dung bản thảo
            </h3>
            <p className="text-sm text-zinc-500 mt-1">
              Nhập hoặc dán văn bản ở khung bên trái, hoặc mở Cấu hình để chọn bản mẫu có sẵn.
            </p>
          </div>
        ) : viewLayout === 'single' ? (
          <div className="flex flex-col items-center gap-8">
            {pagination.pages.map((page) => (
              <div
                key={page.pageNumber}
                ref={(el) => {
                  pageRefs.current[page.pageNumber] = el;
                }}
                className="flex flex-col items-center"
              >
                <BookPageRenderer
                  page={page}
                  dimensions={pagination.dimensions}
                  config={config}
                  scale={zoom}
                  showGuides={showGuides}
                  onUpdateConfig={onUpdateConfig}
                  onUpdateBlockLines={onUpdateBlockLines}
                />
                <div className="mt-2 text-[11px] text-zinc-500 tabular-nums">
                  Trang vật lý {page.pageNumber}
                  {page.folioNumber !== null ? ` · Số trang in: ${page.folioNumber}` : ''}
                  {' · '}
                  {page.kind === 'cover'
                    ? page.fragments.length === 0
                      ? 'Trang bìa'
                      : 'Trang mở đầu chuyên đề'
                    : page.kind === 'blank-verso'
                    ? 'Trang trắng'
                    : page.kind === 'chapter-opener'
                    ? page.fragments.some((f) => f.kind === 'opening-header')
                      ? 'Mở đầu chuyên đề (ẩn Running Header)'
                      : 'Mở đầu chương (ẩn Running Header)'
                    : page.side === 'recto'
                    ? 'Trang lẻ (Recto)'
                    : 'Trang chẵn (Verso)'}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center gap-10">
            {spreads.map((pair, sIdx) => (
              <div key={sIdx} className="flex flex-col items-center">
                <div className="flex items-start justify-center gap-1.5 md:gap-2">
                  {pair.length === 1 && pair[0].kind === 'cover' ? (
                    <div
                      ref={(el) => {
                        pageRefs.current[pair[0].pageNumber] = el;
                      }}
                    >
                      <BookPageRenderer
                        page={pair[0]}
                        dimensions={pagination.dimensions}
                        config={config}
                        scale={zoom}
                        showGuides={showGuides}
                        onUpdateConfig={onUpdateConfig}
                        onUpdateBlockLines={onUpdateBlockLines}
                      />
                    </div>
                  ) : (
                    pair.map((page) => (
                      <div
                        key={page.pageNumber}
                        ref={(el) => {
                          pageRefs.current[page.pageNumber] = el;
                        }}
                      >
                        <BookPageRenderer
                          page={page}
                          dimensions={pagination.dimensions}
                          config={config}
                          scale={zoom}
                          showGuides={showGuides}
                          onUpdateConfig={onUpdateConfig}
                          onUpdateBlockLines={onUpdateBlockLines}
                        />
                      </div>
                    ))
                  )}
                </div>
                <div className="mt-2 text-[11px] text-zinc-500 tabular-nums">
                  {pair.length === 2
                    ? `Tay sách ${pair[0].pageNumber}–${pair[1].pageNumber} (${
                        pair[0].side === 'verso' ? 'Verso' : 'Recto'
                      } / ${pair[1].side === 'recto' ? 'Recto' : 'Verso'})`
                    : pair[0].kind === 'cover'
                    ? pair[0].fragments.length === 0
                      ? 'Trang bìa (Trang 1)'
                      : 'Trang mở đầu chuyên đề (Trang 1)'
                    : `Trang ${pair[0].pageNumber}`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
