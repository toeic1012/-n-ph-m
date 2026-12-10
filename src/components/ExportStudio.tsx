import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, Printer } from 'lucide-react';
import {
  generateHtmlCssExport,
  generateInputGuideFile,
  generateLatexExport,
  generateStyledMarkdownExport,
} from '../engine/exporters';
import { BookConfig, ExportFormat, ParsedManuscript } from '../types/typesetting';

interface ExportStudioProps {
  parsed: ParsedManuscript;
  config: BookConfig;
  onChangeFormat: (fmt: ExportFormat) => void;
  onPrintPdf: () => void;
  onNativePrint?: () => void;
  isExportingPdf?: boolean;
  pdfProgressLabel?: string | null;
}

type StudioView = ExportFormat | 'Hướng dẫn nhập liệu';

const FORMAT_TABS: { id: StudioView; ext: string; mime: string; note: string }[] = [
  {
    id: 'HTML+CSS in PDF',
    ext: 'html',
    mime: 'text/html;charset=utf-8',
    note: 'Tệp HTML độc lập kèm trang bìa, khối mở đầu, @page chuẩn kích thước, orphans/widows: 3, .chapter-start, thead lặp tiêu đề, print-color-adjust: exact và nút In / Lưu PDF ẩn khi in.',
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

export const ExportStudio: React.FC<ExportStudioProps> = ({
  parsed,
  config,
  onChangeFormat,
  onPrintPdf,
  onNativePrint,
  isExportingPdf = false,
  pdfProgressLabel,
}) => {
  const [copied, setCopied] = useState(false);
  const [showGuideTab, setShowGuideTab] = useState(false);

  const activeView: StudioView = showGuideTab ? 'Hướng dẫn nhập liệu' : config.exportFormat;
  const activeMeta =
    FORMAT_TABS.find((t) => t.id === activeView) || FORMAT_TABS[0];

  const generatedCode = useMemo(() => {
    if (showGuideTab) {
      return generateInputGuideFile(config);
    }
    switch (config.exportFormat) {
      case 'HTML+CSS in PDF':
        return generateHtmlCssExport(parsed, config);
      case 'LaTeX':
        return generateLatexExport(parsed, config);
      case 'Markdown / Word & InDesign':
        return generateStyledMarkdownExport(parsed, config);
    }
  }, [parsed, config, showGuideTab]);

  const handleCopy = async () => {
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
    const filename = `${slug || 'an-ban'}.${activeMeta.ext}`;
    triggerDownload(generatedCode, filename, activeMeta.mime);
  };

  const handleDownloadGuideOnly = () => {
    triggerDownload(
      generateInputGuideFile(config),
      'Huong-dan-nhap-lieu-ban-thao.md',
      'text/markdown;charset=utf-8'
    );
  };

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

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Tải .{activeMeta.ext}
          </button>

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
        <span className="font-mono tabular-nums text-zinc-500 whitespace-nowrap shrink-0">
          {generatedCode.split('\n').length} dòng
        </span>
      </div>

      {/* Code Viewer */}
      <div className="flex-1 p-6 overflow-hidden flex flex-col">
        <div className="flex-1 bg-zinc-950 text-zinc-100 rounded-lg border border-zinc-800 overflow-auto p-5">
          <pre className="text-xs leading-relaxed font-mono whitespace-pre-wrap break-words">
            <code>{generatedCode}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
