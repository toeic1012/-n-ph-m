import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, GripVertical, PanelLeft, PenLine, SlidersHorizontal } from 'lucide-react';
import { BookPageRenderer } from './components/BookPageRenderer';
import { ConfigSidebar } from './components/ConfigSidebar';
import { ExportStudio } from './components/ExportStudio';
import { InternationalTemplatesTab } from './components/InternationalTemplatesTab';
import { ManuscriptEditor } from './components/ManuscriptEditor';
import { PreviewCanvas, StudioSplitMode } from './components/PreviewCanvas';
import { RulesAuditView } from './components/RulesAuditView';
import { getInternationalTemplateById } from './data/internationalTemplates';
import { PAPER_DIMENSIONS } from './data/presets';
import {
  SAMPLE_MANUSCRIPTS,
  TOEIC_1012_FULL_SAMPLE,
  TOEIC_PART6_SAMPLE,
  TOEIC_PART7_SAMPLE,
} from './data/sampleManuscripts';
import { generateWordDocxBlob } from './engine/docxExporter';
import { parseManuscript, replaceManuscriptLines } from './engine/manuscriptParser';
import { paginateManuscript } from './engine/paginator';
import { exportBookToPdf, PdfProgress } from './engine/pdfGenerator';
import { BookConfig, PublicationType } from './types/typesetting';

type ActiveTab = 'studio' | 'templates' | 'audit' | 'export';

