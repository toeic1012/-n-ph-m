import React, { useRef, useState } from 'react';
import {
  Upload,
  RotateCcw,
  Image as ImageIcon,
  Sparkles,
  AlertTriangle,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  X,
} from 'lucide-react';
import { getInternationalTemplateById } from '../data/internationalTemplates';
import {
  AVAILABLE_FONTS,
  COLOR_SCHEMES,
  FONT_PAIRINGS,
  FONT_STYLE_GROUPS,
  PAPER_DIMENSIONS,
  PRINT_PURPOSES,
  PUBLICATION_DEFAULTS,
  isLowContrastLightColor,
  resolveEffectiveFontPairing,
} from '../data/presets';
import { removeImageBackgroundToPng } from '../engine/imageBgRemover';
import {
  BookConfig,
  ExportFormat,
  FontPairingId,
  PaperSize,
  ParagraphStyle,
  PrintMode,
  PrintPurpose,
  PublicationType,
  TextAlignment,
} from '../types/typesetting';

interface ConfigSidebarProps {
  config: BookConfig;
  onChange: (next: BookConfig) => void;
  onLoadSample: (type: PublicationType) => void;
  onLoadPart6Sample?: () => void;
  onLoadPart7Sample?: () => void;
  onLoadToeic1012Sample?: () => void;
  onUploadFile: (text: string, filename: string) => void;
  onOpenTemplatesTab?: () => void;
  onClose?: () => void;
}

const PUBLICATION_TYPES: PublicationType[] = [
  'Giáo trình',
  'Sách kỹ năng',
  'Sách học thuật',
  'Tiểu thuyết',
];

const PAPER_SIZES: PaperSize[] = ['A4', 'B5', 'A5'];

const PRINT_MODES: PrintMode[] = ['In 2 mặt đóng gáy', 'Đọc PDF kỹ thuật số'];

const EXPORT_FORMATS: ExportFormat[] = [
  'Word (.docx)',
  'HTML+CSS in PDF',
  'LaTeX',
  'Markdown / Word & InDesign',
];

