import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Filter,
  Printer,
} from 'lucide-react';
import { inspectDocxBuildSummary } from '../engine/docxExporter';
import {
  formatPageSelectionLabel,
  generateHtmlCssExport,
  generateInputGuideFile,
  generateLatexExport,
  generateStyledMarkdownExport,
  parsePageSelectionSpec,
} from '../engine/exporters';
import {
  BookConfig,
  ExportFormat,
  PaginationResult,
  ParsedManuscript,
} from '../types/typesetting';

interface ExportStudioProps {
  manuscript: string;
  parsed: ParsedManuscript;
  pagination: PaginationResult;
  config: BookConfig;
  onChangeFormat: (fmt: ExportFormat) => void;
  onPrintPdf: () => void;
  onNativePrint?: () => void;
  onExportDocx?: () => void;
  isExportingPdf?: boolean;
  isExportingDocx?: boolean;
  pdfProgressLabel?: string | null;
}

type StudioView = ExportFormat | 'Hướng dẫn nhập liệu';

const FORMAT_TABS: { id: StudioView; ext: string; mime: string; note: string }[] = [
  {
    id: 'Word (.docx)',
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    note: 'Tệp Microsoft Word (.docx) chuẩn A4 (lề 1.8/1.6 cm), font Be Vietnam Pro, bảng màu 3 tông Navy–Teal–Amber, tự chuẩn hóa lỗi copy-paste, từ vựng dạng danh sách treo 0.5 cm và chống đứt hàng/chống mồ côi.',
  },
  {
    id: 'HTML+CSS in PDF',
    ext: 'html',
    mime: 'text/html;charset=utf-8',
    note: 'Tệp HTML độc lập hỗ trợ chọn xuất toàn bộ hoặc chỉ những trang cần xuất (VD: 2-4 hoặc 1, 3, 6), giữ nguyên @page chuẩn kích thước, thead lặp tiêu đề, print-color-adjust: exact và nút In / Lưu PDF.',
  },
  {
    id: 'LaTeX',
    ext: 'tex',
    mime: 'application/x-tex;charset=utf-8',
    note: 'Preamble có titlepage, \\clubpenalty=10000, \\widowpenalty=10000, \\displaywidowpenalty=10000, geometry đối xứng, \\Needspace{5\\baselineskip}, tcolorbox và longtable.',
  },
  {
    id: 'Markdown / Word & InDesign',
    ext: 'md',
    mime: 'text/markdown;charset=utf-8',
    note: 'Không dòng trống liên tiếp; gắn thẻ [CHAPTER], [H1], [H2], [BODY], [LIST], [BOX-TITLE], [BOX-BODY], [CAPTION], [PAGE-BREAK], [KEEP-TOGETHER-START/END] kèm bảng thông số Style.',
  },
  {
    id: 'Hướng dẫn nhập liệu',
    ext: 'md',
    mime: 'text/markdown;charset=utf-8',
    note: 'Tài liệu hướng dẫn cú pháp nhập liệu, đổi màu chữ, tạo hộp tóm tắt, bảng dài, công thức, câu trắc nghiệm và mẫu khởi tạo nhanh.',
  },
];

const DOCX_SPEC_RULES = [
  'Khổ giấy A4 dọc (21 × 29.7 cm), lề Trên/Dưới 1.8 cm · Trái/Phải 1.6 cm, Footer tự đánh số "Trang X / Y".',
  'Font đồng nhất Be Vietnam Pro hỗ trợ đầy đủ tiếng Việt; 3 tông màu Navy (#1E3A5F), Teal (#0F766E), Amber (#D97706) an toàn khi in đen trắng.',
  'Tự chuẩn hóa copy-paste: tách chữ dính "Tiếng AnhTiếng Việt", bỏ ký tự thừa "\\", xóa gạch/số lỗi trước header bảng, tách lượt chat gộp dấu "/".',
  'Bảng bài đọc 50% EN | 50% VI: lặp header đầu trang, zebra #FFFFFF / #F8FAFC, tắt toàn bộ viền đen khung ngoài.',
  'Câu hỏi & Giải thích: làm nổi bật đáp án đúng (#ECFDF5 + chữ xanh #065F46 + ✓) kèm hộp Giải thích nền kem #FFFBEB viền trái 3 pt ngay bên dưới.',
  'Ghi chú Từ vựng trình bày 100% dạng danh sách thụt lề treo 0.5 cm (không dùng bảng), trích dẫn nguồn in nghiêng màu xám nhạt 8.5 pt.',
  'Chống vỡ trang toàn diện: mỗi Đoạn mới sang trang mới, keepWithNext cho tiêu đề/nhãn, cantSplit cho mọi hàng bảng.',
];

