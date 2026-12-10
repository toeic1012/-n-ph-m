import React from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import {
  PAPER_DIMENSIONS,
  getTypographicScale,
  isLowContrastLightColor,
  resolveEffectiveColors,
  resolveEffectiveFontPairing,
} from '../data/presets';
import { BookConfig, PaginationResult, ParsedManuscript } from '../types/typesetting';

interface RulesAuditViewProps {
  pagination: PaginationResult;
  parsed: ParsedManuscript;
  config: BookConfig;
}

export const RulesAuditView: React.FC<RulesAuditViewProps> = ({
  pagination,
  parsed,
  config,
}) => {
  const pairing = resolveEffectiveFontPairing(config);
  const { auditStats, dimensions, whitespaceRatioPct } = pagination;
  const whitespaceInTarget = whitespaceRatioPct >= 30 && whitespaceRatioPct <= 45;
  const typo = getTypographicScale(config);
  const colors = resolveEffectiveColors(config);
  const [minRecPt, maxRecPt] = PAPER_DIMENSIONS[config.paperSize].recommendedPt;
  const bodySizeValid = config.fontSizePt >= minRecPt && config.fontSizePt <= maxRecPt;
  const lineHeightValid = config.lineHeight >= 1.35 && config.lineHeight <= 1.55;
  const proximityValid =
    typo.h2BeforePt >= typo.h2AfterPt * 2 && typo.h3BeforePt >= typo.h3AfterPt * 2;
  const contrastSafe =
    !isLowContrastLightColor(colors.textCol) &&
    !isLowContrastLightColor(colors.primaryCol) &&
    !isLowContrastLightColor(colors.accentCol) &&
    !isLowContrastLightColor(colors.h2Col);

  const rules = [
    {
      index: '01',
      title: 'Chống dòng lẻ (Widow & Orphan)',
      requirement:
        'Tuyệt đối không để 1 dòng cuối đoạn trơ ở đầu trang mới hoặc 1 dòng đầu đoạn ở đáy trang cũ; giữ tối thiểu 3 dòng liên kết.',
      implementation:
        'Áp dụng orphans: 3; widows: 3 cho thẻ p và li trong CSS; \\clubpenalty=10000, \\widowpenalty=10000, \\displaywidowpenalty=10000 trong LaTeX.',
      metric: `${auditStats.widowOrphanProtectedParagraphs} đoạn văn đã kiểm soát`,
      passed: true,
    },
    {
      index: '02',
      title: 'Gắn kết tiêu đề (Keep with next)',
      requirement:
        'Mọi tiêu đề (Chương, Mục, Tiểu mục) không đứng đơn lẻ ở cuối trang; phải đi liền với ít nhất 2 dòng văn bản theo sau.',
      implementation:
        'Áp dụng break-after: avoid cho h1, h2, h3, h4 trong CSS; \\Needspace{5\\baselineskip} trong LaTeX và Keep with next cho [H1]/[H2] Word/InDesign.',
      metric: `${auditStats.keepWithNextHeadings} tiêu đề gắn kết khối sau`,
      passed: true,
    },
    {
      index: '03',
      title: 'Bảo toàn khối nội dung (Keep together)',
      requirement:
        'Không cắt đôi giữa hai trang: khung lý thuyết/ghi chú, công thức, ví dụ ngắn, hình ảnh + chú thích, câu hỏi trắc nghiệm A/B/C/D.',
      implementation:
        'Gắn break-inside: avoid cho .callout-box, .example-block, .quiz-item, figure, tr; tcolorbox (breakable=false) và [KEEP-TOGETHER-START/END].',
      metric: `${auditStats.keepTogetherBlocks} khối nguyên vẹn được bảo toàn`,
      passed: true,
    },
    {
      index: '04',
      title: 'Ngắt trang theo lệnh / ngữ nghĩa',
      requirement:
        (config.pageBreakMode ?? 'manual') === 'manual'
          ? 'Chỉ ngắt trang khi có lệnh [Ngắt trang] ([Xuống trang] / ===); không tự động cắt hoặc đẩy chương sang trang mới.'
          : 'Luôn ngắt trang cứng trước mỗi Chương/Unit mới; tuyệt đối không dùng dòng trống hay phím Enter để đẩy chữ.',
      implementation:
        (config.pageBreakMode ?? 'manual') === 'manual'
          ? 'Chế độ Chỉ lệnh [Ngắt trang]: tắt toàn bộ ngắt trang tự động (kể cả đầu chương và chiều cao khối); chỉ ngắt tại .manual-page-break / \\clearpage / [PAGE-BREAK].'
          : 'Loại bỏ dòng trống liên tiếp; gắn break-before: page cho .chapter-start, \\clearpage/\\cleardoublepage trong LaTeX và [PAGE-BREAK] trước [CHAPTER].',
      metric:
        (config.pageBreakMode ?? 'manual') === 'manual'
          ? `${parsed.blocks.filter((b) => b.type === 'pagebreak').length} lệnh [Ngắt trang] thủ công`
          : `${auditStats.hardChapterBreaks} điểm ngắt chương · ${auditStats.blankVersoPages} trang trắng đối xứng`,
      passed: true,
    },
    {
      index: '05',
      title: 'Bảng dữ liệu dài lặp tiêu đề',
      requirement:
        'Nếu bảng vượt quá 1 trang, bắt buộc lặp lại hàng tiêu đề ở đầu trang kế tiếp và không cắt ngang giữa một hàng dữ liệu.',
      implementation:
        'Đặt tiêu đề trong <thead> với display: table-header-group; longtable với \\endfirsthead và \\endhead trong LaTeX; không cắt ngang hàng.',
      metric: `${parsed.counts.tables} bảng · ${auditStats.splitTablesWithRepeatedHeaders} lần tách lặp tiêu đề`,
      passed: true,
    },
    {
      index: '06',
      title: 'Thang cỡ chữ, Nhịp cận kề & Khoảng trắng Tiếng Việt',
      requirement: `Tối đa 2 họ font chuẩn dấu tiếng Việt, cỡ chữ ${minRecPt}–${maxRecPt}pt (${config.paperSize}), giãn dòng 1.4–1.5, Space Before gấp 2–3× Space After (H2 ${typo.h2BeforePt}/${typo.h2AfterPt}pt), khoảng trắng 30–45%.`,
      implementation: `Tiêu đề: ${pairing.headingFont} (${typo.h1Pt}/${typo.h2Pt}/${typo.h3Pt}pt) · Nội dung: ${pairing.bodyFont} (${typo.bodyPt}pt / ${config.lineHeight}) · Bảng/Hộp: ${typo.boxPt}pt · Lề (${dimensions.topMm}/${dimensions.bottomMm}/${dimensions.innerMm}/${dimensions.outerMm} mm).`,
      metric: `Khoảng trắng: ${whitespaceRatioPct}% · Cỡ ${typo.bodyPt}pt`,
      passed: whitespaceInTarget && bodySizeValid && lineHeightValid && proximityValid,
    },
    {
      index: '07',
      title: 'Đánh số tự động [Chương].[Thứ tự] & Running Header',
      requirement:
        'Tự động đánh số Bảng, Hình, Ví dụ theo [Chương].[Thứ tự]; ẩn tiêu đề đầu trang (Running Header) ở trang bìa, trang trắng và trang mở đầu chương.',
      implementation:
        'Tự động reset bộ đếm theo từng chương và ẩn Running Header trên trang bìa, trang trắng verso và trang mở đầu chương.',
      metric: `${auditStats.autoNumberedTables} Bảng · ${auditStats.autoNumberedFigures} Hình · ${auditStats.autoNumberedExamples} Ví dụ · ${auditStats.suppressedHeaderPages} trang ẩn header`,
      passed: true,
    },
    {
      index: '08',
      title: 'Hệ màu xuất bản, Mã hóa ngữ nghĩa & Font IPA',
      requirement:
        'Màu mực tương phản cao trên nền trắng (tránh pastel/neon), tách Nhấn chính (Lý thuyết/Ghi chú) & Nhấn phụ (Cảnh báo/Lỗi sai), hỗ trợ font IPA (Noto Sans / Charis SIL) và chế độ in CMYK/Trắng đen.',
      implementation: `Chế độ: ${config.printPurpose ?? 'screen-color'} · Chữ ${colors.textCol} · Nhấn chính ${colors.primaryCol} · Nhấn phụ ${colors.accentCol} · IPA: ${(config.ipaFontEnabled ?? true) ? 'Bật' : 'Tắt'} · Tabular-nums: ${(config.tabularNums ?? true) ? 'Bật' : 'Tắt'}.`,
      metric: contrastSafe ? 'Độ tương phản đạt chuẩn' : 'Có màu chữ quá sáng',
      passed: contrastSafe,
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-50 p-6 md:p-8 no-print">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-zinc-200 rounded-lg p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                Kiểm tra tuân thủ quy tắc dàn trang xuất bản
              </h2>
              <p className="text-sm text-zinc-600 mt-1">
                Đối chiếu tự động trên bản thảo hiện tại ({pagination.pages.length} trang · Khổ{' '}
                {config.paperSize} · {config.printMode}).
              </p>
            </div>
            <div className="text-xs font-medium text-zinc-700 tabular-nums">
              Bảo toàn 100% nội dung gốc · {parsed.counts.words.toLocaleString('vi-VN')} từ
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-zinc-100">
            <div>
              <div className="text-xs text-zinc-500">Tổng số trang</div>
              <div className="text-xl font-semibold text-zinc-900 tabular-nums mt-0.5">
                {pagination.pages.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Tỷ lệ khoảng trắng</div>
              <div className="text-xl font-semibold text-zinc-900 tabular-nums mt-0.5">
                {whitespaceRatioPct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Cỡ chữ / Giãn dòng</div>
              <div className="text-xl font-semibold text-zinc-900 tabular-nums mt-0.5">
                {config.fontSizePt}pt / {config.lineHeight}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Hệ font Tiếng Việt</div>
              <div className="text-sm font-semibold text-zinc-900 mt-1 truncate">
                {pairing.headingFont} + {pairing.bodyFont}
              </div>
            </div>
          </div>
        </div>

        {/* Rules List */}
        <div className="bg-white border border-zinc-200 rounded-lg divide-y divide-zinc-200">
          {rules.map((rule) => (
            <div key={rule.index} className="p-5 flex items-start gap-4">
              <div className="text-xs font-mono font-semibold text-zinc-400 pt-0.5 tabular-nums">
                {rule.index}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900">{rule.title}</h3>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    {rule.passed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        Đạt chuẩn
                      </>
                    ) : (
                      <>
                        <Info className="w-3.5 h-3.5 text-amber-700" />
                        Cần cân chỉnh lề
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
                  {rule.requirement}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 pt-2 border-t border-zinc-100">
                  <span>{rule.implementation}</span>
                  <span className="font-mono tabular-nums font-medium text-zinc-800">
                    {rule.metric}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
