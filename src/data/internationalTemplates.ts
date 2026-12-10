import { BookConfig, InternationalTemplateId } from '../types/typesetting';

export interface PresetPalette {
  background: string;
  primary: string;
  accent: string;
  surface: string;
  border: string;
  text: string;
}

export interface PresetTypography {
  heading: string;
  body: string;
}

export interface PresetSpecs {
  pageGrid: string;
  grid: string;
  chapterHeader: string;
  calloutBox: string;
  vocabTable: string;
  exampleBlock: string;
  practiceBlock: string;
  headerFooter: string;
}

export interface InternationalTemplateSpec {
  id: Exclude<InternationalTemplateId, 'default'>;
  group: 'international' | 'thai' | 'vietnam';
  isFeaturedStandard?: boolean;
  code: string;
  country: string;
  name: string;
  subtitle: string;
  tagline: string;
  audience: string;
  palette: PresetPalette;
  colors: {
    background: string;
    primary: string;
    accent: string;
    secondary: string;
    surface: string;
    warningSurface: string;
    border: string;
    text: string;
  };
  typography: PresetTypography;
  fonts: {
    heading: string;
    headingWeight: string;
    body: string;
    bodyWeight: string;
  };
  specs: PresetSpecs;
  printSafeRules: string;
  configOverrides: Partial<BookConfig>;
}

interface RawTemplateSpec
  extends Omit<InternationalTemplateSpec, 'palette' | 'typography' | 'specs' | 'printSafeRules'> {
  palette?: PresetPalette;
  typography?: PresetTypography;
  specs: Omit<PresetSpecs, 'pageGrid'> & { pageGrid?: string };
  printSafeRules?: string;
}