export const ConfigSidebar: React.FC<ConfigSidebarProps> = ({
  config,
  onChange,
  onLoadSample,
  onLoadPart6Sample,
  onLoadPart7Sample,
  onLoadToeic1012Sample,
  onUploadFile,
  onOpenTemplatesTab,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkInputRef = useRef<HTMLInputElement | null>(null);
  const coverQrInputRef = useRef<HTMLInputElement | null>(null);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [bgProcessing, setBgProcessing] = useState(false);
  const paperSpec = PAPER_DIMENSIONS[config.paperSize];
  const [minPt, maxPt] = paperSpec.recommendedPt;
  const activePairing = resolveEffectiveFontPairing(config);
  const currentPurpose: PrintPurpose = config.printPurpose ?? 'screen-color';
  const activeIntlTpl = getInternationalTemplateById(config.internationalTemplate);

  const lowContrastFields: string[] = [];
  if (isLowContrastLightColor(config.textColor)) lowContrastFields.push('Chữ nội dung');
  if (isLowContrastLightColor(config.primaryColor)) lowContrastFields.push('Nhấn chính');
  if (isLowContrastLightColor(config.accentColor)) lowContrastFields.push('Nhấn phụ');
  if (isLowContrastLightColor(config.chapterTitleColor)) lowContrastFields.push('Tiêu đề Chương');
  if (isLowContrastLightColor(config.h2Color)) lowContrastFields.push('Mục H2');
  if (isLowContrastLightColor(config.h3Color)) lowContrastFields.push('Tiểu mục H3');

  const handlePublicationTypeChange = (publicationType: PublicationType) => {
    const preset = PUBLICATION_DEFAULTS[publicationType];
    const nextPaperSpec = PAPER_DIMENSIONS[preset.paperSize];
    onChange({
      ...config,
      publicationType,
      paperSize: preset.paperSize,
      paragraphStyle: preset.paragraphStyle,
      fontPairing: preset.fontPairing,
      fontSizePt: nextPaperSpec.defaultPt,
      lineHeight: preset.lineHeight,
      openingStyle: preset.openingStyle,
      chapterStyle: preset.chapterStyle,
    });
  };

  const handlePaperSizeChange = (paperSize: PaperSize) => {
    const nextSpec = PAPER_DIMENSIONS[paperSize];
    onChange({
      ...config,
      paperSize,
      fontSizePt: nextSpec.defaultPt,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadFile(reader.result, file.name);
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Không đọc được ảnh.'));
      };
      reader.onerror = () => reject(new Error('Lỗi đọc tệp ảnh.'));
      reader.readAsDataURL(file);
    });

  const handleUploadBrandImage = async (
    file: File | undefined,
    target: 'logo' | 'watermark'
  ) => {
    if (!file) return;
    setBgProcessing(true);
    try {
      const processedUrl = autoRemoveBg
        ? await removeImageBackgroundToPng(file)
        : await readFileAsDataUrl(file);
      if (target === 'logo') {
        const shouldSyncWm =
          !config.watermarkImageUrl || config.watermarkImageUrl === config.logoDataUrl;
        onChange({
          ...config,
          logoEnabled: true,
          logoDataUrl: processedUrl,
          ...(shouldSyncWm ? { watermarkImageUrl: processedUrl } : {}),
        });
      } else {
        onChange({
          ...config,
          watermarkEnabled: true,
          watermarkMode: 'image',
          watermarkImageUrl: processedUrl,
        });
      }
    } finally {
      setBgProcessing(false);
    }
  };

  const handleReRunBgRemoval = async () => {
    const src = config.logoDataUrl;
    if (!src) return;
    setBgProcessing(true);
    try {
      const cleaned = await removeImageBackgroundToPng(src);
      onChange({
        ...config,
        logoDataUrl: cleaned,
        ...(config.watermarkImageUrl === src ? { watermarkImageUrl: cleaned } : {}),
      });
    } finally {
      setBgProcessing(false);
    }
  };

  return (
    <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 bg-white border-r border-zinc-200 flex flex-col h-full overflow-y-auto no-print">
      <div className="p-5 border-b border-zinc-200">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 -ml-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-md transition-colors cursor-pointer"
                title="Đóng bảng cấu hình"
                aria-label="Đóng bảng cấu hình"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <h2 className="text-sm font-semibold text-zinc-900 truncate">Thông số xuất bản</h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.markdown"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Tải tệp bản thảo .txt hoặc .md"
            >
              <Upload className="w-3.5 h-3.5" />
              Nạp tệp
            </button>
            <button
              type="button"
              onClick={() => onLoadSample(config.publicationType)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Nạp bản thảo mẫu chuẩn theo thể loại đang chọn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Bản mẫu
            </button>
          </div>
        </div>
        {(onLoadToeic1012Sample || onLoadPart6Sample || onLoadPart7Sample) && (
          <div className="mt-2.5 flex flex-col gap-1.5">
            {onLoadToeic1012Sample && (
              <button
                type="button"
                onClick={onLoadToeic1012Sample}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#111111] bg-white hover:bg-zinc-100 border border-[#111111] rounded-md transition-colors cursor-pointer"
                title="Nạp giáo trình mẫu TOEIC 1012 (đủ Part 1 đến Part 7) kèm bố cục nền trắng chữ đen"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#111111]" />
                Nạp mẫu TOEIC 1012 (Part 1–7 · Trắng Đen)
              </button>
            )}
            {onLoadPart6Sample && (
              <button
                type="button"
                onClick={onLoadPart6Sample}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-800 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-md transition-colors cursor-pointer"
                title="Nạp đề mẫu TOEIC Part 6 chuẩn ETS 2026 để xem thử trên tất cả các mẫu bố cục"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1E3A5F]" />
                Nạp mẫu đề TOEIC Part 6 (ETS 2026)
              </button>
            )}
            {onLoadPart7Sample && (
              <button
                type="button"
                onClick={onLoadPart7Sample}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#1E3A5F] bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200 rounded-md transition-colors cursor-pointer"
                title="Nạp đề mẫu TOEIC Part 7 chuẩn ETS 2026 (Single, Double & Triple Passages: Coupon, SMS, Bài báo 2 cột, Web, E-mail, Lịch gộp ô, Hóa đơn, Đánh giá sao)"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1E3A5F]" />
                Nạp mẫu đề TOEIC Part 7 (ETS 2026)
              </button>
            )}
          </div>
        )}
        <p className="mt-1.5 text-xs text-zinc-500 leading-relaxed">
          Nhấp vào bất kỳ chữ nào để sửa nội dung, đổi màu chữ; kéo trực tiếp viền cột hoặc viền hàng trên bảng để chỉnh cỡ ô.
        </p>
      </div>

      <div className="p-5 space-y-5 flex-1">
        {/* Mẫu bố cục quốc tế đang áp dụng */}
        <div className="p-2.5 rounded-md border border-zinc-200 bg-zinc-50 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">
                Chế độ giao diện dàn trang
              </div>
              <div className="text-xs font-semibold text-zinc-900 truncate mt-0.5">
                {activeIntlTpl
                  ? activeIntlTpl.id === 'th-comic-green' || activeIntlTpl.id === 'toeic-1012'
                    ? activeIntlTpl.name
                    : `${activeIntlTpl.country} · ${activeIntlTpl.name}`
                  : 'Chuẩn học thuật VN (Mặc định)'}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {activeIntlTpl && (
                <button
                  type="button"
                  onClick={() => onChange({ ...config, internationalTemplate: 'default' })}
                  className="px-2 py-1 text-[10px] font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-100 rounded cursor-pointer"
                  title="Quay về bố cục Việt Nam mặc định"
                >
                  Mặc định
                </button>
              )}
              {onOpenTemplatesTab && (
                <button
                  type="button"
                  onClick={onOpenTemplatesTab}
                  className="px-2 py-1 text-[10px] font-semibold text-white bg-[#1E3A5F] hover:bg-[#2B5B84] rounded cursor-pointer"
                >
                  Đổi mẫu
                </button>
              )}
            </div>
          </div>

          {/* Nút bật nhanh 3 Mẫu Việt Nam + TOEIC 1012 + Thai Comic Cheat-Sheet */}
          {(() => {
            const vnPresets = [
              { id: 'vn-textbook' as const, short: 'Giáo khoa VN', accent: '#0B5ED7' },
              { id: 'vn-university' as const, short: 'Đại học VN', accent: '#8C1D18' },
              { id: 'vn-exam' as const, short: 'Ôn thi VN', accent: '#0F5132' },
            ];
            const isToeic1012Active = config.internationalTemplate === 'toeic-1012';
            const toeic1012Tpl = getInternationalTemplateById('toeic-1012');
            const isComicGreenActive = config.internationalTemplate === 'th-comic-green';
            const comicGreenTpl = getInternationalTemplateById('th-comic-green');
            return (
              <div className="pt-2 border-t border-zinc-200/80 space-y-2">
                <div>
                  <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1">
                    Mẫu bố cục Việt Nam
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {vnPresets.map((item) => {
                      const active = config.internationalTemplate === item.id;
                      const tplObj = getInternationalTemplateById(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (active) {
                              onChange({ ...config, internationalTemplate: 'default' });
                            } else if (tplObj) {
                              onChange({
                                ...config,
                                ...tplObj.configOverrides,
                                customHeadingFont: undefined,
                                customBodyFont: undefined,
                              });
                            }
                          }}
                          className={`px-1.5 py-1.5 rounded text-[10.5px] font-semibold border transition-colors whitespace-nowrap truncate cursor-pointer ${
                            active
                              ? 'text-white'
                              : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                          }`}
                          style={
                            active
                              ? { backgroundColor: item.accent, borderColor: item.accent }
                              : undefined
                          }
                          title={tplObj?.name || item.short}
                        >
                          {item.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isToeic1012Active) {
                      onChange({ ...config, internationalTemplate: 'default' });
                    } else if (toeic1012Tpl) {
                      onChange({
                        ...config,
                        ...toeic1012Tpl.configOverrides,
                      });
                    }
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-md border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    isToeic1012Active
                      ? 'bg-white border-[#111111] text-[#111111] ring-1 ring-[#111111]'
                      : 'bg-white border-zinc-200 text-zinc-800 hover:border-[#111111] hover:bg-zinc-50'
                  }`}
                  title="Kích hoạt chuẩn giáo trình TOEIC 1012: nền trắng #FFFFFF, chữ đen #111111, giãn dòng 1.65, 4 đáp án xếp dọc chuẩn Part 1–7"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-[2px] shrink-0 border border-[#111111]"
                        style={{ backgroundColor: '#FFFFFF' }}
                      />
                      <span className="text-[11px] font-bold leading-tight truncate text-[#111111]">
                        TOEIC 1012 · Nền Trắng Chữ Đen
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5 pl-4 leading-tight">
                      Part 1–7 · 4 đáp án xếp dọc · Khoảng trắng thoáng
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 text-[9.5px] font-bold rounded ${
                      isToeic1012Active
                        ? 'bg-[#111111] text-white'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {isToeic1012Active ? 'Đang bật' : 'Áp dụng'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isComicGreenActive) {
                      onChange({ ...config, internationalTemplate: 'default' });
                    } else if (comicGreenTpl) {
                      onChange({
                        ...config,
                        ...comicGreenTpl.configOverrides,
                      });
                    }
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-md border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    isComicGreenActive
                      ? 'bg-[#F0FDF4] border-[#14532D] text-[#14532D] shadow-[2px_2px_0px_#86EFAC]'
                      : 'bg-white border-zinc-200 text-zinc-800 hover:border-[#16A34A] hover:bg-[#F0FDF4]/60'
                  }`}
                  title="Kích hoạt giao diện Thai Comic Cheat-Sheet · Xanh Lá tối ưu dồn trọn 1 chuyên đề vào đúng 1 trang A4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-[2px] shrink-0 border border-[#14532D]"
                        style={{ backgroundColor: '#16A34A' }}
                      />
                      <span className="text-[11px] font-bold leading-tight truncate">
                        Thai Comic Cheat-Sheet · Xanh Lá (1 Trang A4)
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5 pl-4 leading-tight">
                      Matcha Pastel · Lề 10/11mm · Tự ghép 2 cột siêu gọn
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 text-[9.5px] font-bold rounded ${
                      isComicGreenActive
                        ? 'bg-[#15803D] text-white'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {isComicGreenActive ? 'Đang bật' : 'Áp dụng'}
                  </span>
                </button>
              </div>
            );
          })()}
        </div>

        {/* Hình minh họa riêng cho Thai Comic Study */}
        {config.internationalTemplate === 'th-comic' && (
          <div className="p-3 rounded-md border border-zinc-200 bg-zinc-50 space-y-2.5">
            <div>
              <div className="text-xs font-semibold text-zinc-900">
                Hình minh họa · Thai Comic Study
              </div>
              <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                Tải ảnh nhân vật cho khung nhắc nhở &amp; hội thoại, hoặc bấm trực tiếp nút{' '}
                <strong className="text-zinc-700">Tải hình lên</strong> ngay trên khung{' '}
                <code>[Hình: ...]</code> ở trang xem trước.
              </p>
            </div>
            <div className="space-y-2">
              {(
                [
                  {
                    key: 'teacherAvatar',
                    label: 'Giáo viên (Lưu ý)',
                    fallback: '★',
                    bg: '#3B82F6',
                  },
                  {
                    key: 'warningAvatar',
                    label: 'Cảnh báo (Bẫy đề)',
                    fallback: '!',
                    bg: '#EF4444',
                  },
                  {
                    key: 'speakerAAvatar',
                    label: 'Nhân vật A (Hội thoại)',
                    fallback: 'A',
                    bg: '#3B82F6',
                  },
                  {
                    key: 'speakerBAvatar',
                    label: 'Nhân vật B (Hội thoại)',
                    fallback: 'B',
                    bg: '#EF4444',
                  },
                ] as const
              ).map((slot) => {
                const currentUrl = config.comicIllustrations?.[slot.key];
                return (
                  <div
                    key={slot.key}
                    className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-md px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {currentUrl ? (
                        <img
                          src={currentUrl}
                          alt={slot.label}
                          className="w-7 h-7 rounded-full object-cover border border-zinc-900 bg-white shrink-0"
                        />
                      ) : (
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white border border-zinc-900 shrink-0"
                          style={{ backgroundColor: slot.bg }}
                        >
                          {slot.fallback}
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-zinc-800 truncate">
                        {slot.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <label className="px-2 py-1 text-[10px] font-medium text-[#1E3A5F] bg-zinc-50 border border-zinc-200 hover:bg-zinc-100 rounded cursor-pointer whitespace-nowrap">
                        {currentUrl ? 'Đổi hình' : 'Tải hình'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') {
                                  onChange({
                                    ...config,
                                    comicIllustrations: {
                                      ...(config.comicIllustrations || {}),
                                      [slot.key]: reader.result,
                                    },
                                  });
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {currentUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...(config.comicIllustrations || {}) };
                            delete next[slot.key];
                            onChange({ ...config, comicIllustrations: next });
                          }}
                          className="px-1.5 py-1 text-[10px] font-medium text-red-600 bg-white border border-zinc-200 hover:bg-red-50 rounded cursor-pointer"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 1. Loại ấn phẩm */}
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-2">
            1. Loại ấn phẩm
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {PUBLICATION_TYPES.map((type) => {
              const active = config.publicationType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handlePublicationTypeChange(type)}
                  className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                    active
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-500 leading-snug">
            {PUBLICATION_DEFAULTS[config.publicationType].description}
          </p>
        </div>

        {/* 2. Khổ giấy */}
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-2">
            2. Khổ giấy thành phẩm
          </label>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-100 rounded-lg">
            {PAPER_SIZES.map((size) => {
              const active = config.paperSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => handlePaperSizeChange(size)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500 tabular-nums">
            Kích thước: {paperSpec.widthMm} × {paperSpec.heightMm} mm · Chuẩn {minPt}–{maxPt}pt
          </div>
        </div>

        {/* 3. Chế độ in */}
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-2">
            3. Chế độ in &amp; Lề trang
          </label>
          <div className="space-y-1.5">
            {PRINT_MODES.map((mode) => {
              const active = config.printMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChange({ ...config, printMode: mode })}
                  className={`w-full px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
          <div className="mt-3 pt-2.5 border-t border-zinc-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-800">
                Tự động ngắt trang
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={(config.pageBreakMode ?? 'manual') === 'auto'}
                onClick={() =>
                  onChange({
                    ...config,
                    pageBreakMode:
                      (config.pageBreakMode ?? 'manual') === 'auto' ? 'manual' : 'auto',
                  })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                  (config.pageBreakMode ?? 'manual') === 'auto'
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                    : 'bg-zinc-100 text-zinc-700 border-zinc-200 hover:bg-zinc-200'
                }`}
                title="Bật để tự động ngắt trang theo khổ giấy; tắt để chỉ ngắt trang khi có code [Ngắt trang]"
              >
                {(config.pageBreakMode ?? 'manual') === 'auto' ? 'Đang bật' : 'Đang tắt'}
              </button>
            </div>
            <p className="mt-1 text-[10px] text-zinc-500 leading-snug">
              {(config.pageBreakMode ?? 'manual') === 'auto'
                ? 'Đang bật: tự động ngắt trang theo khổ giấy, bảo toàn khối và sang trang đầu chương.'
                : 'Đang tắt: tài liệu chỉ ngắt trang khi có code [Ngắt trang], [Xuống trang] hoặc ===.'}
            </p>
          </div>
          {config.printMode === 'In 2 mặt đóng gáy' &&
            (config.pageBreakMode ?? 'manual') === 'auto' && (
              <label className="mt-2.5 flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.startChapterOnRecto}
                  onChange={(e) =>
                    onChange({ ...config, startChapterOnRecto: e.target.checked })
                  }
                  className="rounded border-zinc-300 text-[#1E3A5F]"
                />
                <span>Mở chương mới ở trang lẻ (Recto)</span>
              </label>
            )}
        </div>

        {/* 3b. Mục đích sử dụng & Chuẩn mực */}
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-2">
            Mục đích sử dụng &amp; Chuẩn mực in
          </label>
          <div className="space-y-1.5">
            {PRINT_PURPOSES.map((purpose) => {
              const active = currentPurpose === purpose.id;
              return (
                <button
                  key={purpose.id}
                  type="button"
                  onClick={() => onChange({ ...config, printPurpose: purpose.id })}
                  className={`w-full px-3 py-1.5 text-xs font-medium rounded-md border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {purpose.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-500 leading-snug">
            {PRINT_PURPOSES.find((p) => p.id === currentPurpose)?.note}
          </p>
        </div>

        {/* 4. Phong cách phân đoạn */}
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-2">
            4. Phong cách phân đoạn
          </label>
          <div className="space-y-1.5">
            {(
              [
                {
                  id: 'spaced',
                  label: 'Không thụt đầu dòng, cách đoạn 7pt (Giáo trình)',
                },
                {
                  id: 'indented',
                  label: 'Thụt đầu dòng 6mm, không cách đoạn (Sách chữ)',
                },
              ] as { id: ParagraphStyle; label: string }[]
            ).map((opt) => {
              const active = config.paragraphStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...config, paragraphStyle: opt.id })}
                  className={`w-full px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5">
            <span className="block text-[10px] font-medium text-zinc-500 mb-1">
              Dấu đầu dòng danh sách (- / * / •)
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-lg">
              {(
                [
                  { id: 'dash', label: 'Gạch (–)' },
                  { id: 'none', label: 'Ẩn dấu' },
                  { id: 'disc', label: 'Chấm (•)' },
                ] as const
              ).map((opt) => {
                const active = (config.listBulletStyle ?? 'dash') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...config, listBulletStyle: opt.id })}
                    className={`px-1.5 py-1 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-2.5 space-y-2">
            <div>
              <span className="block text-[10px] font-medium text-zinc-500 mb-1">
                Canh lề đoạn văn bản (Mặc định)
              </span>
              <div className="grid grid-cols-4 gap-1 p-1 bg-zinc-100 rounded-lg">
                {(
                  [
                    { id: 'left', label: 'Trái', Icon: AlignLeft },
                    { id: 'center', label: 'Giữa', Icon: AlignCenter },
                    { id: 'right', label: 'Phải', Icon: AlignRight },
                    { id: 'justify', label: 'Đều', Icon: AlignJustify },
                  ] as { id: TextAlignment; label: string; Icon: React.ComponentType<{ className?: string }> }[]
                ).map(({ id, label, Icon }) => {
                  const active = (config.bodyTextAlign ?? 'justify') === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChange({ ...config, bodyTextAlign: id })}
                      className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-zinc-900 shadow-sm'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                      title={`Canh ${label.toLowerCase()} toàn bộ đoạn văn`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[10px] font-medium text-zinc-500 mb-1">
                Canh lề đề mục (H2 / H3)
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-lg">
                {(
                  [
                    { id: 'left', label: 'Canh trái', Icon: AlignLeft },
                    { id: 'center', label: 'Canh giữa', Icon: AlignCenter },
                    { id: 'right', label: 'Canh phải', Icon: AlignRight },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = (config.headingTextAlign ?? 'left') === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChange({ ...config, headingTextAlign: id })}
                      className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-zinc-900 shadow-sm'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 5. Định dạng xuất */}
        <div>
          <label className="block text-xs font-semibold text-zinc-700 mb-2">
            5. Định dạng xuất mặc định
          </label>
          <select
            value={config.exportFormat}
            onChange={(e) =>
              onChange({ ...config, exportFormat: e.target.value as ExportFormat })
            }
            className="w-full px-3 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          >
            {EXPORT_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt}
              </option>
            ))}
          </select>
        </div>

        <hr className="border-zinc-200" />

        {/* Hệ màu chuẩn xuất bản & Mã hóa ngữ nghĩa */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-700">
              Bộ màu chủ đạo &amp; Ngữ nghĩa
            </label>
            <button
              type="button"
              onClick={() => {
                const def = COLOR_SCHEMES[0];
                onChange({
                  ...config,
                  colorSchemeId: def.id,
                  printPurpose: 'screen-color',
                  textColor: def.textColor,
                  primaryColor: def.primaryColor,
                  secondaryColor: def.secondaryColor,
                  accentColor: def.accentColor,
                  boxBgColor: def.boxBgColor,
                  borderColor: def.borderColor,
                  chapterTitleColor: '#111827',
                  h2Color: def.primaryColor,
                  h3Color: def.secondaryColor,
                });
              }}
              className="text-[11px] font-medium text-[#2B5B84] hover:underline cursor-pointer"
            >
              Mặc định
            </button>
          </div>

          <div className="space-y-1.5">
            {COLOR_SCHEMES.map((scheme) => {
              const active = (config.colorSchemeId ?? 'navy') === scheme.id;
              return (
                <button
                  key={scheme.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      colorSchemeId: scheme.id,
                      textColor: scheme.textColor,
                      primaryColor: scheme.primaryColor,
                      secondaryColor: scheme.secondaryColor,
                      accentColor: scheme.accentColor,
                      boxBgColor: scheme.boxBgColor,
                      borderColor: scheme.borderColor,
                      chapterTitleColor: scheme.primaryColor,
                      h2Color: scheme.primaryColor,
                      h3Color: scheme.secondaryColor,
                    })
                  }
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors text-left cursor-pointer ${
                    active
                      ? 'bg-slate-100 text-zinc-900 border-[#1E3A5F]'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex items-center gap-0.5 shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: scheme.primaryColor }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: scheme.accentColor }}
                      />
                    </span>
                    <span className="truncate">{scheme.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                    {scheme.primaryColor}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Chữ nội dung</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.textColor}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      textColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {config.textColor.toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Nhấn chính</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.primaryColor}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      primaryColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {config.primaryColor.toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Nhấn phụ (Bẫy)</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.accentColor || '#B91C1C'}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      accentColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {(config.accentColor || '#B91C1C').toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Nhãn CHƯƠNG</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.secondaryColor}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      secondaryColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {config.secondaryColor.toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Tiêu đề Chương</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.chapterTitleColor || config.textColor}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      chapterTitleColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {(config.chapterTitleColor || config.textColor).toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Mục (H2)</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.h2Color || config.primaryColor}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      h2Color: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {(config.h2Color || config.primaryColor).toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Tiểu mục (H3)</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.h3Color || config.secondaryColor}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      h3Color: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {(config.h3Color || config.secondaryColor).toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Nền hộp nhạt</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.boxBgColor || '#F8FAFC'}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      boxBgColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {(config.boxBgColor || '#F8FAFC').toUpperCase()}
                </span>
              </div>
            </label>
            <label className="block cursor-pointer">
              <span className="block text-[10px] text-zinc-500 mb-1">Viền khung</span>
              <div className="flex items-center gap-1.5 px-1.5 py-1 border border-zinc-200 rounded bg-white">
                <input
                  type="color"
                  value={config.borderColor || '#CBD5E1'}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      colorSchemeId: 'custom',
                      borderColor: e.target.value,
                    })
                  }
                  className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-[10px] font-mono tabular-nums text-zinc-700 truncate">
                  {(config.borderColor || '#CBD5E1').toUpperCase()}
                </span>
              </div>
            </label>
          </div>

          {lowContrastFields.length > 0 && (
            <div className="flex items-start gap-2 p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Độ tương phản thấp trên nền trắng ({lowContrastFields.join(', ')}). Tránh dùng màu sáng/neon/pastel làm chữ in.
              </span>
            </div>
          )}
        </div>

        <hr className="border-zinc-200" />

        {/* Phong cách font Tiếng Việt & Trang bìa */}
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-zinc-700">
            Phong cách font (Tối đa 2 họ font) &amp; IPA
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {FONT_STYLE_GROUPS.map((grp) => {
              const active = activePairing.styleGroup === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      fontPairing: grp.defaultPairing,
                      customHeadingFont: undefined,
                      customBodyFont: undefined,
                      tabularNums: grp.id === 'technical' ? true : config.tabularNums,
                    })
                  }
                  title={grp.description}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors truncate cursor-pointer ${
                    active
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {grp.label}
                </button>
              );
            })}
          </div>
          <select
            value={config.fontPairing}
            onChange={(e) =>
              onChange({
                ...config,
                fontPairing: e.target.value as FontPairingId,
                customHeadingFont: undefined,
                customBodyFont: undefined,
              })
            }
            className="w-full px-3 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          >
            {FONT_STYLE_GROUPS.map((grp) => (
              <optgroup key={grp.id} label={grp.label}>
                {FONT_PAIRINGS.filter((p) => p.styleGroup === grp.id).map((pair) => (
                  <option key={pair.id} value={pair.id}>
                    {pair.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                Font tiêu đề riêng
              </label>
              <select
                value={activePairing.headingFont}
                onChange={(e) =>
                  onChange({ ...config, customHeadingFont: e.target.value })
                }
                className="w-full px-2 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              >
                {AVAILABLE_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium text-zinc-500 mb-1">
                Font nội dung riêng
              </label>
              <select
                value={activePairing.bodyFont}
                onChange={(e) =>
                  onChange({ ...config, customBodyFont: e.target.value })
                }
                className="w-full px-2 py-1.5 text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              >
                {AVAILABLE_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.ipaFontEnabled ?? true}
                onChange={(e) =>
                  onChange({ ...config, ipaFontEnabled: e.target.checked })
                }
                className="rounded border-zinc-300 text-[#1E3A5F]"
              />
              <span>Chuẩn font phiên âm IPA (Noto Sans / Charis SIL)</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.tabularNums ?? true}
                onChange={(e) =>
                  onChange({ ...config, tabularNums: e.target.checked })
                }
                className="rounded border-zinc-300 text-[#1E3A5F]"
              />
              <span>Bật số liệu thẳng hàng (tabular-nums)</span>
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.showCoverPage}
              onChange={(e) =>
                onChange({ ...config, showCoverPage: e.target.checked })
              }
              className="rounded border-zinc-300 text-[#1E3A5F]"
            />
            <span>Kèm trang bìa ở trang đầu tiên</span>
          </label>

          {/* Số trang bắt đầu của giáo trình */}
          <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sidebar-page-start"
                className="text-xs font-semibold text-zinc-800"
              >
                Số trang bắt đầu
              </label>
              <div className="flex items-center gap-1">
                <div className="inline-flex items-center bg-white border border-zinc-200 rounded-md overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        pageNumberStart: Math.max(1, (config.pageNumberStart ?? 1) - 1),
                      })
                    }
                    disabled={(config.pageNumberStart ?? 1) <= 1}
                    className="px-2 py-1 text-xs font-bold text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer"
                    title="Giảm 1"
                  >
                    −
                  </button>
                  <input
                    id="sidebar-page-start"
                    type="number"
                    min={0}
                    max={9999}
                    value={config.pageNumberStart ?? 1}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value, 10);
                      if (!Number.isNaN(raw)) {
                        onChange({
                          ...config,
                          pageNumberStart: Math.max(0, Math.min(9999, raw)),
                        });
                      }
                    }}
                    className="w-14 px-1.5 py-1 text-xs font-mono tabular-nums font-semibold text-center text-zinc-900 bg-white border-x border-zinc-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        pageNumberStart: Math.min(9999, (config.pageNumberStart ?? 1) + 1),
                      })
                    }
                    className="px-2 py-1 text-xs font-bold text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                    title="Tăng 1"
                  >
                    +
                  </button>
                </div>
                {(config.pageNumberStart ?? 1) !== 1 && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...config, pageNumberStart: 1 })}
                    className="px-1.5 py-1 text-[10px] font-medium text-[#1E3A5F] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded cursor-pointer"
                    title="Đặt lại số trang bắt đầu về 1"
                  >
                    Về 1
                  </button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 leading-snug">
              Trang nội dung đầu tiên đánh số{' '}
              <span className="font-mono font-semibold text-zinc-800">
                {config.pageNumberStart ?? 1}
              </span>
              , tiếp theo{' '}
              <span className="font-mono font-semibold text-zinc-800">
                {(config.pageNumberStart ?? 1) + 1}
              </span>
              ,{' '}
              <span className="font-mono font-semibold text-zinc-800">
                {(config.pageNumberStart ?? 1) + 2}
              </span>
              …
            </p>
            <label className="flex items-center gap-2 text-[11px] text-zinc-700 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={config.chapterOpenerPageNumber}
                onChange={(e) =>
                  onChange({ ...config, chapterOpenerPageNumber: e.target.checked })
                }
                className="rounded border-zinc-300 text-[#1E3A5F]"
              />
              <span>Hiện số trang ở trang mở đầu chương</span>
            </label>
            <label className="flex items-center gap-2 text-[11px] text-zinc-700 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={config.footnoteWordsDivider !== false}
                onChange={(e) =>
                  onChange({ ...config, footnoteWordsDivider: e.target.checked })
                }
                className="rounded border-zinc-300 text-[#1E3A5F]"
              />
              <span>Hiện đường kẻ ngang trên khối Từ vựng cuối trang (WORDS)</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-lg">
            <button
              type="button"
              onClick={() => onChange({ ...config, openingStyle: 'academic-header' })}
              className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.openingStyle === 'academic-header'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Mở đầu chuyên đề
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...config, openingStyle: 'separate-cover' })}
              className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.openingStyle === 'separate-cover'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Chỉ trang bìa
            </button>
          </div>

          <div>
            <span className="block text-[10px] font-medium text-zinc-500 mb-1">
              Định dạng mở từng chương &amp; Đánh số đề mục
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-lg">
              <button
                type="button"
                onClick={() => onChange({ ...config, chapterStyle: 'academic-centered' })}
                className={`px-1.5 py-1.5 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  config.chapterStyle === 'academic-centered'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="Khung 2 kẻ (Giáo trình)"
              >
                Khung 2 kẻ
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...config, chapterStyle: 'stacked-left' })}
                className={`px-1.5 py-1.5 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  config.chapterStyle === 'stacked-left'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="2 dòng xếp chồng (CHƯƠNG X + Tên)"
              >
                2 dòng
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...config,
                    chapterStyle: 'numbered-outline',
                    autoNumberHeadings: true,
                  })
                }
                className={`px-1.5 py-1.5 text-[10px] font-medium rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                  config.chapterStyle === 'numbered-outline'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="Đánh số phân cấp 1, 1.1, 1.1.1, ..., 1.2, ..., 2, 2.1, 2.1.1"
              >
                1 · 1.1 · 1.1.1
              </button>
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.autoNumberHeadings ?? true}
                onChange={(e) =>
                  onChange({ ...config, autoNumberHeadings: e.target.checked })
                }
                className="rounded border-zinc-300 text-[#1E3A5F]"
              />
              <span>Tự động đánh số đề mục (1, 1.1, 1.1.1...)</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between text-[11px] text-zinc-600 mb-1">
                <span>Cỡ chữ (8–20pt)</span>
                <span className="font-mono tabular-nums font-semibold text-zinc-900">
                  {config.fontSizePt}pt
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={20}
                step={0.5}
                value={config.fontSizePt}
                onChange={(e) =>
                  onChange({ ...config, fontSizePt: parseFloat(e.target.value) })
                }
                className="w-full accent-[#1E3A5F] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-zinc-600 mb-1">
                <span>Giãn dòng</span>
                <span className="font-mono tabular-nums font-semibold text-zinc-900">
                  {config.lineHeight.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={1.25}
                max={1.85}
                step={0.01}
                value={config.lineHeight}
                onChange={(e) =>
                  onChange({ ...config, lineHeight: parseFloat(e.target.value) })
                }
                className="w-full accent-[#1E3A5F] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[9, 10, 10.5, 11, 11.5, 12, 13, 14, 16, 18].map((ptVal) => {
              const active = config.fontSizePt === ptVal;
              return (
                <button
                  key={ptVal}
                  type="button"
                  onClick={() => onChange({ ...config, fontSizePt: ptVal })}
                  className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {ptVal}pt
                </button>
              );
            })}
          </div>

          {/* Dedicated Line-Height Controls for TOEIC Part 6 & Part 7 */}
          {(() => {
            const p6Val = config.part6LineHeight ?? 2.45;
            const p6QVal = config.part6QuestionLineHeight ?? 1.5;
            const p7Default = Math.round(Math.max(1.42, config.lineHeight * 0.95) * 100) / 100;
            const p7Val = config.part7LineHeight ?? p7Default;
            const p7QVal = config.part7QuestionLineHeight ?? 1.46;
            const hasCustomP6P7 =
              config.part6LineHeight !== undefined ||
              config.part6QuestionLineHeight !== undefined ||
              config.part7LineHeight !== undefined ||
              config.part7QuestionLineHeight !== undefined;

            return (
              <div className="mt-2 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#1E3A5F]">
                    Giãn dòng riêng Part 6 &amp; Part 7
                  </span>
                  {hasCustomP6P7 && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...config,
                          part6LineHeight: undefined,
                          part6QuestionLineHeight: undefined,
                          part7LineHeight: undefined,
                          part7QuestionLineHeight: undefined,
                        })
                      }
                      className="text-[10px] font-medium text-zinc-500 hover:text-[#1E3A5F] hover:underline cursor-pointer"
                    >
                      Mặc định
                    </button>
                  )}
                </div>

                {/* Part 6 */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[10.5px] text-zinc-600 mb-0.5">
                        <span className="font-medium text-zinc-700">Part 6 · Đoạn văn</span>
                        <span className="font-mono tabular-nums font-semibold text-[#1E3A5F]">
                          {p6Val.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.2}
                        max={3.2}
                        step={0.05}
                        value={p6Val}
                        onChange={(e) =>
                          onChange({ ...config, part6LineHeight: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#1E3A5F] cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10.5px] text-zinc-600 mb-0.5">
                        <span className="font-medium text-zinc-700">Part 6 · Câu hỏi</span>
                        <span className="font-mono tabular-nums font-semibold text-zinc-900">
                          {p6QVal.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.15}
                        max={2.2}
                        step={0.05}
                        value={p6QVal}
                        onChange={(e) =>
                          onChange({
                            ...config,
                            part6QuestionLineHeight: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#1E3A5F] cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {[1.6, 1.85, 2.1, 2.45, 2.75, 3.1].map((v) => {
                      const active = Math.abs(p6Val - v) < 0.015;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => onChange({ ...config, part6LineHeight: v })}
                          className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                              : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                          }`}
                        >
                          {v.toFixed(2)}×
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-zinc-200/80" />

                {/* Part 7 */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[10.5px] text-zinc-600 mb-0.5">
                        <span className="font-medium text-zinc-700">Part 7 · Bài đọc</span>
                        <span className="font-mono tabular-nums font-semibold text-[#1E3A5F]">
                          {p7Val.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.15}
                        max={2.8}
                        step={0.05}
                        value={p7Val}
                        onChange={(e) =>
                          onChange({ ...config, part7LineHeight: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#1E3A5F] cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10.5px] text-zinc-600 mb-0.5">
                        <span className="font-medium text-zinc-700">Part 7 · Câu hỏi</span>
                        <span className="font-mono tabular-nums font-semibold text-zinc-900">
                          {p7QVal.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.15}
                        max={2.2}
                        step={0.05}
                        value={p7QVal}
                        onChange={(e) =>
                          onChange({
                            ...config,
                            part7QuestionLineHeight: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-[#1E3A5F] cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {[1.25, 1.45, 1.65, 1.9, 2.2, 2.5].map((v) => {
                      const active = Math.abs(p7Val - v) < 0.015;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => onChange({ ...config, part7LineHeight: v })}
                          className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                              : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                          }`}
                        >
                          {v.toFixed(2)}×
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={config.chapterOpenerPageNumber}
              onChange={(e) =>
                onChange({ ...config, chapterOpenerPageNumber: e.target.checked })
              }
              className="rounded border-zinc-300 text-[#1E3A5F]"
            />
            <span>Hiện số trang ở chân trang đầu chương</span>
          </label>
        </div>

        <hr className="border-zinc-200" />

        {/* Logo & Watermark (đã tách nền trong suốt) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#1E3A5F]" />
              Logo &amp; Watermark (Đã tách nền)
            </label>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...config,
                  logoEnabled: true,
                  logoDataUrl: '/assets/toeic1012-logo.png',
                  watermarkEnabled: true,
                  watermarkMode: 'image',
                  watermarkImageUrl: '/assets/toeic1012-logo.png',
                })
              }
              className="text-[11px] font-medium text-[#2B5B84] hover:underline cursor-pointer"
            >
              Logo TOEIC 1012
            </button>
          </div>

          {/* Logo controls */}
          <div className="p-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(config.logoEnabled)}
                  onChange={(e) =>
                    onChange({ ...config, logoEnabled: e.target.checked })
                  }
                  className="rounded border-zinc-300 text-[#1E3A5F]"
                />
                <span>Hiện Logo thương hiệu</span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    handleUploadBrandImage(e.target.files?.[0], 'logo');
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={bgProcessing}
                  onClick={() => logoInputRef.current?.click()}
                  className="px-2 py-1 text-[11px] font-medium text-[#1E3A5F] bg-white border border-zinc-200 hover:bg-zinc-100 rounded cursor-pointer"
                >
                  {bgProcessing ? 'Đang xử lý...' : 'Đổi ảnh'}
                </button>
              </div>
            </div>

            {config.logoDataUrl && (
              <div className="flex items-center gap-2.5">
                <div
                  className="h-12 w-24 rounded border border-zinc-200 flex items-center justify-center p-1 shrink-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
                    backgroundSize: '10px 10px',
                    backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0',
                    backgroundColor: '#ffffff',
                  }}
                  title="Nền caro biểu thị vùng đã xóa nền trong suốt"
                >
                  <img
                    src={config.logoDataUrl}
                    alt="Xem trước Logo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoRemoveBg}
                      onChange={(e) => setAutoRemoveBg(e.target.checked)}
                      className="rounded border-zinc-300 text-[#1E3A5F]"
                    />
                    <span>Tự động xóa nền khi tải ảnh</span>
                  </label>
                  <button
                    type="button"
                    disabled={bgProcessing}
                    onClick={handleReRunBgRemoval}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-100 rounded cursor-pointer"
                  >
                    <Sparkles className="w-2.5 h-2.5 text-[#2B5B84]" />
                    Xóa nền lại
                  </button>
                </div>
              </div>
            )}

            {config.logoEnabled && (
              <>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-zinc-200/70 rounded">
                  {(
                    [
                      { id: 'cover-and-header', label: 'Bìa + Header' },
                      { id: 'header-right', label: 'Chỉ Header' },
                      { id: 'cover-only', label: 'Chỉ Trang bìa' },
                    ] as const
                  ).map((opt) => {
                    const active = (config.logoPlacement ?? 'cover-and-header') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChange({ ...config, logoPlacement: opt.id })}
                        className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-600 mb-0.5">
                    <span>Chiều cao Logo Header</span>
                    <span className="font-mono tabular-nums font-semibold text-zinc-900">
                      {(config.logoHeightMm ?? 7.5).toFixed(1)}mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={14}
                    step={0.5}
                    value={config.logoHeightMm ?? 7.5}
                    onChange={(e) =>
                      onChange({ ...config, logoHeightMm: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#1E3A5F] cursor-pointer"
                  />
                </div>
              </>
            )}
          </div>

          {/* Watermark controls */}
          <div className="p-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(config.watermarkEnabled)}
                  onChange={(e) =>
                    onChange({ ...config, watermarkEnabled: e.target.checked })
                  }
                  className="rounded border-zinc-300 text-[#1E3A5F]"
                />
                <span>Hiện Watermark chìm</span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  ref={watermarkInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    handleUploadBrandImage(e.target.files?.[0], 'watermark');
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={bgProcessing}
                  onClick={() => watermarkInputRef.current?.click()}
                  className="px-2 py-1 text-[11px] font-medium text-[#1E3A5F] bg-white border border-zinc-200 hover:bg-zinc-100 rounded cursor-pointer"
                >
                  Ảnh riêng
                </button>
              </div>
            </div>

            {config.watermarkEnabled && (
              <>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-zinc-200/70 rounded">
                  <button
                    type="button"
                    onClick={() => onChange({ ...config, watermarkMode: 'image' })}
                    className={`px-2 py-1 text-[10px] font-medium rounded cursor-pointer ${
                      (config.watermarkMode ?? 'image') === 'image'
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    Logo hình ảnh
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ ...config, watermarkMode: 'text' })}
                    className={`px-2 py-1 text-[10px] font-medium rounded cursor-pointer ${
                      config.watermarkMode === 'text'
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    Chữ (Text)
                  </button>
                </div>

                {config.watermarkMode === 'text' && (
                  <input
                    type="text"
                    value={config.watermarkText ?? 'TOEIC 1012'}
                    onChange={(e) =>
                      onChange({ ...config, watermarkText: e.target.value })
                    }
                    placeholder="Nội dung watermark..."
                    className="w-full px-2 py-1 text-xs text-zinc-900 bg-white border border-zinc-200 rounded"
                  />
                )}

                <div className="grid grid-cols-2 gap-1 p-0.5 bg-zinc-200/70 rounded">
                  <button
                    type="button"
                    onClick={() => onChange({ ...config, watermarkPattern: 'center' })}
                    className={`px-2 py-1 text-[10px] font-medium rounded cursor-pointer ${
                      (config.watermarkPattern ?? 'center') === 'center'
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    1 dấu giữa trang
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ ...config, watermarkPattern: 'tile' })}
                    className={`px-2 py-1 text-[10px] font-medium rounded cursor-pointer ${
                      config.watermarkPattern === 'tile'
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    Lặp toàn trang
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-600 mb-0.5">
                      <span>Độ mờ</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {Math.round((config.watermarkOpacity ?? 0.08) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.03}
                      max={0.3}
                      step={0.01}
                      value={config.watermarkOpacity ?? 0.08}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          watermarkOpacity: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-[#1E3A5F] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-600 mb-0.5">
                      <span>Cỡ</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {config.watermarkScalePct ?? 58}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      step={2}
                      value={config.watermarkScalePct ?? 58}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          watermarkScalePct: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#1E3A5F] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-600 mb-0.5">
                      <span>Xoay</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {config.watermarkRotationDeg ?? -26}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      step={1}
                      value={config.watermarkRotationDeg ?? -26}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          watermarkRotationDeg: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#1E3A5F] cursor-pointer"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-zinc-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(config.watermarkOnCover)}
                    onChange={(e) =>
                      onChange({ ...config, watermarkOnCover: e.target.checked })
                    }
                    className="rounded border-zinc-300 text-[#1E3A5F]"
                  />
                  <span>Hiện Watermark ở trang bìa</span>
                </label>
              </>
            )}
          </div>
        </div>

        <hr className="border-zinc-200" />

        {/* Tất cả thông tin chữ đầu trang & Running Header đều chỉnh sửa được */}
        <div className="space-y-2.5 pb-4">
          <div className="text-xs font-semibold text-zinc-700">
            Chỉnh sửa bìa, mở đầu &amp; Running Header
          </div>
          <div>
            <span className="block text-[10px] text-zinc-500 mb-0.5">
              Tên bộ giáo trình (Running Header trái)
            </span>
            <input
              type="text"
              value={config.seriesTitle}
              onChange={(e) => onChange({ ...config, seriesTitle: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>
          <div>
            <span className="block text-[10px] text-zinc-500 mb-0.5">
              Dòng phụ bản (in nghiêng, xanh xám)
            </span>
            <input
              type="text"
              value={config.seriesSubline}
              onChange={(e) => onChange({ ...config, seriesSubline: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>
          <div>
            <span className="block text-[10px] text-zinc-500 mb-0.5">
              Logo / Tên thương hiệu (Running Header phải)
            </span>
            <input
              type="text"
              value={config.brandName}
              onChange={(e) => onChange({ ...config, brandName: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>
          <div>
            <span className="block text-[10px] text-zinc-500 mb-0.5">
              Tiêu đề chuyên đề / sách lớn
            </span>
            <input
              type="text"
              value={config.bookTitle}
              onChange={(e) => onChange({ ...config, bookTitle: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>
          <div>
            <span className="block text-[10px] text-zinc-500 mb-0.5">
              Phụ đề trang bìa
            </span>
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => onChange({ ...config, subtitle: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[10px] text-zinc-500 mb-0.5">
                Giảng viên / Tác giả
              </span>
              <input
                type="text"
                value={config.author}
                onChange={(e) => onChange({ ...config, author: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>
            <div>
              <span className="block text-[10px] text-zinc-500 mb-0.5">
                Ngày tháng
              </span>
              <input
                type="text"
                value={config.publishDate}
                onChange={(e) => onChange({ ...config, publishDate: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>
          </div>
          <div>
            <span className="block text-[10px] text-zinc-500 mb-0.5">
              Đơn vị xuất bản
            </span>
            <input
              type="text"
              value={config.publisher}
              onChange={(e) => onChange({ ...config, publisher: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>

          <div className="p-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 space-y-2">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.coverSocialVisible !== false}
                onChange={(e) =>
                  onChange({ ...config, coverSocialVisible: e.target.checked })
                }
                className="rounded border-zinc-300 text-[#1E3A5F]"
              />
              <span>Hiện Facebook, TikTok &amp; QR Zalo trên bìa</span>
            </label>

            {config.coverSocialVisible !== false && (
              <>
                <div>
                  <span className="block text-[10px] text-zinc-500 mb-0.5">
                    Link Facebook
                  </span>
                  <input
                    type="text"
                    value={config.coverFacebook ?? ''}
                    onChange={(e) =>
                      onChange({ ...config, coverFacebook: e.target.value })
                    }
                    placeholder="https://www.facebook.com/..."
                    className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[10px] text-zinc-500 mb-0.5">
                      Kênh TikTok
                    </span>
                    <input
                      type="text"
                      value={config.coverTiktok ?? ''}
                      onChange={(e) =>
                        onChange({ ...config, coverTiktok: e.target.value })
                      }
                      placeholder="TOEIC 1012"
                      className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500 mb-0.5">
                      Chú thích QR
                    </span>
                    <input
                      type="text"
                      value={config.coverQrCaption ?? ''}
                      onChange={(e) =>
                        onChange({ ...config, coverQrCaption: e.target.value })
                      }
                      placeholder="Quét mã Zalo"
                      className="w-full px-2.5 py-1.5 text-xs text-zinc-900 bg-white border border-zinc-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <input
                    ref={coverQrInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            onChange({ ...config, coverQrImageUrl: reader.result });
                          }
                        };
                        reader.readAsDataURL(file);
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2 min-w-0">
                    {config.coverQrImageUrl && (
                      <img
                        src={config.coverQrImageUrl}
                        alt="QR Zalo"
                        className="w-8 h-8 object-contain rounded border border-zinc-200 bg-white shrink-0"
                      />
                    )}
                    <span className="text-[10px] text-zinc-500 truncate">
                      {config.coverQrImageUrl ? 'Ảnh QR Zalo' : 'Chưa có ảnh QR'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => coverQrInputRef.current?.click()}
                      className="px-2 py-1 text-[10px] font-medium text-[#1E3A5F] bg-white border border-zinc-200 hover:bg-zinc-100 rounded cursor-pointer"
                    >
                      Đổi ảnh QR
                    </button>
                    {config.coverQrImageUrl && (
                      <button
                        type="button"
                        onClick={() => onChange({ ...config, coverQrImageUrl: '' })}
                        className="px-2 py-1 text-[10px] font-medium text-red-600 bg-white border border-zinc-200 hover:bg-red-50 rounded cursor-pointer"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
                {config.coverQrImageUrl && (
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-500 mb-0.5">
                      <span>Kích thước mã QR</span>
                      <span className="font-mono font-semibold text-zinc-700">
                        {config.coverQrWidthMm ?? 44} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={24}
                      max={76}
                      step={2}
                      value={config.coverQrWidthMm ?? 44}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          coverQrWidthMm: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#1E3A5F] cursor-pointer"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