const INITIAL_SAMPLE = SAMPLE_MANUSCRIPTS['Giáo trình'];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [splitMode, setSplitMode] = useState<StudioSplitMode>('split');
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [splitRatio, setSplitRatio] = useState<number>(45);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [configDrawerOpen, setConfigDrawerOpen] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<PdfProgress | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [docxExporting, setDocxExporting] = useState(false);
  const [docxError, setDocxError] = useState<string | null>(null);
  const printContainerRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<BookConfig>({
    seriesTitle: INITIAL_SAMPLE.seriesTitle,
    seriesSubline: INITIAL_SAMPLE.seriesSubline,
    brandName: INITIAL_SAMPLE.brandName,
    bookTitle: INITIAL_SAMPLE.bookTitle,
    subtitle: INITIAL_SAMPLE.subtitle,
    author: INITIAL_SAMPLE.author,
    publishDate: INITIAL_SAMPLE.publishDate,
    publisher: INITIAL_SAMPLE.publisher,
    publicationType: 'Giáo trình',
    paperSize: 'A4',
    printMode: 'In 2 mặt đóng gáy',
    paragraphStyle: 'spaced',
    bodyTextAlign: 'justify',
    headingTextAlign: 'left',
    listBulletStyle: 'dash',
    exportFormat: 'HTML+CSS in PDF',
    fontPairing: 'academic-be-lora',
    fontSizePt: 11.5,
    lineHeight: 1.45,
    chapterOpenerPageNumber: true,
    startChapterOnRecto: false,
    pageBreakMode: 'manual',
    openingStyle: 'academic-header',
    chapterStyle: 'academic-centered',
    autoNumberHeadings: true,
    showCoverPage: true,
    colorSchemeId: 'navy',
    printPurpose: 'screen-color',
    textColor: '#111827',
    primaryColor: '#1E3A5F',
    secondaryColor: '#2B5B84',
    accentColor: '#B91C1C',
    boxBgColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    ipaFontEnabled: true,
    tabularNums: true,
    chapterTitleColor: '#111827',
    h2Color: '#1E3A5F',
    h3Color: '#2B5B84',
    logoEnabled: true,
    logoDataUrl: '/assets/toeic1012-logo.png',
    logoPlacement: 'cover-and-header',
    logoHeightMm: 7.5,
    watermarkEnabled: true,
    watermarkMode: 'image',
    watermarkImageUrl: '/assets/toeic1012-logo.png',
    watermarkText: 'TOEIC 1012',
    watermarkOpacity: 0.08,
    watermarkRotationDeg: -26,
    watermarkScalePct: 58,
    watermarkPattern: 'center',
    watermarkOnCover: false,
    internationalTemplate: 'default',
    thailandGridPattern: 'dot-grid',
    chinaBQuickAnswerKey: true,
    coverSocialVisible: true,
    coverFacebook: 'https://www.facebook.com/aline1406?locale=vi_VN',
    coverTiktok: 'TOEIC 1012',
    coverQrImageUrl: '/assets/aistudio/image_face699a.png',
    coverQrCaption: 'Quét mã Zalo',
    coverQrWidthMm: 44,
  });

  const [manuscript, setManuscript] = useState<string>(INITIAL_SAMPLE.content);

  const parsed = useMemo(() => parseManuscript(manuscript), [manuscript]);
  const pagination = useMemo(() => paginateManuscript(parsed, config), [parsed, config]);

  useEffect(() => {
    const dim = PAPER_DIMENSIONS[config.paperSize];
    let styleEl = document.getElementById('dynamic-print-page-size') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-size';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${dim.widthMm}mm ${dim.heightMm}mm; margin: 0; } }`;
  }, [config.paperSize]);

  // Smooth horizontal drag resizing for the 2-pane split view
  useEffect(() => {
    if (!isDraggingSplit) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(68, Math.max(28, Math.round(rawPct * 10) / 10));
      setSplitRatio(clamped);
    };

    const handlePointerUp = () => {
      setIsDraggingSplit(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDraggingSplit]);

  const handleLoadSample = (type: PublicationType) => {
    const sample = SAMPLE_MANUSCRIPTS[type];
    setManuscript(sample.content);
    setConfig((prev) => ({
      ...prev,
      seriesTitle: sample.seriesTitle,
      seriesSubline: sample.seriesSubline,
      brandName: sample.brandName,
      bookTitle: sample.bookTitle,
      subtitle: sample.subtitle,
      author: sample.author,
      publishDate: sample.publishDate,
      publisher: sample.publisher,
      tableLayouts: {},
    }));
  };

  const handleLoadPart6Sample = () => {
    setManuscript(TOEIC_PART6_SAMPLE.content);
    setConfig((prev) => ({
      ...prev,
      seriesTitle: TOEIC_PART6_SAMPLE.seriesTitle,
      seriesSubline: TOEIC_PART6_SAMPLE.seriesSubline,
      brandName: TOEIC_PART6_SAMPLE.brandName,
      bookTitle: TOEIC_PART6_SAMPLE.bookTitle,
      subtitle: TOEIC_PART6_SAMPLE.subtitle,
      author: TOEIC_PART6_SAMPLE.author,
      publishDate: TOEIC_PART6_SAMPLE.publishDate,
      publisher: TOEIC_PART6_SAMPLE.publisher,
      showCoverPage: false,
      tableLayouts: {},
    }));
    setActiveTab('studio');
    setMobilePane('preview');
  };

  const handleLoadPart7Sample = () => {
    setManuscript(TOEIC_PART7_SAMPLE.content);
    setConfig((prev) => ({
      ...prev,
      seriesTitle: TOEIC_PART7_SAMPLE.seriesTitle,
      seriesSubline: TOEIC_PART7_SAMPLE.seriesSubline,
      brandName: TOEIC_PART7_SAMPLE.brandName,
      bookTitle: TOEIC_PART7_SAMPLE.bookTitle,
      subtitle: TOEIC_PART7_SAMPLE.subtitle,
      author: TOEIC_PART7_SAMPLE.author,
      publishDate: TOEIC_PART7_SAMPLE.publishDate,
      publisher: TOEIC_PART7_SAMPLE.publisher,
      showCoverPage: false,
      tableLayouts: {},
    }));
    setActiveTab('studio');
    setMobilePane('preview');
  };

  const handleLoadToeic1012Sample = () => {
    const toeicTpl = getInternationalTemplateById('toeic-1012');
    setManuscript(TOEIC_1012_FULL_SAMPLE.content);
    setConfig((prev) => ({
      ...prev,
      ...(toeicTpl ? toeicTpl.configOverrides : { internationalTemplate: 'toeic-1012' }),
      customHeadingFont: undefined,
      customBodyFont: undefined,
      seriesTitle: TOEIC_1012_FULL_SAMPLE.seriesTitle,
      seriesSubline: TOEIC_1012_FULL_SAMPLE.seriesSubline,
      brandName: TOEIC_1012_FULL_SAMPLE.brandName,
      bookTitle: TOEIC_1012_FULL_SAMPLE.bookTitle,
      subtitle: TOEIC_1012_FULL_SAMPLE.subtitle,
      author: TOEIC_1012_FULL_SAMPLE.author,
      publishDate: TOEIC_1012_FULL_SAMPLE.publishDate,
      publisher: TOEIC_1012_FULL_SAMPLE.publisher,
      showCoverPage: false,
      tableLayouts: {},
    }));
    setActiveTab('studio');
    setMobilePane('preview');
  };

  const handleUploadFile = (text: string, filename: string) => {
    setManuscript(text);
    const cleanTitle = filename
      .replace(/\.(txt|md|markdown)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    setConfig((prev) => ({
      ...prev,
      ...(cleanTitle ? { bookTitle: cleanTitle } : {}),
      tableLayouts: {},
    }));
    setActiveTab('studio');
    setMobilePane('preview');
  };

  const handleUpdateConfig = (partial: Partial<BookConfig>) => {
    setConfig((prev) => ({ ...prev, ...partial }));
  };

  const handleUpdateBlockLines = (
    lineStart: number,
    lineEnd: number,
    newLines: string[]
  ) => {
    setManuscript((prev) => replaceManuscriptLines(prev, lineStart, lineEnd, newLines));
  };

  const handlePrintPdf = async () => {
    if (pdfExporting) return;
    setPdfError(null);
    if (!printContainerRef.current) {
      setPdfError('Không tìm thấy vùng dàn trang để xuất PDF.');
      return;
    }
    setPdfExporting(true);
    setPdfProgress({ current: 0, total: pagination.pages.length });
    try {
      await exportBookToPdf(
        printContainerRef.current,
        pagination.dimensions,
        config.bookTitle,
        (prog) => setPdfProgress(prog)
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể tạo tệp PDF tự động.';
      setPdfError(msg);
    } finally {
      setPdfExporting(false);
      setPdfProgress(null);
    }
  };

  const handleExportDocx = async () => {
    if (docxExporting) return;
    setDocxError(null);
    setDocxExporting(true);
    try {
      const { blob, filename } = await generateWordDocxBlob(manuscript, parsed, config);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể tạo tệp Word (.docx).';
      setDocxError(msg);
    } finally {
      setDocxExporting(false);
    }
  };

  const handleNativePrint = () => {
    window.print();
  };

  const handleJumpToPreview = () => {
    setActiveTab('studio');
    setMobilePane('preview');
    if (splitMode === 'editor') {
      setSplitMode('split');
    }
  };

  const pdfProgressLabel = pdfProgress
    ? `Đang xuất ${Math.max(1, pdfProgress.current)}/${pdfProgress.total}...`
    : 'Đang tạo PDF...';

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'studio', label: 'Soạn & Xem trước' },
    { id: 'templates', label: 'Mẫu bố cục quốc tế' },
    { id: 'audit', label: 'Kiểm tra quy tắc' },
    { id: 'export', label: 'Xuất Word & PDF' },
  ];

  const isStudioTab = activeTab === 'studio';

  return (
    <>
      <div className="h-screen w-screen flex flex-col bg-zinc-100 text-zinc-900 overflow-hidden no-print">
        {/* Top Bar Contract: 3 zones separated by gap-8 */}
        <header className="bg-white border-b border-zinc-200 px-6 py-3 flex items-center justify-between gap-8 shrink-0 no-print">
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="text-lg font-bold tracking-tight text-[#1E3A5F] font-display whitespace-nowrap shrink-0"
          >
            Ấn Bản Studio
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#1E3A5F] text-zinc-900 font-semibold'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={docxExporting}
              onClick={handleExportDocx}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Dàn trang & tải tệp Microsoft Word (.docx) chuẩn A4 Be Vietnam Pro"
            >
              {docxExporting ? 'Đang tạo Word...' : 'Xuất Word (.docx)'}
            </button>
            <button
              type="button"
              disabled={pdfExporting}
              onClick={handlePrintPdf}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#2B5B84] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              {pdfExporting ? pdfProgressLabel : 'In / Xuất PDF'}
            </button>
          </div>
        </header>

        {(pdfError || docxError) && (
          <div className="bg-red-50 border-b border-red-200 px-6 py-2 text-xs text-red-800 flex items-center justify-between gap-4 shrink-0 no-print">
            <span>{docxError ? `Lỗi xuất Word (.docx): ${docxError}` : `Lỗi xuất PDF: ${pdfError}`}</span>
            <div className="flex items-center gap-3 shrink-0">
              {pdfError && (
                <button
                  type="button"
                  onClick={handleNativePrint}
                  className="font-semibold underline cursor-pointer"
                >
                  Thử in trình duyệt
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPdfError(null);
                  setDocxError(null);
                }}
                className="text-red-600 hover:text-red-900 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* Mobile Navigation Strip */}
        <div className="md:hidden bg-white border-b border-zinc-200 px-4 py-2 flex items-center justify-between gap-3 overflow-x-auto shrink-0 no-print">
          <div className="flex items-center gap-4">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 border-b-2 ${
                    active
                      ? 'border-[#1E3A5F] text-zinc-900 font-semibold'
                      : 'border-transparent text-zinc-500'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          {!isStudioTab && (
            <button
              type="button"
              onClick={() => setConfigDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Cấu hình
            </button>
          )}
        </div>

        {/* Mobile Split Pane Switcher when in Studio tab */}
        {isStudioTab && (
          <div className="lg:hidden bg-zinc-50 border-b border-zinc-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0 no-print">
            <div className="flex items-center gap-1 p-0.5 bg-zinc-200/70 rounded-md flex-1">
              <button
                type="button"
                onClick={() => setMobilePane('editor')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  mobilePane === 'editor'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600'
                }`}
              >
                <PenLine className="w-3.5 h-3.5" />
                Nhập bản thảo
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer tabular-nums ${
                  mobilePane === 'preview'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Xem trước ({pagination.pages.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setConfigDrawerOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border shrink-0 cursor-pointer ${
                configDrawerOpen
                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                  : 'bg-white text-zinc-700 border-zinc-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Cấu hình
            </button>
          </div>
        )}

        {/* Main Studio Workspace */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative no-print">
          {/* Docked ConfigSidebar on non-studio desktop tabs */}
          {!isStudioTab && (
            <div className="hidden lg:flex h-full">
              <ConfigSidebar
                config={config}
                onChange={setConfig}
                onLoadSample={handleLoadSample}
                onLoadPart6Sample={handleLoadPart6Sample}
                onLoadPart7Sample={handleLoadPart7Sample}
                onLoadToeic1012Sample={handleLoadToeic1012Sample}
                onUploadFile={handleUploadFile}
                onOpenTemplatesTab={() => setActiveTab('templates')}
              />
            </div>
          )}

          {/* Collapsible ConfigSidebar Drawer (in Studio on all widths, and on mobile for all tabs) */}
          {configDrawerOpen && (
            <>
              <div
                className="lg:hidden fixed inset-0 z-30 bg-black/25"
                onClick={() => setConfigDrawerOpen(false)}
                aria-hidden="true"
              />
              <div
                className={`${
                  isStudioTab ? 'flex' : 'flex lg:hidden'
                } absolute inset-y-0 left-0 z-40 max-w-[90vw] shadow-2xl`}
              >
                <ConfigSidebar
                  config={config}
                  onChange={setConfig}
                  onLoadSample={(t) => {
                    handleLoadSample(t);
                    setConfigDrawerOpen(false);
                  }}
                  onLoadPart6Sample={() => {
                    handleLoadPart6Sample();
                    setConfigDrawerOpen(false);
                  }}
                  onLoadPart7Sample={() => {
                    handleLoadPart7Sample();
                    setConfigDrawerOpen(false);
                  }}
                  onLoadToeic1012Sample={() => {
                    handleLoadToeic1012Sample();
                    setConfigDrawerOpen(false);
                  }}
                  onUploadFile={(txt, fn) => {
                    handleUploadFile(txt, fn);
                    setConfigDrawerOpen(false);
                  }}
                  onOpenTemplatesTab={() => {
                    setActiveTab('templates');
                    setConfigDrawerOpen(false);
                  }}
                  onClose={() => setConfigDrawerOpen(false)}
                />
              </div>
            </>
          )}

          {/* Two-Pane Split Studio: Left = Input, Right = Live Preview */}
          {isStudioTab && (
            <div
              ref={splitContainerRef}
              className="flex-1 flex min-w-0 min-h-0 h-full overflow-hidden"
            >
              {/* Left Pane: Manuscript Editor */}
              {(splitMode === 'split' || splitMode === 'editor') && (
                <section
                  aria-label="Khung nhập bản thảo"
                  style={
                    splitMode === 'split'
                      ? ({ '--split-left': `${splitRatio}%` } as React.CSSProperties)
                      : undefined
                  }
                  className={`${
                    mobilePane === 'editor' ? 'flex' : 'hidden lg:flex'
                  } flex-col min-w-0 h-full overflow-hidden ${
                    splitMode === 'split'
                      ? 'w-full lg:w-[var(--split-left)] lg:shrink-0'
                      : 'flex-1'
                  }`}
                >
                  {splitMode === 'editor' && (
                    <div className="hidden lg:flex items-center justify-between px-4 py-1.5 bg-zinc-50 border-b border-zinc-200 text-xs shrink-0">
                      <span className="text-zinc-600">
                        Đang ở chế độ mở rộng khung nhập bản thảo
                      </span>
                      <button
                        type="button"
                        onClick={() => setSplitMode('split')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1E3A5F] bg-white border border-zinc-200 hover:bg-zinc-100 rounded-md cursor-pointer"
                      >
                        <PanelLeft className="w-3.5 h-3.5" />
                        Mở lại chế độ chia đôi
                      </button>
                    </div>
                  )}
                  <ManuscriptEditor
                    manuscript={manuscript}
                    onChange={setManuscript}
                    parsed={parsed}
                    config={config}
                    onUpdateConfig={handleUpdateConfig}
                    onJumpToPreview={() => {
                      setSplitMode('split');
                      setMobilePane('preview');
                    }}
                    compact={splitMode === 'split'}
                    onToggleConfig={() => setConfigDrawerOpen((v) => !v)}
                    isConfigOpen={configDrawerOpen}
                  />
                </section>
              )}

              {/* Interactive Resizable Center Divider (Desktop Split Mode Only) */}
              {splitMode === 'split' && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Kéo để thay đổi tỷ lệ khung nhập và khung xem trước"
                  tabIndex={0}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setIsDraggingSplit(true);
                  }}
                  onDoubleClick={() => setSplitRatio(45)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      setSplitRatio((r) => Math.max(28, r - 2));
                    } else if (e.key === 'ArrowRight') {
                      setSplitRatio((r) => Math.min(68, r + 2));
                    }
                  }}
                  title="Kéo trái/phải để chỉnh kích thước 2 khung (Nhấp đúp để đặt lại 45/55)"
                  className={`hidden lg:flex w-2 shrink-0 items-center justify-center cursor-col-resize select-none border-x border-zinc-200 transition-colors group ${
                    isDraggingSplit
                      ? 'bg-[#1E3A5F]/15 border-[#1E3A5F]/40'
                      : 'bg-zinc-100 hover:bg-zinc-200/90'
                  }`}
                >
                  <GripVertical
                    className={`w-3.5 h-3.5 transition-colors ${
                      isDraggingSplit
                        ? 'text-[#1E3A5F]'
                        : 'text-zinc-400 group-hover:text-zinc-700'
                    }`}
                  />
                </div>
              )}

              {/* Right Pane: Live Book Preview */}
              {(splitMode === 'split' || splitMode === 'preview') && (
                <section
                  aria-label="Khung xem trước trang dàn"
                  className={`${
                    mobilePane === 'preview' ? 'flex' : 'hidden lg:flex'
                  } flex-1 flex-col min-w-0 h-full overflow-hidden`}
                >
                  <PreviewCanvas
                    pagination={pagination}
                    parsed={parsed}
                    config={config}
                    onUpdateConfig={handleUpdateConfig}
                    onUpdateBlockLines={handleUpdateBlockLines}
                    isSplitView={splitMode === 'split'}
                    splitMode={splitMode}
                    onChangeSplitMode={setSplitMode}
                    onToggleConfig={() => setConfigDrawerOpen((v) => !v)}
                    isConfigOpen={configDrawerOpen}
                  />
                </section>
              )}
            </div>
          )}

          {activeTab === 'templates' && (
            <InternationalTemplatesTab
              parsed={parsed}
              config={config}
              onApplyConfig={handleUpdateConfig}
              onJumpToPreview={handleJumpToPreview}
            />
          )}

          {activeTab === 'audit' && (
            <RulesAuditView pagination={pagination} parsed={parsed} config={config} />
          )}

          {activeTab === 'export' && (
            <ExportStudio
              manuscript={manuscript}
              parsed={parsed}
              pagination={pagination}
              config={config}
              onChangeFormat={(fmt) => setConfig((prev) => ({ ...prev, exportFormat: fmt }))}
              onPrintPdf={handlePrintPdf}
              onNativePrint={handleNativePrint}
              onExportDocx={handleExportDocx}
              isExportingPdf={pdfExporting}
              isExportingDocx={docxExporting}
              pdfProgressLabel={pdfProgressLabel}
            />
          )}
        </div>
      </div>

      {/* Off-screen & Print Physical Pages Container (outside overflow-hidden shell) */}
      <div
        ref={printContainerRef}
        className={`print-only-container ${
          config.printPurpose === 'bw-photocopy' ? 'bw-print-safe' : ''
        }`}
      >
        {pagination.pages.map((page) => (
          <BookPageRenderer
            key={`print-${page.pageNumber}`}
            page={page}
            dimensions={pagination.dimensions}
            config={config}
            isPrintMode={true}
          />
        ))}
      </div>
    </>
  );
}
