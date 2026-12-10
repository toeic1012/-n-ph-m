import {
  BookConfig,
  ColorSchemeId,
  FontPairing,
  FontStyleGroup,
  PaperSize,
  PrintPurpose,
  PublicationType,
} from '../types/typesetting';

export const IPA_FONT_CSS = "'Noto Sans', 'Charis SIL', 'Doulos SIL', sans-serif";
export const DEFAULT_MONO_CSS = "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace";

export const FONT_STYLE_GROUPS: {
  id: FontStyleGroup;
  label: string;
  description: string;
  defaultPairing: FontPairing['id'];
}[] = [
  {
    id: 'academic',
    label: 'Học thuật (Sans + Serif)',
    description: 'Tiêu đề Sans-serif + Nội dung Serif cho giáo trình lý thuyết dài',
    defaultPairing: 'academic-be-lora',
  },
  {
    id: 'modern',
    label: 'Hiện đại (Toàn Sans + IPA)',
    description: 'Toàn bộ Sans-serif rõ nét, phù hợp ngoại ngữ, luyện thi, bài tập & phiên âm IPA',
    defaultPairing: 'modern-be-inter',
  },
  {
    id: 'technical',
    label: 'Kỹ thuật – Số liệu',
    description: 'IBM Plex Sans + JetBrains Mono, số liệu thẳng hàng (tabular-nums)',
    defaultPairing: 'tech-ibm-jetbrains',
  },
  {
    id: 'classic',
    label: 'Cổ điển / Times / Văn học',
    description: 'Tiêu đề & nội dung Serif đồng nhất hoặc Times New Roman chuẩn văn bản',
    defaultPairing: 'times-new-roman',
  },
];

export interface FontFamilyOption {
  name: string;
  css: string;
  category: 'Sans-serif (Hiện đại)' | 'Serif (Học thuật / Cổ điển)' | 'Viết tay / Sáng tạo' | 'Đơn cách (Kỹ thuật)';
}

