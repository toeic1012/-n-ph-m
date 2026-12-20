import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  BookOpen,
  Eraser,
  HelpCircle,
  ListOrdered,
  SeparatorHorizontal,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  normalizeBilingualCopyPasteText,
  TOEIC_BILINGUAL_A2B1_SAMPLE,
} from '../engine/bilingualToeicNormalizer';
import { generateInputGuideFile } from '../engine/exporters';
import {
  alignmentToTag,
  extractAlignDirective,
  renumberManuscriptHeadings,
  stripExcessBullets,
} from '../engine/manuscriptParser';
import { BookConfig, ParsedManuscript, TextAlignment } from '../types/typesetting';

interface ManuscriptEditorProps {
  manuscript: string;
  onChange: (value: string) => void;
  parsed: ParsedManuscript;
  config: BookConfig;
  onUpdateConfig?: (next: Partial<BookConfig>) => void;
  onJumpToPreview?: () => void;
  compact?: boolean;
  onToggleConfig?: () => void;
  isConfigOpen?: boolean;
}

const SNIPPETS: { label: string; text: string }[] = [
  {
    label: '+ Tóm tắt',
    text: '\n\n[Tóm tắt]\nNội dung tóm tắt chuyên đề với **từ khóa chính** và **số liệu trọng tâm**.\n',
  },
  {
    label: '+ Chương mới',
    text: '\n\nChương 3: Tiêu đề chương mới\n\n3.1 Mở đầu\nNội dung đoạn văn mở đầu chương mới.\n',
  },
  {
    label: '+ Mục 1.1',
    text: '\n\n1.1 Tiêu đề mục mới\nNội dung trình bày chi tiết dưới đề mục.\n',
  },
  {
    label: '+ Tiểu mục 1.1.1',
    text: '\n\n1.1.1 Tiêu đề tiểu mục mới\nNội dung phân tích chi tiết của tiểu mục.\n',
  },
  {
    label: '+ Khung 1 → 1.1.1',
    text: '\n\n1. Chủ đề chính thứ nhất\n\n1.1 Mục lớn thứ nhất\nNội dung tổng quan mục 1.1.\n\n1.1.1 Tiểu mục chi tiết\nNội dung chi tiết mục 1.1.1.\n\n1.2 Mục lớn thứ hai\nNội dung tổng quan mục 1.2.\n\n2. Chủ đề chính thứ hai\n\n2.1 Mục lớn của phần 2\nNội dung mục 2.1.\n\n2.1.1 Tiểu mục của phần 2\nNội dung mục 2.1.1.\n',
  },
  {
    label: '+ Khung lý thuyết',
    text: '\n\n[Khung lý thuyết: Tên khái niệm trọng tâm]\nNội dung tóm tắt định nghĩa hoặc nguyên lý cốt lõi cần bảo toàn nguyên khối trên cùng một trang.\n',
  },
  {
    label: '+ Ca dao / Châm ngôn',
    text: '\n\n[Châm ngôn: Tục ngữ Việt Nam]\nCó công mài sắt, có ngày nên kim.\nHọc, học nữa, học mãi.\nĐi một ngày đàng, học một sàng khôn.\n',
  },
  {
    label: '+ Công thức',
    text: '\n\n[Công thức: Tên công thức | (1.2)]\nY = β₀ + β₁X₁ + ε\n',
  },
  {
    label: '+ Ví dụ',
    text: '\n\n[Ví dụ: Tiêu đề ví dụ minh họa]\nMô tả tình huống và lời giải ngắn gọn giữ nguyên khối không tách trang.\n',
  },
  {
    label: '+ Hình minh họa',
    text: '\n\n[Hình: Tên chú thích hình ảnh | Mô tả chi tiết nội dung sơ đồ hoặc ảnh minh họa đi kèm chú thích]\n',
  },
  {
    label: '+ Bảng dữ liệu',
    text: '\n\n[Bảng: Tiêu đề bảng số liệu]\n| Chỉ tiêu | Giá trị kỳ trước | Giá trị kỳ này | Biến động |\n| Chỉ tiêu A | 120,5 | 145,2 | +20,5% |\n| Chỉ tiêu B | 85,0 | 92,4 | +8,7% |\n',
  },
  {
    label: '+ Song ngữ',
    text: '\n\n[Song ngữ: Hội thoại đối chiếu EN – VI]\nGood morning! How can I help you today? | Chào buổi sáng! Tôi có thể giúp gì cho bạn hôm nay?\nI would like to confirm my reservation. | Tôi muốn xác nhận đặt chỗ của mình.\n',
  },
  {
    label: '+ Song ngữ A2–B1 (Word)',
    text: `\n\n${TOEIC_BILINGUAL_A2B1_SAMPLE}\n`,
  },
  {
    label: '+ Trắc nghiệm',
    text: '\n\nCâu 1: Nội dung câu hỏi trắc nghiệm cần giữ liền khối với bốn phương án?\nA. Phương án thứ nhất.\nB. Phương án thứ hai.\nC. Phương án thứ ba.\nD. Phương án thứ tư.\n',
  },
  {
    label: '+ Part 6 ETS (Mẫu)',
    text: `\n\n[Part 6: TEST 01]\n\n[Đoạn Part 6: 139-142 | e-mail]\nTo: Kay Berman <kberman@xmail.com>\nFrom: Ali Chaleby <achaleby@ralenciadesign.com>\nDate: August 21\nSubject: Plans for living room\nAttachment: Samples\n\nDear Ms. Berman,\n\nMy design team is in the process of [blank:139] the plans for your living room. Based on our last conversation, I have chosen different paints for the walls and borders. Please review the attached file and decide whether you like those new [blank:140]. [blank:141] If not, it is not too late to make a change. Please let [blank:142] know as soon as possible.\n\nKind regards,\nAli Chaleby\n\n[Câu hỏi Part 6]\n139. (A) finalizing\n(B) finalize\n(C) finalized\n(D) finalizes\n\n140. (A) organizations\n(B) schedules\n(C) colors\n(D) times\n\n141. (A) I have already begun drawing up plans for your kitchen.\n(B) We are not planning to begin work for another two weeks.\n(C) Your living room is particularly spacious and airy.\n(D) We have not yet received your current payment.\n\n142. (A) them\n(B) ours\n(C) his\n(D) me\n`,
  },
  {
    label: '+ Đoạn Part 6',
    text: '\n\n[Đoạn Part 6: 131-134 | notice]\n[Tiêu đề: Notice to All Staff]\nNội dung đoạn văn có chỗ trống [blank:131] và câu tiếp theo [blank:132]. [blank:133] Cảm ơn [blank:134].\n',
  },
  {
    label: '+ Câu hỏi Part 6',
    text: '\n\n[Câu hỏi Part 6]\n131. (A) option A\n(B) option B\n(C) option C\n(D) option D\n\n132. (A) option A\n(B) option B\n(C) option C\n(D) option D\n\n133. (A) Full sentence option A.\n(B) Full sentence option B.\n(C) Full sentence option C.\n(D) Full sentence option D.\n\n134. (A) option A\n(B) option B\n(C) option C\n(D) option D\n',
  },
  {
    label: '+ [blank:139]',
    text: '[blank:139]',
  },
  {
    label: '+ Từ vựng cuối trang',
    text: '\n\n[Từ vựng cuối trang: TỪ VỰNG]\n4 | occupy (v): chiếm chỗ, ngồi vào (unoccupied: còn trống)\n10 | stack = pile (v): xếp chồng lên nhau | surround = encircle = enclose (v): bao quanh, vây quanh\n',
  },
  {
    label: '+ Đổi màu chữ',
    text: ' [color:#1E3A5F]cụm từ đổi màu[/color] ',
  },
  {
    label: '+ Xuống dòng ô (<br>)',
    text: '<br>',
  },
  {
    label: '+ Ngắt trang',
    text: '\n\n[Ngắt trang]\n\n',
  },
];