export const ExportStudio: React.FC<ExportStudioProps> = ({
  manuscript,
  parsed,
  pagination,
  config,
  onChangeFormat,
  onPrintPdf,
  onNativePrint,
  onExportDocx,
  isExportingPdf = false,
  isExportingDocx = false,
  pdfProgressLabel,
}) => {
  const [copied, setCopied] = useState(false);
  const [showGuideTab, setShowGuideTab] = useState(false);
  const [htmlPageMode, setHtmlPageMode] = useState<'all' | 'custom'>('all');
  const [htmlPageSpec, setHtmlPageSpec] = useState<string>('');

  const activeView: StudioView = showGuideTab ? 'Hướng dẫn nhập liệu' : config.exportFormat;
  const activeMeta = FORMAT_TABS.find((t) => t.id === activeView) || FORMAT_TABS[0];
  const isWordView = activeView === 'Word (.docx)';
  const isHtmlView = activeView === 'HTML+CSS in PDF';
  const totalPages = pagination.pages.length;

  const selectedHtmlPages = useMemo(() => {
    if (htmlPageMode !== 'custom') return [];
    return parsePageSelectionSpec(htmlPageSpec, totalPages);
  }, [htmlPageMode, htmlPageSpec, totalPages]);

  const isPartialHtmlActive =
    isHtmlView &&
    htmlPageMode === 'custom' &&
    selectedHtmlPages.length > 0 &&
    selectedHtmlPages.length < totalPages;

  const docxSummary = useMemo(
    () => inspectDocxBuildSummary(manuscript, config),
    [manuscript, config]
  );

  const generatedCode = useMemo(() => {
    if (showGuideTab) {
      return generateInputGuideFile(config);
    }
    switch (config.exportFormat) {
      case 'Word (.docx)':
        return '';
      case 'HTML+CSS in PDF':
        return generateHtmlCssExport(
          parsed,
          config,
          htmlPageMode === 'custom' && selectedHtmlPages.length > 0
            ? { pagination, selectedPages: selectedHtmlPages }
            : undefined
        );
      case 'LaTeX':
        return generateLatexExport(parsed, config);
      case 'Markdown / Word & InDesign':
        return generateStyledMarkdownExport(parsed, config);
    }
  }, [parsed, pagination, config, showGuideTab, htmlPageMode, selectedHtmlPages]);

  const toggleHtmlPage = (pageNum: number) => {
    const baseSet = new Set(
      htmlPageMode === 'custom'
        ? selectedHtmlPages
        : pagination.pages.map((p) => p.pageNumber)
    );
    if (baseSet.has(pageNum)) {
      baseSet.delete(pageNum);
    } else {
      baseSet.add(pageNum);
    }
    const nextSorted = Array.from(baseSet).sort((a, b) => a - b);
    setHtmlPageMode('custom');
    setHtmlPageSpec(formatPageSelectionLabel(nextSorted).replace(/–/g, '-'));
  };

  const selectNonCoverPages = () => {
    const contentPages = pagination.pages
      .filter((p) => p.kind !== 'cover')
      .map((p) => p.pageNumber);
    setHtmlPageMode('custom');
    setHtmlPageSpec(formatPageSelectionLabel(contentPages).replace(/–/g, '-'));
  };

  const handleCopy = async () => {
    if (isWordView) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownload = () => {
    if (isWordView) {
      onExportDocx?.();
      return;
    }
    if (showGuideTab) {
      triggerDownload(
        generatedCode,
        'Huong-dan-nhap-lieu-ban-thao.md',
        'text/markdown;charset=utf-8'
      );
      return;
    }
    const slug = (config.bookTitle || 'ban-thao')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const pageSuffix = isPartialHtmlActive
      ? `-trang-${formatPageSelectionLabel(selectedHtmlPages)
          .replace(/–/g, '-')
          .replace(/,\s*/g, '_')}`
      : '';
    const filename = `${slug || 'an-ban'}${pageSuffix}.${activeMeta.ext}`;
    triggerDownload(generatedCode, filename, activeMeta.mime);
  };

  const handleDownloadGuideOnly = () => {
    triggerDownload(
      generateInputGuideFile(config),
      'Huong-dan-nhap-lieu-ban-thao.md',
      'text/markdown;charset=utf-8'
    );
  };

  const hasCoverPage = pagination.pages.some((p) => p.kind === 'cover');

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-zinc-50 h-full overflow-hidden no-print">
      {/* Header Controls */}
      <div className="bg-white border-b border-zinc-200 px-6 py-3 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg overflow-x-auto">
          {FORMAT_TABS.map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'Hướng dẫn nhập liệu') {
                    setShowGuideTab(true);
                  } else {
                    setShowGuideTab(false);
                    onChangeFormat(tab.id as ExportFormat);
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.id}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadGuideOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Tải Hướng dẫn nhập liệu (.md)
          </button>

          {!isWordView && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Sao chép mã
                </>
              )}
            </button>
          )}

          {onExportDocx && (
            <button
              type="button"
              disabled={isExportingDocx}
              onClick={onExportDocx}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              {isExportingDocx ? 'Đang xuất Word...' : 'Tải file Word (.docx)'}
            </button>
          )}

          {!isWordView && (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isPartialHtmlActive
                ? `Tải .html (${selectedHtmlPages.length} trang)`
                : `Tải .${activeMeta.ext}`}
            </button>
          )}

          {onNativePrint && (
            <button
              type="button"
              onClick={onNativePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Mở hộp thoại in hệ thống của trình duyệt"
            >
              <Printer className="w-3.5 h-3.5" />
              In trình duyệt
            </button>
          )}

          <button
            type="button"
            disabled={isExportingPdf}
            onClick={onPrintPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#2B5B84] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isExportingPdf ? pdfProgressLabel || 'Đang tạo PDF...' : 'Tải file PDF'}
          </button>
        </div>
      </div>

      {/* Format Explanation */}
      <div className="px-6 py-2.5 bg-zinc-100/70 border-b border-zinc-200 text-xs text-zinc-600 flex items-center justify-between gap-4 shrink-0">
        <span>{activeMeta.note}</span>
        {!isWordView && (
          <span className="font-mono tabular-nums text-zinc-500 whitespace-nowrap shrink-0">
            {generatedCode.split('\n').length} dòng
          </span>
        )}
      </div>

      {/* Selective HTML Page Range Picker (Visible on HTML+CSS in PDF tab) */}
      {isHtmlView && totalPages > 0 && (
        <div className="bg-white border-b border-zinc-200 px-6 py-3 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
                <Filter className="w-3.5 h-3.5 text-[#0F766E]" />
                Phạm vi trang xuất HTML:
              </span>

              <div className="inline-flex items-center p-0.5 bg-zinc-100 rounded-md border border-zinc-200">
                <button
                  type="button"
                  onClick={() => setHtmlPageMode('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    htmlPageMode === 'all'
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Tất cả ({totalPages} trang)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHtmlPageMode('custom');
                    if (!htmlPageSpec.trim()) {
                      setHtmlPageSpec(totalPages > 1 ? '1-2' : '1');
                    }
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    htmlPageMode === 'custom'
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Chọn trang cụ thể
                </button>
              </div>

              {htmlPageMode === 'custom' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    type="text"
                    value={htmlPageSpec}
                    onChange={(e) => setHtmlPageSpec(e.target.value)}
                    placeholder="VD: 2-4 hoặc 1, 3, 6-8"
                    className="w-48 px-2.5 py-1 text-xs font-mono text-zinc-900 bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-[#1E3A5F]"
                  />
                  {hasCoverPage && totalPages > 1 && (
                    <button
                      type="button"
                      onClick={selectNonCoverPages}
                      className="px-2 py-1 text-[11px] font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded transition-colors cursor-pointer"
                    >
                      Bỏ trang bìa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHtmlPageSpec('')}
                    className="px-2 py-1 text-[11px] font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded transition-colors cursor-pointer"
                  >
                    Xóa chọn
                  </button>
                </div>
              )}
            </div>

            <div className="text-xs font-mono tabular-nums text-zinc-600">
              {htmlPageMode === 'all' ? (
                <span>Đang xuất toàn bộ {totalPages} trang</span>
              ) : selectedHtmlPages.length > 0 ? (
                <span className="text-[#0F766E] font-semibold">
                  Đã chọn {selectedHtmlPages.length}/{totalPages} trang:{' '}
                  {formatPageSelectionLabel(selectedHtmlPages)}
                </span>
              ) : (
                <span className="text-amber-700">
                  Nhập số trang (VD: 2-3) hoặc bấm số trang bên dưới (mặc định xuất hết)
                </span>
              )}
            </div>
          </div>

          {/* Clickable Quick Page Selector Row */}
          {htmlPageMode === 'custom' && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {pagination.pages.map((p) => {
                const isSelected = selectedHtmlPages.includes(p.pageNumber);
                const label =
                  p.kind === 'cover'
                    ? `Bìa (${p.pageNumber})`
                    : p.kind === 'blank-verso'
                    ? `Trống (${p.pageNumber})`
                    : `Tr. ${p.pageNumber}`;
                return (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => toggleHtmlPage(p.pageNumber)}
                    title={
                      p.chapterTitle
                        ? `Trang ${p.pageNumber} — ${p.chapterTitle}`
                        : `Trang ${p.pageNumber}`
                    }
                    className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] font-semibold'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400 hover:text-zinc-900'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Content Area */}
      {isWordView ? (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Detected Mode & Quick Download Card */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-100">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                    {docxSummary.mode === 'bilingual-toeic'
                      ? 'Chế độ tự động: Sách Luyện Thi Song Ngữ A2–B1'
                      : 'Chế độ tự động: Giáo Trình / Sách Chuẩn A4'}
                  </div>
                  <h2 className="text-lg font-bold text-[#1E3A5F]">
                    Xuất tệp Microsoft Word (.docx) hoàn chỉnh
                  </h2>
                  <p className="text-xs text-zinc-600 max-w-2xl leading-relaxed">
                    Giữ nguyên 100% nội dung, câu chữ, đáp án, giải thích và trích dẫn nguồn của bản thảo hiện tại, chỉ chuẩn hóa lỗi định dạng copy-paste trước khi đóng gói thành tệp .docx mở trực tiếp trong Microsoft Word / Google Docs.
                  </p>
                </div>

                {onExportDocx && (
                  <button
                    type="button"
                    disabled={isExportingDocx}
                    onClick={onExportDocx}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#2B5B84] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {isExportingDocx ? 'Đang đóng gói .docx...' : 'Tải file Word (.docx)'}
                  </button>
                )}
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-4 py-3">
                  <div className="text-[11px] font-medium text-slate-500">
                    {docxSummary.mode === 'bilingual-toeic' ? 'Số đoạn bài đọc nhận diện' : 'Tổng số khối nội dung'}
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#1E3A5F] font-mono tabular-nums">
                    {docxSummary.mode === 'bilingual-toeic'
                      ? `${docxSummary.passageCount} đoạn`
                      : `${parsed.blocks.length} khối`}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-4 py-3">
                  <div className="text-[11px] font-medium text-slate-500">
                    {docxSummary.mode === 'bilingual-toeic' ? 'Câu hỏi – Phương án & Giải thích' : 'Số bảng & khung lý thuyết'}
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#0F766E] font-mono tabular-nums">
                    {docxSummary.mode === 'bilingual-toeic'
                      ? `${docxSummary.questionCount} câu`
                      : `${parsed.counts.tables + parsed.counts.callouts} mục`}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-4 py-3">
                  <div className="text-[11px] font-medium text-slate-500">
                    {docxSummary.mode === 'bilingual-toeic' ? 'Mục ghi chú Từ vựng (dạng danh sách)' : 'Tổng số từ bản thảo'}
                  </div>
                  <div className="mt-1 text-xl font-bold text-zinc-900 font-mono tabular-nums">
                    {docxSummary.mode === 'bilingual-toeic'
                      ? `${docxSummary.vocabItemCount} mục`
                      : `${parsed.counts.words.toLocaleString('vi-VN')} từ`}
                  </div>
                </div>
              </div>

              {/* Header / Footer Preview */}
              <div className="mt-5 rounded-lg border border-zinc-200 overflow-hidden">
                <div className="bg-zinc-50 px-4 py-2 border-b border-zinc-200 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="font-medium truncate">{docxSummary.headerLeft}</span>
                  <span className="whitespace-nowrap shrink-0 ml-4">{docxSummary.headerRight}</span>
                </div>
                <div className="px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600">
                  <div className="flex items-center gap-4 flex-wrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#1E3A5F] inline-block" />
                      <span className="font-mono text-[11px]">#1E3A5F</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#0F766E] inline-block" />
                      <span className="font-mono text-[11px]">#0F766E</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#ECFDF5] border border-[#065F46]/40 inline-block" />
                      <span className="font-mono text-[11px] text-[#065F46]">Đáp án ✓</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#FFFBEB] border-l-2 border-[#D97706] inline-block" />
                      <span className="font-mono text-[11px] text-[#92400E]">Giải thích</span>
                    </span>
                  </div>
                  <span className="text-[11px] text-[#64748B] font-mono">
                    Footer: Trang X / Y
                  </span>
                </div>
              </div>
            </div>

            {/* Specification Checklist */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm">
              <h3 className="text-sm font-bold text-[#1E3A5F] mb-3">
                Tiêu chuẩn dàn trang tự động áp dụng trong tệp Word (.docx)
              </h3>
              <ul className="space-y-2.5 text-xs text-zinc-700 leading-relaxed">
                {DOCX_SPEC_RULES.map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        /* Code Viewer */
        <div className="flex-1 p-6 overflow-hidden flex flex-col">
          <div className="flex-1 bg-zinc-950 text-zinc-100 rounded-lg border border-zinc-800 overflow-auto p-5">
            <pre className="text-xs leading-relaxed font-mono whitespace-pre-wrap break-words">
              <code>{generatedCode}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