export const AVAILABLE_FONTS: FontFamilyOption[] = [
  // Sans-serif
  { name: 'Be Vietnam Pro', css: "'Be Vietnam Pro', system-ui, sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Inter', css: "'Inter', 'Be Vietnam Pro', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Plus Jakarta Sans', css: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'IBM Plex Sans', css: "'IBM Plex Sans', 'Noto Sans', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Noto Sans', css: "'Noto Sans', system-ui, sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Lexend', css: "'Lexend', 'Be Vietnam Pro', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Montserrat', css: "'Montserrat', 'Be Vietnam Pro', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Quicksand', css: "'Quicksand', 'Nunito', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Nunito', css: "'Nunito', 'Quicksand', sans-serif", category: 'Sans-serif (Hiện đại)' },
  { name: 'Arial', css: "Arial, 'Helvetica Neue', 'Noto Sans', sans-serif", category: 'Sans-serif (Hiện đại)' },
  // Serif
  { name: 'Times New Roman', css: "'Times New Roman', 'Tinos', Times, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Lora', css: "'Lora', Georgia, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Source Serif 4', css: "'Source Serif 4', Georgia, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Noto Serif', css: "'Noto Serif', Georgia, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Merriweather', css: "'Merriweather', Georgia, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Playfair Display', css: "'Playfair Display', Georgia, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Cormorant Garamond', css: "'Cormorant Garamond', Georgia, serif", category: 'Serif (Học thuật / Cổ điển)' },
  { name: 'Georgia', css: "Georgia, 'Noto Serif', serif", category: 'Serif (Học thuật / Cổ điển)' },
  // Viết tay / Sáng tạo
  { name: 'Mali', css: "'Mali', 'Fredoka', 'Nunito', cursive, sans-serif", category: 'Viết tay / Sáng tạo' },
  { name: 'Fredoka', css: "'Fredoka', 'Mali', 'Nunito', sans-serif", category: 'Viết tay / Sáng tạo' },
  { name: 'Baloo 2', css: "'Baloo 2', 'Quicksand', sans-serif", category: 'Viết tay / Sáng tạo' },
  { name: 'Itim', css: "'Itim', 'Nunito', sans-serif", category: 'Viết tay / Sáng tạo' },
  { name: 'Patrick Hand', css: "'Patrick Hand', 'Nunito', sans-serif", category: 'Viết tay / Sáng tạo' },
  // Đơn cách
  { name: 'JetBrains Mono', css: DEFAULT_MONO_CSS, category: 'Đơn cách (Kỹ thuật)' },
];

export function resolveEffectiveFontPairing(config: BookConfig): FontPairing {
  const base = FONT_PAIRINGS.find((f) => f.id === config.fontPairing) || FONT_PAIRINGS[0];
  const headingOpt = config.customHeadingFont
    ? AVAILABLE_FONTS.find((f) => f.name === config.customHeadingFont)
    : undefined;
  const bodyOpt = config.customBodyFont
    ? AVAILABLE_FONTS.find((f) => f.name === config.customBodyFont)
    : undefined;

  if (!headingOpt && !bodyOpt) return base;

  return {
    ...base,
    headingFont: headingOpt ? headingOpt.name : base.headingFont,
    headingCss: headingOpt ? headingOpt.css : base.headingCss,
    bodyFont: bodyOpt ? bodyOpt.name : base.bodyFont,
    bodyCss: bodyOpt ? bodyOpt.css : base.bodyCss,
    labelSansFont: headingOpt ? headingOpt.name : base.labelSansFont,
    labelSansCss: headingOpt ? headingOpt.css : base.labelSansCss,
  };
}

export const FONT_PAIRINGS: FontPairing[] = [
  // Nhóm Học thuật (Tiêu đề Sans-serif + Nội dung Serif)
  {
    id: 'academic-be-lora',
    styleGroup: 'academic',
    label: 'Học thuật: Be Vietnam Pro (Tiêu đề) + Lora (Nội dung)',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'academic-inter-source',
    styleGroup: 'academic',
    label: 'Học thuật: Inter (Tiêu đề) + Source Serif 4 (Nội dung)',
    headingFont: 'Inter',
    headingCss: "'Inter', system-ui, sans-serif",
    bodyFont: 'Source Serif 4',
    bodyCss: "'Source Serif 4', Georgia, serif",
    labelSansFont: 'Inter',
    labelSansCss: "'Inter', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'academic-ibm-noto',
    styleGroup: 'academic',
    label: 'Học thuật: IBM Plex Sans (Tiêu đề) + Noto Serif (Nội dung)',
    headingFont: 'IBM Plex Sans',
    headingCss: "'IBM Plex Sans', system-ui, sans-serif",
    bodyFont: 'Noto Serif',
    bodyCss: "'Noto Serif', Georgia, serif",
    labelSansFont: 'IBM Plex Sans',
    labelSansCss: "'IBM Plex Sans', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  // Nhóm Hiện đại (Toàn bộ Sans-serif - Ngoại ngữ, luyện thi, bài tập)
  {
    id: 'modern-be-inter',
    styleGroup: 'modern',
    label: 'Hiện đại: Be Vietnam Pro (Tiêu đề) + Inter (Nội dung)',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'Noto Sans', system-ui, sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'modern-jakarta-noto',
    styleGroup: 'modern',
    label: 'Hiện đại (IPA): Plus Jakarta Sans + Noto Sans',
    headingFont: 'Plus Jakarta Sans',
    headingCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Noto Sans',
    bodyCss: "'Noto Sans', system-ui, sans-serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  // Nhóm Kỹ thuật - Số liệu
  {
    id: 'tech-ibm-jetbrains',
    styleGroup: 'technical',
    label: 'Kỹ thuật: IBM Plex Sans + JetBrains Mono (Số liệu)',
    headingFont: 'IBM Plex Sans',
    headingCss: "'IBM Plex Sans', system-ui, sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', system-ui, sans-serif",
    labelSansFont: 'IBM Plex Sans',
    labelSansCss: "'IBM Plex Sans', system-ui, sans-serif",
    monoFont: 'JetBrains Mono',
    monoCss: DEFAULT_MONO_CSS,
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  // Nhóm Cổ điển / Văn bản / Tiểu thuyết
  {
    id: 'academic-serif-lora',
    styleGroup: 'classic',
    label: 'Cổ điển: Lora (Serif toàn bộ) + Be Vietnam Pro (Nhãn)',
    headingFont: 'Lora',
    headingCss: "'Lora', Georgia, serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'academic-serif-noto',
    styleGroup: 'classic',
    label: 'Cổ điển: Noto Serif + Be Vietnam Pro (Nhãn)',
    headingFont: 'Noto Serif',
    headingCss: "'Noto Serif', Georgia, serif",
    bodyFont: 'Noto Serif',
    bodyCss: "'Noto Serif', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'times-new-roman',
    styleGroup: 'classic',
    label: 'Times New Roman (Chuẩn văn bản & Giáo trình)',
    headingFont: 'Times New Roman',
    headingCss: "'Times New Roman', 'Tinos', Times, serif",
    bodyFont: 'Times New Roman',
    bodyCss: "'Times New Roman', 'Tinos', Times, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật', 'Sách kỹ năng'],
  },
  {
    id: 'serif-classic',
    styleGroup: 'classic',
    label: 'Văn học: Playfair Display + Lora',
    headingFont: 'Playfair Display',
    headingCss: "'Playfair Display', Georgia, serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Sách kỹ năng', 'Tiểu thuyết'],
  },
  {
    id: 'literary-book',
    styleGroup: 'classic',
    label: 'Văn học: Cormorant Garamond + Lora',
    headingFont: 'Cormorant Garamond',
    headingCss: "'Cormorant Garamond', Georgia, serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Tiểu thuyết', 'Sách kỹ năng'],
  },
  // Nhóm 5 Chuẩn Quốc tế & B&W Print-Safe Mới
  {
    id: 'us-academic-jakarta-ibm',
    styleGroup: 'modern',
    label: 'Giáo trình Mỹ (us-academic): Plus Jakarta Sans (800) + IBM Plex Sans',
    headingFont: 'Plus Jakarta Sans',
    headingCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Noto Sans', sans-serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', 'IBM Plex Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'swiss-grid-inter',
    styleGroup: 'technical',
    label: 'Lưới Thụy Sĩ (swiss-grid): Inter (800) + Inter (400 / 500)',
    headingFont: 'Inter',
    headingCss: "'Inter', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'Noto Sans', sans-serif",
    labelSansFont: 'Inter',
    labelSansCss: "'Inter', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật', 'Sách kỹ năng'],
  },
  {
    id: 'uk-editorial-merriweather-be',
    styleGroup: 'academic',
    label: 'Học thuật Anh (uk-editorial): Merriweather (700) + Be Vietnam Pro',
    headingFont: 'Merriweather',
    headingCss: "'Merriweather', Georgia, serif",
    bodyFont: 'Be Vietnam Pro',
    bodyCss: "'Be Vietnam Pro', system-ui, sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Sách học thuật', 'Giáo trình'],
  },
  {
    id: 'th-shortnote-quicksand-nunito',
    styleGroup: 'modern',
    label: 'Sổ tay Thái Pastel (th-shortnote): Quicksand (700) + Nunito',
    headingFont: 'Quicksand',
    headingCss: "'Quicksand', 'Nunito', sans-serif",
    bodyFont: 'Nunito',
    bodyCss: "'Nunito', 'Quicksand', sans-serif",
    labelSansFont: 'Quicksand',
    labelSansCss: "'Quicksand', 'Nunito', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-cheatsheet-lexend-be',
    styleGroup: 'modern',
    label: 'Luyện thi Thái cấp tốc (th-cheatsheet): Lexend (800) + Be Vietnam Pro',
    headingFont: 'Lexend',
    headingCss: "'Lexend', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Be Vietnam Pro',
    bodyCss: "'Be Vietnam Pro', system-ui, sans-serif",
    labelSansFont: 'Lexend',
    labelSansCss: "'Lexend', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  // Nhóm Quốc tế (các mẫu bố cục chuyên biệt)
  {
    id: 'korea-be-jakarta',
    styleGroup: 'modern',
    label: 'Hàn Quốc (K-Aesthetic): Be Vietnam Pro + Plus Jakarta Sans',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Plus Jakarta Sans',
    bodyCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'usa-montserrat-inter',
    styleGroup: 'modern',
    label: 'Mỹ (Cornell): Montserrat + Inter',
    headingFont: 'Montserrat',
    headingCss: "'Montserrat', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'Noto Sans', sans-serif",
    labelSansFont: 'Montserrat',
    labelSansCss: "'Montserrat', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'china-a-noto-lora',
    styleGroup: 'academic',
    label: 'Trung Quốc A (Tân Trung Hoa): Noto Serif + Lora',
    headingFont: 'Noto Serif',
    headingCss: "'Noto Serif', Georgia, serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', 'Noto Serif', Georgia, serif",
    labelSansFont: 'Noto Serif',
    labelSansCss: "'Noto Serif', Georgia, serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật', 'Tiểu thuyết'],
  },
  {
    id: 'china-b-bevietnam',
    styleGroup: 'modern',
    label: 'Trung Quốc B (Luyện thi): Be Vietnam Pro (500/700/800)',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Be Vietnam Pro',
    bodyCss: "'Be Vietnam Pro', system-ui, sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'canada-lexend-inter',
    styleGroup: 'modern',
    label: 'Canada (Swiss Grid): Lexend + Inter',
    headingFont: 'Lexend',
    headingCss: "'Lexend', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'Noto Sans', sans-serif",
    labelSansFont: 'Lexend',
    labelSansCss: "'Lexend', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'russia-merriweather-noto',
    styleGroup: 'classic',
    label: 'Nga (Học thuật Cổ điển): Merriweather + Noto Serif',
    headingFont: 'Merriweather',
    headingCss: "'Merriweather', 'Noto Serif', Georgia, serif",
    bodyFont: 'Noto Serif',
    bodyCss: "'Noto Serif', Georgia, serif",
    labelSansFont: 'Noto Serif',
    labelSansCss: "'Noto Serif', Georgia, serif",
    recommendedFor: ['Sách học thuật', 'Giáo trình'],
  },
  {
    id: 'finland-lexend-ibm',
    styleGroup: 'modern',
    label: 'Phần Lan (Helsinki Koulukirja): Lexend + IBM Plex Sans',
    headingFont: 'Lexend',
    headingCss: "'Lexend', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Noto Sans', sans-serif",
    labelSansFont: 'Lexend',
    labelSansCss: "'Lexend', 'IBM Plex Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'denmark-source-jakarta',
    styleGroup: 'academic',
    label: 'Đan Mạch (Copenhagen Gyldendal): Source Serif 4 + Plus Jakarta Sans',
    headingFont: 'Source Serif 4',
    headingCss: "'Source Serif 4', 'Playfair Display', Georgia, serif",
    bodyFont: 'Source Serif 4',
    bodyCss: "'Source Serif 4', Georgia, serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Sách học thuật', 'Giáo trình', 'Tiểu thuyết'],
  },
  {
    id: 'belgium-be-inter',
    styleGroup: 'modern',
    label: 'Bỉ (Antwerp Ligne Claire): Be Vietnam Pro + Inter',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'IBM Plex Sans', sans-serif",
    labelSansFont: 'IBM Plex Sans',
    labelSansCss: "'IBM Plex Sans', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'brazil-cormorant-jakarta',
    styleGroup: 'classic',
    label: 'Brazil (São Paulo Cosac): Cormorant Garamond + Plus Jakarta Sans',
    headingFont: 'Cormorant Garamond',
    headingCss: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
    bodyFont: 'Plus Jakarta Sans',
    bodyCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    labelSansFont: 'Montserrat',
    labelSansCss: "'Montserrat', 'Plus Jakarta Sans', sans-serif",
    recommendedFor: ['Sách kỹ năng', 'Giáo trình', 'Tiểu thuyết'],
  },
  {
    id: 'uk-playfair-source',
    styleGroup: 'classic',
    label: 'Anh Quốc (Oxford Press): Playfair Display + Source Serif 4',
    headingFont: 'Playfair Display',
    headingCss: "'Playfair Display', 'Source Serif 4', Georgia, serif",
    bodyFont: 'Source Serif 4',
    bodyCss: "'Source Serif 4', Georgia, serif",
    labelSansFont: 'IBM Plex Sans',
    labelSansCss: "'IBM Plex Sans', 'Inter', sans-serif",
    recommendedFor: ['Sách học thuật', 'Giáo trình'],
  },
  {
    id: 'france-cormorant-lora',
    styleGroup: 'classic',
    label: 'Pháp (Éditions Gallimard): Cormorant Garamond + Lora',
    headingFont: 'Cormorant Garamond',
    headingCss: "'Cormorant Garamond', Georgia, serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', Georgia, serif",
    labelSansFont: 'Lora',
    labelSansCss: "'Lora', Georgia, serif",
    recommendedFor: ['Sách học thuật', 'Tiểu thuyết', 'Giáo trình'],
  },
  {
    id: 'germany-montserrat-ibm',
    styleGroup: 'modern',
    label: 'Đức (Bauhaus): Montserrat + IBM Plex Sans',
    headingFont: 'Montserrat',
    headingCss: "'Montserrat', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Inter', sans-serif",
    labelSansFont: 'Montserrat',
    labelSansCss: "'Montserrat', 'IBM Plex Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'switzerland-inter-ibm',
    styleGroup: 'technical',
    label: 'Thụy Sĩ (Swiss Style): Inter + IBM Plex Sans',
    headingFont: 'Inter',
    headingCss: "'Inter', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Inter', sans-serif",
    labelSansFont: 'Inter',
    labelSansCss: "'Inter', 'IBM Plex Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật', 'Sách kỹ năng'],
  },
  {
    id: 'singapore-jakarta-inter',
    styleGroup: 'modern',
    label: 'Singapore (SAP Workbook): Plus Jakarta Sans + Inter',
    headingFont: 'Plus Jakarta Sans',
    headingCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'Noto Sans', sans-serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', 'Inter', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'sweden-nunito-lora',
    styleGroup: 'academic',
    label: 'Thụy Điển (Nordic Hygge): Nunito + Lora',
    headingFont: 'Nunito',
    headingCss: "'Nunito', 'Plus Jakarta Sans', sans-serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', Georgia, serif",
    labelSansFont: 'Nunito',
    labelSansCss: "'Nunito', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng', 'Tiểu thuyết'],
  },
  {
    id: 'italy-cormorant-ibm',
    styleGroup: 'academic',
    label: 'Ý (Milanese Arch): Cormorant Garamond + IBM Plex Sans',
    headingFont: 'Cormorant Garamond',
    headingCss: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Inter', sans-serif",
    labelSansFont: 'IBM Plex Sans',
    labelSansCss: "'IBM Plex Sans', sans-serif",
    recommendedFor: ['Sách học thuật', 'Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'spain-playfair-jakarta',
    styleGroup: 'academic',
    label: 'Tây Ban Nha (Mediterráneo): Playfair Display + Plus Jakarta Sans',
    headingFont: 'Playfair Display',
    headingCss: "'Playfair Display', Georgia, serif",
    bodyFont: 'Plus Jakarta Sans',
    bodyCss: "'Plus Jakarta Sans', 'Inter', sans-serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'australia-lexend-jakarta',
    styleGroup: 'modern',
    label: 'Úc (Coastal Modern): Lexend + Plus Jakarta Sans',
    headingFont: 'Lexend',
    headingCss: "'Lexend', 'Be Vietnam Pro', sans-serif",
    bodyFont: 'Plus Jakarta Sans',
    bodyCss: "'Plus Jakarta Sans', 'Inter', sans-serif",
    labelSansFont: 'Lexend',
    labelSansCss: "'Lexend', 'Plus Jakarta Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'netherlands-ibm-mono',
    styleGroup: 'technical',
    label: 'Hà Lan (Dutch Grid): IBM Plex Sans + JetBrains Mono',
    headingFont: 'IBM Plex Sans',
    headingCss: "'IBM Plex Sans', 'Inter', sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Inter', sans-serif",
    labelSansFont: 'JetBrains Mono',
    labelSansCss: "'JetBrains Mono', 'IBM Plex Sans', monospace",
    monoFont: 'JetBrains Mono',
    monoCss: DEFAULT_MONO_CSS,
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'taiwan-noto-serif',
    styleGroup: 'classic',
    label: 'Đài Loan (Văn Thanh Eslite): Noto Serif + Lora',
    headingFont: 'Noto Serif',
    headingCss: "'Noto Serif', Georgia, serif",
    bodyFont: 'Lora',
    bodyCss: "'Lora', 'Noto Serif', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Sách kỹ năng', 'Tiểu thuyết', 'Giáo trình'],
  },
  {
    id: 'india-merriweather-inter',
    styleGroup: 'academic',
    label: 'Ấn Độ (Modern Academic): Merriweather + Inter',
    headingFont: 'Merriweather',
    headingCss: "'Merriweather', 'Noto Serif', Georgia, serif",
    bodyFont: 'Inter',
    bodyCss: "'Inter', 'Noto Sans', sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', 'Inter', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'thailand-baloo-nunito',
    styleGroup: 'modern',
    label: 'Thái Lan (Playful Study): Baloo 2 + Nunito',
    headingFont: 'Baloo 2',
    headingCss: "'Baloo 2', 'Be Vietnam Pro', cursive, sans-serif",
    bodyFont: 'Nunito',
    bodyCss: "'Nunito', 'Plus Jakarta Sans', sans-serif",
    labelSansFont: 'Baloo 2',
    labelSansCss: "'Baloo 2', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-shortnote-mali-quicksand',
    styleGroup: 'modern',
    label: 'Thai Short Note: Mali + Quicksand',
    headingFont: 'Mali',
    headingCss: "'Mali', 'Baloo 2', cursive, sans-serif",
    bodyFont: 'Quicksand',
    bodyCss: "'Quicksand', 'Nunito', sans-serif",
    labelSansFont: 'Mali',
    labelSansCss: "'Mali', 'Quicksand', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-comic-baloo-nunito',
    styleGroup: 'modern',
    label: 'Thai Comic Study: Baloo 2 + Nunito',
    headingFont: 'Baloo 2',
    headingCss: "'Baloo 2', 'Be Vietnam Pro', cursive, sans-serif",
    bodyFont: 'Nunito',
    bodyCss: "'Nunito', 'Plus Jakarta Sans', sans-serif",
    labelSansFont: 'Baloo 2',
    labelSansCss: "'Baloo 2', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-kawaii-quicksand-nunito',
    styleGroup: 'modern',
    label: 'Thai Kawaii Pastel: Quicksand + Nunito',
    headingFont: 'Quicksand',
    headingCss: "'Quicksand', 'Nunito', sans-serif",
    bodyFont: 'Nunito',
    bodyCss: "'Nunito', 'Quicksand', sans-serif",
    labelSansFont: 'Quicksand',
    labelSansCss: "'Quicksand', 'Nunito', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-cheatsheet-bevietnam',
    styleGroup: 'modern',
    label: 'Thai Visual Cheat Sheet: Be Vietnam Pro (800/400)',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Be Vietnam Pro',
    bodyCss: "'Be Vietnam Pro', system-ui, sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-comic-green-mali-be',
    styleGroup: 'modern',
    label: 'Thai Comic Cheat-Sheet Xanh Lá: Mali + Be Vietnam Pro',
    headingFont: 'Mali',
    headingCss: "'Mali', 'Fredoka', 'Nunito', cursive, sans-serif",
    bodyFont: 'Be Vietnam Pro',
    bodyCss: "'Be Vietnam Pro', 'Nunito', system-ui, sans-serif",
    labelSansFont: 'Mali',
    labelSansCss: "'Mali', 'Fredoka', 'Nunito', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'th-classroom-itim-nunito',
    styleGroup: 'modern',
    label: 'Thai Classroom Pop: Itim / Patrick Hand + Nunito',
    headingFont: 'Itim',
    headingCss: "'Itim', 'Patrick Hand', 'Baloo 2', cursive, sans-serif",
    bodyFont: 'Nunito',
    bodyCss: "'Nunito', 'Quicksand', sans-serif",
    labelSansFont: 'Patrick Hand',
    labelSansCss: "'Patrick Hand', 'Itim', 'Nunito', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'toeic-1012-jakarta-ibm',
    styleGroup: 'academic',
    label: 'TOEIC 1012 (Nền trắng chữ đen): Plus Jakarta Sans + IBM Plex Sans',
    headingFont: 'Plus Jakarta Sans',
    headingCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Be Vietnam Pro', system-ui, sans-serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', 'IBM Plex Sans', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'vn-textbook-bevietnam',
    styleGroup: 'modern',
    label: 'Giáo khoa Việt Nam: Be Vietnam Pro (700/800) + Be Vietnam Pro (400/500)',
    headingFont: 'Be Vietnam Pro',
    headingCss: "'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'Be Vietnam Pro',
    bodyCss: "'Be Vietnam Pro', 'Noto Sans', system-ui, sans-serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
  {
    id: 'vn-university-merriweather-source',
    styleGroup: 'classic',
    label: 'Giáo trình Đại học VN (ĐHQG): Merriweather + Source Serif 4',
    headingFont: 'Merriweather',
    headingCss: "'Merriweather', 'Noto Serif', Georgia, serif",
    bodyFont: 'Source Serif 4',
    bodyCss: "'Source Serif 4', 'Lora', Georgia, serif",
    labelSansFont: 'Be Vietnam Pro',
    labelSansCss: "'Be Vietnam Pro', system-ui, sans-serif",
    recommendedFor: ['Giáo trình', 'Sách học thuật'],
  },
  {
    id: 'vn-exam-jakarta-ibm',
    styleGroup: 'modern',
    label: 'Ôn thi THPT / ĐGNL Việt Nam: Plus Jakarta Sans + IBM Plex Sans',
    headingFont: 'Plus Jakarta Sans',
    headingCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', system-ui, sans-serif",
    bodyFont: 'IBM Plex Sans',
    bodyCss: "'IBM Plex Sans', 'Be Vietnam Pro', system-ui, sans-serif",
    labelSansFont: 'Plus Jakarta Sans',
    labelSansCss: "'Plus Jakarta Sans', 'Be Vietnam Pro', sans-serif",
    recommendedFor: ['Giáo trình', 'Sách kỹ năng'],
  },
];

export interface ColorSchemePreset {
  id: Exclude<ColorSchemeId, 'custom'>;
  name: string;
  shortName: string;
  textColor: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  boxBgColor: string;
  borderColor: string;
  description: string;
}

export const COLOR_SCHEMES: ColorSchemePreset[] = [
  {
    id: 'navy',
    name: '1. Xanh Navy học thuật',
    shortName: 'Xanh Navy (#1E3A5F)',
    textColor: '#111827',
    primaryColor: '#1E3A5F',
    secondaryColor: '#2B5B84',
    accentColor: '#B91C1C',
    boxBgColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    description: 'Nhấn chính #1E3A5F · Nhấn phụ #B91C1C · Nền hộp #F8FAFC',
  },
  {
    id: 'teal',
    name: '2. Xanh Cổ Vịt hiện đại',
    shortName: 'Xanh Cổ Vịt (#0F4C5C)',
    textColor: '#111827',
    primaryColor: '#0F4C5C',
    secondaryColor: '#156175',
    accentColor: '#B45309',
    boxBgColor: '#F4F9F9',
    borderColor: '#CBD5E1',
    description: 'Nhấn chính #0F4C5C · Nhấn phụ #B45309 · Nền hộp #F4F9F9',
  },
  {
    id: 'moss',
    name: '3. Xanh Rêu trung tính',
    shortName: 'Xanh Rêu (#1B4332)',
    textColor: '#111827',
    primaryColor: '#1B4332',
    secondaryColor: '#2D6A4F',
    accentColor: '#9A3412',
    boxBgColor: '#F6F8F7',
    borderColor: '#D1D5DB',
    description: 'Nhấn chính #1B4332 · Nhấn phụ #9A3412 · Nền hộp #F6F8F7',
  },
];

export const PRINT_PURPOSES: {
  id: PrintPurpose;
  label: string;
  note: string;
}[] = [
  {
    id: 'screen-color',
    label: 'Đọc PDF màn hình & in màu',
    note: 'Dùng mực đen than #111827 và bảng màu đầy đủ với nền hộp nhạt 5–10%.',
  },
  {
    id: 'cmyk-print',
    label: 'In ấn chuyên nghiệp CMYK',
    note: 'Chữ nội dung chuyển về đen thuần C:0 M:0 Y:0 K:100 (#000000) để không bị nhòe chữ khi in offset.',
  },
  {
    id: 'bw-photocopy',
    label: 'Photocopy trắng đen',
    note: 'Tự động chuyển sắc độ xám tương phản cao, phân biệt hộp Lý thuyết & Cảnh báo bằng kiểu viền đậm/nét đứt.',
  },
];

export const PAPER_DIMENSIONS: Record<
  PaperSize,
  {
    label: string;
    widthMm: number;
    heightMm: number;
    recommendedPt: [number, number];
    defaultPt: number;
    marginsDuplex: { top: number; bottom: number; inner: number; outer: number };
    marginsDigital: { top: number; bottom: number; inner: number; outer: number };
  }
> = {
  A4: {
    label: 'A4 (210 × 297 mm)',
    widthMm: 210,
    heightMm: 297,
    recommendedPt: [11, 12],
    defaultPt: 11.5,
    marginsDuplex: { top: 22, bottom: 22, inner: 24, outer: 18 },
    marginsDigital: { top: 20, bottom: 22, inner: 22, outer: 18 },
  },
  B5: {
    label: 'B5 (176 × 250 mm)',
    widthMm: 176,
    heightMm: 250,
    recommendedPt: [10, 11],
    defaultPt: 10.5,
    marginsDuplex: { top: 20, bottom: 22, inner: 24, outer: 17 },
    marginsDigital: { top: 20, bottom: 21, inner: 20, outer: 20 },
  },
  A5: {
    label: 'A5 (148 × 210 mm)',
    widthMm: 148,
    heightMm: 210,
    recommendedPt: [10, 11],
    defaultPt: 10.5,
    marginsDuplex: { top: 18, bottom: 20, inner: 21, outer: 15 },
    marginsDigital: { top: 18, bottom: 19, inner: 18, outer: 18 },
  },
};

export interface TypographicScale {
  coverTitlePt: number;
  h1Pt: number;
  h2Pt: number;
  h3Pt: number;
  bodyPt: number;
  boxPt: number;
  metaPt: number;
  h2BeforePt: number;
  h2AfterPt: number;
  h3BeforePt: number;
  h3AfterPt: number;
  paraAfterPt: number;
}

/**
 * Computes exact typographic scale & proximity spacing per paper size (A4 vs B5/A5)
 * matching Editorial Typography & Print Design Standards.
 */
export function getTypographicScale(config: BookConfig): TypographicScale {
  const isA4 = config.paperSize === 'A4';
  const isComicGreen = config.internationalTemplate === 'th-comic-green';
  const isToeic1012 = config.internationalTemplate === 'toeic-1012';
  const bodyPt = config.fontSizePt;
  const baseBody = isA4 ? 11.5 : 10.5;
  const deltaRatio = bodyPt / baseBody;
  const clamp = (val: number, min: number, max: number) =>
    Math.round(Math.min(max, Math.max(min, val)) * 10) / 10;

  if (isComicGreen) {
    const compactRatio = bodyPt / 9.8;
    return {
      coverTitlePt: clamp(22 * compactRatio, 18, 26),
      h1Pt: clamp(14.5 * compactRatio, 12.5, 18),
      h2Pt: clamp(11.4 * compactRatio, 10, 14),
      h3Pt: clamp(10.2 * compactRatio, 9.2, 12.5),
      bodyPt,
      boxPt: Math.round(Math.max(8.5, Math.min(bodyPt, bodyPt - 0.3)) * 10) / 10,
      metaPt: 7.8,
      h2BeforePt: 8,
      h2AfterPt: 4,
      h3BeforePt: 6,
      h3AfterPt: 3,
      paraAfterPt: 4.5,
    };
  }

  if (isToeic1012) {
    const toeicRatio = bodyPt / 10.5;
    return {
      coverTitlePt: clamp(22 * toeicRatio, 19, 26),
      h1Pt: clamp(15.5 * toeicRatio, 14, 18.5),
      h2Pt: clamp(12.5 * toeicRatio, 11.5, 14.5),
      h3Pt: clamp(11.2 * toeicRatio, 10.5, 13),
      bodyPt,
      boxPt: Math.round(Math.max(9.0, bodyPt - 0.5) * 10) / 10,
      metaPt: 8.5,
      h2BeforePt: 18,
      h2AfterPt: 8,
      h3BeforePt: 15,
      h3AfterPt: 6,
      paraAfterPt: 10,
    };
  }

  return {
    // A4: 22-28pt, B5/A5: 20-24pt
    coverTitlePt: isA4 ? clamp(24 * deltaRatio, 22, 28) : clamp(22 * deltaRatio, 20, 24),
    // A4: 16-20pt, B5/A5: 15-17pt
    h1Pt: isA4 ? clamp(18 * deltaRatio, 16, 20) : clamp(16 * deltaRatio, 15, 17),
    // A4: 13-14.5pt, B5/A5: 12.5-13.5pt
    h2Pt: isA4 ? clamp(13.8 * deltaRatio, 13, 14.5) : clamp(13 * deltaRatio, 12.5, 13.5),
    // A4: 11.5-12.5pt, B5/A5: 11-11.5pt
    h3Pt: isA4 ? clamp(12 * deltaRatio, 11.5, 12.5) : clamp(11.2 * deltaRatio, 11, 11.5),
    bodyPt,
    // Tables, Boxes, Examples: 0.5-1pt smaller than Body
    boxPt: Math.round(Math.max(8.5, bodyPt - 0.8) * 10) / 10,
    // Header, Footer, Captions: A4 8.5-9pt, B5/A5 8-8.5pt
    metaPt: isA4 ? 8.5 : 8.2,
    // Proximity rule: Space Before is 2-3x Space After
    h2BeforePt: 16,
    h2AfterPt: 6,
    h3BeforePt: 12,
    h3AfterPt: 4.5,
    // Spaced paragraphs: 6-8pt after
    paraAfterPt: 7,
  };
}

export interface EffectiveColors {
  textCol: string;
  subTextCol: string;
  primaryCol: string;
  secondaryCol: string;
  accentCol: string;
  boxBgCol: string;
  warningBgCol: string;
  borderCol: string;
  chapterTitleCol: string;
  h2Col: string;
  h3Col: string;
  isBwPhotocopy: boolean;
  isCmyk: boolean;
}

export function resolveEffectiveColors(config: BookConfig): EffectiveColors {
  const purpose = config.printPurpose ?? 'screen-color';
  const isBwPhotocopy = purpose === 'bw-photocopy';
  const isCmyk = purpose === 'cmyk-print';

  if (isBwPhotocopy) {
    return {
      textCol: '#000000',
      subTextCol: '#475569',
      primaryCol: '#111827',
      secondaryCol: '#374151',
      accentCol: '#1F2937',
      boxBgCol: '#F3F4F6',
      warningBgCol: '#E5E7EB',
      borderCol: '#9CA3AF',
      chapterTitleCol: '#000000',
      h2Col: '#111827',
      h3Col: '#1F2937',
      isBwPhotocopy: true,
      isCmyk: false,
    };
  }

  const rawText = config.textColor || '#111827';
  const textCol = isCmyk ? '#000000' : rawText;
  const primaryCol = config.primaryColor || '#1E3A5F';
  const secondaryCol = config.secondaryColor || '#2B5B84';
  const accentCol = config.accentColor || '#B91C1C';
  const boxBgCol = config.boxBgColor || '#F8FAFC';
  const borderCol = config.borderColor || '#CBD5E1';
  const chapterTitleCol =
    config.chapterTitleColor && config.chapterTitleColor !== '#111827'
      ? config.chapterTitleColor
      : isCmyk
      ? '#000000'
      : config.chapterTitleColor || textCol;
  const h2Col = config.h2Color || primaryCol;
  const h3Col = config.h3Color || secondaryCol;

  const warningBgCol =
    config.colorSchemeId === 'teal'
      ? '#FFFBEB'
      : config.colorSchemeId === 'moss'
      ? '#FFF7ED'
      : '#FEF2F2';

  return {
    textCol,
    subTextCol: '#475569',
    primaryCol,
    secondaryCol,
    accentCol,
    boxBgCol,
    warningBgCol,
    borderCol,
    chapterTitleCol,
    h2Col,
    h3Col,
    isBwPhotocopy: false,
    isCmyk,
  };
}

/**
 * Checks whether a hex color is too bright/pastel/neon to serve as readable ink on white paper.
 */
export function isLowContrastLightColor(hex?: string): boolean {
  if (!hex) return false;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  // Contrast ratio against pure white (#FFFFFF): (1.05) / (lum + 0.05).
  // Require at least ~3.5:1 (lum <= 0.25) so pastel/neon yellow/pink/light green is flagged.
  return lum > 0.25;
}

export const PUBLICATION_DEFAULTS: Record<
  PublicationType,
  {
    paperSize: PaperSize;
    paragraphStyle: 'spaced' | 'indented';
    fontPairing: FontPairing['id'];
    lineHeight: number;
    openingStyle: 'academic-header' | 'separate-cover';
    chapterStyle: 'academic-centered' | 'stacked-left';
    description: string;
  }
> = {
  'Giáo trình': {
    paperSize: 'A4',
    paragraphStyle: 'spaced',
    fontPairing: 'academic-be-lora',
    lineHeight: 1.45,
    openingStyle: 'academic-header',
    chapterStyle: 'academic-centered',
    description: 'Chuẩn giáo trình học thuật: Tiêu đề Sans-serif + Nội dung Serif, màu #1E3A5F, giãn đoạn 7pt.',
  },
  'Sách kỹ năng': {
    paperSize: 'A5',
    paragraphStyle: 'spaced',
    fontPairing: 'modern-be-inter',
    lineHeight: 1.45,
    openingStyle: 'separate-cover',
    chapterStyle: 'stacked-left',
    description: 'Nhịp đọc thoáng, bộ font hiện đại rõ nét, ví dụ tình huống và mẹo làm nhanh tách bạch.',
  },
  'Sách học thuật': {
    paperSize: 'B5',
    paragraphStyle: 'spaced',
    fontPairing: 'academic-ibm-noto',
    lineHeight: 1.45,
    openingStyle: 'separate-cover',
    chapterStyle: 'stacked-left',
    description: 'Chặt chẽ về số liệu, công thức, bảng dài lặp tiêu đề và chú thích khoa học.',
  },
  'Tiểu thuyết': {
    paperSize: 'A5',
    paragraphStyle: 'indented',
    fontPairing: 'literary-book',
    lineHeight: 1.45,
    openingStyle: 'separate-cover',
    chapterStyle: 'stacked-left',
    description: 'Thụt đầu dòng 6mm chuẩn văn học, giữ nhịp văn liên tục và trang mở chương trang trọng.',
  },
};
