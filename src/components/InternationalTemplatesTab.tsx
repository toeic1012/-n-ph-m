import React, { useMemo, useState } from 'react';
import {
  Check,
  Columns2,
  Eye,
  FileSpreadsheet,
  LayoutTemplate,
  Palette,
  Printer,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import {
  LAYOUT_PRESETS,
  InternationalTemplateSpec,
  getHexContrastRatio,
  hexToGrayscaleHex,
} from '../data/internationalTemplates';
import { paginateManuscript } from '../engine/paginator';
import {
  BookConfig,
  InternationalTemplateId,
  ParsedManuscript,
} from '../types/typesetting';
import { BookPageRenderer } from './BookPageRenderer';

interface InternationalTemplatesTabProps {
  parsed: ParsedManuscript;
  config: BookConfig;
  onApplyConfig: (partial: Partial<BookConfig>) => void;
  onJumpToPreview: () => void;
}

const renderTemplateThumbnail = (tpl: InternationalTemplateSpec) => {
  switch (tpl.id) {
    case 'us-academic':
      return (
        <div className="w-full h-24 rounded-md border border-[#94A3B8] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div>
            <div className="px-1.5 py-0.5 bg-[#1E3A8A] text-white text-[5.5px] font-extrabold tracking-wider uppercase rounded-[2px]">
              CHƯƠNG / UNIT
            </div>
            <div className="flex items-baseline gap-1.5 mt-1 border-b border-[#1E3A8A] pb-0.5">
              <span className="text-[9px] font-extrabold text-[#DC2626] leading-none">01</span>
              <div className="h-1.5 w-20 bg-[#0F172A] rounded-[1px]" />
            </div>
          </div>
          <div className="grid grid-cols-[20%_1fr] gap-1.5 items-start">
            <div className="border-r border-[#94A3B8] pr-1 space-y-0.5">
              <div className="h-[1.5px] w-full bg-[#DC2626]" />
              <div className="h-1 w-full bg-slate-300" />
            </div>
            <div className="rounded-[2px] bg-[#F1F5F9] border-l-[3px] border-[#1E3A8A] px-1.5 py-1 space-y-0.5">
              <div className="h-1 w-12 bg-[#1E3A8A]" />
              <div className="h-1 w-full bg-slate-400" />
            </div>
          </div>
          <div className="text-center text-[6px] font-extrabold text-[#1E3A8A]">— 01 —</div>
        </div>
      );

    case 'swiss-grid':
      return (
        <div className="w-full h-24 rounded-none border border-[#18181B] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="grid grid-cols-[25%_1fr] gap-1.5 items-start border-b border-[#18181B] pb-1">
            <span className="text-[11px] font-extrabold text-[#E11D48] leading-none">01</span>
            <div className="space-y-0.5 pt-0.5">
              <div className="h-1.5 w-20 bg-[#18181B]" />
              <div className="h-1 w-14 bg-zinc-400" />
            </div>
          </div>
          <div className="grid grid-cols-[25%_1fr] gap-1.5 items-start">
            <div className="text-[5.5px] font-extrabold uppercase text-[#E11D48] tracking-wider">
              GHI CHÚ
            </div>
            <div className="bg-[#FAFAFA] border-t border-[#18181B] pt-1 space-y-0.5">
              <div className="h-1 w-full bg-[#18181B]/70" />
              <div className="h-1 w-4/5 bg-zinc-400" />
            </div>
          </div>
          <div className="flex justify-end border-t border-[#18181B] pt-0.5 text-[6px] font-extrabold text-[#18181B]">
            <span className="text-[#E11D48] mr-0.5">/</span>01
          </div>
        </div>
      );

    case 'uk-editorial':
      return (
        <div className="w-full h-24 rounded-[2px] border border-[#334155] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="text-center border-b-2 border-double border-[#B45309] pb-1">
            <div className="text-[5.5px] font-semibold italic tracking-wider text-[#B45309]">
              Chương I
            </div>
            <div className="h-1.5 w-20 bg-[#163A32] mx-auto mt-0.5" />
          </div>
          <div className="bg-[#F8FAFC] border border-[#334155] border-t-2 border-t-[#163A32] px-1.5 py-1 space-y-0.5">
            <div className="h-1 w-12 bg-[#163A32]" />
            <div className="h-1 w-full bg-slate-400" />
          </div>
          <div className="text-center text-[6px] font-serif font-bold text-[#163A32]">
            <span className="text-[#B45309]">—</span> 1 <span className="text-[#B45309]">—</span>
          </div>
        </div>
      );

    case 'korea':
      return (
        <div
          className="w-full h-24 rounded-md border border-slate-200 bg-white p-2 flex flex-col justify-between overflow-hidden"
          style={{ fontFamily: "'Be Vietnam Pro', sans-serif" }}
        >
          <div className="rounded-lg px-2 py-1.5 flex items-center gap-1.5" style={{ backgroundColor: '#EFF6FF' }}>
            <span className="px-1.5 py-0.5 rounded-full text-[7px] font-bold text-white shrink-0" style={{ backgroundColor: '#234F82' }}>
              UNIT 01
            </span>
            <div className="h-1.5 w-20 rounded bg-[#234F82]/80" />
          </div>
          <div className="relative rounded-lg px-2 py-1 mt-1" style={{ backgroundColor: '#FEF2F2' }}>
            <div className="h-1 w-14 rounded bg-[#DD5A52]/80 mb-1" />
            <div className="h-1 w-full rounded bg-slate-300" />
          </div>
          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#234F82] text-white text-[6px] font-bold flex items-center justify-center">
                1
              </span>
              <span className="h-1 w-12 rounded bg-slate-300" />
            </div>
            <span className="w-3 h-3 rounded-full border border-slate-300 text-[6px] text-[#234F82] font-bold flex items-center justify-center">
              4
            </span>
          </div>
        </div>
      );

    case 'usa':
      return (
        <div className="w-full h-24 rounded-md border border-slate-200 bg-white p-2 flex flex-col gap-1.5 overflow-hidden">
          <div className="px-2 py-1 text-[7px] font-extrabold uppercase text-white tracking-wider border-b-2 border-[#E63946]" style={{ backgroundColor: '#0F2942' }}>
            CHAPTER 01 · CORNELL
          </div>
          <div className="flex-1 grid grid-cols-[1fr_30%] gap-1.5 min-h-0">
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-none bg-slate-700" />
              <div className="h-1 w-5/6 bg-slate-300" />
              <div className="border-l-2 border-[#0F2942] pl-1 space-y-0.5">
                <div className="h-1 w-12 bg-slate-700" />
                <div className="h-1 w-10 bg-slate-400" />
              </div>
            </div>
            <div className="border-l border-slate-200 pl-1 space-y-1">
              <div className="border-l-2 border-[#E63946] bg-slate-100 p-1">
                <div className="h-1 w-full bg-[#E63946]/80 mb-0.5" />
                <div className="h-1 w-4/5 bg-slate-400" />
              </div>
              <div className="h-1 w-8 bg-slate-300" />
            </div>
          </div>
        </div>
      );

    case 'china-a':
      return (
        <div className="w-full h-24 rounded-md border border-[#C5B49A] p-2 flex flex-col justify-between overflow-hidden" style={{ backgroundColor: '#FCFBF7' }}>
          <div className="flex items-center gap-2 border-b border-[#C5B49A] pb-1">
            <span className="w-4 h-4 bg-[#B83227] text-[#FCFBF7] text-[6px] font-bold flex items-center justify-center shrink-0">
              01
            </span>
            <div className="flex-1 space-y-0.5">
              <div className="h-1.5 w-20 bg-[#1C252C]" />
              <div className="h-1 w-12 bg-[#7C6A52]/60" />
            </div>
          </div>
          <div className="relative border border-[#C5B49A] bg-[#FAF7F0] px-2 py-1">
            <span className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-[#B83227]" />
            <span className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r border-[#B83227]" />
            <div className="h-1 w-14 bg-[#B83227]/80 mb-1" />
            <div className="h-1 w-full bg-[#1C252C]/40" />
          </div>
          <div className="text-center text-[7px] text-[#7C6A52] font-serif">— 14 —</div>
        </div>
      );

    case 'china-b':
      return (
        <div className="w-full h-24 rounded-md border border-slate-300 bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center bg-[#EFF6FF] border-b border-[#1D4ED8] overflow-hidden">
            <span className="px-2 py-0.5 bg-[#1D4ED8] text-white text-[7px] font-extrabold -skew-x-12 -ml-1">
              BÀI 01
            </span>
            <div className="h-1.5 w-20 bg-slate-800 ml-2" />
          </div>
          <div className="border border-[#DC2626] bg-[#FEF2F2]">
            <div className="bg-[#DC2626] text-white text-[6px] font-bold px-1.5 py-0.5 flex justify-between">
              <span>[BẪY HAY SAI]</span>
              <span className="text-[#FEF08A]">★★★</span>
            </div>
            <div className="h-1 w-4/5 bg-slate-400 m-1" />
          </div>
          <div className="grid grid-cols-2 gap-1.5 border-t border-slate-200 pt-1">
            <div className="flex items-center gap-1 border-r border-slate-200 pr-1">
              <span className="px-1 bg-[#1D4ED8] text-white text-[6px] font-bold">01</span>
              <span className="h-1 w-full bg-slate-400" />
            </div>
            <div className="flex items-center gap-1">
              <span className="px-1 bg-[#1D4ED8] text-white text-[6px] font-bold">02</span>
              <span className="h-1 w-full bg-slate-400" />
            </div>
          </div>
        </div>
      );

    case 'canada':
      return (
        <div className="w-full h-24 rounded-md border border-slate-200 bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div>
            <div className="text-[6px] font-bold uppercase text-[#C83E37]">UNIT 01</div>
            <div className="h-1.5 w-24 bg-[#1E4D3B] mt-0.5 mb-1" />
            <div className="h-px w-full bg-[#D6D0C4]" />
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-md p-1.5" style={{ backgroundColor: '#F4F0EA' }}>
            <div className="space-y-0.5">
              <div className="h-1 w-8 bg-[#1E4D3B]" />
              <div className="h-1 w-full bg-slate-500" />
            </div>
            <div className="space-y-0.5">
              <div className="h-1 w-8 bg-[#C83E37]" />
              <div className="h-1 w-full bg-slate-400" />
            </div>
          </div>
          <div className="text-right text-[7px] font-bold text-[#1E4D3B]">12</div>
        </div>
      );

    case 'russia':
      return (
        <div className="w-full h-24 rounded-md border border-slate-300 bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="border-y-2 border-[#1A2634] py-0.5 text-center">
            <div className="text-[6px] font-bold text-[#8B1E24]">§ 1.1 · CHƯƠNG I</div>
            <div className="h-1.5 w-20 bg-[#1A2634] mx-auto mt-0.5" />
          </div>
          <div className="border border-[#1A2634] bg-[#F6F4EF] px-1.5 py-1 space-y-0.5">
            <div className="h-1 w-12 bg-[#1A2634]" />
            <div className="h-1 w-full bg-slate-500" />
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[7px] text-[#8B1E24]">
            <span className="h-px w-8 bg-[#1A2634]" />
            <span>◆</span>
            <span className="h-px w-8 bg-[#1A2634]" />
          </div>
        </div>
      );

    case 'finland':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#C5E0E5] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FAFBFD' }}
        >
          <div className="rounded-md bg-[#F0F7F8] border border-[#C5E0E5] px-2 py-1 space-y-1">
            <div className="flex items-center gap-1 text-[5.5px] font-bold text-[#2A6F7B]">
              <span>● Khởi động</span>
              <span className="text-[#C5E0E5]">—</span>
              <span className="text-[#D97736]">● Khám phá</span>
              <span className="text-[#C5E0E5]">—</span>
              <span>○ Vận dụng</span>
            </div>
            <div className="h-1.5 w-24 rounded bg-[#1F2A37]" />
          </div>
          <div className="rounded bg-[#FFF7ED] border border-[#FDBA74]/60 px-2 py-1 space-y-0.5">
            <div className="h-1 w-14 rounded bg-[#D97736]" />
            <div className="h-1 w-full rounded bg-slate-400/70" />
          </div>
          <div className="flex items-center justify-between text-[6px] text-[#2A6F7B] font-semibold">
            <span>Mức hiểu bài: ○ ○ ○</span>
            <span>06</span>
          </div>
        </div>
      );

    case 'denmark':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#D6D1C4] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#F9F8F4' }}
        >
          <div className="border-b border-[#D6D1C4] pb-1">
            <div className="text-[5.5px] font-semibold uppercase tracking-widest text-[#A4644B]">
              KAPITEL 01
            </div>
            <div className="h-1.5 w-24 bg-[#3E5641] mt-0.5" />
          </div>
          <div className="flex-1 grid grid-cols-[68%_1fr] gap-1.5 pt-1 min-h-0">
            <div className="space-y-1">
              <div className="h-1 w-full bg-[#222423]/70" />
              <div className="h-1 w-5/6 bg-[#222423]/40" />
              <div className="h-1 w-4/6 bg-[#222423]/40" />
            </div>
            <div className="relative bg-[#F3F1EA] px-1 py-1">
              <span className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-[#3E5641]" />
              <span className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r border-[#3E5641]" />
              <div className="h-1 w-8 bg-[#A4644B] mb-0.5" />
              <div className="h-1 w-full bg-slate-400" />
            </div>
          </div>
          <div className="grid grid-cols-[68%_1fr] text-[6.5px] text-[#3E5641] font-medium">
            <span />
            <span>12</span>
          </div>
        </div>
      );

    case 'belgium':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#18181B] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FBF9F5' }}
        >
          <div className="relative border border-[#18181B] rounded-[3px] bg-white px-2 py-1 mt-0.5">
            <span className="absolute -top-1.5 left-1.5 px-1 bg-[#E09F3E] border border-[#18181B] text-[5.5px] font-extrabold text-[#18181B]">
              01
            </span>
            <div className="h-1.5 w-20 bg-[#18181B] mt-0.5" />
          </div>
          <div className="border border-[#18181B] rounded-[3px] overflow-hidden bg-[#EEF4F9]">
            <div className="bg-[#2B5B84] text-white text-[5.5px] font-bold px-1.5 py-0.5 border-b border-[#18181B]">
              LIGNE CLAIRE
            </div>
            <div className="h-1 w-4/5 bg-[#18181B]/60 m-1" />
          </div>
          <div className="flex items-center justify-between">
            <div className="h-1 w-14 bg-[#18181B]/40" />
            <span className="px-1 border border-[#18181B] bg-[#FBF9F5] text-[6px] font-bold text-[#18181B]">
              08
            </span>
          </div>
        </div>
      );

    case 'brazil':
      return (
        <div className="w-full h-24 rounded-md border border-[#A7F3D0] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div
            className="px-2 py-1 text-white"
            style={{ backgroundColor: '#0E5A46', borderRadius: '0 0 12px 0' }}
          >
            <div className="text-[5.5px] font-bold uppercase tracking-wider text-[#FBBF24]">
              CAPÍTULO 01
            </div>
            <div className="h-1.5 w-20 bg-white mt-0.5" />
          </div>
          <div className="grid grid-cols-[75%_1fr] gap-1.5 items-center">
            <div className="bg-[#ECFDF5] border-y border-[#A7F3D0] px-1.5 py-1 flex items-start gap-1">
              <span className="text-[10px] leading-none font-serif font-bold text-[#D97706]">“</span>
              <div className="flex-1 space-y-0.5 pt-0.5">
                <div className="h-1 w-full bg-[#0E5A46]/70" />
                <div className="h-1 w-3/4 bg-[#0E5A46]/40" />
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="h-1 w-full bg-[#D97706]" />
              <div className="h-1 w-4/5 bg-slate-300" />
            </div>
          </div>
          <div className="flex items-center justify-end gap-1 text-[6.5px] font-bold text-[#0E5A46]">
            <span className="w-3 h-[1.5px] bg-[#D97706]" />
            <span>14</span>
          </div>
        </div>
      );

    case 'uk':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#C8C2B4] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FDFCF9' }}
        >
          <div className="border-t-2 border-b border-[#002147] py-0.5 text-center">
            <div className="text-[5.5px] font-bold uppercase tracking-widest text-[#8C2D19]">
              CHAPTER I
            </div>
            <div className="h-1.5 w-20 bg-[#002147] mx-auto mt-0.5" />
          </div>
          <div className="bg-[#F4F1EA] border-t border-b border-[#002147] px-2 py-1 space-y-0.5">
            <div className="h-1 w-14 bg-[#002147]/80" />
            <div className="h-1 w-full bg-slate-500/70" />
          </div>
          <div className="text-center text-[6px] font-serif text-[#002147]">— 12 —</div>
        </div>
      );

    case 'france':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#D6CBB8] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FAF6EE' }}
        >
          <div className="border border-[#1E1B18] p-[2px]">
            <div className="border border-[#B91C1C] px-2 py-0.5 text-center">
              <div className="text-[5.5px] uppercase tracking-widest text-[#B91C1C]">
                CHAPITRE I
              </div>
              <div className="h-1.5 w-16 bg-[#1E1B18] mx-auto mt-0.5" />
            </div>
          </div>
          <div className="space-y-1 px-1">
            <div className="h-1 w-full bg-[#1E1B18]/65" />
            <div className="h-1 w-5/6 bg-[#1E1B18]/40" />
          </div>
          <div className="text-center text-[6px] italic font-serif text-[#B91C1C]">— 08 —</div>
        </div>
      );

    case 'germany':
      return (
        <div className="w-full h-24 rounded-md border border-[#111111] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="border-t-2 border-[#111111] pt-1 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-0.5">
              <span className="w-2 h-2 bg-[#D92B2B]" />
              <span className="w-2 h-2 bg-[#FACC15]" />
              <span className="w-2 h-2 bg-[#1D4ED8]" />
            </div>
            <div className="h-1.5 w-20 bg-[#111111]" />
            <span className="text-[7px] font-black text-[#D92B2B]">01</span>
          </div>
          <div className="border border-[#111111] bg-[#F5F5F4]">
            <div className="bg-[#111111] text-[#FACC15] text-[5.5px] font-bold px-1.5 py-0.5">
              BAUHAUS
            </div>
            <div className="h-1 w-4/5 bg-[#111111]/60 m-1" />
          </div>
          <div className="flex items-center justify-end gap-1">
            <span className="w-3 h-[2px] bg-[#D92B2B]" />
            <span className="px-1 bg-[#111111] text-[#FACC15] text-[6px] font-bold">04</span>
          </div>
        </div>
      );

    case 'switzerland':
      return (
        <div className="w-full h-24 rounded-md border border-[#D4D4D8] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="border-t-2 border-[#09090B] pt-0.5 flex items-baseline gap-1.5">
            <span className="text-[8px] font-black text-[#E11D2E]">01</span>
            <div className="h-1.5 w-24 bg-[#09090B]" />
          </div>
          <div className="flex-1 grid grid-cols-[70%_1fr] gap-1.5 pt-1 min-h-0">
            <div className="space-y-1">
              <div className="h-1 w-full bg-[#09090B]/75" />
              <div className="h-1 w-5/6 bg-[#09090B]/40" />
              <div className="h-1 w-4/5 bg-[#09090B]/40" />
            </div>
            <div className="border-l border-[#D4D4D8] pl-1 space-y-1">
              <div className="h-[2px] w-full bg-[#E11D2E]" />
              <div className="h-1 w-full bg-[#F4F4F5]" />
              <div className="h-1 w-4/5 bg-slate-400" />
            </div>
          </div>
          <div className="flex justify-end text-[6px] font-bold text-[#09090B]">
            <span className="text-[#E11D2E] mr-0.5">/</span>12
          </div>
        </div>
      );

    case 'singapore':
      return (
        <div className="w-full h-24 rounded-md border border-[#99F6E4] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="rounded bg-[#F0FDFA] border border-[#99F6E4] border-t-2 border-t-[#0F766E] px-1.5 py-0.5 flex items-center justify-between">
            <span className="px-1 bg-[#0F766E] text-white text-[5.5px] font-bold rounded-sm">
              UNIT 01
            </span>
            <span className="text-[5.5px] font-bold text-[#EA580C]">[2 điểm]</span>
          </div>
          <div className="rounded border border-[#0369A1] overflow-hidden">
            <div className="bg-[#E0F2FE] text-[#0369A1] text-[5.5px] font-bold px-1.5 py-0.5">
              WORKED EXAMPLE
            </div>
            <div className="h-1 w-4/5 bg-slate-400 m-1" />
          </div>
          <div className="flex items-center justify-between text-[6px] text-[#0F766E] font-bold">
            <span>☐ A  ☐ B</span>
            <span>05</span>
          </div>
        </div>
      );

    case 'sweden':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#DDD6CA] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FBF9F5' }}
        >
          <div className="rounded-lg bg-[#F2EFE9] border border-[#DDD6CA] px-2 py-1">
            <div className="text-[5.5px] font-semibold uppercase tracking-wider text-[#C07A5B]">
              KAPITEL 01
            </div>
            <div className="h-1.5 w-20 bg-[#4A665A] rounded-sm mt-0.5" />
          </div>
          <div className="rounded-lg bg-white border border-[#DDD6CA] px-2 py-1 space-y-0.5">
            <div className="h-1 w-14 bg-[#4A665A]/70 rounded-sm" />
            <div className="h-1 w-full bg-[#7C8C80]/45 rounded-sm" />
          </div>
          <div className="text-center text-[6px] text-[#7C8C80]">· 12 ·</div>
        </div>
      );

    case 'italy':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#D6CEC2] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FAF8F5' }}
        >
          <div className="border-t border-b border-[#1C1917] py-0.5 flex items-center justify-between">
            <div>
              <div className="text-[5.5px] uppercase tracking-widest text-[#B45338]">TAVOLA 01</div>
              <div className="h-1.5 w-20 bg-[#1C1917] mt-0.5" />
            </div>
            <span className="text-[7px] text-[#B45338] font-light">+</span>
          </div>
          <div className="flex-1 grid grid-cols-[72%_1fr] gap-1.5 pt-1 min-h-0">
            <div className="space-y-1">
              <div className="h-1 w-full bg-[#1C1917]/70" />
              <div className="h-1 w-4/5 bg-[#1C1917]/40" />
            </div>
            <div className="bg-[#F2EDE6] border-t border-[#B45338] p-1 space-y-0.5">
              <div className="h-1 w-8 bg-[#B45338]" />
              <div className="h-1 w-full bg-stone-400" />
            </div>
          </div>
          <div className="flex justify-end items-center gap-1 text-[6px] font-serif text-[#1C1917]">
            <span className="text-[#B45338]">+</span>
            <span>09</span>
          </div>
        </div>
      );

    case 'spain':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#CBD8E8] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FFFDFA' }}
        >
          <div className="bg-[#1E4E8C] border-b-2 border-[#C85A32] px-2 py-1 text-white">
            <div className="text-[5.5px] font-bold uppercase tracking-wider text-[#FDE68A]">
              TEMA 01
            </div>
            <div className="h-1.5 w-20 bg-white mt-0.5" />
          </div>
          <div className="rounded bg-[#EEF4FB] border border-[#CBD8E8] px-2 py-1 space-y-0.5">
            <div className="text-[5.5px] font-bold text-[#C85A32]">◇ NOTA</div>
            <div className="h-1 w-full bg-[#1E4E8C]/40" />
          </div>
          <div className="flex justify-end items-center gap-1 text-[6px] font-bold text-[#1E4E8C]">
            <span className="text-[#C85A32]">◆</span>
            <span>11</span>
          </div>
        </div>
      );

    case 'australia':
      return (
        <div className="w-full h-24 rounded-md border border-[#BFE0E2] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div
            className="rounded-t px-2 py-1 border-b-2 border-[#0B6E75]"
            style={{ background: 'linear-gradient(90deg, #EFF8F8, #F9F5EE)' }}
          >
            <div className="text-[5.5px] font-bold uppercase tracking-wider text-[#E07A5F]">
              MODULE 01
            </div>
            <div className="h-1.5 w-20 bg-[#0B6E75] rounded-sm mt-0.5" />
          </div>
          <div className="rounded-md bg-[#F9F5EE] border border-[#E8DFD1] px-2 py-1 space-y-0.5">
            <div className="h-1 w-14 bg-[#2A9D8F] rounded-sm" />
            <div className="h-1 w-full bg-slate-400 rounded-sm" />
          </div>
          <div className="flex justify-end items-center gap-1 text-[6px] font-bold text-[#0B6E75]">
            <span className="w-2.5 h-[2px] bg-[#E07A5F]" />
            <span>07</span>
          </div>
        </div>
      );

    case 'netherlands':
      return (
        <div className="w-full h-24 rounded-md border border-[#D4D4D8] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="grid grid-cols-[18px_1fr] border border-[#18181B]">
            <div className="bg-[#EA580C] text-white text-[6.5px] font-mono font-bold flex items-center justify-center">
              01
            </div>
            <div className="px-1.5 py-1 bg-white">
              <div className="h-1.5 w-16 bg-[#18181B]" />
            </div>
          </div>
          <div className="flex-1 grid grid-cols-[72%_1fr] gap-1.5 pt-1 min-h-0">
            <div className="space-y-1">
              <div className="h-1 w-full bg-[#18181B]/70" />
              <div className="h-1 w-4/5 bg-[#18181B]/40" />
            </div>
            <div className="bg-[#F4F4F5] border border-[#18181B] px-1 py-0.5">
              <div className="text-[5px] font-mono font-bold text-[#EA580C]">[01.A]</div>
              <div className="h-1 w-full bg-zinc-400 mt-0.5" />
            </div>
          </div>
          <div className="flex justify-end text-[6px] font-mono font-bold text-[#EA580C]">
            [ 10 ]
          </div>
        </div>
      );

    case 'taiwan':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#DCD4C6] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FBF9F4' }}
        >
          <div className="flex items-stretch gap-1.5 border-b border-[#DCD4C6] pb-1">
            <span className="w-[1.5px] bg-[#9B5B44]" />
            <span className="text-[6.5px] font-serif text-[#9B5B44]">01</span>
            <div className="flex-1 pt-0.5 space-y-0.5">
              <div className="h-1.5 w-20 bg-[#2F4858]" />
              <div className="h-1 w-12 bg-[#5C7667]/60" />
            </div>
          </div>
          <div className="bg-[#F4F0E8] border border-[#DCD4C6] px-2 py-1 space-y-0.5">
            <div className="h-1 w-12 bg-[#2F4858]/70" />
            <div className="h-1 w-full bg-stone-400/70" />
          </div>
          <div className="flex justify-end items-center gap-1 text-[6px] font-serif text-[#2F4858]">
            <span className="text-[#9B5B44]">|</span>
            <span>06</span>
          </div>
        </div>
      );

    case 'india':
      return (
        <div className="w-full h-24 rounded-md border border-[#C7D2FE] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="bg-[#EEF2FF] border border-[#C7D2FE] border-t-2 border-t-[#1E3A8A] px-1.5 py-0.5">
            <div className="text-[5.5px] font-bold uppercase tracking-wider text-[#D97706]">
              ◆ CHAPTER 01
            </div>
            <div className="h-1.5 w-20 bg-[#1E3A8A] mt-0.5" />
          </div>
          <div className="border border-[#99F6E4] overflow-hidden">
            <div className="bg-[#F0FDFA] text-[#0F766E] text-[5.5px] font-bold px-1.5 py-0.5">
              SOLVED EXAMPLE
            </div>
            <div className="h-1 w-4/5 bg-slate-400 m-1" />
          </div>
          <div className="flex justify-end items-center gap-1 text-[6px] font-bold text-[#1E3A8A]">
            <span className="text-[#D97706]">◆</span>
            <span>15</span>
          </div>
        </div>
      );

    case 'thailand':
      return (
        <div
          className="w-full h-24 rounded-md border border-slate-300 p-2 flex flex-col justify-between overflow-hidden"
          style={{
            backgroundColor: '#FFFDF5',
            backgroundImage: 'radial-gradient(rgba(30,41,59,0.16) 1px, transparent 1px)',
            backgroundSize: '8px 8px',
          }}
        >
          <div className="relative inline-block w-fit">
            <div className="absolute inset-x-0 bottom-0 h-2 bg-[#FFD166] rounded-full" />
            <div className="relative text-[8px] font-extrabold text-[#1E293B]">Unit 1 · Playful</div>
          </div>
          <div
            className="relative border border-[#1E293B] bg-[#FFF8E1] px-2 py-1 rounded -rotate-1"
            style={{ boxShadow: '2px 2px 0px #1E293B' }}
          >
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-5 h-1.5 bg-[#06D6A0]/60" />
            <div className="h-1 w-12 bg-[#FF7A59] mb-0.5" />
            <div className="h-1 w-full bg-slate-600" />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full border border-[#1E293B] bg-white text-[5px] flex items-center justify-center font-bold">
                A
              </span>
              <span className="w-2.5 h-2.5 rounded-full border border-[#1E293B] bg-white text-[5px] flex items-center justify-center font-bold">
                B
              </span>
            </div>
            <span className="px-1.5 rounded-full border border-[#1E293B] bg-[#FFD166] text-[6px] font-extrabold">
              08
            </span>
          </div>
        </div>
      );
    case 'th-shortnote':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#8B5CF6] bg-white p-2 flex flex-col justify-between overflow-hidden"
          style={{
            backgroundImage: 'radial-gradient(rgba(139,92,246,0.18) 1px, transparent 1px)',
            backgroundSize: '8px 8px',
          }}
        >
          <div className="rounded-lg border border-[#8B5CF6] bg-[#FAF5FF] px-2 py-1 flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded-full bg-[#EC4899] text-white text-[5.5px] font-bold shrink-0">
              ★ 01
            </span>
            <div
              className="text-[6.5px] font-bold text-[#6D28D9] px-0.5 truncate"
              style={{ background: 'linear-gradient(transparent 58%, #E9D5FF 58%)' }}
            >
              Sổ tay Thái Pastel
            </div>
          </div>
          <div className="relative rounded-lg border border-dashed border-[#8B5CF6] bg-[#FAF5FF] px-2 py-1">
            <span className="inline-block px-1 rounded-full bg-[#6D28D9] text-white text-[5px] font-bold mb-0.5">
              ✦ GHI CHÚ
            </span>
            <div className="h-1 w-full bg-[#6D28D9]/25 rounded" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 border-b border-dotted border-[#8B5CF6]" />
            <span className="px-1.5 py-0.5 rounded-full bg-[#6D28D9] text-white text-[5.5px] font-bold">
              04
            </span>
          </div>
        </div>
      );

    case 'th-comic':
      return (
        <div className="w-full h-24 rounded-md border-2 border-[#0F172A] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between gap-1 bg-[#EF4444] border border-[#0F172A] px-2 py-0.5">
            <span className="text-[7px] font-extrabold text-white tracking-wider">COMIC UNIT</span>
            <span className="px-1 bg-[#FACC15] border border-[#0F172A] text-[6px] font-black text-[#0F172A]">
              EP.01
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="border border-[#0F172A] rounded-lg px-1.5 py-1 bg-white">
              <div className="h-1 w-10 bg-[#0F172A] mb-1" />
              <div className="h-1 w-8 bg-[#EF4444]" />
            </div>
            <div className="border border-[#0F172A] bg-[#FEF9C3] px-1.5 py-1" style={{ boxShadow: '2px 2px 0 #0F172A' }}>
              <div className="h-1 w-10 bg-[#3B82F6] mb-1" />
              <div className="h-1 w-9 bg-[#0F172A]/60" />
            </div>
          </div>
          <div className="flex items-center gap-1">
            {['A', 'B', 'C', 'D'].map((opt) => (
              <span
                key={opt}
                className="flex-1 text-center rounded border border-[#0F172A] bg-[#FACC15] text-[6px] font-black text-[#0F172A]"
              >
                {opt}
              </span>
            ))}
          </div>
        </div>
      );

    case 'th-kawaii':
      return (
        <div
          className="w-full h-24 rounded-md border border-[#FBCFE8] p-2 flex flex-col justify-between overflow-hidden"
          style={{ backgroundColor: '#FFF9FB' }}
        >
          <div
            className="rounded-xl px-2 py-1 flex items-center justify-between"
            style={{ background: 'linear-gradient(135deg, #FCE7F3, #E0F2FE)' }}
          >
            <span className="text-[7px] font-bold text-[#BE185D]">✦ Kawaii Pastel</span>
            <span className="text-[7px] text-[#8B5CF6]">☁</span>
          </div>
          <div className="relative rounded-xl border-2 border-[#FBCFE8] bg-white px-2 py-1.5 mt-1">
            <span className="absolute -top-1.5 left-2 px-1.5 rounded-full bg-[#EC4899] text-white text-[5.5px] font-bold">
              Tip ♡
            </span>
            <div className="h-1 w-full bg-[#FCE7F3] rounded mt-0.5 mb-1" />
            <div className="h-1 w-4/5 bg-[#E0F2FE] rounded" />
          </div>
          <div className="flex justify-center">
            <span className="px-2 py-0.5 rounded-full bg-[#FCE7F3] text-[#BE185D] text-[6px] font-bold">
              ☁ 06 ☁
            </span>
          </div>
        </div>
      );

    case 'th-cheatsheet':
      return (
        <div className="w-full h-24 rounded-md border-[1.5px] border-[#0F172A] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div
            className="flex items-stretch border-[1.5px] border-[#0F172A] rounded-[2px] overflow-hidden"
            style={{ boxShadow: '2px 2px 0 #EA580C' }}
          >
            <div className="bg-[#0F172A] text-white px-1.5 py-0.5 text-[6.5px] font-extrabold">
              01
            </div>
            <div className="flex-1 bg-white px-1.5 py-0.5 flex items-center">
              <div className="h-1.5 w-16 bg-[#0F172A]" />
            </div>
          </div>
          <div className="border-[1.5px] border-[#0F172A] rounded-[2px] overflow-hidden">
            <div className="bg-[#EA580C] text-white text-[5.5px] font-extrabold px-1.5 py-0.5 border-b border-[#0F172A]">
              [!] LƯU Ý CẤP TỐC
            </div>
            <div className="bg-[#FFF7ED] px-1.5 py-1">
              <div className="h-1 w-4/5 bg-[#0F172A]/60" />
            </div>
          </div>
          <div className="flex items-center">
            <div className="flex-1 h-[2px] bg-[#0F172A]" />
            <span className="px-1.5 bg-[#EA580C] border border-[#0F172A] text-white text-[5.5px] font-extrabold rounded-[2px]">
              01
            </span>
          </div>
        </div>
      );

    case 'th-comic-green':
      return (
        <div
          className="w-full h-24 rounded-md border-[1.5px] border-[#14532D] bg-white p-2 flex flex-col justify-between overflow-hidden"
          style={{
            backgroundImage: 'radial-gradient(#CBD5E1 0.8px, transparent 0.8px)',
            backgroundSize: '8px 8px',
          }}
        >
          <div
            className="rounded-[6px] px-2 py-0.5 bg-[#15803D] border-[1.5px] border-[#14532D] flex items-center justify-between"
            style={{ boxShadow: '2px 2px 0 #86EFAC' }}
          >
            <span className="text-[6px] font-extrabold text-white tracking-wide">
              UNIT 01 · CHEAT-SHEET
            </span>
            <span className="text-[5.5px] font-bold bg-[#BBF7D0] text-[#14532D] px-1 rounded-full">
              1 A4
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div
              className="rounded-[5px] bg-[#F0FDF4] border border-[#14532D] border-l-[3px] border-l-[#16A34A] px-1.5 py-1"
              style={{ boxShadow: '1.5px 1.5px 0 #86EFAC' }}
            >
              <div className="h-1 w-10 bg-[#15803D] rounded mb-1" />
              <div className="h-1 w-full bg-[#14532D]/40 rounded" />
            </div>
            <div
              className="rounded-[5px] bg-[#FFFBEB] border border-[#B45309] px-1.5 py-1"
              style={{ boxShadow: '1.5px 1.5px 0 #FDE68A' }}
            >
              <div className="h-1 w-9 bg-[#B45309] rounded mb-1" />
              <div className="h-1 w-full bg-[#B45309]/40 rounded" />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1">
              <span className="px-1 rounded-full bg-[#16A34A] text-white text-[5px] font-extrabold border border-[#14532D]">
                1.1
              </span>
              <span
                className="text-[5.5px] font-bold text-[#14532D] px-0.5"
                style={{ background: 'linear-gradient(180deg, transparent 55%, #BBF7D0 55%)' }}
              >
                Mục nổi bật
              </span>
            </span>
            <span className="px-1.5 rounded-full bg-[#F0FDF4] border border-[#14532D] text-[#14532D] text-[5.5px] font-extrabold">
              01
            </span>
          </div>
        </div>
      );

    case 'th-classroom':
      return (
        <div className="w-full h-24 rounded-md border border-slate-300 bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div
            className="rounded px-2 py-1 text-white"
            style={{ backgroundColor: '#1E463A', border: '2px solid #B45309' }}
          >
            <div className="text-[7px] font-bold text-[#FDE047] underline decoration-dotted">
              Bảng Lớp · Unit 1
            </div>
          </div>
          <div className="relative bg-[#FEF9C3] border border-[#CA8A04] pl-3 pr-1.5 py-1">
            <div className="absolute left-1 top-0.5 bottom-0.5 flex flex-col justify-between">
              <span className="w-1 h-1 rounded-full bg-white border border-slate-500" />
              <span className="w-1 h-1 rounded-full bg-white border border-slate-500" />
            </div>
            <div className="h-1 w-12 bg-[#DC2626]/70 mb-1" />
            <div className="h-1 w-full bg-slate-500/50" />
          </div>
          <div className="flex items-center justify-between text-[6px] font-bold text-[#1E463A]">
            <span>MINI QUIZ</span>
            <span className="px-1 border border-[#1E463A]">Điểm: ___/10</span>
          </div>
        </div>
      );

    case 'toeic-1012':
      return (
        <div className="w-full h-24 rounded-md border border-zinc-300 bg-white px-2.5 py-2 flex flex-col justify-between overflow-hidden text-[#111111]">
          <div className="flex items-baseline justify-between">
            <span className="text-[7px] font-extrabold tracking-tight text-[#111111]">
              TOEIC 1012 · PART 1–7
            </span>
            <span className="text-[5.5px] font-medium text-zinc-500">A4 · Trắng đen</span>
          </div>
          <div className="space-y-0.5 pl-0.5">
            <div className="text-[6px] font-bold text-[#111111] truncate">
              101. All managers submit reports _____ Friday.
            </div>
            <div className="text-[5.2px] text-[#111111] pl-1.5 leading-tight">(A) prior to</div>
            <div className="text-[5.2px] text-[#111111] pl-1.5 leading-tight">(B) in spite of</div>
            <div className="text-[5.2px] text-[#111111] pl-1.5 leading-tight">(C) according to</div>
            <div className="text-[5.2px] text-[#111111] pl-1.5 leading-tight">(D) on behalf of</div>
          </div>
        </div>
      );

    case 'vn-textbook':
      return (
        <div className="w-full h-24 rounded-md border border-[#BFDBFE] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="border-t-[2.5px] border-[#0B5ED7] pt-1 border-b border-[#BFDBFE] pb-1">
            <div className="text-[5.5px] font-extrabold uppercase tracking-wider text-[#D9480F]">
              BÀI 01 · GIÁO KHOA VN
            </div>
            <div className="h-1.5 w-24 bg-[#0B5ED7] mt-0.5 rounded-[1px]" />
          </div>
          <div className="rounded-[3px] border border-[#BFDBFE] overflow-hidden bg-[#F0F7FF]">
            <div className="bg-[#0B5ED7] text-white text-[5.2px] font-bold px-1.5 py-0.5">
              KIẾN THỨC CẦN NHỚ
            </div>
            <div className="p-1 space-y-0.5">
              <div className="h-1 w-full bg-[#1E293B]/60" />
              <div className="h-1 w-4/5 bg-[#1E293B]/35" />
            </div>
          </div>
          <div className="text-center text-[5.5px] font-semibold text-[#0B5ED7]">— 01 —</div>
        </div>
      );

    case 'vn-university':
      return (
        <div className="w-full h-24 rounded-[2px] border border-[#D6CEC2] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="text-center border-t border-b-[2px] border-double border-[#8C1D18] py-1">
            <div className="text-[5.5px] font-bold uppercase tracking-widest text-[#8C1D18]">
              CHƯƠNG I
            </div>
            <div className="h-1.5 w-20 bg-[#1C1917] mx-auto mt-0.5" />
          </div>
          <div className="bg-[#FAF8F5] border border-[#D6CEC2] border-t-2 border-t-[#8C1D18] px-1.5 py-1 space-y-0.5">
            <div className="h-1 w-14 bg-[#8C1D18]" />
            <div className="h-1 w-full bg-[#1C1917]/45" />
          </div>
          <div className="text-center text-[6px] font-serif text-[#1C1917]">— 12 —</div>
        </div>
      );

    case 'vn-exam':
      return (
        <div className="w-full h-24 rounded-md border border-[#99D5B8] bg-white p-2 flex flex-col justify-between overflow-hidden">
          <div className="bg-[#0F5132] text-white px-1.5 py-1 rounded-[2px] border-b-2 border-[#B91C1C]">
            <div className="text-[5.5px] font-extrabold uppercase tracking-wider">
              CHUYÊN ĐỀ 01 · ÔN THI VN
            </div>
          </div>
          <div className="border border-dashed border-[#B91C1C] bg-[#FEF2F2] px-1.5 py-1 space-y-0.5 rounded-[2px]">
            <div className="text-[5px] font-bold text-[#B91C1C]">⚠ BẪY ĐỀ THI</div>
            <div className="h-1 w-4/5 bg-slate-500/60" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1 py-0.5 bg-[#0F5132] text-white text-[5.5px] font-bold rounded-[2px]">
              Câu 01
            </span>
            <div className="h-1 flex-1 bg-slate-400" />
          </div>
        </div>
      );
  }
};

type PresetFilterGroup = 'featured' | 'vietnam' | 'international' | 'thai' | 'all';

export const InternationalTemplatesTab: React.FC<InternationalTemplatesTabProps> = ({
  parsed,
  config,
  onApplyConfig,
  onJumpToPreview,
}) => {
  const activeTemplateId: InternationalTemplateId = config.internationalTemplate ?? 'default';
  const [groupFilter, setGroupFilter] = useState<PresetFilterGroup>(() => {
    const cur = LAYOUT_PRESETS.find((t) => t.id === activeTemplateId);
    if (cur?.group === 'vietnam') return 'vietnam';
    if (cur?.isFeaturedStandard) return 'featured';
    if (cur?.group === 'thai') return 'thai';
    return 'all';
  });
  const [selectedId, setSelectedId] = useState<Exclude<InternationalTemplateId, 'default'>>(
    activeTemplateId !== 'default' ? activeTemplateId : 'us-academic'
  );
  const [inspectMode, setInspectMode] = useState<'live' | 'specs'>('live');
  const [previewZoom, setPreviewZoom] = useState<number>(0.68);
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);

  const isBwPreview = config.printPurpose === 'bw-photocopy';

  const filteredPresets = useMemo(() => {
    if (groupFilter === 'featured') {
      return LAYOUT_PRESETS.filter((t) => t.isFeaturedStandard);
    }
    if (groupFilter === 'all') {
      return LAYOUT_PRESETS;
    }
    return LAYOUT_PRESETS.filter((t) => t.group === groupFilter);
  }, [groupFilter]);

  const selectedTemplate = useMemo(
    () => LAYOUT_PRESETS.find((t) => t.id === selectedId) || LAYOUT_PRESETS[0],
    [selectedId]
  );

  // Build simulated BookConfig for real-time preview of selected template without mutating active book until user clicks Apply
  const previewConfig = useMemo<BookConfig>(() => {
    const overrides = selectedTemplate.configOverrides;
    return {
      ...config,
      ...overrides,
      customHeadingFont: undefined,
      customBodyFont: undefined,
      // Always honor the live Color / B&W Print Preview toggle so users inspect real grayscale conversion
      printPurpose: config.printPurpose,
      internationalTemplate: selectedTemplate.id,
      thailandGridPattern:
        selectedTemplate.id === 'thailand' ||
        selectedTemplate.id === 'th-shortnote' ||
        selectedTemplate.id === 'th-comic-green'
          ? config.thailandGridPattern ?? 'dot-grid'
          : config.thailandGridPattern,
      chinaBQuickAnswerKey:
        selectedTemplate.id === 'china-b'
          ? config.chinaBQuickAnswerKey ?? true
          : config.chinaBQuickAnswerKey,
    };
  }, [config, selectedTemplate]);

  const previewPagination = useMemo(
    () => paginateManuscript(parsed, previewConfig),
    [parsed, previewConfig]
  );

  const samplePages = useMemo(() => {
    const interior = previewPagination.pages.filter((p) => p.kind !== 'blank-verso');
    return interior.length > 0 ? interior : previewPagination.pages;
  }, [previewPagination.pages]);

  const safePageIdx = Math.min(previewPageIdx, Math.max(0, samplePages.length - 1));
  const currentPreviewPage = samplePages[safePageIdx];

  const isSelectedActive = activeTemplateId === selectedTemplate.id;

  const handleApplyFullTemplate = (tpl: InternationalTemplateSpec) => {
    onApplyConfig({
      ...tpl.configOverrides,
      customHeadingFont: undefined,
      customBodyFont: undefined,
      internationalTemplate: tpl.id,
    });
  };

  const handleApplyLayoutOnly = (tpl: InternationalTemplateSpec) => {
    onApplyConfig({
      internationalTemplate: tpl.id,
      ...(tpl.id === 'thailand' || tpl.id === 'th-shortnote' || tpl.id === 'th-comic-green'
        ? { thailandGridPattern: config.thailandGridPattern ?? 'dot-grid' }
        : {}),
      ...(tpl.id === 'china-b'
        ? { chinaBQuickAnswerKey: config.chinaBQuickAnswerKey ?? true }
        : {}),
    });
  };

  const handleResetDefault = () => {
    onApplyConfig({
      internationalTemplate: 'default',
    });
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-w-0 h-full overflow-hidden bg-zinc-100 no-print">
      {/* Left Selection List: International & Thai Study Series Presets */}
      <div className="w-full lg:w-[430px] xl:w-[465px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col h-[44%] lg:h-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-zinc-900">
                Mẫu Bố Cục Việt Nam, Quốc Tế &amp; Thái Lan
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {LAYOUT_PRESETS.filter((t) => t.group === 'vietnam').length} mẫu Việt Nam · {LAYOUT_PRESETS.filter((t) => t.group === 'international').length} chuẩn quốc tế · {LAYOUT_PRESETS.filter((t) => t.group === 'thai').length} phong cách Thái Lan.
              </p>
            </div>
            {activeTemplateId !== 'default' && (
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Quay về bố cục chuẩn Việt Nam mặc định"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Mặc định VN
              </button>
            )}
          </div>

          {/* Filter tabs grouping Featured, Vietnam, International, Thai, and All */}
          <div className="grid grid-cols-5 gap-1 p-1 bg-zinc-100 rounded-lg">
            {(
              [
                {
                  id: 'vietnam',
                  label: `Việt Nam (${LAYOUT_PRESETS.filter((t) => t.group === 'vietnam').length})`,
                },
                {
                  id: 'featured',
                  label: `Nổi bật`,
                },
                {
                  id: 'international',
                  label: `Quốc tế`,
                },
                {
                  id: 'thai',
                  label: `Thái Lan`,
                },
                {
                  id: 'all',
                  label: `Tất cả`,
                },
              ] as { id: PresetFilterGroup; label: string }[]
            ).map((tab) => {
              const active = groupFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setGroupFilter(tab.id);
                    const nextList =
                      tab.id === 'featured'
                        ? LAYOUT_PRESETS.filter((t) => t.isFeaturedStandard)
                        : tab.id === 'all'
                        ? LAYOUT_PRESETS
                        : LAYOUT_PRESETS.filter((t) => t.group === tab.id);
                    if (!nextList.some((t) => t.id === selectedId) && nextList[0]) {
                      setSelectedId(nextList[0].id);
                    }
                  }}
                  className={`px-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                    active
                      ? 'bg-white text-[#1E3A5F] shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filteredPresets.map((tpl, idx) => {
            const isSelected = selectedId === tpl.id;
            const isActive = activeTemplateId === tpl.id;
            const showGroupHeader =
              groupFilter === 'all' &&
              (idx === 0 || filteredPresets[idx - 1].group !== tpl.group);
            return (
              <React.Fragment key={tpl.id}>
                {showGroupHeader && (
                  <div className="pt-1 pb-0.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <span>
                      {tpl.group === 'vietnam'
                        ? 'Phong cách Việt Nam (Chuẩn NXB Việt Nam)'
                        : tpl.group === 'thai'
                        ? 'Phong cách Thái Lan (Thai Study Series)'
                        : 'Bố cục Quốc tế (Trường phái xuất bản toàn cầu)'}
                    </span>
                    <span className="tabular-nums text-zinc-400 shrink-0 ml-2">
                      {LAYOUT_PRESETS.filter((t) => t.group === tpl.group).length} mẫu
                    </span>
                  </div>
                )}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedId(tpl.id);
                    setPreviewPageIdx((prev) =>
                      prev === 0 && samplePages.length > 1 ? 1 : prev
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(tpl.id);
                    }
                  }}
                  className={`w-full text-left p-3.5 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-slate-50 border-[#1E3A5F] shadow-sm'
                      : 'bg-white border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 flex-wrap">
                        <span style={{ color: tpl.palette.primary }}>{tpl.code}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tpl.country}</span>
                        {tpl.isFeaturedStandard && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1E3A5F] font-bold">Chuẩn B&amp;W</span>
                          </>
                        )}
                        {isActive && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold">
                              <Check className="w-3 h-3" />
                              Đang dùng
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-zinc-900 mt-0.5">
                        {tpl.name} — {tpl.subtitle}
                      </h3>
                    </div>

                    {/* Color swatches */}
                    <div className="flex items-center gap-1 shrink-0 pt-0.5">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-zinc-300"
                        style={{ backgroundColor: tpl.palette.primary }}
                        title={`Primary: ${tpl.palette.primary}`}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-zinc-300"
                        style={{ backgroundColor: tpl.colors.accent }}
                        title={`Accent: ${tpl.colors.accent}`}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-zinc-300"
                        style={{ backgroundColor: tpl.colors.surface }}
                        title={`Surface: ${tpl.colors.surface}`}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                    {tpl.tagline}
                  </p>

                  <div className="mt-2.5">{renderTemplateThumbnail(tpl)}</div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span className="truncate">
                      {tpl.fonts.heading} + {tpl.fonts.body}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(tpl.id);
                        handleApplyFullTemplate(tpl);
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-emerald-700 text-white'
                          : 'bg-[#1E3A5F] text-white hover:bg-[#2B5B84]'
                      }`}
                    >
                      {isActive ? 'Đang áp dụng' : 'Áp dụng mẫu'}
                    </button>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Right Inspection & Live Manuscript Preview Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-[56%] lg:h-full overflow-hidden">
        {/* Top Action Bar */}
        <div className="bg-white border-b border-zinc-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-zinc-500">
              {selectedTemplate.code} · {selectedTemplate.country} · {selectedTemplate.audience}
            </div>
            <h2 className="text-base font-bold text-zinc-900 truncate">
              {selectedTemplate.name} ({selectedTemplate.subtitle})
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Direct Color <-> B&W Print-Safe Preview Switch */}
            <div
              className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-md"
              title="Chuyển đổi trực tiếp giữa bản xem màu và bản in trắng đen (B&W Print Safe) đồng bộ vào lệnh in PDF"
            >
              <button
                type="button"
                onClick={() => onApplyConfig({ printPurpose: 'screen-color' })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isBwPreview
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                Bản màu
              </button>
              <button
                type="button"
                onClick={() => onApplyConfig({ printPurpose: 'bw-photocopy' })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isBwPreview
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                In trắng đen (B&amp;W)
              </button>
            </div>

            {/* Inspect Mode Toggle */}
            <div className="flex items-center gap-0.5 p-0.5 bg-zinc-100 rounded-md">
              <button
                type="button"
                onClick={() => setInspectMode('live')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inspectMode === 'live'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Xem thử trên bản thảo
              </button>
              <button
                type="button"
                onClick={() => setInspectMode('specs')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inspectMode === 'specs'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Đặc tả chi tiết
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleApplyLayoutOnly(selectedTemplate)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Áp dụng cấu trúc khung & lưới của mẫu này nhưng giữ nguyên màu sắc và font chữ hiện tại của bạn"
            >
              <Sliders className="w-3.5 h-3.5" />
              Chỉ đổi bố cục
            </button>

            <button
              type="button"
              onClick={() => {
                handleApplyFullTemplate(selectedTemplate);
                onJumpToPreview();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#2B5B84] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isSelectedActive ? 'Mở trang dàn hiện tại' : 'Áp dụng & Mở trang dàn'}
            </button>
          </div>
        </div>

        {/* Template-specific fine options strip */}
        {(selectedTemplate.id === 'thailand' ||
          selectedTemplate.id === 'th-shortnote' ||
          selectedTemplate.id === 'th-comic-green' ||
          selectedTemplate.id === 'china-b' ||
          selectedTemplate.id === 'canada' ||
          selectedTemplate.id === 'usa' ||
          selectedTemplate.id === 'finland' ||
          selectedTemplate.id === 'denmark' ||
          selectedTemplate.id === 'belgium' ||
          selectedTemplate.id === 'brazil' ||
          selectedTemplate.id === 'switzerland' ||
          selectedTemplate.id === 'italy' ||
          selectedTemplate.id === 'netherlands' ||
          selectedTemplate.id === 'singapore') && (
          <div className="bg-slate-50 border-b border-zinc-200 px-5 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-700 shrink-0">
            {(selectedTemplate.id === 'thailand' ||
              selectedTemplate.id === 'th-shortnote' ||
              selectedTemplate.id === 'th-comic-green') && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-zinc-800">Nền giấy sổ tay:</span>
                {(
                  [
                    { id: 'dot-grid', label: 'Chấm bi (Dot-grid)' },
                    { id: 'grid', label: 'Ô ly mờ' },
                    { id: 'none', label: 'Giấy kem trơn' },
                  ] as const
                ).map((pat) => {
                  const active = (config.thailandGridPattern ?? 'dot-grid') === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => onApplyConfig({ thailandGridPattern: pat.id })}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                        active
                          ? 'bg-[#1E293B] text-white border-[#1E293B]'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {pat.label}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedTemplate.id === 'china-b' && (
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.chinaBQuickAnswerKey ?? true}
                  onChange={(e) =>
                    onApplyConfig({ chinaBQuickAnswerKey: e.target.checked })
                  }
                  className="rounded border-zinc-300 text-[#1D4ED8]"
                />
                <span>Hiện thanh phiếu trả lời nhanh cuối trang có câu trắc nghiệm</span>
              </label>
            )}

            {selectedTemplate.id === 'canada' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <Columns2 className="w-3.5 h-3.5 text-[#1E4D3B]" />
                <span>
                  Mẹo: Dùng thẻ <code className="font-mono bg-white px-1 border border-zinc-200 rounded">[Song ngữ]</code> với từng dòng <code className="font-mono bg-white px-1 border border-zinc-200 rounded">English | Tiếng Việt</code> để tạo khối đối chiếu 2 cột.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'usa' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <LayoutTemplate className="w-3.5 h-3.5 text-[#0F2942]" />
                <span>
                  Lưới 72% nội dung chính / 28% cột lề Cornell: các khung Ghi chú, Lưu ý, Mẹo tự động xếp gọn vào cột lề ngoài.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'finland' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <LayoutTemplate className="w-3.5 h-3.5 text-[#2A6F7B]" />
                <span>
                  Giàn giáo sư phạm Phần Lan: đầu chương hiển thị lộ trình 3 chặng, câu trắc nghiệm tự kèm thanh tự đánh giá 3 mức hiểu bài (○ ○ ○).
                </span>
              </div>
            )}

            {selectedTemplate.id === 'denmark' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <Columns2 className="w-3.5 h-3.5 text-[#3E5641]" />
                <span>
                  Lưới gallery Bắc Âu 68% / 32%: các khối Ghi chú / Định nghĩa tự đặt vào cột chú giải mở bên ngoài với ngoặc góc L-brackets mảnh.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'belgium' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <LayoutTemplate className="w-3.5 h-3.5 text-[#2B5B84]" />
                <span>
                  Chuẩn Ligne Claire Antwerp: toàn bộ khung chương, hộp ghi chú, ví dụ và bảng dùng viền mực đồng nhất 1.25pt không bóng mờ.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'brazil' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <Columns2 className="w-3.5 h-3.5 text-[#0E5A46]" />
                <span>
                  Lưới 5 cột bất đối xứng Cosac (78% / 22%): các khung Ghi chú &amp; Cảnh báo tự chuyển sang cột nhịp ngoài tạo điểm nhấn kiểu tạp chí.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'switzerland' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <Columns2 className="w-3.5 h-3.5 text-[#E11D2E]" />
                <span>
                  Lưới toán học Thụy Sĩ 72% / 28%: các hộp Ghi chú và chỉ mục mục lớn tự động sắp thẳng hàng vào cột lề kỹ thuật bên ngoài.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'italy' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <Columns2 className="w-3.5 h-3.5 text-[#B45338]" />
                <span>
                  Lưới kiến trúc Milanese Arch 75% / 25%: ghi chú biên tập và danh mục mục lớn nằm gọn trên trục mặt đứng bên ngoài.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'netherlands' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <Columns2 className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>
                  Lưới mô-đun Hà Lan 74% / 26%: các ghi chú &amp; chỉ mục tự gắn mã monospace ([01.A], [NOTE]) trong cột chỉ mục ngoài.
                </span>
              </div>
            )}

            {selectedTemplate.id === 'singapore' && (
              <div className="flex items-center gap-2 text-zinc-600">
                <LayoutTemplate className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>
                  Chuẩn sách luyện tập Singapore SAP: khối Ví dụ tự gắn tiêu đề Worked Example và câu trắc nghiệm kèm ô điểm [ 2 điểm ] có thể sửa trực tiếp.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Main Content View */}
        {inspectMode === 'live' ? (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Page Switcher & Zoom Strip */}
            <div className="px-5 py-2 bg-zinc-50 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="text-[11px] text-zinc-500 mr-1">Xem thử trang:</span>
                {samplePages.slice(0, 8).map((p, idx) => (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => setPreviewPageIdx(idx)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded tabular-nums cursor-pointer whitespace-nowrap ${
                      safePageIdx === idx
                        ? 'bg-[#1E3A5F] text-white'
                        : 'bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    {p.kind === 'cover' && p.fragments.length === 0
                      ? 'Trang bìa'
                      : `Trang ${p.folioNumber ?? p.pageNumber}`}
                  </button>
                ))}
                {samplePages.length > 8 && (
                  <span className="text-[11px] text-zinc-400">
                    +{samplePages.length - 8} trang
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-[11px] text-zinc-500">Thu phóng:</span>
                {[0.55, 0.68, 0.82].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPreviewZoom(z)}
                    className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded cursor-pointer ${
                      previewZoom === z
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white text-zinc-700 border border-zinc-200'
                    }`}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto p-6 flex justify-center items-start bg-zinc-200/70">
              {currentPreviewPage ? (
                <div className="flex flex-col items-center">
                  <BookPageRenderer
                    page={currentPreviewPage}
                    dimensions={previewPagination.dimensions}
                    config={previewConfig}
                    scale={previewZoom}
                    showGuides={false}
                  />
                </div>
              ) : (
                <div className="text-sm text-zinc-500 py-16">
                  Chưa có nội dung bản thảo để hiển thị xem trước.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 bg-zinc-50">
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Palette & Typography Summary */}
              <div className="bg-white border border-zinc-200 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900">
                      Hệ màu 6 mã HEX &amp; Phông chữ Việt hóa quy chuẩn
                    </h3>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Mã định danh: <code className="font-mono text-zinc-800">{selectedTemplate.id}</code> · Kiểm định tương phản trên nền giấy trắng &amp; thang độ xám B&amp;W (chuẩn ≥ 4.5:1).
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
                      <span>Bảng màu (Màu gốc / Thang độ xám B&amp;W)</span>
                      <span className="font-mono text-[10px]">WCAG</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          { key: 'background', label: 'Nền trang', hex: selectedTemplate.palette.background, checkContrast: false },
                          { key: 'primary', label: 'Chính (Primary)', hex: selectedTemplate.palette.primary, checkContrast: true },
                          { key: 'accent', label: 'Nhấn (Accent)', hex: selectedTemplate.palette.accent, checkContrast: true },
                          { key: 'surface', label: 'Nền hộp (Surface)', hex: selectedTemplate.palette.surface, checkContrast: false },
                          { key: 'border', label: 'Viền (Border)', hex: selectedTemplate.palette.border, checkContrast: false },
                          { key: 'text', label: 'Chữ chính (Text)', hex: selectedTemplate.palette.text, checkContrast: true },
                        ] as const
                      ).map((c) => {
                        const grayHex = hexToGrayscaleHex(c.hex);
                        const bgGray = hexToGrayscaleHex(selectedTemplate.palette.background);
                        const ratioColor = getHexContrastRatio(c.hex, selectedTemplate.palette.background);
                        const ratioBw = getHexContrastRatio(grayHex, bgGray);
                        const activeRatio = isBwPreview ? ratioBw : ratioColor;
                        return (
                          <div
                            key={c.key}
                            className="flex items-center gap-2 p-2 rounded border border-zinc-200 bg-zinc-50/60"
                          >
                            <div className="flex items-center shrink-0 rounded overflow-hidden border border-zinc-300">
                              <span
                                className="w-4 h-6 block"
                                style={{ backgroundColor: c.hex }}
                                title={`Màu gốc: ${c.hex}`}
                              />
                              <span
                                className="w-3 h-6 block border-l border-zinc-300/70"
                                style={{ backgroundColor: grayHex }}
                                title={`Quy đổi B&W: ${grayHex}`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-medium text-zinc-800 truncate">
                                {c.label}
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                  {isBwPreview ? grayHex : c.hex}
                                </span>
                                {c.checkContrast && (
                                  <span
                                    className={`text-[10px] font-mono tabular-nums font-semibold ${
                                      activeRatio >= 4.5 ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                    title={`Tỷ lệ tương phản với nền: ${activeRatio.toFixed(1)}:1`}
                                  >
                                    {activeRatio.toFixed(1)}:1
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-500">
                      Cặp Font Việt hóa (Google Fonts)
                    </div>
                    <div className="p-3.5 rounded border border-zinc-200 bg-zinc-50/60 space-y-3">
                      <div>
                        <div className="text-[11px] text-zinc-500">
                          Tiêu đề (Heading) · {selectedTemplate.typography.heading}
                        </div>
                        <div
                          className="text-base font-bold text-zinc-900 mt-0.5 leading-snug"
                          style={{ fontFamily: `'${selectedTemplate.fonts.heading}', sans-serif` }}
                        >
                          {selectedTemplate.fonts.heading} ({selectedTemplate.fonts.headingWeight}) — Giáo trình Học thuật
                        </div>
                      </div>
                      <div className="pt-2.5 border-t border-zinc-200">
                        <div className="text-[11px] text-zinc-500">
                          Nội dung chính (Body) · {selectedTemplate.typography.body}
                        </div>
                        <div
                          className="text-xs text-zinc-800 mt-1 leading-relaxed"
                          style={{ fontFamily: `'${selectedTemplate.fonts.body}', sans-serif` }}
                        >
                          {selectedTemplate.fonts.body} ({selectedTemplate.fonts.bodyWeight}): Hỗ trợ đầy đủ dấu tiếng Việt sắc nét (ă, â, đ, ê, ô, ơ, ư), tối ưu đọc hiểu dài giờ trên bản in lẫn PDF.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 7 Component Specs */}
              <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                    Đặc tả 7 thành phần cấu trúc trang ruột
                  </h3>
                  <span className="text-[11px] text-zinc-500 tabular-nums">7 mô-đun chuẩn</span>
                </div>
                <div className="divide-y divide-zinc-200">
                  {(
                    [
                      { key: 'pageGrid', label: '1. Cấu trúc lưới trang (pageGrid)', value: selectedTemplate.specs.pageGrid },
                      { key: 'chapterHeader', label: '2. Tiêu đề chương (chapterHeader)', value: selectedTemplate.specs.chapterHeader },
                      { key: 'calloutBox', label: '3. Hộp ghi chú & cảnh báo (calloutBox)', value: selectedTemplate.specs.calloutBox },
                      { key: 'vocabTable', label: '4. Bảng dữ liệu & từ vựng (vocabTable)', value: selectedTemplate.specs.vocabTable },
                      { key: 'exampleBlock', label: '5. Khối ví dụ (exampleBlock)', value: selectedTemplate.specs.exampleBlock },
                      { key: 'practiceBlock', label: '6. Bài tập & trắc nghiệm (practiceBlock)', value: selectedTemplate.specs.practiceBlock },
                      { key: 'headerFooter', label: '7. Đầu trang & Chân trang (headerFooter)', value: selectedTemplate.specs.headerFooter },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className="p-4 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-6">
                      <div className="sm:w-60 shrink-0 text-xs font-semibold text-zinc-900">
                        {item.label}
                      </div>
                      <div className="text-xs text-zinc-600 leading-relaxed flex-1">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* B&W Print-Safe Conversion Rules */}
              <div className="bg-white border border-zinc-900 rounded-lg p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Printer className="w-4 h-4 text-zinc-900" />
                    <h3 className="text-sm font-bold text-zinc-900">
                      Quy tắc chuyển đổi In trắng đen (printSafeRules · B&amp;W / Grayscale)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyConfig({
                        printPurpose: isBwPreview ? 'screen-color' : 'bw-photocopy',
                      });
                      setInspectMode('live');
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded border border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700 transition-colors cursor-pointer"
                  >
                    {isBwPreview ? 'Xem lại bản màu' : 'Thử ngay chế độ In B&W'}
                  </button>
                </div>
                <p className="text-xs text-zinc-700 leading-relaxed">
                  {selectedTemplate.printSafeRules}
                </p>
                <div className="mt-3 pt-3 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] text-zinc-600">
                  <div>
                    <span className="font-semibold text-zinc-900">Tương phản văn bản:</span> ≥ 4.5:1 trên thang độ xám (nền giấy trắng `#FFFFFF`).
                  </div>
                  <div>
                    <span className="font-semibold text-zinc-900">Phân tách không phụ thuộc màu:</span> Dùng nét đậm/đôi/đứt đoạn &amp; ký hiệu văn bản `[!]`, `★`, `01`.
                  </div>
                  <div>
                    <span className="font-semibold text-zinc-900">Đồng bộ @media print:</span> Tự áp dụng khi xuất PDF / in laser trực tiếp.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