const RAW_PAGE_LAYOUT_PRESETS: RawTemplateSpec[] = [
  {
    id: 'us-academic',
    group: 'international',
    isFeaturedStandard: true,
    code: 'CHUẨN 01',
    country: 'Phong cách Mỹ',
    name: 'Giáo trình Mỹ',
    subtitle: 'US Academic · Lề ghi chú & Băng Navy',
    tagline:
      'Chuẩn sách giáo trình đại học Hoa Kỳ: dải băng Navy đậm, số chương đỏ tiêu điểm, bảng zebra thoáng và khung bài tập huy hiệu sắc nét.',
    audience: 'Đại học · Giáo trình chuẩn · In màu & B&W',
    colors: {
      background: '#FFFFFF',
      primary: '#1E3A8A',
      accent: '#DC2626',
      secondary: '#1D4ED8',
      surface: '#F1F5F9',
      warningSurface: '#FEF2F2',
      border: '#94A3B8',
      text: '#0F172A',
    },
    fonts: {
      heading: 'Plus Jakarta Sans',
      headingWeight: '800',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Lưới 1 cột chính kết hợp lề ghi chú mở rộng bên trái, bo góc nhẹ hiện đại (4px), phân tách các phần bằng thanh ngang mảnh 1.5px màu #1E3A8A.',
      grid:
        'Lưới 1 cột chính kết hợp lề ghi chú mở rộng bên trái, bo góc nhẹ hiện đại (4px), phân tách các phần bằng thanh ngang mảnh 1.5px màu #1E3A8A.',
      chapterHeader:
        'Dải băng ngang nền #1E3A8A chữ trắng ở trên cùng ghi nhãn "CHƯƠNG / UNIT", bên dưới là số chương lớn màu #DC2626 đặt cạnh tiêu đề chính in hoa đậm nét.',
      calloutBox:
        'Khối nền #F1F5F9 bo góc 4px, không viền quanh nhưng có thanh dọc dày 4px bên trái (#1E3A8A cho ghi chú thường, #DC2626 cho cảnh báo/lỗi sai), tiêu đề hộp in đậm kèm biểu tượng nhỏ.',
      vocabTable:
        'Đầu bảng nền #1E3A8A chữ trắng; các hàng dữ liệu xen kẽ nền trắng và #F1F5F9 (zebra striping), đường kẻ ngang mảnh #94A3B8, không kẻ dọc giữa các cột.',
      exampleBlock:
        'Nền trắng có viền bao 1px solid #94A3B8, góc trên bên trái gắn nhãn chữ nhật nhỏ nền #1E3A8A chữ trắng ghi "VÍ DỤ / EXAMPLE".',
      practiceBlock:
        'Số câu đánh dạng huy hiệu bo góc 4px nền #1E3A8A chữ trắng (01, 02); các phương án A, B, C, D xếp 1 cột dọc hoặc 2 cột thoáng, chữ cái phương án in đậm màu #1E3A8A.',
      headerFooter:
        'Đầu trang có đường kẻ dưới 1px; chân trang đặt số trang dạng chữ đậm màu #1E3A8A nằm giữa hai gạch ngang ngắn.',
    },
    printSafeRules:
      'Quy đổi #1E3A8A sang xám đậm (~78% K) giữ nguyên chữ trắng; bổ sung viền bao 1px solid #333333 quanh calloutBox và làm rõ đường kẻ ngang 0.75px giữa các hàng bảng để không mất ranh giới khi nền #F1F5F9 nhạt đi trên máy in laser.',
    configOverrides: {
      internationalTemplate: 'us-academic',
      fontPairing: 'us-academic-jakarta-ibm',
      colorSchemeId: 'custom',
      textColor: '#0F172A',
      primaryColor: '#1E3A8A',
      secondaryColor: '#1D4ED8',
      accentColor: '#DC2626',
      boxBgColor: '#F1F5F9',
      borderColor: '#94A3B8',
      chapterTitleColor: '#0F172A',
      h2Color: '#1E3A8A',
      h3Color: '#DC2626',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10.8,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'swiss-grid',
    group: 'international',
    isFeaturedStandard: true,
    code: 'CHUẨN 02',
    country: 'Phong cách Thụy Sĩ',
    name: 'Lưới Thụy Sĩ',
    subtitle: 'Swiss Grid · Trục 25% / 75% & Góc vuông 0px',
    tagline:
      'Chủ nghĩa Quốc tế Thụy Sĩ thuần khiết: lưới bất đối xứng 12 cột (25% nhãn / 75% nội dung), góc vuông 0px tuyệt đối và đường kẻ đen sắc lẹm.',
    audience: 'Thiết kế · Khoa học · Tài chính · Tư duy hệ thống',
    colors: {
      background: '#FFFFFF',
      primary: '#18181B',
      accent: '#E11D48',
      secondary: '#52525B',
      surface: '#FAFAFA',
      warningSurface: '#FFF1F2',
      border: '#18181B',
      text: '#18181B',
    },
    fonts: {
      heading: 'Inter',
      headingWeight: '800',
      body: 'Inter',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Bố cục lưới bất đối xứng 12 cột chuẩn Thụy Sĩ (cột trái 25% dành cho nhãn mục/số thứ tự, cột phải 75% cho nội dung chính), góc vuông 0px tuyệt đối, chia cắt các khối bằng đường kẻ ngang đen 1px xuyên suốt trang.',
      grid:
        'Bố cục lưới bất đối xứng 12 cột chuẩn Thụy Sĩ (cột trái 25% dành cho nhãn mục/số thứ tự, cột phải 75% cho nội dung chính), góc vuông 0px tuyệt đối, chia cắt các khối bằng đường kẻ ngang đen 1px xuyên suốt trang.',
      chapterHeader:
        'Không dùng khối nền màu; đặt số chương kích thước cực lớn (48px–56px) màu #E11D48 ở cột trái, tiêu đề chương căn trái thẳng hàng ở cột phải, phía trên có một vạch nhấn đỏ dày 3px ngắn.',
      calloutBox:
        'Không đóng khung 4 cạnh; chỉ dùng đường kẻ trên và đường kẻ dưới dày 1.5px solid #18181B, nhãn ghi chú đặt ở cột trái màu #E11D48 (cảnh báo thêm ký hiệu "!"), nội dung nằm gọn ở cột phải.',
      vocabTable:
        'Bảng tối giản không viền dọc, chỉ dùng đường kẻ ngang 1px solid #18181B phân tách từng dòng; hàng tiêu đề chữ in hoa cỡ nhỏ (letter-spacing rộng) kèm vạch dưới 2px solid #18181B.',
      exampleBlock:
        'Nền #FAFAFA, góc vuông 0px, có đường kẻ dọc mảnh 2px solid #E11D48 chạy sát mép trái khối.',
      practiceBlock:
        'Số thứ tự câu (01, 02) in đậm cỡ lớn đặt ở cột trái không đóng khung; nội dung câu hỏi và lưới phương án 2×2 căn thẳng hàng tuyệt đối theo trục cột phải.',
      headerFooter:
        'Căn lề theo đúng trục lưới 25%/75%; số trang đặt gọn ở mép phải chân trang với dấu gạch chéo phía trước (ví dụ: / 01).',
    },
    printSafeRules:
      'Giữ nguyên hệ thống phân cấp bằng cỡ chữ và đường kẻ đen 1px–2px; tăng độ đậm nền #FAFAFA lên #F2F2F2 hoặc thêm đường kẻ ngang mảnh 0.5px solid #18181B đóng đáy exampleBlock để định vị rõ vùng ví dụ khi in đơn sắc.',
    configOverrides: {
      internationalTemplate: 'swiss-grid',
      fontPairing: 'swiss-grid-inter',
      colorSchemeId: 'custom',
      textColor: '#18181B',
      primaryColor: '#18181B',
      secondaryColor: '#52525B',
      accentColor: '#E11D48',
      boxBgColor: '#FAFAFA',
      borderColor: '#18181B',
      chapterTitleColor: '#18181B',
      h2Color: '#18181B',
      h3Color: '#E11D48',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10.2,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'uk-editorial',
    group: 'international',
    isFeaturedStandard: true,
    code: 'CHUẨN 03',
    country: 'Phong cách Anh Quốc',
    name: 'Học thuật Anh',
    subtitle: 'UK Editorial · Xanh Oxford & Đường kẻ đôi',
    tagline:
      'Chuẩn biên tập sách giáo khoa Anh Quốc: xanh rừng Oxford, vàng đồng cổ điển, hệ thống đường kẻ đôi (double border) và phông Serif trang trọng.',
    audience: 'Học thuật · Đại học · Nhân văn · Ngoại ngữ chuyên sâu',
    colors: {
      background: '#FFFFFF',
      primary: '#163A32',
      accent: '#B45309',
      secondary: '#265347',
      surface: '#F8FAFC',
      warningSurface: '#FFFBEB',
      border: '#334155',
      text: '#1E293B',
    },
    fonts: {
      heading: 'Merriweather',
      headingWeight: '700',
      body: 'Be Vietnam Pro',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Bố cục 1 cột sách giáo khoa chuẩn mực, khoảng trắng lề rộng rãi, sử dụng hệ thống đường kẻ đôi (border-style: double) và bo góc siêu nhỏ (2px) mang tính biên tập cổ điển.',
      grid:
        'Bố cục 1 cột sách giáo khoa chuẩn mực, khoảng trắng lề rộng rãi, sử dụng hệ thống đường kẻ đôi (border-style: double) và bo góc siêu nhỏ (2px) mang tính biên tập cổ điển.',
      chapterHeader:
        'Kẻ đường viền đôi (double line) ở trên và dưới khối tiêu đề; nhãn số chương viết dạng chữ có chân nghiêng hoặc in hoa nhỏ màu #B45309 nằm phía trên tiêu đề chính màu #163A32.',
      calloutBox:
        'Khung nền #F8FAFC, viền mảnh 1px solid #334155 bao quanh kết hợp đường kẻ trên dày 3px màu #163A32 (ghi chú) hoặc #B45309 (lưu ý quan trọng); tiêu đề hộp dùng font Serif in đậm.',
      vocabTable:
        'Khung bảng viền mảnh 1px solid #334155; đầu bảng nền #163A32 chữ trắng kem, ngăn cách phần thân bằng đường viền đôi màu #B45309.',
      exampleBlock:
        'Nền #F8FAFC, thụt lề trái 16px so với văn bản chính, có nhãn chữ in nghiêng đậm màu #163A32 ở đầu khối.',
      practiceBlock:
        'Số câu đánh dạng chữ số có dấu chấm (1., 2.) đặt trong ô viền mảnh 1px solid #163A32 nền trắng; phương án trả lời xếp 2 cột gọn gàng với ký hiệu (A), (B), (C), (D) trong ngoặc đơn.',
      headerFooter:
        'Đầu trang căn giữa tên chương in nghiêng nhỏ; chân trang đặt số trang ở chính giữa, hai bên kẹp hai nét gạch ngang ngắn màu #B45309.',
    },
    printSafeRules:
      'Quy đổi #163A32 thành xám rất đậm (~85% K) giữ tương phản cao trên đầu bảng và tiêu đề; bảo toàn cấu trúc đường kẻ đôi (double border) và chữ in nghiêng đậm cho các chi tiết #B45309 để không mất điểm nhấn khi in trắng đen.',
    configOverrides: {
      internationalTemplate: 'uk-editorial',
      fontPairing: 'uk-editorial-merriweather-be',
      colorSchemeId: 'custom',
      textColor: '#1E293B',
      primaryColor: '#163A32',
      secondaryColor: '#265347',
      accentColor: '#B45309',
      boxBgColor: '#F8FAFC',
      borderColor: '#334155',
      chapterTitleColor: '#163A32',
      h2Color: '#163A32',
      h3Color: '#B45309',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.54,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'korea',
    group: 'international',
    code: 'MẪU 1',
    country: 'Hàn Quốc',
    name: 'K-Aesthetic',
    subtitle: 'Hệ thống hóa & Studygram',
    tagline: 'Rất sạch, chia khối rõ ràng, tối ưu cho người tự học và học viên Gen Z.',
    audience: 'Tự học · Ngoại ngữ · Studygram',
    colors: {
      background: '#FFFFFF',
      primary: '#234F82',
      accent: '#DD5A52',
      secondary: '#3B6FA8',
      surface: '#EFF6FF',
      warningSurface: '#FEF2F2',
      border: '#E2E8F0',
      text: '#1E293B',
    },
    fonts: {
      heading: 'Be Vietnam Pro',
      headingWeight: '700',
      body: 'Plus Jakarta Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột chính rộng rãi (hoặc 2 cột linh hoạt cho bài tập ngắn). Khoảng trắng giữa các khối 16–20px.',
      chapterHeader:
        'Thẻ bo góc lớn (16px), nền #EFF6FF, bên trái nhãn viên thuốc UNIT 01, bên phải tên bài & mục tiêu có dấu tích.',
      calloutBox:
        'Khung bo góc 12px không viền đậm, nền pastel nhẹ (Tip xanh nhạt / Warning đỏ phấn), nhãn nổi góc trên trái + icon mảnh.',
      vocabTable:
        'Bỏ hoàn toàn đường kẻ dọc; chỉ kẻ ngang 1px #E2E8F0, tiêu đề chữ đậm nền xám xanh nhẹ, dòng xen kẽ siêu mờ.',
      exampleBlock: 'Thẻ nền #F8FAFC bo góc 10px sạch sẽ, nổi bật câu mẫu và chú giải gọn.',
      practiceBlock:
        'Số câu trong vòng tròn màu chủ đạo (22px). Đáp án (A)(B)(C)(D) xếp lưới 2×2 hoặc 1×4 thẳng hàng.',
      headerFooter:
        'Chữ đầu trang nhỏ màu xám nhạt; số trang đặt trong khung tròn nhỏ ở góc ngoài cùng đáy trang.',
    },
    configOverrides: {
      internationalTemplate: 'korea',
      fontPairing: 'korea-be-jakarta',
      colorSchemeId: 'custom',
      textColor: '#1E293B',
      primaryColor: '#234F82',
      secondaryColor: '#3B6FA8',
      accentColor: '#DD5A52',
      boxBgColor: '#F8FAFC',
      borderColor: '#E2E8F0',
      chapterTitleColor: '#234F82',
      h2Color: '#234F82',
      h3Color: '#3B6FA8',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.5,
      fontSizePt: 11,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'usa',
    group: 'international',
    code: 'MẪU 2',
    country: 'Mỹ',
    name: 'Thương mại Học thuật',
    subtitle: 'Cột lề Sidebar / Cornell',
    tagline: 'Chuyên nghiệp, trực diện, tra cứu thuật ngữ nhanh kiểu Pearson / McGraw-Hill.',
    audience: 'Giáo trình đại học · Pearson · Cornell',
    colors: {
      background: '#FFFFFF',
      primary: '#0F2942',
      accent: '#E63946',
      secondary: '#1D446B',
      surface: '#F1F5F9',
      warningSurface: '#FEF2F2',
      border: '#CBD5E1',
      text: '#1E293B',
    },
    fonts: {
      heading: 'Montserrat',
      headingWeight: '800',
      body: 'Inter',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '2 cột bất đối xứng: 72% nội dung chính (lý thuyết, bảng, bài tập) + 28% cột lề ngoài Sidebar đặt TIP, định nghĩa ngắn & từ khóa.',
      chapterHeader:
        'Dải màu đặc Solid Navy kéo dài hết chiều ngang vùng in, chữ trắng in hoa mạnh mẽ, đáy có đường nhấn đỏ 3px.',
      calloutBox:
        'Góc vuông sắc cạnh (0px), nền #F1F5F9, viền trái dày 4px màu chủ đạo hoặc màu nhấn.',
      vocabTable:
        'Dòng tiêu đề nền xanh Navy chữ trắng in đậm, khung viền mảnh rõ ràng dễ quét dữ liệu.',
      exampleBlock:
        'Thụt lề trái 12px có thanh dọc mỏng dẫn hướng, câu gốc in đậm, câu dịch in nghiêng màu xám đậm.',
      practiceBlock: 'Phân mục rõ ràng trong cột chính 72%, đáp án gọn dễ kiểm tra.',
      headerFooter:
        'Đường kẻ ngang 1px chạy suốt chiều rộng đầu trang tách runningHeader. Số trang in đậm ở góc ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'usa',
      fontPairing: 'usa-montserrat-inter',
      colorSchemeId: 'custom',
      textColor: '#1E293B',
      primaryColor: '#0F2942',
      secondaryColor: '#1D446B',
      accentColor: '#E63946',
      boxBgColor: '#F1F5F9',
      borderColor: '#CBD5E1',
      chapterTitleColor: '#0F2942',
      h2Color: '#0F2942',
      h3Color: '#1D446B',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.45,
      fontSizePt: 11,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'china-a',
    group: 'international',
    code: 'MẪU 3A',
    country: 'Trung Quốc (Biến thể A)',
    name: 'Tân Trung Hoa',
    subtitle: 'Thanh tao & Truyền thống',
    tagline: 'Nhẹ nhàng, khoảng thở lớn, giàu tính thẩm mỹ văn hóa phương Đông.',
    audience: 'Văn hóa · Ngôn ngữ · Tác phẩm chọn lọc',
    colors: {
      background: '#FCFBF7',
      primary: '#1C252C',
      accent: '#B83227',
      secondary: '#7C6A52',
      surface: '#FAF7F0',
      warningSurface: '#FDF4F2',
      border: '#C5B49A',
      text: '#1C252C',
    },
    fonts: {
      heading: 'Noto Serif',
      headingWeight: '700',
      body: 'Lora',
      bodyWeight: '400',
    },
    specs: {
      grid: '1 cột duy nhất căn lề rộng, giữ nhiều khoảng trắng xung quanh tiêu đề và đoạn trích.',
      chapterHeader:
        'Số bài đặt trong khung con dấu triện đỏ son (28×28px) bên trái; tên bài chữ có chân thanh mảnh bên phải, dưới là đường mảnh 0.75px kết thúc bằng chấm nhỏ.',
      calloutBox:
        'Viền mảnh nâu đồng (1px #C5B49A) kèm họa tiết góc vuông lồng nhau (corner brackets) trên nền giấy kem ấm #FAF7F0.',
      vocabTable:
        'Bảng học thuật chuẩn Booktabs: chỉ có 3 đường kẻ ngang (đỉnh bảng, dưới tiêu đề, đáy bảng).',
      exampleBlock: 'Dẫn nhập bằng ký hiệu 「Ví dụ」 màu đỏ son, giãn dòng thoáng 1.65.',
      practiceBlock: 'Trình bày thanh thoát, khoảng thở giữa các câu hỏi rộng rãi.',
      headerFooter: 'Số trang căn giữa tuyệt đối ở đáy trang, kẹp giữa hai gạch ngang ngắn (— 14 —).',
    },
    configOverrides: {
      internationalTemplate: 'china-a',
      fontPairing: 'china-a-noto-lora',
      colorSchemeId: 'custom',
      textColor: '#1C252C',
      primaryColor: '#1C252C',
      secondaryColor: '#7C6A52',
      accentColor: '#B83227',
      boxBgColor: '#FAF7F0',
      borderColor: '#C5B49A',
      chapterTitleColor: '#1C252C',
      h2Color: '#1C252C',
      h3Color: '#7C6A52',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.6,
      fontSizePt: 11,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'china-b',
    group: 'international',
    code: 'MẪU 3B',
    country: 'Trung Quốc (Biến thể B)',
    name: 'Luyện thi Thực dụng',
    subtitle: 'Mật độ cao (Gaokao / HSK)',
    tagline: 'Tối ưu không gian chứa nhiều kiến thức/đề thi, làm nổi bật trọng tâm và bẫy thi cử.',
    audience: 'Luyện thi · Đề cương · HSK / TOEIC',
    colors: {
      background: '#FFFFFF',
      primary: '#1D4ED8',
      accent: '#DC2626',
      secondary: '#1E40AF',
      surface: '#EFF6FF',
      warningSurface: '#FEF2F2',
      border: '#94A3B8',
      text: '#0F172A',
    },
    fonts: {
      heading: 'Be Vietnam Pro',
      headingWeight: '700 / 800',
      body: 'Be Vietnam Pro',
      bodyWeight: '500',
    },
    specs: {
      grid: 'Lý thuyết 1 cột nén gọn; các câu hỏi trắc nghiệm liên tiếp tự động chia 2 cột đều (50% / 50%) có đường kẻ dọc mảnh ngăn ở giữa.',
      chapterHeader:
        'Thanh tiêu đề có khối hình bình hành nghiêng màu đậm ở đầu chứa chữ BÀI 01, kèm dải màu chạy ngang.',
      calloutBox:
        'Khung có thanh tiêu đề màu đặc tràn đỉnh hộp, gắn nhãn in hoa [TRỌNG TÂM RA THI] / [BẪY HAY SAI] kèm sao ★★★.',
      vocabTable:
        'Đóng khung đầy đủ các ô (full grid), cỡ chữ gọn 9.5pt, tô đậm từ khóa mục tiêu xanh hoặc đỏ.',
      exampleBlock: 'Gọn, nén mật độ thông tin, gạch nổi đáp án và từ khóa.',
      practiceBlock:
        'Số câu trong khối vuông nhỏ màu đậm (01, 02), đáp án xếp 2 hàng/1 hàng tiết kiệm giấy; tùy chọn thanh đáp án nhanh cuối trang.',
      headerFooter: 'Thanh đầu trang gọn mật độ cao; tùy chọn thanh đáp án nhanh đảo ngược ở đáy trang.',
    },
    configOverrides: {
      internationalTemplate: 'china-b',
      fontPairing: 'china-b-bevietnam',
      colorSchemeId: 'custom',
      textColor: '#0F172A',
      primaryColor: '#1D4ED8',
      secondaryColor: '#1E40AF',
      accentColor: '#DC2626',
      boxBgColor: '#EFF6FF',
      borderColor: '#94A3B8',
      chapterTitleColor: '#1D4ED8',
      h2Color: '#1D4ED8',
      h3Color: '#1E40AF',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.38,
      fontSizePt: 10,
      chinaBQuickAnswerKey: true,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'canada',
    group: 'international',
    code: 'MẪU 4',
    country: 'Canada',
    name: 'Open Swiss Grid',
    subtitle: 'Tự nhiên, Cân bằng & Song ngữ',
    tagline: 'Dễ đọc, thân thiện thị giác, thiết kế sẵn cho trình bày song ngữ Anh – Việt.',
    audience: 'Song ngữ Anh–Việt · Giao tiếp · Mở',
    colors: {
      background: '#FFFFFF',
      primary: '#1E4D3B',
      accent: '#C83E37',
      secondary: '#2D6A52',
      surface: '#F4F0EA',
      warningSurface: '#FDF2F0',
      border: '#D6D0C4',
      text: '#1F2937',
    },
    fonts: {
      heading: 'Lexend',
      headingWeight: '700',
      body: 'Inter',
      bodyWeight: '400',
    },
    specs: {
      grid: 'Lưới mở thoáng. Hỗ trợ khối Song ngữ đối chiếu (Parallel Text / [Song ngữ]) 2 cột bằng nhau: trái tiếng Anh, phải tiếng Việt thẳng hàng.',
      chapterHeader:
        'Tối giản không đóng hộp: số chương in nhỏ màu đỏ lá phong ở trên, tên chương lớn màu xanh thông ở dưới, tách bằng đường kẻ mảnh.',
      calloutBox:
        'Nền cát ấm dịu mắt (#F4F0EA), bo góc nhẹ (8px), không đường viền, padding rộng 16px.',
      vocabTable:
        'Khoảng đệm ô rộng rãi, dòng tiêu đề gạch chân đậm màu xanh thông (#1E4D3B) thay vì tô nền đặc.',
      exampleBlock: 'Tự động căn song ngữ EN | VI nếu có dấu ngăn cách, hoặc trình bày thoáng theo lưới Swiss.',
      practiceBlock: 'Sạch sẽ, khoảng cách câu hỏi rộng rãi giảm mỏi mắt.',
      headerFooter:
        'Tối giản; số trang đặt lệch hẳn ra mép lề ngoài, in màu xanh thông giúp lật trang tra cứu nhanh.',
    },
    configOverrides: {
      internationalTemplate: 'canada',
      fontPairing: 'canada-lexend-inter',
      colorSchemeId: 'custom',
      textColor: '#1F2937',
      primaryColor: '#1E4D3B',
      secondaryColor: '#2D6A52',
      accentColor: '#C83E37',
      boxBgColor: '#F4F0EA',
      borderColor: '#D6D0C4',
      chapterTitleColor: '#1E4D3B',
      h2Color: '#1E4D3B',
      h3Color: '#2D6A52',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.5,
      fontSizePt: 11,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'russia',
    group: 'international',
    code: 'MẪU 5',
    country: 'Nga',
    name: 'Học thuật Cổ điển',
    subtitle: 'Hình học Kiến tạo',
    tagline: 'Nghiêm túc, chặt chẽ, chuẩn mực sách giáo khoa toán và ngôn ngữ học thuật.',
    audience: 'Toán học · Ngữ pháp chuyên sâu · Khoa học',
    colors: {
      background: '#FFFFFF',
      primary: '#1A2634',
      accent: '#8B1E24',
      secondary: '#334155',
      surface: '#F6F4EF',
      warningSurface: '#FAF2F2',
      border: '#1A2634',
      text: '#111111',
    },
    fonts: {
      heading: 'Merriweather',
      headingWeight: '900',
      body: 'Noto Serif',
      bodyWeight: '400',
    },
    specs: {
      grid: '1 cột duy nhất, văn bản căn đều 2 bên (justify), thụt đầu dòng mỗi đoạn mới (1.5em), khoảng cách đoạn nhỏ giữ nhịp đọc liền mạch.',
      chapterHeader:
        'Căn giữa tuyệt đối. Dùng ký hiệu phân mục kinh điển (§ 1 / CHƯƠNG I) nằm giữa hai đường kẻ song song (2px dày + 0.75px mảnh).',
      calloutBox:
        'Hình chữ nhật góc vuông 0px, viền kép màu xanh đen #1A2634, nền #F6F4EF, nhãn mở đầu in hoa đậm (QUY TẮC 1.1.).',
      vocabTable:
        'Kẻ khung nghiêm ngặt chuẩn xuất bản khoa học; tiêu đề bảng căn giữa, chữ Small Caps.',
      exampleBlock:
        'Đánh số phân cấp chặt chẽ (Ví dụ 1.1.), phân tách phần lớn bằng đường kẻ ngắn có hình thoi ◆ ở chính giữa.',
      practiceBlock: 'Đánh số theo chuẩn Bài tập 1.2., trình bày chỉn chu nghiêm cẩn.',
      headerFooter: 'Đầu trang cổ điển đường mảnh; số trang căn giữa cân đối đáy trang.',
    },
    configOverrides: {
      internationalTemplate: 'russia',
      fontPairing: 'russia-merriweather-noto',
      colorSchemeId: 'custom',
      textColor: '#111111',
      primaryColor: '#1A2634',
      secondaryColor: '#334155',
      accentColor: '#8B1E24',
      boxBgColor: '#F6F4EF',
      borderColor: '#1A2634',
      chapterTitleColor: '#1A2634',
      h2Color: '#1A2634',
      h3Color: '#334155',
      paragraphStyle: 'indented',
      bodyTextAlign: 'justify',
      lineHeight: 1.45,
      fontSizePt: 11,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'finland',
    group: 'international',
    code: 'MẪU 6',
    country: 'Phần Lan',
    name: 'Helsinki Koulukirja',
    subtitle: 'Sư phạm Hiện tượng & Dẫn dắt Đa tầng',
    tagline: 'Giàn giáo tư duy 3 chặng (Khởi động · Khám phá · Vận dụng), khoảng thở rộng giảm tải nhận thức.',
    audience: 'SGK đổi mới · STEM · Tự đánh giá',
    colors: {
      background: '#FAFBFD',
      primary: '#2A6F7B',
      accent: '#D97736',
      secondary: '#1F5660',
      surface: '#F0F7F8',
      warningSurface: '#FFF7ED',
      border: '#C5E0E5',
      text: '#1F2A37',
    },
    fonts: {
      heading: 'Lexend',
      headingWeight: '700',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột thoáng giàu khoảng trắng trên nền tuyết dịu #FAFBFD, tối ưu giảm mỏi mắt và phân tầng rõ.',
      chapterHeader:
        'Khung bo nhẹ nền #F0F7F8 kèm thanh lộ trình sư phạm 3 chặng (Khởi động · Khám phá · Vận dụng) nối chấm xanh hồ & cam bạch dương.',
      calloutBox:
        'Thẻ bo góc 10px viền mảnh kèm nhãn chức năng sư phạm (KHÁM PHÁ & KẾT NỐI / PHẢN CHIẾU & LƯU Ý) và icon đơn nét.',
      vocabTable:
        'Bảng thoáng bo góc nhẹ, hàng tiêu đề nền xanh hồ nhạt #E6F2F4, phân tách bằng đường kẻ ngang siêu mảnh.',
      exampleBlock:
        'Thẻ khám phá nền trắng viền #C5E0E5 gọn sạch, dẫn nhập rõ ràng giúp kết nối lý thuyết với hiện tượng thực tế.',
      practiceBlock:
        'Mỗi câu hỏi kèm thanh tự đánh giá mức hiểu bài 3 ô tròn (○ ○ ○) ở góc trên phải để học viên tự tô sau khi làm.',
      headerFooter:
        'Đầu trang tối giản vạch mảnh xanh hồ; số trang gọn ở mép ngoài kèm chấm tròn định vị.',
    },
    configOverrides: {
      internationalTemplate: 'finland',
      fontPairing: 'finland-lexend-ibm',
      colorSchemeId: 'custom',
      textColor: '#1F2A37',
      primaryColor: '#2A6F7B',
      secondaryColor: '#1F5660',
      accentColor: '#D97736',
      boxBgColor: '#F0F7F8',
      borderColor: '#C5E0E5',
      chapterTitleColor: '#1F2A37',
      h2Color: '#2A6F7B',
      h3Color: '#D97736',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.52,
      fontSizePt: 10.8,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'denmark',
    group: 'international',
    code: 'MẪU 7',
    country: 'Đan Mạch',
    name: 'Copenhagen Gyldendal',
    subtitle: 'Chức năng Tinh giản & Khớp nối Tỷ lệ',
    tagline: 'Giấy ấm Bắc Âu, lưới bất đối xứng 68/32 kiểu gallery cùng ngoặc góc L-brackets tinh xảo.',
    audience: 'Kiến trúc · Thiết kế · Nhân văn · Chuyên khảo',
    colors: {
      background: '#F9F8F4',
      primary: '#3E5641',
      accent: '#A4644B',
      secondary: '#566D59',
      surface: '#F3F1EA',
      warningSurface: '#F8EFEA',
      border: '#D6D1C4',
      text: '#222423',
    },
    fonts: {
      heading: 'Source Serif 4',
      headingWeight: '600 / 700',
      body: 'Source Serif 4',
      bodyWeight: '400',
    },
    specs: {
      grid: 'Lưới bất đối xứng 68% nội dung chính + 32% cột chú giải mở (Gallery Margin) đặt ghi chú lề và mốc mục lục.',
      chapterHeader:
        'Bố cục trục treo (Hangline) thanh thoát: nhãn số chương màu nâu đất nung #A4644B phía trên, tên chương serif màu xanh rêu #3E5641, tách bởi đường kẻ siêu mảnh.',
      calloutBox:
        'Không đóng hộp 4 cạnh mà dùng hai dấu ngoặc góc mảnh (L-brackets) ở góc trên-trái và dưới-phải trên nền giấy ấm #F3F1EA.',
      vocabTable:
        'Bảng tối giản chuẩn biên tập: chỉ đường kẻ đỉnh đậm #3E5641 và các đường ngang mảnh, không tô nền nặng.',
      exampleBlock:
        'Khối trích dẫn nền giấy ấm với đường kẻ mảnh trên đỉnh, giữ nhịp chữ serif thư thái.',
      practiceBlock:
        'Trình bày thanh lịch, phân tách câu hỏi bằng vạch ngang mảnh và ký hiệu phương án gọn.',
      headerFooter:
        'Đầu trang tối giản; số trang in mảnh neo dọc theo trục lưới 68/32 tạo dấu ấn xuất bản Bắc Âu.',
    },
    configOverrides: {
      internationalTemplate: 'denmark',
      fontPairing: 'denmark-source-jakarta',
      colorSchemeId: 'custom',
      textColor: '#222423',
      primaryColor: '#3E5641',
      secondaryColor: '#566D59',
      accentColor: '#A4644B',
      boxBgColor: '#F3F1EA',
      borderColor: '#D6D1C4',
      chapterTitleColor: '#3E5641',
      h2Color: '#3E5641',
      h3Color: '#A4644B',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.5,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'belgium',
    group: 'international',
    code: 'MẪU 8',
    country: 'Bỉ',
    name: 'Antwerp Ligne Claire',
    subtitle: 'Đường nét Rõ & Di sản Nhà in',
    tagline: 'Viền nét mực đồng nhất 1.25pt, màu phẳng sắc nét không bóng nhòe theo trường phái Ligne Claire.',
    audience: 'Quy trình · Địa/Sử/Sinh · Kỹ thuật · Minh họa',
    colors: {
      background: '#FBF9F5',
      primary: '#2B5B84',
      accent: '#E09F3E',
      secondary: '#1E405E',
      surface: '#EEF4F9',
      warningSurface: '#FDF3DC',
      border: '#18181B',
      text: '#18181B',
    },
    fonts: {
      heading: 'Be Vietnam Pro',
      headingWeight: '800',
      body: 'Inter',
      bodyWeight: '500',
    },
    specs: {
      grid: 'Hệ khung bảng (Panel Grid) trên nền giấy ngà #FBF9F5 với viền nét mực bút kim đồng nhất 1.25pt #18181B.',
      chapterHeader:
        'Khung bảng viền mực sắc nét bo nhẹ 4px kèm ô tem khắc gỗ đánh số chương (01) đặt cắt ngang đường viền đỉnh.',
      calloutBox:
        'Khung phẳng viền mực 1.25pt không đổ bóng, thanh tiêu đề phẳng màu lam Antwerp (#2B5B84) hoặc vàng mù tạt (#E09F3E).',
      vocabTable:
        'Đóng lưới mực đồng nhất 1.25pt, dòng tiêu đề nền vàng mù tạt #E09F3E chữ đen in hoa sắc nét.',
      exampleBlock:
        'Khung sơ đồ Ligne Claire viền đen 1.25pt bo 4px kèm nhãn phẳng màu xanh lam gắn góc trên.',
      practiceBlock:
        'Khung bài tập đóng viền mực gọn gàng, số câu nằm trong ô vuông vàng mù tạt, phương án chia 2×2.',
      headerFooter:
        'Đầu trang có đường mực mảnh 1pt; số trang đặt trong ô chữ nhật nhỏ viền mực đồng bộ toàn cuốn.',
    },
    configOverrides: {
      internationalTemplate: 'belgium',
      fontPairing: 'belgium-be-inter',
      colorSchemeId: 'custom',
      textColor: '#18181B',
      primaryColor: '#2B5B84',
      secondaryColor: '#1E405E',
      accentColor: '#E09F3E',
      boxBgColor: '#EEF4F9',
      borderColor: '#18181B',
      chapterTitleColor: '#18181B',
      h2Color: '#2B5B84',
      h3Color: '#B45309',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'brazil',
    group: 'international',
    code: 'MẪU 9',
    country: 'Brazil',
    name: 'São Paulo Cosac',
    subtitle: 'Hiện đại Nhiệt đới & Nhịp điệu Biểu cảm',
    tagline: 'Cảm hứng Cosac Naify & kiến trúc Brasília: khối mở chương bo một góc lớn, lưới 5 cột bất đối xứng giàu sức sống.',
    audience: 'Truyền thông · Sáng tạo · Văn hóa · Storytelling',
    colors: {
      background: '#FFFFFF',
      primary: '#0E5A46',
      accent: '#D97706',
      secondary: '#157A5E',
      surface: '#ECFDF5',
      warningSurface: '#FFFBEB',
      border: '#A7F3D0',
      text: '#1B1F23',
    },
    fonts: {
      heading: 'Cormorant Garamond',
      headingWeight: '700',
      body: 'Plus Jakarta Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: 'Lưới bất đối xứng 5 cột (78% nội dung chính + 22% cột nhịp pull-quote / ghi chú nổi bật) tạo tương phản mạnh.',
      chapterHeader:
        'Khối màu xanh lục bảo #0E5A46 bo tròn lớn đúng 1 góc (28px) và 3 góc vuông sắc cạnh, nhãn vàng nghệ #D97706 & tiêu đề serif lớn.',
      calloutBox:
        'Dải mở nền xanh nhạt #ECFDF5 (hoặc vàng nghệ #FFFBEB) kẹp đường kẻ mảnh trên/dưới cùng dấu ngoặc kép mở lớn “ màu #D97706.',
      vocabTable:
        'Tiêu đề nền lục bảo #0E5A46 chữ trắng, hàng chẵn ánh xanh siêu nhẹ #F0FDF9 và đường kẻ đáy sắc nét màu vàng nghệ.',
      exampleBlock:
        'Dải trích dẫn biểu cảm nền #ECFDF5 với dấu ngoặc kép vàng nghệ lớn dẫn mắt vào tình huống trọng tâm.',
      practiceBlock:
        'Số câu lớn đậm phong cách tạp chí (01, 02) màu lục bảo/vàng nghệ kèm phương án 2 cột thoáng.',
      headerFooter:
        'Chân trang đặt số trang đậm cạnh vạch ngang ngắn màu vàng nghệ (#D97706) cùng tên chương tinh gọn.',
    },
    configOverrides: {
      internationalTemplate: 'brazil',
      fontPairing: 'brazil-cormorant-jakarta',
      colorSchemeId: 'custom',
      textColor: '#1B1F23',
      primaryColor: '#0E5A46',
      secondaryColor: '#157A5E',
      accentColor: '#D97706',
      boxBgColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      chapterTitleColor: '#0E5A46',
      h2Color: '#0E5A46',
      h3Color: '#D97706',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.52,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'uk',
    group: 'international',
    code: 'MẪU 10',
    country: 'Anh Quốc',
    name: 'Oxford Press',
    subtitle: 'Hàn lâm Cổ điển & Chuẩn Đại học',
    tagline: 'Chuẩn mực Oxford / Cambridge University Press: đường kẻ đôi cổ điển, tiểu mục chữ in hoa nhỏ và nhịp đọc học thuật uy nghiêm.',
    audience: 'Đại học · Nhân văn · Luật · Ngôn ngữ học',
    colors: {
      background: '#FDFCF9',
      primary: '#002147',
      accent: '#8C2D19',
      secondary: '#2C4A6E',
      surface: '#F4F1EA',
      warningSurface: '#FAF0EC',
      border: '#C8C2B4',
      text: '#1A1D21',
    },
    fonts: {
      heading: 'Playfair Display',
      headingWeight: '700',
      body: 'Source Serif 4',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột cổ điển căn đều (justify) trên nền giấy kem ngà #FDFCF9 với tỷ lệ lề chuẩn xuất bản Anh Quốc.',
      chapterHeader:
        'Căn giữa với bộ đường kẻ đôi Oxford (trên 2pt, dưới 0.5pt xanh #002147), nhãn đỏ huyết dụ #8C2D19 và ký hiệu hoa văn ❖.',
      calloutBox:
        'Khung định lý / chú giải nền #F4F1EA kẹp hai đường kẻ đôi trên–dưới sắc nét, tiêu đề chữ nhỏ in hoa trang trọng.',
      vocabTable:
        'Chuẩn Booktabs Anh Quốc: bỏ toàn bộ kẻ dọc, kẻ đậm #002147 đỉnh và đáy bảng, nền tiêu đề trong suốt.',
      exampleBlock:
        'Khối trích dẫn học thuật thụt lề tinh tế, kẻ mảnh trên–dưới và tiêu đề serif nghiêng thanh lịch.',
      practiceBlock:
        'Đánh số câu hỏi kiểu đề thi Oxford kèm phương án (A)(B)(C)(D) 2 cột chuẩn mực bằng chữ serif.',
      headerFooter: 'Số trang đặt giữa đáy trang kẹp giữa hai gạch ngang cổ điển (— 12 —).',
    },
    configOverrides: {
      internationalTemplate: 'uk',
      fontPairing: 'uk-playfair-source',
      colorSchemeId: 'custom',
      textColor: '#1A1D21',
      primaryColor: '#002147',
      secondaryColor: '#2C4A6E',
      accentColor: '#8C2D19',
      boxBgColor: '#F4F1EA',
      borderColor: '#C8C2B4',
      chapterTitleColor: '#002147',
      h2Color: '#002147',
      h3Color: '#8C2D19',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.56,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'france',
    group: 'international',
    code: 'MẪU 11',
    country: 'Pháp',
    name: 'Éditions Gallimard',
    subtitle: 'Văn chương & Tri thức Collection Blanche',
    tagline: 'Cảm hứng từ tủ sách trắng Gallimard: giấy kem ấm, khung viền kép đen–đỏ kinh điển và nhịp chữ giàu chất thơ.',
    audience: 'Văn học · Triết học · Lịch sử · Nghệ thuật',
    colors: {
      background: '#FAF6EE',
      primary: '#1E1B18',
      accent: '#B91C1C',
      secondary: '#57534E',
      surface: '#F5EFE4',
      warningSurface: '#FDF2F2',
      border: '#D6CBB8',
      text: '#1E1B18',
    },
    fonts: {
      heading: 'Cormorant Garamond',
      headingWeight: '600 / 700',
      body: 'Lora',
      bodyWeight: '400',
    },
    specs: {
      grid: '1 cột cổ điển thoáng rộng với giãn dòng 1.62 trên nền giấy kem Gallimard #FAF6EE êm mắt.',
      chapterHeader:
        'Khung viền kép đặc trưng Gallimard (nét ngoài mực đen #1E1B18, nét trong đỏ son #B91C1C), nhãn CHAPITRE căn giữa.',
      calloutBox:
        'Khung encadré nền kem #F5EFE4 có đường viền mảnh đen và chỉ đỏ trên–dưới, tiêu đề căn giữa tinh tế.',
      vocabTable:
        'Bảng học thuật nhẹ nhàng không đường kẻ dọc, tiêu đề màu đỏ son #B91C1C với kẻ mảnh trên–dưới.',
      exampleBlock:
        'Trích dẫn kiểu Pháp mở đầu bằng cặp ngoặc kép « » màu đỏ son trên nền giấy kem.',
      practiceBlock:
        'Câu hỏi thảo luận / trắc nghiệm mang số mục đỏ son trang nhã cùng phương án 2 cột thoáng.',
      headerFooter: 'Số trang chữ serif nghiêng đặt giữa đáy trang kẹp dấu gạch mảnh màu đỏ son.',
    },
    configOverrides: {
      internationalTemplate: 'france',
      fontPairing: 'france-cormorant-lora',
      colorSchemeId: 'custom',
      textColor: '#1E1B18',
      primaryColor: '#1E1B18',
      secondaryColor: '#57534E',
      accentColor: '#B91C1C',
      boxBgColor: '#F5EFE4',
      borderColor: '#D6CBB8',
      chapterTitleColor: '#1E1B18',
      h2Color: '#1E1B18',
      h3Color: '#B91C1C',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.62,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'germany',
    group: 'international',
    code: 'MẪU 12',
    country: 'Đức',
    name: 'Bauhaus',
    subtitle: 'Hình học Chức năng & Tương phản Nguyên bản',
    tagline: 'Trường phái Dessau Bauhaus: góc vuông 0px sắc lạnh, dải ba màu cơ bản Đỏ – Vàng – Lam và cấu trúc khối trực diện.',
    audience: 'Thiết kế · Kiến trúc · Kỹ thuật · Tư duy hệ thống',
    colors: {
      background: '#FFFFFF',
      primary: '#111111',
      accent: '#D92B2B',
      secondary: '#1D4ED8',
      surface: '#F5F5F4',
      warningSurface: '#FEF9C3',
      border: '#111111',
      text: '#111111',
    },
    fonts: {
      heading: 'Montserrat',
      headingWeight: '800',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột kết cấu hình học vuông vức tuyệt đối (0px bo góc), thanh ngang đen dày phân tách từng mô-đun rõ rệt.',
      chapterHeader:
        'Thanh ngang đen 4px phía trên dải 3 ô màu cơ bản Đỏ–Vàng–Lam, số chương cực lớn màu đỏ #D92B2B cạnh tiêu đề in hoa.',
      calloutBox:
        'Khung vuông viền đen 1.5px, thanh tiêu đề đặc màu đen chữ vàng #FACC15 (hoặc đỏ #D92B2B chữ trắng khi cảnh báo).',
      vocabTable:
        'Lưới bảng vuông sắc nét viền đen, đầu bảng nền đen chữ trắng in hoa kèm vạch chân đỏ 2.5px.',
      exampleBlock:
        'Khối xám nhạt #F5F5F4 góc vuông gắn ô vuông màu xanh lam Bauhaus #1D4ED8 làm điểm neo thị giác.',
      practiceBlock:
        'Ô vuông đen đánh số câu sắc nét (01, 02) cùng lưới phương án 2×2 thẳng hàng chuẩn kỹ thuật.',
      headerFooter: 'Số trang đặt trong ô vuông đen chữ vàng đặt sát mép ngoài cạnh vạch đỏ ngắn.',
    },
    configOverrides: {
      internationalTemplate: 'germany',
      fontPairing: 'germany-montserrat-ibm',
      colorSchemeId: 'custom',
      textColor: '#111111',
      primaryColor: '#111111',
      secondaryColor: '#1D4ED8',
      accentColor: '#D92B2B',
      boxBgColor: '#F5F5F4',
      borderColor: '#111111',
      chapterTitleColor: '#111111',
      h2Color: '#111111',
      h3Color: '#D92B2B',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'switzerland',
    group: 'international',
    code: 'MẪU 13',
    country: 'Thụy Sĩ',
    name: 'Swiss Style',
    subtitle: 'Lưới Toán học & Typographic Quốc tế',
    tagline: 'Chuẩn International Typographic Style (Zürich): lưới bất đối xứng 72/28 cực sạch, chữ căn trái tuyệt đối và điểm nhấn đỏ Thụy Sĩ.',
    audience: 'Thiết kế đồ họa · Tài chính · Khoa học dữ liệu · STEM',
    colors: {
      background: '#FFFFFF',
      primary: '#E11D2E',
      accent: '#09090B',
      secondary: '#52525B',
      surface: '#F4F4F5',
      warningSurface: '#FEF2F2',
      border: '#D4D4D8',
      text: '#09090B',
    },
    fonts: {
      heading: 'Inter',
      headingWeight: '800',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: 'Lưới toán học Thụy Sĩ 72% cột nội dung chính căn trái + 28% cột lề chỉ mục & ghi chú tách biệt bằng vạch mảnh.',
      chapterHeader:
        'Vạch đen 2px trên đỉnh, số chương lớn màu đỏ Thụy Sĩ #E11D2E căn thẳng hàng cạnh tiêu đề Inter đậm tối giản.',
      calloutBox:
        'Khối phẳng không bo góc nền #F4F4F5 (hoặc #FEF2F2), nhấn bằng vạch đỉnh 2px màu đỏ #E11D2E và tiêu đề in hoa giãn chữ.',
      vocabTable:
        'Bảng tối giản chỉ kẻ ngang, đầu bảng trong suốt chữ in hoa đậm với đường gạch chân 1.5px đen sắc nét.',
      exampleBlock:
        'Khối phân tích căn trái kẹp đường kẻ đỉnh 1px đen cùng nhãn in hoa màu đỏ #E11D2E.',
      practiceBlock:
        'Số câu đỏ đậm thẳng cột theo trục lưới kèm phương án 2 cột gọn gàng chuẩn kỹ thuật.',
      headerFooter: 'Số trang sát mép ngoài kiểu tối giản kèm gạch chéo đỏ (/ 12).',
    },
    configOverrides: {
      internationalTemplate: 'switzerland',
      fontPairing: 'switzerland-inter-ibm',
      colorSchemeId: 'custom',
      textColor: '#09090B',
      primaryColor: '#E11D2E',
      secondaryColor: '#52525B',
      accentColor: '#09090B',
      boxBgColor: '#F4F4F5',
      borderColor: '#D4D4D8',
      chapterTitleColor: '#09090B',
      h2Color: '#09090B',
      h3Color: '#E11D2E',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.46,
      fontSizePt: 10,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'singapore',
    group: 'international',
    code: 'MẪU 14',
    country: 'Singapore',
    name: 'SAP Workbook',
    subtitle: 'Luyện kỹ năng & Thực hành Mastery',
    tagline: 'Chuẩn sách bài tập Singapore Asia Publishers / Marshall Cavendish: hộp Worked Example, khung điểm [2 điểm] và bố cục luyện tập sắc nét.',
    audience: 'Toán – Khoa học · Tiếng Anh học thuật · Luyện thi phổ thông',
    colors: {
      background: '#FFFFFF',
      primary: '#0F766E',
      accent: '#EA580C',
      secondary: '#0369A1',
      surface: '#F0FDFA',
      warningSurface: '#FFF7ED',
      border: '#99F6E4',
      text: '#0F172A',
    },
    fonts: {
      heading: 'Plus Jakarta Sans',
      headingWeight: '700 / 800',
      body: 'Inter',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột bài tập rõ ràng, phân tách mạnh giữa Lý thuyết trọng tâm – Ví dụ mẫu – Bài tập tự luyện.',
      chapterHeader:
        'Khối đầu bài nền xanh ngọc nhạt #F0FDFA có thanh nhấn đỉnh 4px #0F766E, thẻ UNIT đặc và nhãn kỹ năng góc phải.',
      calloutBox:
        'Hộp Key Concept / Common Mistake viền 1px sắc nét, dải tiêu đề màu ngọc #CCFBF1 hoặc cam phấn #FFEDD5.',
      vocabTable:
        'Bảng tổng hợp tiêu đề xanh ngọc #0F766E chữ trắng, dòng chẵn phủ ánh xanh #F0FDFA dễ dò.',
      exampleBlock:
        'Hộp "Worked Example" viền xanh dương #0369A1 có dải tiêu đề #E0F2FE tách biệt rõ phần đề và lời giải.',
      practiceBlock:
        'Thẻ câu hỏi đánh số Q1, Q2 kèm ô thang điểm [ 2 điểm ] có thể sửa trực tiếp và ô vuông ☐ trước mỗi đáp án.',
      headerFooter: 'Đường kẻ mảnh cuối trang cùng số trang đậm màu xanh ngọc ở góc ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'singapore',
      fontPairing: 'singapore-jakarta-inter',
      colorSchemeId: 'custom',
      textColor: '#0F172A',
      primaryColor: '#0F766E',
      secondaryColor: '#0369A1',
      accentColor: '#EA580C',
      boxBgColor: '#F0FDFA',
      borderColor: '#99F6E4',
      chapterTitleColor: '#0F766E',
      h2Color: '#0F766E',
      h3Color: '#0369A1',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'sweden',
    group: 'international',
    code: 'MẪU 15',
    country: 'Thụy Điển',
    name: 'Nordic Hygge',
    subtitle: 'Lagom Ấm áp & Nhịp đọc Thư thái',
    tagline: 'Cảm hứng sống Lagom Bắc Âu: nền giấy bạch dương kem dịu, xanh thông trầm kết hợp đất nung ấm và góc bo mềm mại.',
    audience: 'Kỹ năng sống · Tâm lý · Giáo dục khai phóng · Tự học',
    colors: {
      background: '#FBF9F5',
      primary: '#4A665A',
      accent: '#C07A5B',
      secondary: '#7C8C80',
      surface: '#F2EFE9',
      warningSurface: '#F7EDE8',
      border: '#DDD6CA',
      text: '#2D312E',
    },
    fonts: {
      heading: 'Nunito',
      headingWeight: '700',
      body: 'Lora',
      bodyWeight: '400',
    },
    specs: {
      grid: '1 cột rộng rãi thư thái với giãn dòng 1.6 trên nền giấy bạch dương #FBF9F5 giảm mỏi mắt.',
      chapterHeader:
        'Thẻ bo góc mềm 12px nền yến mạch #F2EFE9, nhãn đất nung #C07A5B, tiêu đề xanh thông #4A665A kèm cụm dấu chấm tinh giản · · ·.',
      calloutBox:
        'Khối đệm bo góc 10px nền #F2EFE9 / #F7EDE8 viền mảnh #DDD6CA, dịu mắt và thân thiện khi đọc lâu.',
      vocabTable:
        'Bảng bỏ kẻ dọc, đầu bảng màu yến mạch chữ xanh thông, các dòng phân tách bằng nét kẻ mờ #E5DFD5.',
      exampleBlock:
        'Thẻ ví dụ nền trắng bo góc 10px viền mảnh #DDD6CA tạo độ tương phản dịu trên nền trang kem.',
      practiceBlock:
        'Khung luyện tập bo tròn nhẹ, số câu đặt trong vòng tròn mềm màu xanh thông và phương án 2 cột thoáng.',
      headerFooter: 'Số trang đặt giữa đáy trang kẹp dấu chấm nhẹ (· 12 ·) màu xanh xám trầm.',
    },
    configOverrides: {
      internationalTemplate: 'sweden',
      fontPairing: 'sweden-nunito-lora',
      colorSchemeId: 'custom',
      textColor: '#2D312E',
      primaryColor: '#4A665A',
      secondaryColor: '#7C8C80',
      accentColor: '#C07A5B',
      boxBgColor: '#F2EFE9',
      borderColor: '#DDD6CA',
      chapterTitleColor: '#4A665A',
      h2Color: '#4A665A',
      h3Color: '#C07A5B',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.6,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'italy',
    group: 'international',
    code: 'MẪU 16',
    country: 'Ý',
    name: 'Milanese Arch',
    subtitle: 'Kiến trúc Biên tập & Tỷ lệ Tạp chí Domus',
    tagline: 'Cảm hứng từ tạp chí kiến trúc Milan (Domus / Casabella): đá Travertine, đỏ Terracotta, dấu định vị + và lưới 75/25 đầy chất điêu khắc.',
    audience: 'Kiến trúc · Nghệ thuật · Thiết kế nội thất · Văn hóa',
    colors: {
      background: '#FAF8F5',
      primary: '#1C1917',
      accent: '#B45338',
      secondary: '#6B5B4D',
      surface: '#F2EDE6',
      warningSurface: '#F9EBE6',
      border: '#D6CEC2',
      text: '#1C1917',
    },
    fonts: {
      heading: 'Cormorant Garamond',
      headingWeight: '600 / 700',
      body: 'IBM Plex Sans',
      bodyWeight: '400',
    },
    specs: {
      grid: 'Lưới kiến trúc 75% nội dung chính + 25% cột chú giải biên tập (Elevation Rail) ngăn bằng nét chỉ đá mảnh.',
      chapterHeader:
        'Khung mở chương phong cách bản vẽ Milan với cặp dấu định vị +, nhãn TAVOLA màu đất nung #B45338 và tiêu đề serif cỡ lớn.',
      calloutBox:
        'Phiếu ghi chú nền đá #F2EDE6 không bo góc, vạch đỉnh màu đất nung #B45338 và tiêu đề sans kỹ thuật giãn chữ.',
      vocabTable:
        'Bảng thông số kiến trúc kẻ đậm đỉnh–đáy #1C1917, đầu bảng chữ in hoa màu đất nung trên nền trong suốt.',
      exampleBlock:
        'Tờ nghiên cứu mẫu nền trắng viền mảnh #D6CEC2 gắn nhãn kỹ thuật màu đất nung ở góc trên.',
      practiceBlock:
        'Số bài tập serif nghiêng lớn màu đất nung (01) kèm phương án 2 cột sạch sẽ chuẩn ấn phẩm triển lãm.',
      headerFooter: 'Đường chân mảnh kèm số trang Cormorant Garamond và ký hiệu định vị + ở mép ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'italy',
      fontPairing: 'italy-cormorant-ibm',
      colorSchemeId: 'custom',
      textColor: '#1C1917',
      primaryColor: '#1C1917',
      secondaryColor: '#6B5B4D',
      accentColor: '#B45338',
      boxBgColor: '#F2EDE6',
      borderColor: '#D6CEC2',
      chapterTitleColor: '#1C1917',
      h2Color: '#1C1917',
      h3Color: '#B45338',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.54,
      fontSizePt: 10,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'spain',
    group: 'international',
    code: 'MẪU 17',
    country: 'Tây Ban Nha',
    name: 'Mediterráneo',
    subtitle: 'Lam Địa Trung Hải & Sắc Nắng Đất Nung',
    tagline: 'Cảm hứng xuất bản Barcelona – Madrid: xanh lam Cobalt sâu, đất nung Terracotta và vàng nghệ tạo cảm hứng học tập rạng rỡ.',
    audience: 'Ngoại ngữ · Văn hóa · Du lịch · Truyền thông sáng tạo',
    colors: {
      background: '#FFFDFA',
      primary: '#1E4E8C',
      accent: '#C85A32',
      secondary: '#D99B26',
      surface: '#EEF4FB',
      warningSurface: '#FDF1EC',
      border: '#CBD8E8',
      text: '#1E242B',
    },
    fonts: {
      heading: 'Playfair Display',
      headingWeight: '700',
      body: 'Plus Jakarta Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột rộng mở rạng rỡ trên nền trắng vôi ấm #FFFDFA với các điểm nhấn màu Địa Trung Hải sắc nét.',
      chapterHeader:
        'Khối mở chương màu xanh lam Cobalt #1E4E8C viền đáy đất nung #C85A32 dày 3px, nhãn vàng nắng TEMA 01 và tiêu đề serif trắng.',
      calloutBox:
        'Thẻ nền lam nhạt #EEF4FB (hoặc đất nung phấn #FDF1EC) viền mảnh kèm ký hiệu hình thoi ◇ màu #C85A32 ở tiêu đề.',
      vocabTable:
        'Tiêu đề bảng màu lam Cobalt chữ trắng, gạch chân vàng nghệ #D99B26 và các dòng chẵn ánh lam siêu nhẹ.',
      exampleBlock:
        'Thẻ tình huống nền trắng ngà viền cát #E5D4B3 với tiêu đề serif màu đất nung ấm áp.',
      practiceBlock:
        'Huy hiệu số câu màu lam Cobalt kết hợp gạch chân vàng nghệ và 2 cột phương án sáng rõ.',
      headerFooter: 'Số trang màu lam Cobalt cạnh hình thoi nhỏ màu đất nung ◆ ở góc ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'spain',
      fontPairing: 'spain-playfair-jakarta',
      colorSchemeId: 'custom',
      textColor: '#1E242B',
      primaryColor: '#1E4E8C',
      secondaryColor: '#D99B26',
      accentColor: '#C85A32',
      boxBgColor: '#EEF4FB',
      borderColor: '#CBD8E8',
      chapterTitleColor: '#1E4E8C',
      h2Color: '#1E4E8C',
      h3Color: '#C85A32',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.52,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'australia',
    group: 'international',
    code: 'MẪU 18',
    country: 'Úc',
    name: 'Coastal Modern',
    subtitle: 'Tươi sáng, Cởi mở & Hiện đại Châu Đại Dương',
    tagline: 'Thẩm mỹ giáo dục đương đại Melbourne / Sydney: xanh biển Tasman, san hô ấm, cát sáng và phông chữ Lexend cực dễ đọc.',
    audience: 'Giáo dục hiện đại · Kinh doanh · Kỹ năng số · IELTS',
    colors: {
      background: '#FFFFFF',
      primary: '#0B6E75',
      accent: '#E07A5F',
      secondary: '#2A9D8F',
      surface: '#EFF8F8',
      warningSurface: '#FDF3F0',
      border: '#BFE0E2',
      text: '#1B2A30',
    },
    fonts: {
      heading: 'Lexend',
      headingWeight: '700',
      body: 'Plus Jakarta Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột sáng thoáng với khoảng trắng rộng, bố cục thân thiện cho cả đọc màn hình PDF và in màu.',
      chapterHeader:
        'Khối nền chuyển sắc biển–cát dịu nhẹ (#EFF8F8 → #F9F5EE), thanh đáy hai đoạn xanh ngọc & san hô, nhãn MODULE 01 tươi mới.',
      calloutBox:
        'Khung bo góc 10px nền xanh biển nhạt #EFF8F8 hoặc san hô nhạt #FDF3F0 viền mảnh, chấm tròn nhấn ở tiêu đề.',
      vocabTable:
        'Bảng bo góc 8px, tiêu đề nền xanh Tasman #0B6E75 chữ trắng, bỏ kẻ dọc, hàng chẵn ánh ngọc mờ.',
      exampleBlock:
        'Thẻ nền cát ấm #F9F5EE bo góc 8px viền mảnh #E8DFD1 giúp ví dụ thực tế nổi bật tự nhiên.',
      practiceBlock:
        'Thẻ bài tập thoáng có ô số câu bo tròn xanh bạch đàn #2A9D8F và đáp án 2 cột cân đối.',
      headerFooter: 'Số trang xanh Tasman ở góc ngoài cạnh thanh hai màu san hô – bạch đàn tinh gọn.',
    },
    configOverrides: {
      internationalTemplate: 'australia',
      fontPairing: 'australia-lexend-jakarta',
      colorSchemeId: 'custom',
      textColor: '#1B2A30',
      primaryColor: '#0B6E75',
      secondaryColor: '#2A9D8F',
      accentColor: '#E07A5F',
      boxBgColor: '#EFF8F8',
      borderColor: '#BFE0E2',
      chapterTitleColor: '#0B6E75',
      h2Color: '#0B6E75',
      h3Color: '#E07A5F',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.54,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'netherlands',
    group: 'international',
    code: 'MẪU 19',
    country: 'Hà Lan',
    name: 'Dutch Grid',
    subtitle: 'Lưới Mô-đun Thực nghiệm & Chỉ mục Kỹ thuật',
    tagline: 'Cảm hứng đồ họa Hà Lan (Wim Crouwel / Nai010): lưới mô-đun 74/26, mã chỉ mục monospace và điểm nhấn cam Hà Lan táo bạo.',
    audience: 'Công nghệ · Thiết kế hệ thống · Đô thị học · Kỹ thuật',
    colors: {
      background: '#FFFFFF',
      primary: '#18181B',
      accent: '#EA580C',
      secondary: '#3F3F46',
      surface: '#F4F4F5',
      warningSurface: '#FFF7ED',
      border: '#D4D4D8',
      text: '#18181B',
    },
    fonts: {
      heading: 'IBM Plex Sans',
      headingWeight: '700',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: 'Lưới mô-đun Hà Lan 74% nội dung chính + 26% cột chỉ mục kỹ thuật (Index Rail) gắn mã [01.A] bằng font JetBrains Mono.',
      chapterHeader:
        'Khối 2 ô vuông sắc cạnh viền đen 1px: ô trái đặc cam Hà Lan #EA580C chứa số monospace, ô phải nền trắng chứa tiêu đề.',
      calloutBox:
        'Hộp mô-đun nền #F4F4F5 viền đen 1px kèm nhãn [NOTE] / [ALERT] viết bằng JetBrains Mono màu cam #EA580C.',
      vocabTable:
        'Bảng kỹ thuật nền đầu bảng #F4F4F5, nhãn monospace in hoa, đường nhấn đáy đầu bảng cam #EA580C dày 1.5px.',
      exampleBlock:
        'Khối ví dụ viền nét đứt 1px màu chì #71717A kèm mã chỉ mục [EX] phong cách bản vẽ kỹ thuật.',
      practiceBlock:
        'Câu hỏi gắn mã [Q01] monospace màu cam Hà Lan và lưới đáp án 2 cột thẳng tắp.',
      headerFooter: 'Số trang đặt trong ngoặc vuông monospace [ 12 ] ở mép ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'netherlands',
      fontPairing: 'netherlands-ibm-mono',
      colorSchemeId: 'custom',
      textColor: '#18181B',
      primaryColor: '#18181B',
      secondaryColor: '#3F3F46',
      accentColor: '#EA580C',
      boxBgColor: '#F4F4F5',
      borderColor: '#D4D4D8',
      chapterTitleColor: '#18181B',
      h2Color: '#18181B',
      h3Color: '#EA580C',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'taiwan',
    group: 'international',
    code: 'MẪU 20',
    country: 'Đài Loan',
    name: 'Văn Thanh Eslite',
    subtitle: 'Nhân văn Trầm tĩnh & Thẩm mỹ Nhà sách 誠品',
    tagline: 'Cảm hứng xuất bản Đài Bắc (Eslite): giấy ngà ấm, mực xanh đá – trà đất nung, đường chỉ dọc tinh tế và nhịp đọc sâu lắng.',
    audience: 'Nhân văn · Văn hóa Á Đông · Thiết kế · Sách kỹ năng sâu',
    colors: {
      background: '#FBF9F4',
      primary: '#2F4858',
      accent: '#9B5B44',
      secondary: '#5C7667',
      surface: '#F4F0E8',
      warningSurface: '#F8EEEA',
      border: '#DCD4C6',
      text: '#2C2F30',
    },
    fonts: {
      heading: 'Noto Serif',
      headingWeight: '600 / 700',
      body: 'Lora',
      bodyWeight: '400',
    },
    specs: {
      grid: '1 cột rộng thoáng giàu khoảng thở với giãn dòng 1.64 trên giấy ngà Eslite #FBF9F4.',
      chapterHeader:
        'Chỉ dọc màu trà đất nung #9B5B44 ôm lấy số chương mảnh bên trái, cạnh tiêu đề Noto Serif trầm ấm và kẻ chân mảnh.',
      calloutBox:
        'Tờ ghi chú nền #F4F0E8 viền mảnh #DCD4C6, tiêu đề serif có chấm tròn điểm xuyết thanh nhã.',
      vocabTable:
        'Bảng Booktabs tối giản kiểu sách văn hóa Đài Bắc: kẻ trên–dưới xanh đá #2F4858, bỏ kẻ dọc, dòng kẻ ngang cực mảnh.',
      exampleBlock:
        'Khối ví dụ nền trắng ngà viền mảnh #DCD4C6 với tiêu đề xanh trà rêu #5C7667 dịu mắt.',
      practiceBlock:
        'Số câu đặt trong vòng tròn nét mảnh màu đất nung #9B5B44 cùng phương án 2 cột nhẹ nhàng.',
      headerFooter: 'Số trang serif đặt cạnh vạch đứng mảnh màu trà đất nung (| 12) ở mép ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'taiwan',
      fontPairing: 'taiwan-noto-serif',
      colorSchemeId: 'custom',
      textColor: '#2C2F30',
      primaryColor: '#2F4858',
      secondaryColor: '#5C7667',
      accentColor: '#9B5B44',
      boxBgColor: '#F4F0E8',
      borderColor: '#DCD4C6',
      chapterTitleColor: '#2F4858',
      h2Color: '#2F4858',
      h3Color: '#9B5B44',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.64,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'india',
    group: 'international',
    code: 'MẪU 21',
    country: 'Ấn Độ',
    name: 'Modern Academic',
    subtitle: 'Học thuật Chuyên sâu & Chuẩn STEM / IIT',
    tagline: 'Chuẩn giáo trình đại học & luyện thi hiện đại Ấn Độ: sắc chàm Hoàng gia, vàng nghệ Saffron, khung Solved Example và cấu trúc chặt chẽ.',
    audience: 'STEM · Công nghệ thông tin · Luyện thi chuyên sâu · Đại học',
    colors: {
      background: '#FFFFFF',
      primary: '#1E3A8A',
      accent: '#D97706',
      secondary: '#0F766E',
      surface: '#EEF2FF',
      warningSurface: '#FFFBEB',
      border: '#C7D2FE',
      text: '#111827',
    },
    fonts: {
      heading: 'Merriweather',
      headingWeight: '700',
      body: 'Inter',
      bodyWeight: '400 / 500',
    },
    specs: {
      grid: '1 cột mật độ khoa học cao, phân tầng mạnh giữa Định lý – Ví dụ có lời giải – Bài tập trắc nghiệm chuẩn kỳ thi.',
      chapterHeader:
        'Khối đầu chương nền chàm nhạt #EEF2FF có thanh đỉnh #1E3A8A dày 3.5px, nhãn vàng nghệ ◆ CHAPTER 01 và tiêu đề Merriweather vững chãi.',
      calloutBox:
        'Hộp lý thuyết / lưu ý có dải tiêu đề đặc màu chàm #1E3A8A (chữ trắng) hoặc vàng nghệ #D97706, thân hộp nền nhẹ rõ ràng.',
      vocabTable:
        'Bảng học thuật chuẩn lưới: đầu bảng chàm #1E3A8A chữ trắng, gạch chân vàng nghệ 2px và kẻ lưới đầy đủ dễ đối chiếu.',
      exampleBlock:
        'Khung "Solved Example" viền xanh công #0F766E với dải tiêu đề #F0FDFA giúp tách biệt rõ bài toán mẫu.',
      practiceBlock:
        'Ô số câu đóng khung chàm (Q.01) chuẩn đề thi chuyên sâu kèm lưới 4 phương án (A)(B)(C)(D) cân đối.',
      headerFooter: 'Đường kẻ mảnh cuối trang cùng số trang chàm đậm kẹp hình thoi vàng nghệ ◆ ở mép ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'india',
      fontPairing: 'india-merriweather-inter',
      colorSchemeId: 'custom',
      textColor: '#111827',
      primaryColor: '#1E3A8A',
      secondaryColor: '#0F766E',
      accentColor: '#D97706',
      boxBgColor: '#EEF2FF',
      borderColor: '#C7D2FE',
      chapterTitleColor: '#1E3A8A',
      h2Color: '#1E3A8A',
      h3Color: '#0F766E',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.5,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'thailand',
    group: 'thai',
    code: 'MẪU TH-0',
    country: 'Phong cách Thái Lan',
    name: 'Playful Study',
    subtitle: 'Sống động, Minh họa & Sổ tay',
    tagline: 'Biến trang giáo trình thành cuốn sổ tay ghi chép sinh động, xóa cảm giác buồn ngủ.',
    audience: 'Sổ tay học tập · Thiếu nhi · Giao tiếp vui',
    colors: {
      background: '#FFFDF5',
      primary: '#FF7A59',
      accent: '#FFD166',
      secondary: '#06D6A0',
      surface: '#FFF8E1',
      warningSurface: '#FFEAE5',
      border: '#1E293B',
      text: '#1E293B',
    },
    fonts: {
      heading: 'Baloo 2',
      headingWeight: '700 / 800',
      body: 'Nunito',
      bodyWeight: '500 / 600',
    },
    specs: {
      grid: '1 cột trung tâm kết hợp thẻ nổi xen kẽ; tùy chọn nền giấy chấm bi (dot-grid) hoặc ô ly cực mờ.',
      chapterHeader:
        'Chữ tiêu đề nét bo tròn đậm Baloo 2, có vệt bút dạ quang (highlighter SVG) màu vàng chanh chạy lệch phía sau.',
      calloutBox:
        'Tờ giấy note dán nghiêng nhẹ (-0.8deg) có miếng băng keo washi tape ở đỉnh giữa, viền mực 1.5px #1E293B và đổ bóng cứng 3px 3px.',
      vocabTable:
        'Khung bo góc 14px viền mực rõ #1E293B, dòng tiêu đề nền cam san hô #FF7A59 hoặc vàng chanh #FFD166.',
      exampleBlock:
        'Bong bóng hội thoại (Speech Bubble) có mũi tên trỏ sang biểu tượng nhân vật mini, gạch chân gợn sóng từ khóa.',
      practiceBlock:
        'Ô chọn đáp án hình tròn/vuông vẽ viền mực rõ để học viên tự khoanh hoặc đánh dấu trực tiếp.',
      headerFooter: 'Nhãn đầu trang kiểu sổ tay vui tươi; số trang đặt trong huy hiệu bo tròn viền mực.',
    },
    configOverrides: {
      internationalTemplate: 'thailand',
      fontPairing: 'thailand-baloo-nunito',
      colorSchemeId: 'custom',
      textColor: '#1E293B',
      primaryColor: '#FF7A59',
      secondaryColor: '#06D6A0',
      accentColor: '#D97706',
      boxBgColor: '#FFF8E1',
      borderColor: '#1E293B',
      chapterTitleColor: '#1E293B',
      h2Color: '#1E293B',
      h3Color: '#0F766E',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.5,
      fontSizePt: 11.5,
      thailandGridPattern: 'dot-grid',
      listBulletStyle: 'disc',
    },
  },
  {
    id: 'th-shortnote',
    group: 'thai',
    isFeaturedStandard: true,
    code: 'CHUẨN 04 · TH-1',
    country: 'Phong cách Thái Lan 1',
    name: 'Sổ tay Thái Pastel',
    subtitle: 'Thai Short Note · Giấy nhớ & Bo góc mềm',
    tagline:
      'Thẻ mô-đun thân thiện bo tròn 10–12px, bảng màu tím pastel – hồng san hô, viền nét đứt giấy nhớ và chế độ photocopy trắng tinh sắc nét.',
    audience: 'Short Note · Tự học · Ôn bài nhẹ nhàng',
    colors: {
      background: '#FFFFFF',
      primary: '#6D28D9',
      accent: '#EC4899',
      secondary: '#8B5CF6',
      surface: '#FAF5FF',
      warningSurface: '#FDF2F8',
      border: '#8B5CF6',
      text: '#1F2937',
    },
    fonts: {
      heading: 'Quicksand',
      headingWeight: '700',
      body: 'Nunito',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Bố cục 1 cột thẻ mô-đun thân thiện, bo góc tròn mềm mại (10px–12px), phân tách các phần bằng đường kẻ nét đứt (dashed) hoặc chấm bi (dotted).',
      grid:
        'Bố cục 1 cột thẻ mô-đun thân thiện, bo góc tròn mềm mại (10px–12px), phân tách các phần bằng đường kẻ nét đứt (dashed) hoặc chấm bi (dotted).',
      chapterHeader:
        'Số chương đặt trong huy hiệu hình tròn hoặc viên thuốc (pill badge) nền #EC4899 chữ trắng; tiêu đề chương dùng font tròn mềm màu #6D28D9 có dải highlight màu nhạt gạch ngang nửa dưới chữ.',
      calloutBox:
        'Thiết kế kiểu giấy nhớ (sticky note) nền #FAF5FF, bo góc 10px, viền nét đứt 1.5px dashed #8B5CF6 (ghi chú) hoặc #EC4899 (cảnh báo bẫy đề); góc trên gắn nhãn tiêu đề dạng viên thuốc nền đặc.',
      vocabTable:
        'Bảng bo góc ngoài 10px, viền 1.5px solid #8B5CF6; đầu bảng nền #6D28D9 chữ trắng; các hàng bên trong ngăn bằng đường nét đứt mảnh #8B5CF6.',
      exampleBlock:
        'Khung nền trắng viền liền 1.5px solid #8B5CF6, bo góc 10px, góc trái đặt huy hiệu tròn nhỏ nền #EC4899 chữ trắng làm điểm nhấn.',
      practiceBlock:
        'Số câu đặt trong ô vuông bo góc 8px nền #6D28D9 chữ trắng (01, 02); 4 phương án A, B, C, D đặt trong 4 thẻ con bo góc 8px viền mảnh #8B5CF6 xếp lưới 2×2.',
      headerFooter:
        'Số trang đặt trong viên thuốc bo tròn nền #6D28D9 chữ trắng ở góc ngoài chân trang, kèm đường kẻ chấm bi kéo dài sang lề đối diện.',
    },
    printSafeRules:
      'Khi bật chế độ in B&W, tự động chuyển nền #FAF5FF về trắng tinh #FFFFFF để tránh xám loang lổ trên máy photocopy; đổi toàn bộ viền màu tím/hồng sang đen đậm #111111 (giữ nguyên kiểu nét đứt dashed cho hộp ghi chú và nét liền solid cho khối ví dụ); chuyển các huy hiệu pastel nhạt sang nền trắng viền đen 1.5px chữ đen đậm #111111.',
    configOverrides: {
      internationalTemplate: 'th-shortnote',
      fontPairing: 'th-shortnote-quicksand-nunito',
      colorSchemeId: 'custom',
      textColor: '#1F2937',
      primaryColor: '#6D28D9',
      secondaryColor: '#8B5CF6',
      accentColor: '#EC4899',
      boxBgColor: '#FAF5FF',
      borderColor: '#8B5CF6',
      chapterTitleColor: '#6D28D9',
      h2Color: '#6D28D9',
      h3Color: '#EC4899',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.52,
      fontSizePt: 10.8,
      thailandGridPattern: 'none',
      listBulletStyle: 'disc',
    },
  },
  {
    id: 'th-comic',
    group: 'thai',
    code: 'MẪU TH-2',
    country: 'Phong cách Thái Lan',
    name: 'Thai Comic Study',
    subtitle: 'Truyện tranh & Hội thoại Thực chiến',
    tagline: 'Chia khung truyện tranh sắc nét, bong bóng thoại đối đáp và nút bấm thử thách xóa tan nỗi sợ ngữ pháp.',
    audience: 'Manga / Cartoon Study · Giao tiếp · Thiếu niên',
    colors: {
      background: '#FFFFFF',
      primary: '#EF4444',
      accent: '#FACC15',
      secondary: '#3B82F6',
      surface: '#FEF9C3',
      warningSurface: '#FEE2E2',
      border: '#0F172A',
      text: '#0F172A',
    },
    fonts: {
      heading: 'Baloo 2',
      headingWeight: '800',
      body: 'Nunito',
      bodyWeight: '600',
    },
    specs: {
      grid: 'Khối khung truyện tranh (Comic Panels) viền đen đậm 2px solid #0F172A, khoảng cách gutter 12px rõ ràng.',
      chapterHeader:
        'Khung hình chữ nhật vát chéo nhẹ, kèm huy hiệu hình sao nổ (starburst SVG) ghi chữ EP. 01 hoặc HOT!.',
      calloutBox:
        'Thiết kế như bong bóng suy nghĩ / khung "Lưu ý của giáo viên" có nhân vật chỉ tay vào cảnh báo bẫy.',
      vocabTable:
        'Khung viền đen 2px, đổ bóng cứng 3px 3px 0px #0F172A (Neo-brutalism), tiêu đề nền vàng rực #FACC15 chữ đen in hoa.',
      exampleBlock:
        '2 bong bóng thoại đối đáp trái–phải kèm 2 avatar tròn viền đen; câu mẫu trong bong bóng, dịch nghĩa khung vàng nhạt phía dưới.',
      practiceBlock:
        'Màn chơi thử thách MISSION CHECK, 4 lựa chọn A, B, C, D nằm trong 4 nút bấm bo tròn viền đen sắc nét.',
      headerFooter: 'Thanh header đậm phong cách truyện tranh; số trang đặt trong khung tag comic góc ngoài.',
    },
    configOverrides: {
      internationalTemplate: 'th-comic',
      fontPairing: 'th-comic-baloo-nunito',
      colorSchemeId: 'custom',
      textColor: '#0F172A',
      primaryColor: '#EF4444',
      secondaryColor: '#3B82F6',
      accentColor: '#DC2626',
      boxBgColor: '#FEF9C3',
      borderColor: '#0F172A',
      chapterTitleColor: '#0F172A',
      h2Color: '#EF4444',
      h3Color: '#2563EB',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 11,
      listBulletStyle: 'disc',
    },
  },
  {
    id: 'th-kawaii',
    group: 'thai',
    code: 'MẪU TH-3',
    country: 'Phong cách Thái Lan',
    name: 'Thai Kawaii Pastel',
    subtitle: 'Kẹo ngọt & Sticker Dịu mắt',
    tagline: 'Khung bo tròn 18–24px không viền đen gắt, tông hồng dâu – tím lavender – xanh mint dịu nhẹ.',
    audience: 'Tự học dịu mắt · Học sinh · Sinh viên',
    colors: {
      background: '#FFF9FB',
      primary: '#EC4899',
      accent: '#8B5CF6',
      secondary: '#34D399',
      surface: '#FCE7F3',
      warningSurface: '#EDE9FE',
      border: '#FBCFE8',
      text: '#475569',
    },
    fonts: {
      heading: 'Quicksand',
      headingWeight: '700',
      body: 'Nunito',
      bodyWeight: '500',
    },
    specs: {
      grid: '1 cột thoáng rộng, không dùng góc nhọn; mọi khung bo góc lớn 18px – 24px.',
      chapterHeader:
        'Nền gradient pastel hồng đào – kem siêu nhẹ, chữ đậm cùng tông, trang trí bằng đám mây, lấp lánh ✦ và trái tim mảnh.',
      calloutBox:
        'Nền pastel đặc nhẹ (#FCE7F3 Tip / #E0F2FE Note) không viền, có nhãn pill tròn đậm hơn vắt ngang mép trên hộp.',
      vocabTable:
        'Khung bo tròn 16px ẩn viền ngoài, tiêu đề nền hồng/tím nhạt, các hàng cách nhau bằng đường kẻ trắng dày 3px như thanh kẹo.',
      exampleBlock: 'Thẻ đám mây nền trắng viền pastel dày 2px (#FBCFE8 / #BAE6FD) dịu mắt.',
      practiceBlock: 'Thẻ câu hỏi bo tròn nhẹ nhàng với ô tròn chọn đáp án màu pastel.',
      headerFooter: 'Số trang nằm bên trong biểu tượng hình đám mây pastel ở chính giữa đáy trang.',
    },
    configOverrides: {
      internationalTemplate: 'th-kawaii',
      fontPairing: 'th-kawaii-quicksand-nunito',
      colorSchemeId: 'custom',
      textColor: '#475569',
      primaryColor: '#EC4899',
      secondaryColor: '#059669',
      accentColor: '#8B5CF6',
      boxBgColor: '#FCE7F3',
      borderColor: '#FBCFE8',
      chapterTitleColor: '#BE185D',
      h2Color: '#DB2777',
      h3Color: '#7C3AED',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.52,
      fontSizePt: 11,
      listBulletStyle: 'disc',
    },
  },
  {
    id: 'th-cheatsheet',
    group: 'thai',
    isFeaturedStandard: true,
    code: 'CHUẨN 05 · TH-4',
    country: 'Phong cách Thái Lan 2',
    name: 'Luyện thi Thái cấp tốc',
    subtitle: 'Thai Cheat Sheet · Bóng cứng & Nhấn Cam rực',
    tagline:
      'Mật độ thông tin cao chuẩn sách ôn thi cấp tốc Thái Lan: viền đen 1.5px, bóng cứng 3px Neo-brutalist, nhấn công thức cam rực #EA580C và ô khoanh đáp án sắc nét.',
    audience: 'Tổng ôn cấp tốc · TCAS / TOEIC · Luyện đề',
    colors: {
      background: '#FFFFFF',
      primary: '#0F172A',
      accent: '#EA580C',
      secondary: '#1E293B',
      surface: '#FFF7ED',
      warningSurface: '#FFF7ED',
      border: '#0F172A',
      text: '#0F172A',
    },
    fonts: {
      heading: 'Lexend',
      headingWeight: '800',
      body: 'Be Vietnam Pro',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Bố cục mật độ thông tin cao (hỗ trợ 1 cột cho lý thuyết/đề và 2 cột thẻ tóm tắt công thức), góc bo nhỏ sắc sảo (4px), viền đen đậm 1.5px kết hợp đổ bóng cứng đặc trưng (box-shadow: 3px 3px 0px #0F172A).',
      grid:
        'Bố cục mật độ thông tin cao (hỗ trợ 1 cột cho lý thuyết/đề và 2 cột thẻ tóm tắt công thức), góc bo nhỏ sắc sảo (4px), viền đen đậm 1.5px kết hợp đổ bóng cứng đặc trưng (box-shadow: 3px 3px 0px #0F172A).',
      chapterHeader:
        'Khung tiêu đề nổi bật với viền đen 2px và bóng cứng 4px 4px 0px #EA580C; số chương đặt trong khối nền #EA580C chữ trắng bên trái, tiêu đề in hoa đậm nền trắng chữ #0F172A bên phải.',
      calloutBox:
        'Khung nền #FFF7ED viền đen 1.5px kèm bóng cứng 3px 3px 0px #0F172A; thanh tiêu đề trên cùng nền #0F172A chữ trắng (ghi chú mẹo nhanh) hoặc nền #EA580C chữ trắng (cảnh báo bẫy thi).',
      vocabTable:
        'Lưới bảng viền đen 1.5px sắc nét; đầu bảng nền #0F172A chữ trắng in hoa có đường viền dưới 3px solid #EA580C; cột từ khóa chính tự động tô đậm.',
      exampleBlock:
        'Khung nền trắng viền đen 1.5px, cạnh trái có dải nhấn màu #EA580C rộng 6px, đầu khối gắn nhãn "MẸO ÁP DỤNG / VÍ DỤ" in đậm.',
      practiceBlock:
        'Số câu (01, 02) nằm trong ô vuông bo nhẹ 4px nền #EA580C viền đen 1.5px chữ trắng; lưới phương án 2×2 có các ô chữ cái A, B, C, D đóng khung vuông nhỏ viền đen rõ ràng để học viên dễ khoanh tròn.',
      headerFooter:
        'Chân trang có thanh ngang đen 2px; số trang đặt trong hộp nhỏ viền đen 1.5px nền #EA580C chữ trắng ở góc ngoài cùng.',
    },
    printSafeRules:
      'Giữ nguyên toàn bộ viền đen #0F172A (1.5px–2px) và đổ bóng cứng màu đen; khi in B&W, đưa nền #FFF7ED về trắng #FFFFFF hoặc xám siêu nhạt (5% K), chuyển các khối nền cam #EA580C sang xám đậm (~60% K) với chữ trắng in đậm (800) hoặc nền trắng viền đen kép để không bị bết chữ.',
    configOverrides: {
      internationalTemplate: 'th-cheatsheet',
      fontPairing: 'th-cheatsheet-lexend-be',
      colorSchemeId: 'custom',
      textColor: '#0F172A',
      primaryColor: '#0F172A',
      secondaryColor: '#1E293B',
      accentColor: '#EA580C',
      boxBgColor: '#FFF7ED',
      borderColor: '#0F172A',
      chapterTitleColor: '#0F172A',
      h2Color: '#0F172A',
      h3Color: '#EA580C',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.44,
      fontSizePt: 10.2,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'th-comic-green',
    group: 'thai',
    isFeaturedStandard: true,
    code: 'MẪU TH-6 · 1 TRANG A4',
    country: 'Phong cách Thái Lan',
    name: 'Thai Comic Cheat-Sheet · Xanh Lá (1 Trang A4)',
    subtitle: 'Truyện tranh Vẽ tay & Mật độ Cô đọng 1 Trang A4',
    tagline:
      'Sổ tay Comic Matcha Pastel tối ưu dồn trọn 1 chuyên đề vào đúng 1 trang A4: lề gọn 10/11mm, chấm bi mờ, tự ghép 2 cột khung & trắc nghiệm.',
    audience: 'Tóm tắt 1 trang A4 · Ngữ pháp · Từ vựng · Luyện thi',
    colors: {
      background: '#FFFFFF',
      primary: '#15803D',
      accent: '#B45309',
      secondary: '#16A34A',
      surface: '#F0FDF4',
      warningSurface: '#FFFBEB',
      border: '#14532D',
      text: '#14532D',
    },
    fonts: {
      heading: 'Mali / Fredoka',
      headingWeight: '700 / 800',
      body: 'Be Vietnam Pro',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Lề A4 thu gọn 10mm (trên/dưới) × 11mm (trái/phải), nền trắng phủ chấm bi mờ #CBD5E1 0.8px cách 14px; tự động xếp 2 cột song song cho khung lý thuyết/cảnh báo liền kề và khối trắc nghiệm.',
      grid:
        'Lề A4 thu gọn 10mm (trên/dưới) × 11mm (trái/phải), nền trắng phủ chấm bi mờ #CBD5E1 0.8px cách 14px; tự động xếp 2 cột song song cho khung lý thuyết/cảnh báo liền kề và khối trắc nghiệm.',
      chapterHeader:
        'Bảng hiệu Comic/Sticker ruy-băng nền #15803D chữ trắng in đậm, bo góc 12px, viền mực 2px #14532D và bóng cứng lệch 4px 4px 0px #86EFAC.',
      calloutBox:
        'Thẻ sổ tay Comic bo góc 10px: Khung lý thuyết/Ghi chú viền 1.8px #14532D + viền trái 5px #16A34A nền #F0FDF4 bóng #86EFAC; Cảnh báo/Lỗi sai/Mẹo nhanh viền #B45309 nền #FFFBEB bóng #FDE68A.',
      vocabTable:
        'Bảng bo góc 10px viền ngoài 2px #14532D bóng cứng 3px 3px 0px #BBF7D0; tiêu đề #15803D chữ trắng; hàng xen kẽ trắng/#F7FEE7, chữ 9pt padding gọn 4px 6px.',
      exampleBlock:
        'Thẻ sổ tay Comic bo góc 10px nền #F0FDF4, viền mực 1.8px #14532D kết hợp thanh trái 5px #16A34A và bóng cứng #86EFAC.',
      practiceBlock:
        'Lưới trắc nghiệm 2 cột siêu gọn (gap 10px), không tách rời câu hỏi và 4 đáp án A/B/C/D; nhãn số câu dạng viên thuốc xanh lá #16A34A.',
      headerFooter:
        'Đầu trang kẻ nét đứt xanh bạc hà #86EFAC; số trang dạng sticker Comic góc ngoài viền mực #14532D gọn trong lề đáy 10mm.',
    },
    printSafeRules:
      'Giữ viền mực #14532D (chuyển xám đậm #111111 khi in B&W) và viền nét đứt phân biệt hộp Tóm tắt/Cảnh báo; đưa nền pastel #F0FDF4/#F7FEE7/#FFFBEB về trắng #FFFFFF hoặc xám siêu nhạt, bảo toàn độ tương phản ≥ 4.5:1.',
    configOverrides: {
      internationalTemplate: 'th-comic-green',
      paperSize: 'A4',
      fontPairing: 'th-comic-green-mali-be',
      customHeadingFont: undefined,
      customBodyFont: undefined,
      colorSchemeId: 'custom',
      textColor: '#14532D',
      primaryColor: '#15803D',
      secondaryColor: '#16A34A',
      accentColor: '#B45309',
      boxBgColor: '#F0FDF4',
      borderColor: '#14532D',
      chapterTitleColor: '#14532D',
      h2Color: '#14532D',
      h3Color: '#15803D',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.32,
      fontSizePt: 9.8,
      thailandGridPattern: 'dot-grid',
      listBulletStyle: 'disc',
    },
  },
  {
    id: 'th-classroom',
    group: 'thai',
    code: 'MẪU TH-5',
    country: 'Phong cách Thái Lan',
    name: 'Thai Classroom Pop',
    subtitle: 'Bảng lớp & Sổ bài tập Tương tác',
    tagline: 'Bảng xanh lớp học viền gỗ nâu, công thức phấn trắng, giấy xé sổ lò xo và phiếu MINI QUIZ tiết kiệm mực.',
    audience: 'Lớp học tương tác · Phiếu bài tập · In tiết kiệm mực',
    colors: {
      background: '#FFFFFF',
      primary: '#1E463A',
      accent: '#F59E0B',
      secondary: '#B45309',
      surface: '#FEF9C3',
      warningSurface: '#FEE2E2',
      border: '#B45309',
      text: '#1E293B',
    },
    fonts: {
      heading: 'Itim / Patrick Hand',
      headingWeight: '400 / 700',
      body: 'Nunito',
      bodyWeight: '500 / 600',
    },
    specs: {
      grid: '1 cột chính trên nền trắng tinh tối ưu in ấn, chỉ dùng mảng màu đậm ở tiêu đề và khung công thức.',
      chapterHeader:
        'Mô phỏng tấm bảng xanh lớp học (#1E463A), viền gỗ nâu #B45309 dày 4px, bo góc 8px, chữ trắng & vàng phấn #FDE047.',
      calloutBox:
        'Mô phỏng tờ giấy xé từ sổ lò xo (hàng chấm tròn lỗ lò xo ở mép trái), nền vàng kem #FEF9C3.',
      vocabTable:
        'Bảng bài tập gọn nét mực rõ ràng, tiêu đề xanh bảng lớp chữ vàng phấn dễ đối chiếu.',
      exampleBlock:
        'Đặt trên dòng kẻ ô ly mờ, kèm mũi tên cong nét đứt màu đỏ chỉ vào thành phần trọng tâm.',
      practiceBlock:
        'Phiếu kiểm tra 15 phút (MINI QUIZ) có khung ghi Tên / Điểm nhỏ ở góc trên bên phải khối bài tập.',
      headerFooter: 'Chân trang gọn sạch tối ưu in ấn, số trang dạng nhãn vở học sinh.',
    },
    configOverrides: {
      internationalTemplate: 'th-classroom',
      fontPairing: 'th-classroom-itim-nunito',
      colorSchemeId: 'custom',
      textColor: '#1E293B',
      primaryColor: '#1E463A',
      secondaryColor: '#B45309',
      accentColor: '#DC2626',
      boxBgColor: '#FEF9C3',
      borderColor: '#B45309',
      chapterTitleColor: '#1E463A',
      h2Color: '#1E463A',
      h3Color: '#B45309',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 11,
      listBulletStyle: 'dash',
    },
  },
  {
    id: 'toeic-1012',
    code: 'CHUẨN TOEIC 1012',
    country: 'TOEIC 1012',
    group: 'international',
    isFeaturedStandard: true,
    name: 'TOEIC 1012 · Nền Trắng Chữ Đen (Chuẩn Part 1–7)',
    subtitle: 'Nền #FFFFFF · Chữ #111111 · 4 đáp án xếp dọc · Khoảng trắng 35–40%',
    tagline:
      'Bố cục giáo trình TOEIC 1012 tối giản tuyệt đối trên nền trắng (#FFFFFF) và chữ đen (#111111): loại bỏ toàn bộ nền màu trang trí, bóng đổ và hộp rườm rà; giữ 35–40% khoảng trắng, giãn dòng 1.65 thoáng mắt và chuẩn hóa đầy đủ 7 phần thi TOEIC (Part 1–7) với 4 đáp án luôn xếp dọc từng dòng.',
    audience:
      'Giáo trình luyện thi TOEIC 1012 (Part 1–7) · Tài liệu in ấn trắng đen sắc nét',
    palette: {
      background: '#FFFFFF',
      primary: '#111111',
      accent: '#111111',
      surface: '#FFFFFF',
      border: '#D4D4D4',
      text: '#111111',
    },
    typography: {
      heading: 'Plus Jakarta Sans (700 / 800)',
      body: 'IBM Plex Sans (400 / 500)',
    },
    colors: {
      background: '#FFFFFF',
      primary: '#111111',
      accent: '#111111',
      secondary: '#333333',
      surface: '#FFFFFF',
      warningSurface: '#FFFFFF',
      border: '#D4D4D4',
      text: '#111111',
    },
    fonts: {
      heading: 'Plus Jakarta Sans',
      headingWeight: '700 / 800',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        '1 cột thoáng trên khổ A4 (lề 20mm/22mm), giữ tối thiểu 35–40% khoảng trắng, line-height 1.65, khoảng cách khối 16px–20px, không nền màu hay bóng đổ.',
      grid:
        '1 cột thoáng trên khổ A4 (lề 20mm/22mm), giữ tối thiểu 35–40% khoảng trắng, line-height 1.65, khoảng cách khối 16px–20px, không nền màu hay bóng đổ.',
      chapterHeader:
        'Phân cấp thuần bằng cỡ chữ và độ đậm (#111111), không gạch chân ngang dưới tiêu đề, không khung nền, kèm break-after: avoid.',
      calloutBox:
        'Không hộp màu hay bóng đổ; tách biệt bằng khoảng trắng 16–20px và nhãn in đậm đen rõ ràng trên nền trắng tinh.',
      vocabTable:
        'Bảng tối giản trắng đen: kẻ mảnh 1px đầu/cuối bảng và giữa các hàng (#E5E5E5), chữ tiêu đề đen đậm không tô nền.',
      exampleBlock:
        'Hội thoại Part 3 (Man:/Woman:) tách mỗi lượt lời 1 dòng; Bài nói Part 4 & Đọc hiểu Part 7 giãn dòng 1.65, tiêu đề văn bản đen đậm.',
      practiceBlock:
        'Part 1–7: 4 phương án (A), (B), (C), (D) (hoặc 3 phương án Part 2) luôn xếp dọc từng dòng riêng, cách giữa các câu 14–16px, break-inside: avoid; hỗ trợ dịch câu hỏi và ghi chú transcript dưới từng đáp án.',
      headerFooter:
        'Đầu trang & số trang tối giản chữ đen nhạt, không thẻ bo tròn hay thanh màu trang trí.',
    },
    printSafeRules:
      'Thiết kế gốc 100% nền trắng (#FFFFFF) và mực đen (#111111) đạt độ tương phản 18.8:1 (vượt chuẩn 4.5:1), không phụ thuộc màu sắc, tuyệt đối không cắt đôi câu hỏi và 4 đáp án (break-inside: avoid) hay tách tiêu đề khỏi nội dung (break-after: avoid) khi in A4.',
    configOverrides: {
      internationalTemplate: 'toeic-1012',
      paperSize: 'A4',
      fontPairing: 'toeic-1012-jakarta-ibm',
      colorSchemeId: 'custom',
      textColor: '#111111',
      primaryColor: '#111111',
      secondaryColor: '#333333',
      accentColor: '#111111',
      boxBgColor: '#FFFFFF',
      borderColor: '#D4D4D4',
      chapterTitleColor: '#111111',
      h2Color: '#111111',
      h3Color: '#111111',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.65,
      part6LineHeight: 1.65,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
      thailandGridPattern: 'none',
    },
  },
  {
    id: 'vn-textbook',
    code: 'VN 01',
    country: 'Việt Nam',
    group: 'vietnam',
    isFeaturedStandard: true,
    name: 'Giáo khoa Việt Nam (Chuẩn NXB Giáo Dục)',
    subtitle: 'Xanh giáo khoa #0B5ED7 · Cam gạch #D9480F · Be Vietnam Pro',
    tagline:
      'Bố cục sách giáo khoa và tài liệu giảng dạy Việt Nam hiện đại: thanh tiêu đề xanh lam mạch lạc, khung Kiến thức cần nhớ đầu dải rõ ràng, bảng từ vựng kẻ lưới dễ tra cứu và bài tập vận dụng chuẩn mực.',
    audience: 'Sách giáo khoa · Tài liệu giảng dạy phổ thông & trung tâm · In màu & B&W',
    palette: {
      background: '#FFFFFF',
      primary: '#0B5ED7',
      accent: '#D9480F',
      surface: '#F0F7FF',
      border: '#BFDBFE',
      text: '#1E293B',
    },
    typography: {
      heading: 'Be Vietnam Pro (700 / 800)',
      body: 'Be Vietnam Pro (400 / 500)',
    },
    colors: {
      background: '#FFFFFF',
      primary: '#0B5ED7',
      accent: '#D9480F',
      secondary: '#1D4ED8',
      surface: '#F0F7FF',
      warningSurface: '#FFF7ED',
      border: '#BFDBFE',
      text: '#1E293B',
    },
    fonts: {
      heading: 'Be Vietnam Pro',
      headingWeight: '700 / 800',
      body: 'Be Vietnam Pro',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Lưới 1 cột chuẩn khổ A4/B5 (lề 20mm/22mm), bo góc gọn 6px cho hộp kiến thức, phân tách mục bằng đường kẻ mảnh 1px #BFDBFE và khoảng trắng rõ ràng.',
      grid:
        'Lưới 1 cột chuẩn khổ A4/B5 (lề 20mm/22mm), bo góc gọn 6px cho hộp kiến thức, phân tách mục bằng đường kẻ mảnh 1px #BFDBFE và khoảng trắng rõ ràng.',
      chapterHeader:
        'Đầu bài có dải kẻ trên dày 3px màu xanh giáo khoa #0B5ED7, nhãn "BÀI / CHƯƠNG" in đậm cam gạch #D9480F, tiêu đề lớn sắc nét và đường kẻ mảnh phía dưới.',
      calloutBox:
        'Khung "Kiến thức cần nhớ / Ghi chú" nền #F0F7FF viền đều 1px #BFDBFE với thanh tiêu đề đầu hộp màu #0B5ED7 chữ trắng; khung "Lưu ý / Lỗi sai" nền #FFF7ED viền nét đứt #D9480F kèm ký hiệu ⚠.',
      vocabTable:
        'Đầu bảng nền xanh #0B5ED7 chữ trắng in đậm, kẻ lưới 4 cạnh mảnh #CBD5E1, hàng chẵn phủ nhẹ #F8FAFC giúp học sinh dò hàng cột nhanh.',
      exampleBlock:
        'Khung trắng viền mảnh 1px #CBD5E1 bo góc 5px, dòng tiêu đề "Ví dụ X:" in đậm xanh #0B5ED7 kèm kẻ mảnh phân tách với lời giải bên dưới.',
      practiceBlock:
        'Mục bài tập đánh số "Câu 1.", "Câu 2." in đậm xanh #0B5ED7, 4 phương án A–D thẳng hàng dễ khoanh trực tiếp, áp dụng break-inside: avoid.',
      headerFooter:
        'Đầu trang hiển thị tên tài liệu trái + tên bài phải tách bằng kẻ mảnh xanh; chân trang số trang căn giữa nằm giữa hai dấu gạch mảnh.',
    },
    printSafeRules:
      'Chuyển #0B5ED7 thành xám đậm #1F1F1F (tương phản > 12:1), nền hộp #F0F7FF sang #F5F5F5 có viền #444444 rõ ràng; khung Lưu ý dùng viền nét đứt + ký hiệu ⚠ nên không phụ thuộc màu khi in trắng đen.',
    configOverrides: {
      internationalTemplate: 'vn-textbook',
      paperSize: 'A4',
      fontPairing: 'vn-textbook-bevietnam',
      colorSchemeId: 'custom',
      textColor: '#1E293B',
      primaryColor: '#0B5ED7',
      secondaryColor: '#1D4ED8',
      accentColor: '#D9480F',
      boxBgColor: '#F0F7FF',
      borderColor: '#BFDBFE',
      chapterTitleColor: '#0B5ED7',
      h2Color: '#0B5ED7',
      h3Color: '#1E293B',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'justify',
      lineHeight: 1.5,
      fontSizePt: 11,
      listBulletStyle: 'dash',
      thailandGridPattern: 'none',
    },
  },
  {
    id: 'vn-university',
    code: 'VN 02',
    country: 'Việt Nam',
    group: 'vietnam',
    isFeaturedStandard: true,
    name: 'Giáo trình Đại học VN (Chuẩn NXB ĐHQG)',
    subtitle: 'Đỏ son học thuật #8C1D18 · Chàm #1B4965 · Merriweather & Source Serif 4',
    tagline:
      'Chuẩn giáo trình đại học và sách chuyên khảo Việt Nam: chữ có chân (Serif) trang trọng dễ đọc lâu, tiêu đề chương căn giữa kẹp đường kẻ đôi cổ điển, bảng 3 đường kẻ ngang chuẩn sách in và đánh số trang "— 12 —".',
    audience: 'Giáo trình Đại học · Luận văn · Sách chuyên khảo & Nghiên cứu',
    palette: {
      background: '#FFFFFF',
      primary: '#8C1D18',
      accent: '#1B4965',
      surface: '#FAF8F5',
      border: '#D6CEC2',
      text: '#1C1917',
    },
    typography: {
      heading: 'Merriweather (700 / 900)',
      body: 'Source Serif 4 (400 / 500)',
    },
    colors: {
      background: '#FFFFFF',
      primary: '#8C1D18',
      accent: '#1B4965',
      secondary: '#1B4965',
      surface: '#FAF8F5',
      warningSurface: '#FEF2F2',
      border: '#D6CEC2',
      text: '#1C1917',
    },
    fonts: {
      heading: 'Merriweather',
      headingWeight: '700 / 900',
      body: 'Source Serif 4',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Lưới 1 cột học thuật cổ điển khổ A4/B5, góc vuông nghiêm túc (0–2px), phân tách đầu chương bằng đường kẻ đôi (2.5px + 0.75px) màu #8C1D18.',
      grid:
        'Lưới 1 cột học thuật cổ điển khổ A4/B5, góc vuông nghiêm túc (0–2px), phân tách đầu chương bằng đường kẻ đôi (2.5px + 0.75px) màu #8C1D18.',
      chapterHeader:
        'Căn giữa cổ điển chuẩn NXB Đại học Quốc gia: nhãn "CHƯƠNG ..." đỏ son #8C1D18 giãn chữ in hoa, tiêu đề Serif đậm và gạch kẻ đôi cân xứng trên–dưới.',
      calloutBox:
        'Khung Định nghĩa / Lý thuyết nền ngà ấm #FAF8F5, viền mảnh 4 cạnh #D6CEC2 kết hợp viền đỉnh dày 2px đỏ son #8C1D18, tiêu đề chữ Serif in đậm; khung Lưu ý viền nét đứt kèm ký hiệu ⚠.',
      vocabTable:
        'Bảng học thuật chuẩn 3 đường kẻ ngang (đỉnh 1.5pt #8C1D18, dưới tiêu đề 0.8pt, đáy 1.5pt), không kẻ dọc rườm rà, chữ tiêu đề đỏ son đậm trên nền trắng sạch.',
      exampleBlock:
        'Khối Ví dụ nền trắng sạch viền trên–dưới mảnh #D6CEC2, nhãn "Ví dụ X." in nghiêng đậm màu xanh chàm #1B4965.',
      practiceBlock:
        'Câu hỏi ôn tập & trắc nghiệm đánh số rõ ràng màu đỏ son #8C1D18, khoảng trống thoáng, không cắt đôi câu hỏi và đáp án khi ngắt trang.',
      headerFooter:
        'Đầu trang chữ Serif nhỏ nghiêng có kẻ mảnh dưới; chân trang số trang đặt chính giữa trong dấu gạch ngang cổ điển "— 12 —".',
    },
    printSafeRules:
      'Đỏ son #8C1D18 chuyển xám rất đậm #262626 (tương phản > 14:1), bảng 3 đường kẻ ngang không tô nền đậm tiết kiệm mực in và siêu sắc nét trên máy in laser đen trắng.',
    configOverrides: {
      internationalTemplate: 'vn-university',
      paperSize: 'B5',
      fontPairing: 'vn-university-merriweather-source',
      colorSchemeId: 'custom',
      textColor: '#1C1917',
      primaryColor: '#8C1D18',
      secondaryColor: '#1B4965',
      accentColor: '#1B4965',
      boxBgColor: '#FAF8F5',
      borderColor: '#D6CEC2',
      chapterTitleColor: '#8C1D18',
      h2Color: '#8C1D18',
      h3Color: '#1B4965',
      paragraphStyle: 'indented',
      bodyTextAlign: 'justify',
      lineHeight: 1.52,
      fontSizePt: 11,
      listBulletStyle: 'dash',
      thailandGridPattern: 'none',
    },
  },
  {
    id: 'vn-exam',
    code: 'VN 03',
    country: 'Việt Nam',
    group: 'vietnam',
    isFeaturedStandard: true,
    name: 'Ôn thi THPT / ĐGNL Việt Nam (Luyện Đề & Chuyên Đề)',
    subtitle: 'Xanh lục bảo #0F5132 · Đỏ bẫy đề #B91C1C · Plus Jakarta & IBM Plex',
    tagline:
      'Phong cách sách luyện thi THPT Quốc gia & Đánh giá Năng lực tại Việt Nam: chia lớp rành mạch giữa Chuyên đề – Phương pháp giải nhanh – Bẫy hay sai – Bài tập tự luyện với ô đánh số câu vuông sắc nét.',
    audience: 'Sách ôn thi THPT / ĐGNL · Đề cương chuyên đề · Luyện thi ngoại ngữ',
    palette: {
      background: '#FFFFFF',
      primary: '#0F5132',
      accent: '#B91C1C',
      surface: '#F2FAF6',
      border: '#99D5B8',
      text: '#111827',
    },
    typography: {
      heading: 'Plus Jakarta Sans (700 / 800)',
      body: 'IBM Plex Sans (400 / 500)',
    },
    colors: {
      background: '#FFFFFF',
      primary: '#0F5132',
      accent: '#B91C1C',
      secondary: '#157347',
      surface: '#F2FAF6',
      warningSurface: '#FEF2F2',
      border: '#99D5B8',
      text: '#111827',
    },
    fonts: {
      heading: 'Plus Jakarta Sans',
      headingWeight: '700 / 800',
      body: 'IBM Plex Sans',
      bodyWeight: '400 / 500',
    },
    specs: {
      pageGrid:
        'Lưới 1 cột mật độ tối ưu cho trang A4 luyện thi (lề 18mm/20mm), bo góc gọn 4px, kẻ mảnh phân tách các chuyên đề và dạng bài.',
      grid:
        'Lưới 1 cột mật độ tối ưu cho trang A4 luyện thi (lề 18mm/20mm), bo góc gọn 4px, kẻ mảnh phân tách các chuyên đề và dạng bài.',
      chapterHeader:
        'Dải đầu chuyên đề nền xanh lục bảo đậm #0F5132 chữ trắng sắc nét kèm gạch chân mảnh màu đỏ thẫm #B91C1C tạo điểm neo thị giác ngay đầu trang.',
      calloutBox:
        'Khung Phương pháp / Công thức nền #F2FAF6 viền 1.2px #0F5132 có nhãn đầu hộp rõ ràng; khung Bẫy đề thi / Lỗi sai nền #FEF2F2 viền nét đứt 1.2px #B91C1C kèm ký hiệu ⚠.',
      vocabTable:
        'Đầu bảng nền xanh lục #0F5132 chữ trắng, viền ô 0.6pt #CBD5E1 gọn gàng để trình bày công thức, từ vựng và bảng đối chiếu mật độ cao.',
      exampleBlock:
        'Khối Ví dụ minh họa có thanh tiêu đề nền #F2FAF6 chữ đậm #0F5132, viền khung 1px #99D5B8, tách biệt rõ đề bài và hướng dẫn giải.',
      practiceBlock:
        'Số thứ tự câu đặt trong ô vuông sắc nét màu #0F5132 chữ trắng, 4 phương án A–D rõ ràng cho học sinh khoanh trực tiếp, khóa break-inside: avoid.',
      headerFooter:
        'Đầu trang hiển thị tên bộ ôn thi & chuyên đề trên đường kẻ mảnh #0F5132; chân trang số trang in đậm kèm kẻ mảnh phía trên.',
    },
    printSafeRules:
      'Xanh lục #0F5132 quy đổi xám đậm #1F1F1F (tương phản > 13:1), khung Bẫy đề phân biệt bằng viền nét đứt 1.2px + nhãn ⚠, đảm bảo photocopy nhiều lần vẫn sắc nét.',
    configOverrides: {
      internationalTemplate: 'vn-exam',
      paperSize: 'A4',
      fontPairing: 'vn-exam-jakarta-ibm',
      colorSchemeId: 'custom',
      textColor: '#111827',
      primaryColor: '#0F5132',
      secondaryColor: '#157347',
      accentColor: '#B91C1C',
      boxBgColor: '#F2FAF6',
      borderColor: '#99D5B8',
      chapterTitleColor: '#0F5132',
      h2Color: '#0F5132',
      h3Color: '#111827',
      paragraphStyle: 'spaced',
      bodyTextAlign: 'left',
      lineHeight: 1.48,
      fontSizePt: 10.5,
      listBulletStyle: 'dash',
      thailandGridPattern: 'none',
    },
  },
];

function normalizeTemplatePreset(raw: RawTemplateSpec): InternationalTemplateSpec {
  const palette: PresetPalette = raw.palette ?? {
    background: raw.colors.background,
    primary: raw.colors.primary,
    accent: raw.colors.accent,
    surface: raw.colors.surface,
    border: raw.colors.border,
    text: raw.colors.text,
  };
  const typography: PresetTypography = raw.typography ?? {
    heading: `${raw.fonts.heading} (${raw.fonts.headingWeight})`,
    body: `${raw.fonts.body} (${raw.fonts.bodyWeight})`,
  };
  const specs: PresetSpecs = {
    ...raw.specs,
    pageGrid: raw.specs.pageGrid ?? raw.specs.grid,
  };
  const printSafeRules =
    raw.printSafeRules ??
    `Tự động chuyển ${palette.primary} và ${palette.accent} sang thang xám đậm có độ tương phản ≥ 4.5:1; tăng độ rõ đường viền (${palette.border} → #333333) và phân biệt khối Cảnh báo bằng ký hiệu ⚠ kết hợp đường viền nét đứt để không phụ thuộc màu sắc khi in trắng đen.`;

  return {
    ...raw,
    palette,
    typography,
    specs,
    printSafeRules,
  };
}

export const LAYOUT_PRESETS: InternationalTemplateSpec[] =
  RAW_PAGE_LAYOUT_PRESETS.map(normalizeTemplatePreset);

export const PAGE_LAYOUT_PRESETS = LAYOUT_PRESETS;
export const INTERNATIONAL_TEMPLATES = LAYOUT_PRESETS;

export function getInternationalTemplateById(
  id?: InternationalTemplateId
): InternationalTemplateSpec | null {
  if (!id || id === 'default') return null;
  return LAYOUT_PRESETS.find((t) => t.id === id) || null;
}

export function isAnyThaiStyleTemplate(id?: InternationalTemplateId): boolean {
  return (
    id === 'thailand' ||
    id === 'th-shortnote' ||
    id === 'th-comic' ||
    id === 'th-kawaii' ||
    id === 'th-cheatsheet' ||
    id === 'th-comic-green' ||
    id === 'th-classroom'
  );
}

/**
 * Converts a hex color to its perceptual grayscale equivalent (Rec. 709 luma)
 * for B&W print inspection.
 */
export function hexToGrayscaleHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#333333';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const clamped = Math.max(0, Math.min(255, y));
  const h = clamped.toString(16).padStart(2, '0').toUpperCase();
  return `#${h}${h}${h}`;
}

/**
 * Computes WCAG 2.1 contrast ratio between two 6-digit hex colors.
 */
export function getHexContrastRatio(fgHex: string, bgHex: string): number {
  const lum = (hex: string) => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 0;
    const toLin = (c: number) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const r = toLin(parseInt(clean.slice(0, 2), 16) / 255);
    const g = toLin(parseInt(clean.slice(2, 4), 16) / 255);
    const b = toLin(parseInt(clean.slice(4, 6), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(fgHex);
  const l2 = lum(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 10) / 10;
}