const PART7_SNIPPETS: { label: string; text: string }[] = [
  {
    label: '+ Mở đầu Part 7',
    text: '\n\n[Part 7: TEST 01]\n',
  },
  {
    label: '+ Đoạn đơn (Single)',
    text: `\n\n[Đoạn Part 7: 147-148 | notice]\n[Tiêu đề: Building Maintenance Notice]\nPlease be advised that the north elevator will undergo scheduled inspection on Friday, June 12, from 8:00 A.M. to 11:30 A.M. During this time, staff and visitors should use the south elevator bank.\n\n[Câu hỏi Part 7]\n147. What is the purpose of the notice?\n(A) To announce a relocation of offices\n(B) To inform readers of temporary elevator maintenance\n(C) To invite employees to a safety workshop\n(D) To introduce a new security badge policy\n\n148. What are visitors advised to do on Friday morning?\n(A) Enter through the rear parking lot\n(B) Reschedule their appointments\n(C) Use an alternative set of elevators\n(D) Sign in at the ground-floor desk\n`,
  },
  {
    label: '+ Đoạn đôi (Double)',
    text: `\n\n[Cụm Part 7: 176-180 | Web page and e-mail]\n\n[Đoạn Part 7: Web page]\n[Web: https://www.brightlinecatering.com/packages]\n[Menu: Home | Corporate Menus* | Pricing | Contact]\n[Tiêu đề: Brightline Corporate Catering]\nWe deliver fresh breakfast and lunch platters for conferences and workshops across the metro area.\n\n| Package | Minimum Guests | Price per Person |\n|---|---|---|\n| Executive Breakfast | 15 | $14.00 |\n| Working Lunch Box | 20 | $18.50 |\n\n[Đoạn Part 7: e-mail]\n[Nhãn: *E-mail*]\nTo: Orders <orders@brightlinecatering.com>\nFrom: Marcus Reed <mreed@apexconsulting.com>\nDate: April 10\nSubject: Catering request for April 24\n\nHello,\n\nI would like to reserve the Working Lunch Box package for 25 team members attending our quarterly planning session on April 24. Please confirm whether gluten-free options can be included at no extra cost.\n\nBest regards,\n[Chữ ký: Marcus Reed]\nMarcus Reed\n\n[Câu hỏi Part 7]\n176. What is mentioned about Brightline Corporate Catering?\n(A) It requires a minimum guest count per package.\n(B) It only operates on weekends.\n(C) It ships nationwide by courier.\n(D) It provides complimentary conference rooms.\n\n177. How much will Mr. Reed's order cost before tax?\n(A) $280.00\n(B) $350.00\n(C) $370.00\n(D) $462.50\n`,
  },
  {
    label: '+ Đoạn ba (Triple)',
    text: `\n\n[Cụm Part 7: 186-190 | advertisement, order form, and online review]\n\n[Đoạn Part 7: advertisement]\n[Tiêu đề: Riverbend Office Supply — Spring Clearance]\nSave 20% on all ergonomic desk chairs and standing desk converters through May 15.\n\n[Đoạn Part 7: order form]\n[Đầu 2 cột]\n**Riverbend Office Supply**\n410 Cedar Ave, Portland, OR\n||\n**Order #RB-9042**\nDate: May 12\n[/Đầu 2 cột]\n\n[x] Standard Delivery (Free over $300)   [ ] Express Shipping\n\n| Item | Qty | Amount |\n|---|---|---|\n| ErgoPro Desk Chair | 2 | $480.00 |\n| Subtotal | | $480.00 |\n| Discount (20%) | | -$96.00 |\n| **TOTAL** | | **$384.00** |\n\n[Đoạn Part 7: online review]\n[Sao: 4/5]\n[Tiêu đề: Comfortable chair, minor delay]\nThe ErgoPro chairs arrived two days later than estimated, but assembly took less than ten minutes and the lumbar support is outstanding.\n*— Posted by Elena Vance on May 21*\n\n[Câu hỏi Part 7]\n186. Why did the customer qualify for a discount?\n(A) She purchased a yearly membership.\n(B) She placed her order before May 15.\n(C) She chose express shipping.\n(D) She submitted a product review.\n`,
  },
  {
    label: '+ Tin nhắn (SMS)',
    text: `\n\n[Đoạn Part 7: 149-150 | text-message chain]\n[Tiêu đề: Tuesday, March 18]\nKenji Sato (9:12 A.M.) | Hi Priya, have the brochures for the trade show arrived at reception yet?\nPriya Nair (9:15 A.M.) | Just checked—two boxes came in ten minutes ago. I had them moved to Conference Room B.\nKenji Sato (9:17 A.M.) | Great! Could you verify that the updated price sheet is inside the folder pocket?\nPriya Nair (9:20 A.M.) | Will do right now.\n`,
  },
  {
    label: '+ Chat trực tuyến',
    text: `\n\n[Đoạn Part 7: 151-154 | online chat discussion]\n[Tiêu đề: Product Launch Team Chat]\nHannah Lee (2:04 P.M.)\nEveryone, the photographer just sent the final product photos for the website banner.\n\nCarlos Mendez (2:06 P.M.)\nAwesome! I will upload them to the staging server as soon as I finish updating the FAQ section.\n\nDevon Brooks (2:08 P.M.)\nLet me know once they are live so I can review the mobile layout before 4:00 P.M.\n`,
  },
  {
    label: '+ Bài báo 2 cột',
    text: `\n\n[Đoạn Part 7: 155-157 | article | 2cot]\n[Tiêu đề: Greenfield Transit Expands Electric Bus Fleet]\n[Phụ đề: Twenty zero-emission vehicles to enter service this autumn]\n[Tác giả: By Clara Jenkins]\n\nGREENFIELD — City transit officials announced yesterday that twenty new electric buses will join the downtown shuttle network beginning October 1. [ins:1] The initiative is part of a five-year modernization plan funded jointly by municipal bonds and regional clean-energy grants.\n\nAccording to Operations Director Martin Cho, the quieter vehicles will reduce fuel expenses by nearly thirty percent annually. [ins:2] Charging stations have already been installed at the central depot on Oak Street. [ins:3] Commuters will notice no changes to current fare prices or peak-hour departure intervals. [ins:4]\n`,
  },
  {
    label: '+ Trang Web',
    text: `\n\n[Đoạn Part 7: 158-160 | Web page]\n[Web: https://www.northstarworkshops.org/schedule]\n[Menu: Home | Courses* | Instructors | FAQ | Contact]\n[Tiêu đề: Autumn Professional Workshops]\nAdvance your career with hands-on evening seminars led by industry practitioners.\n\n| Workshop | Date | Fee |\n|---|---|---|\n| ==Leadership & Management== |\n| Project Risk Planning | Oct 14 | $125 |\n| Executive Presentations | Oct 21 | $110 |\n\n*Early registration discount of 15% applies to bookings made before October 1.\n`,
  },
  {
    label: '+ Câu hỏi Part 7',
    text: `\n\n[Câu hỏi Part 7]\n155. What is the main topic of the article?\n(A) A rise in downtown bus fares\n(B) The addition of electric buses to a city fleet\n(C) The construction of a new train terminal\n(D) A merger between two transit agencies\n\n156. In which of the positions marked [1], [2], [3], and [4] does the following sentence best belong?\n"Each charging bay can restore a bus battery to full capacity overnight."\n(A) [1]\n(B) [2]\n(C) [3]\n(D) [4]\n`,
  },
  {
    label: '+ Kết thúc đề',
    text: '\n\n[Kết thúc Part 7]\n',
  },
];

export const ManuscriptEditor: React.FC<ManuscriptEditorProps> = ({
  manuscript,
  onChange,
  parsed,
  config,
  onUpdateConfig,
  onJumpToPreview,
  compact = false,
  onToggleConfig,
  isConfigOpen = false,
}) => {
  const isAutoPageBreak = (config.pageBreakMode ?? 'manual') === 'auto';
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showSyntaxPanel, setShowSyntaxPanel] = useState(false);
  const [showPart7Bar, setShowPart7Bar] = useState(false);
  const [justNormalized, setJustNormalized] = useState(false);

  const handleNormalizeBilingual = () => {
    const cleaned = normalizeBilingualCopyPasteText(manuscript);
    onChange(cleaned);
    setJustNormalized(true);
    setTimeout(() => setJustNormalized(false), 1600);
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(manuscript + snippet);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = manuscript.slice(0, start) + snippet + manuscript.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const applyLineAlignment = (align: TextAlignment) => {
    const el = textareaRef.current;
    const tag = alignmentToTag(align);
    if (!el) {
      onChange(manuscript + `\n\n${tag} Câu cần canh lề\n`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const lineStart = manuscript.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nextNl = manuscript.indexOf('\n', end);
    const lineEnd = nextNl === -1 ? manuscript.length : nextNl;
    const slice = manuscript.slice(lineStart, lineEnd);

    const updated = slice
      .split('\n')
      .map((rawLine) => {
        const t = rawLine.trim();
        if (!t) return rawLine;
        const dir = extractAlignDirective(t);
        const body = dir.content;
        if (!body) return `${tag} `;
        return `${tag} ${body}`;
      })
      .join('\n');

    const finalSlice = updated.trim() ? updated : `${tag} Nội dung cần canh lề`;
    const next = manuscript.slice(0, lineStart) + finalSlice + manuscript.slice(lineEnd);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + finalSlice.length);
    });
  };

  const handleDownloadGuide = () => {
    const content = generateInputGuideFile(config);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Huong-dan-nhap-lieu-ban-thao.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const syntaxContent = (
    <>
      <h3 className="text-xs font-semibold text-zinc-900">
        Cấu trúc nhận diện tự động
      </h3>
      <dl className="mt-2.5 divide-y divide-zinc-100 text-xs">
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Hộp Tóm tắt</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.summaries}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Chương / Unit</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.chapters}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Tiêu đề mục (H2/H3)</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.headings}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Đoạn văn bản</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.paragraphs}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Khung lý thuyết / Ghi chú</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.callouts}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Công thức toán / kinh tế</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.formulas}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Ví dụ (đánh số [Ch].[#])</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.examples}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Hình ảnh + Chú thích</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.figures}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Bảng số liệu</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.tables}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Khối song ngữ</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.parallels}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Câu trắc nghiệm A/B/C/D</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.mcqs}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Đoạn TOEIC Part 6 (ETS)</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.part6Sets}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Đoạn TOEIC Part 7 (ETS)</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.part7Sets}
          </dd>
        </div>
        <div className="py-1.5 flex justify-between">
          <dt className="text-zinc-600">Từ vựng cuối trang (WORDS)</dt>
          <dd className="font-mono tabular-nums font-semibold text-zinc-900">
            {parsed.counts.footnoteWords}
          </dd>
        </div>
      </dl>

      <div className="mt-5 pt-4 border-t border-zinc-200">
        <h4 className="text-xs font-semibold text-zinc-900 mb-2">
          Quy ước nhận diện bản thảo
        </h4>
        <ul className="space-y-2 text-[11px] text-zinc-600 leading-relaxed">
          <li>
            <strong className="text-zinc-800">Tóm tắt &amp; Chương:</strong> Dùng{' '}
            <code className="text-zinc-900">[Tóm tắt]</code> và{' '}
            <code className="text-zinc-900">Chương 1: ...</code>
          </li>
          <li>
            <strong className="text-zinc-800">Đậm &amp; Đổi màu:</strong> Dùng{' '}
            <code className="text-zinc-900">**chữ đậm**</code> hoặc{' '}
            <code className="text-zinc-900">[color:#1E3A5F]...[/color]</code>
          </li>
          <li>
            <strong className="text-zinc-800">Khối bảo toàn:</strong> Dùng{' '}
            <code className="text-zinc-900">[Khung lý thuyết: ...]</code>,{' '}
            <code className="text-zinc-900">[Ví dụ: ...]</code>,{' '}
            <code className="text-zinc-900">[Công thức: ...]</code>,{' '}
            <code className="text-zinc-900">[Hình: ...]</code>
          </li>
          <li>
            <strong className="text-zinc-800">Bảng, Song ngữ &amp; Trắc nghiệm:</strong> Bảng dùng dấu{' '}
            <code className="text-zinc-900">| cột |</code> (xuống dòng trong 1 ô dùng{' '}
            <code className="text-zinc-900">&lt;br&gt;</code> hoặc{' '}
            <code className="text-zinc-900">[br]</code>); đối chiếu Anh–Việt dùng{' '}
            <code className="text-zinc-900">[Song ngữ]</code>; trắc nghiệm dùng{' '}
            <code className="text-zinc-900">Câu 1:</code> kèm <code className="text-zinc-900">A. B. C. D.</code>
          </li>
          <li>
            <strong className="text-zinc-800">TOEIC Part 6 (ETS 2026):</strong>{' '}
            <code className="text-zinc-900">[Part 6: TEST 01]</code>,{' '}
            <code className="text-zinc-900">[Đoạn Part 6: 139-142 | e-mail]</code>,{' '}
            <code className="text-zinc-900">[Tiêu đề: ...]</code>,{' '}
            <code className="text-zinc-900">[Web: ...]</code>,{' '}
            <code className="text-zinc-900">[blank:139]</code> và{' '}
            <code className="text-zinc-900">[Câu hỏi Part 6]</code>
          </li>
          <li>
            <strong className="text-zinc-800">TOEIC Part 7 (ETS 2026):</strong>{' '}
            <code className="text-zinc-900">[Part 7: TEST 01]</code>,{' '}
            <code className="text-zinc-900">[Cụm Part 7: 176-180 | ...]</code>,{' '}
            <code className="text-zinc-900">[Đoạn Part 7: ... | 2cot]</code>,{' '}
            <code className="text-zinc-900">[ins:1]</code>,{' '}
            <code className="text-zinc-900">[x]/[ ]</code>,{' '}
            <code className="text-zinc-900">[Menu:]</code>,{' '}
            <code className="text-zinc-900">[Sao: 5]</code>,{' '}
            <code className="text-zinc-900">[Chữ ký:]</code>,{' '}
            <code className="text-zinc-900">[Câu hỏi Part 7]</code>,{' '}
            <code className="text-zinc-900">[Kết thúc Part 7]</code>
          </li>
          <li>
            <strong className="text-zinc-800">Từ vựng cuối trang (ETS):</strong>{' '}
            <code className="text-zinc-900">[Từ vựng cuối trang: TỪ VỰNG]</code> (hoặc thêm{' '}
            <code className="text-zinc-900">| 2cot</code> /{' '}
            <code className="text-zinc-900">| 3cot</code>); tách từ–nghĩa bằng dấu{' '}
            <code className="text-zinc-900">:</code> đầu tiên, giữ nguyên dấu đồng nghĩa{' '}
            <code className="text-zinc-900">=</code>
          </li>
          <li>
            <strong className="text-zinc-800">Canh lề &amp; Ngắt trang:</strong>{' '}
            <code className="text-zinc-900">[Canh giữa]</code>,{' '}
            <code className="text-zinc-900">[Canh phải]</code>,{' '}
            <code className="text-zinc-900">[Canh trái]</code>,{' '}
            <code className="text-zinc-900">[Canh đều]</code>,{' '}
            <code className="text-zinc-900">[Ngắt trang]</code>
          </li>
        </ul>
      </div>
    </>
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-w-0 bg-white h-full overflow-hidden no-print relative">
      {/* Main Manuscript Textarea Pane */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Pane Header Bar */}
        <div className="bg-white border-b border-zinc-200 px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {onToggleConfig && (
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
            <div className="flex items-center gap-2 text-xs text-zinc-500 min-w-0">
              <span className="font-semibold text-zinc-900 whitespace-nowrap">
                Nhập bản thảo
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap hidden sm:inline">
                {parsed.counts.words.toLocaleString('vi-VN')} từ
              </span>
              <span aria-hidden="true" className="hidden xl:inline">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap hidden xl:inline">
                {parsed.blocks.length} khối
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChange(
                  renumberManuscriptHeadings(
                    manuscript,
                    config.chapterStyle === 'numbered-outline'
                  )
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Tự động đánh số lại toàn bộ đề mục 1, 1.1, 1.1.1, ..., 1.2, ..., 2, 2.1, 2.1.1"
            >
              <ListOrdered className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Đánh số 1·1.1</span>
            </button>
            <button
              type="button"
              onClick={handleNormalizeBilingual}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                justNormalized
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'text-[#0F766E] bg-teal-50 hover:bg-teal-100'
              }`}
              title="Chuẩn hóa lỗi copy-paste song ngữ (tách Tiếng AnhTiếng Việt, xóa ký tự thừa \, tách lượt chat gộp /) — giữ nguyên 100% nội dung"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">
                {justNormalized ? 'Đã chuẩn hóa' : 'Chuẩn hóa Song ngữ'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChange(stripExcessBullets(manuscript))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Xóa các dấu • / - / * thừa ở đầu hàng trong bản thảo"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Bỏ dấu thừa</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadGuide}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Tải tệp hướng dẫn nhập liệu (.md)"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">Hướng dẫn</span>
            </button>
            {compact && (
              <button
                type="button"
                onClick={() => setShowSyntaxPanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showSyntaxPanel
                    ? 'bg-blue-50 text-blue-900 border-blue-300'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
                title="Xem thống kê cấu trúc và cú pháp nhập liệu"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Cú pháp</span>
              </button>
            )}
            {!compact && onUpdateConfig && (
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ pageBreakMode: isAutoPageBreak ? 'manual' : 'auto' })
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isAutoPageBreak
                    ? 'bg-blue-50 text-blue-900 border-blue-300'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <SeparatorHorizontal className="w-3.5 h-3.5" />
                Tự ngắt trang: {isAutoPageBreak ? 'Bật' : 'Tắt'}
              </button>
            )}
            {!compact && onJumpToPreview && (
              <button
                type="button"
                onClick={onJumpToPreview}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#2B5B84] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Xem dàn trang
              </button>
            )}
          </div>
        </div>

        {/* Insert Snippets & Alignment Strip */}
        <div className="bg-zinc-50/80 border-b border-zinc-200 px-4 py-2 flex items-center gap-1.5 flex-wrap shrink-0">
          {SNIPPETS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => insertSnippet(item.text)}
              className="px-2 py-1 text-[11px] font-medium text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-100 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowPart7Bar((v) => !v)}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showPart7Bar
                ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                : 'bg-blue-50/80 text-[#1E3A5F] border-blue-200 hover:bg-blue-100'
            }`}
            title="Mở thanh chèn nhanh 10 mẫu TOEIC Part 7 chuẩn ETS 2026"
          >
            {showPart7Bar ? '▾ Part 7 ETS' : '▸ Part 7 ETS'}
          </button>
          <div className="inline-flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-zinc-200">
            {(
              [
                { id: 'left', label: 'Canh trái dòng đang chọn ([Canh trái])', Icon: AlignLeft },
                { id: 'center', label: 'Canh giữa dòng đang chọn ([Canh giữa])', Icon: AlignCenter },
                { id: 'right', label: 'Canh phải dòng đang chọn ([Canh phải])', Icon: AlignRight },
                { id: 'justify', label: 'Canh đều 2 bên ([Canh đều])', Icon: AlignJustify },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => applyLineAlignment(id)}
                title={label}
                className="p-1.5 text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-100 rounded transition-colors cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>

        {/* Dedicated Part 7 ETS 2026 Quick-Insert Strip */}
        {showPart7Bar && (
          <div className="bg-blue-50/50 border-b border-blue-200/80 px-4 py-1.5 flex items-center gap-1.5 flex-wrap shrink-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#1E3A5F] mr-1">
              Part 7 ETS 2026:
            </span>
            {PART7_SNIPPETS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => insertSnippet(item.text)}
                className="px-2 py-0.5 text-[11px] font-medium text-[#1E3A5F] bg-white border border-blue-200 hover:border-blue-400 hover:bg-blue-50 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Collapsible Syntax & Structure Overlay inside Split Pane */}
        {compact && showSyntaxPanel && (
          <div className="border-b border-zinc-200 bg-zinc-50 px-5 py-4 max-h-[46%] overflow-y-auto shrink-0">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-zinc-900">
                Thống kê &amp; Cú pháp nhanh
              </span>
              <button
                type="button"
                onClick={() => setShowSyntaxPanel(false)}
                className="p-1 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                aria-label="Đóng cú pháp"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <dl className="divide-y divide-zinc-200/70 text-xs">
                  <div className="py-1 flex justify-between">
                    <dt className="text-zinc-600">Hộp Tóm tắt / Chương</dt>
                    <dd className="font-mono tabular-nums font-semibold text-zinc-900">
                      {parsed.counts.summaries} / {parsed.counts.chapters}
                    </dd>
                  </div>
                  <div className="py-1 flex justify-between">
                    <dt className="text-zinc-600">Tiêu đề (H2/H3) / Đoạn văn</dt>
                    <dd className="font-mono tabular-nums font-semibold text-zinc-900">
                      {parsed.counts.headings} / {parsed.counts.paragraphs}
                    </dd>
                  </div>
                  <div className="py-1 flex justify-between">
                    <dt className="text-zinc-600">Khung lý thuyết / Ví dụ</dt>
                    <dd className="font-mono tabular-nums font-semibold text-zinc-900">
                      {parsed.counts.callouts} / {parsed.counts.examples}
                    </dd>
                  </div>
                  <div className="py-1 flex justify-between">
                    <dt className="text-zinc-600">Công thức / Hình / Bảng</dt>
                    <dd className="font-mono tabular-nums font-semibold text-zinc-900">
                      {parsed.counts.formulas} / {parsed.counts.figures} / {parsed.counts.tables}
                    </dd>
                  </div>
                  <div className="py-1 flex justify-between">
                    <dt className="text-zinc-600">Song ngữ / TN / P6 / P7 / WORDS</dt>
                    <dd className="font-mono tabular-nums font-semibold text-zinc-900">
                      {parsed.counts.parallels} / {parsed.counts.mcqs} / {parsed.counts.part6Sets} / {parsed.counts.part7Sets} / {parsed.counts.footnoteWords}
                    </dd>
                  </div>
                </dl>
              </div>
              <ul className="space-y-1.5 text-[11px] text-zinc-600 leading-relaxed">
                <li>
                  <strong className="text-zinc-800">Chương &amp; Tóm tắt:</strong>{' '}
                  <code className="text-zinc-900">[Tóm tắt]</code>,{' '}
                  <code className="text-zinc-900">Chương 1: ...</code>
                </li>
                <li>
                  <strong className="text-zinc-800">Nhấn mạnh:</strong>{' '}
                  <code className="text-zinc-900">**đậm**</code>,{' '}
                  <code className="text-zinc-900">[color:#1E3A5F]...[/color]</code>
                </li>
                <li>
                  <strong className="text-zinc-800">Khối chuyên môn:</strong>{' '}
                  <code className="text-zinc-900">[Khung lý thuyết: ...]</code>,{' '}
                  <code className="text-zinc-900">[Ví dụ: ...]</code>,{' '}
                  <code className="text-zinc-900">[Công thức: ...]</code>,{' '}
                  <code className="text-zinc-900">[Hình: ...]</code>
                </li>
                <li>
                  <strong className="text-zinc-800">Bảng &amp; Trắc nghiệm:</strong>{' '}
                  <code className="text-zinc-900">| cột |</code> (xuống dòng ô:{' '}
                  <code className="text-zinc-900">&lt;br&gt;</code>),{' '}
                  <code className="text-zinc-900">[Song ngữ]</code>,{' '}
                  <code className="text-zinc-900">Câu 1:</code> + <code className="text-zinc-900">A. B. C. D.</code>
                </li>
                <li>
                  <strong className="text-zinc-800">TOEIC Part 6 (ETS):</strong>{' '}
                  <code className="text-zinc-900">[Part 6]</code>,{' '}
                  <code className="text-zinc-900">[Đoạn Part 6: 139-142 | e-mail]</code>,{' '}
                  <code className="text-zinc-900">[blank:139]</code>,{' '}
                  <code className="text-zinc-900">[Câu hỏi Part 6]</code>
                </li>
                <li>
                  <strong className="text-zinc-800">TOEIC Part 7 (ETS):</strong>{' '}
                  <code className="text-zinc-900">[Part 7]</code>,{' '}
                  <code className="text-zinc-900">[Cụm Part 7: ...]</code>,{' '}
                  <code className="text-zinc-900">[Đoạn Part 7: ... | 2cot]</code>,{' '}
                  <code className="text-zinc-900">[ins:1]</code>,{' '}
                  <code className="text-zinc-900">[Câu hỏi Part 7]</code>,{' '}
                  <code className="text-zinc-900">[Kết thúc Part 7]</code>
                </li>
                <li>
                  <strong className="text-zinc-800">Từ vựng cuối trang:</strong>{' '}
                  <code className="text-zinc-900">[Từ vựng cuối trang: TỪ VỰNG | 2cot]</code>, tách bằng{' '}
                  <code className="text-zinc-900">:</code> đầu tiên (giữ{' '}
                  <code className="text-zinc-900">=</code> đồng nghĩa)
                </li>
                <li>
                  <strong className="text-zinc-800">Canh lề &amp; Trang:</strong>{' '}
                  <code className="text-zinc-900">[Canh giữa]</code>,{' '}
                  <code className="text-zinc-900">[Canh phải]</code>,{' '}
                  <code className="text-zinc-900">[Ngắt trang]</code>
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Editor Area */}
        <div className={`flex-1 overflow-hidden flex flex-col ${compact ? 'bg-white' : 'p-5 bg-zinc-50'}`}>
          <div
            className={`flex-1 bg-white overflow-hidden flex flex-col ${
              compact ? '' : 'border border-zinc-200 rounded-lg'
            }`}
          >
            {!compact && (
              <div className="px-4 py-2 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between text-xs text-zinc-500">
                <span>
                  Bản thảo gốc (giữ nguyên 100% câu chữ, thuật ngữ, ví dụ — không tự ý rút gọn)
                </span>
                <span className="font-mono tabular-nums">
                  {parsed.counts.words.toLocaleString('vi-VN')} từ · {parsed.blocks.length} khối
                </span>
              </div>
            )}
            <textarea
              ref={textareaRef}
              value={manuscript}
              onChange={(e) => onChange(e.target.value)}
              spellCheck={false}
              placeholder="Dán nội dung chương hoặc gõ bản thảo tại đây — trang sách bên phải sẽ tự động cập nhật trực tiếp..."
              className="flex-1 w-full px-5 py-4 text-[13.5px] leading-relaxed text-zinc-900 font-mono resize-none focus:outline-none bg-white"
            />
          </div>
        </div>
      </div>

      {/* Right Structural Outline & Syntax Reference (Full Editor Mode Only) */}
      {!compact && (
        <aside className="w-full lg:w-[290px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-zinc-200 p-5 overflow-y-auto">
          {syntaxContent}
        </aside>
      )}
    </div>
  );
};
