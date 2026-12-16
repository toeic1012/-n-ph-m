import React from 'react';
import { DEFAULT_MONO_CSS, IPA_FONT_CSS } from '../data/presets';

export interface TextRun {
  text: string;
  bold: boolean;
  italic?: boolean;
  color?: string;
  isIpa?: boolean;
  isCode?: boolean;
  isLineBreak?: boolean;
  blankNumber?: string;
  insertMarker?: string;
  checkbox?: 'checked' | 'unchecked';
}

const IPA_CHAR_REGEX = /[\u0250-\u02AF\u02B0-\u02FFˈˌːθðʃʒŋæɑɒɔəɛɜɪʊʌ]/;

function splitIpaAndCode(
  text: string,
  bold: boolean,
  color: string | undefined,
  ipaFontEnabled: boolean,
  italic = false
): TextRun[] {
  if (!text) return [];
  const out: TextRun[] = [];
  // Match:
  // 1: <br>, <br/>, [br], newline
  // 2: [blank:139]
  // 3: [___139___]
  // 4: [ins:1]..[ins:4]
  // 5: — [1] — or -- [1] --
  // 6: standalone [1]..[4] (when preceded by start/space/open-punct and followed by end/space/punct)
  // 7: checkbox [x] / [X] / [ ]
  // 8: [IPA: ...]
  // 9: `code`
  // 10: /ipa_with_phonetics/
  const subRegex =
    /(<\/?br\s*\/?>|\[br\]|\r?\n)|\[blank:\s*([^\]]+)\]|\[_{2,}\s*([^\s_\]]+)\s*_{2,}\]|\[ins:\s*([1-4])\]|(?:—|–|--)\s*\[([1-4])\]\s*(?:—|–|--)|(?<=^|[\s("“])\[([1-4])\](?=$|[\s.,;!?)"”])|(\[(?:x|X| )\])|\[IPA:\s*([^\]]+)\]|`([^`]+)`|(\/[^\s/\n<>`[\]](?:[^/\n<>`[\]]{0,38}[^\s/\n<>`[\]])?\/)/gi;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = subRegex.exec(text)) !== null) {
    if (m.index > last) {
      out.push({ text: text.slice(last, m.index), bold, italic, color });
    }
    if (m[1] !== undefined) {
      out.push({ text: '\n', bold: false, isLineBreak: true });
    } else if (m[2] !== undefined) {
      const num = m[2].trim().replace(/\.$/, '');
      out.push({ text: num, bold, italic, color, blankNumber: num });
    } else if (m[3] !== undefined) {
      const num = m[3].trim().replace(/\.$/, '');
      out.push({ text: num, bold, italic, color, blankNumber: num });
    } else if (m[4] !== undefined || m[5] !== undefined || m[6] !== undefined) {
      const num = (m[4] || m[5] || m[6]).trim();
      out.push({ text: `— [${num}] —`, bold: true, italic: false, color, insertMarker: num });
    } else if (m[7] !== undefined) {
      const checked = m[7].toLowerCase() === '[x]';
      out.push({
        text: checked ? '☑' : '☐',
        bold,
        italic,
        color,
        checkbox: checked ? 'checked' : 'unchecked',
      });
    } else if (m[8] !== undefined) {
      out.push({ text: m[8].trim(), bold, italic, color, isIpa: ipaFontEnabled });
    } else if (m[9] !== undefined) {
      out.push({ text: m[9], bold, italic, color, isCode: true });
    } else if (m[10] !== undefined) {
      const candidate = m[10];
      if (ipaFontEnabled && IPA_CHAR_REGEX.test(candidate)) {
        out.push({ text: candidate, bold, italic, color, isIpa: true });
      } else {
        // Not a valid IPA transcription: emit only the leading '/' and rewind
        // so inline markers (<br>, `code`, real /IPA/) inside are never swallowed.
        out.push({ text: '/', bold, italic, color });
        subRegex.lastIndex = m.index + 1;
        last = m.index + 1;
        continue;
      }
    }
    last = m.index + m[0].length;
  }

  if (last < text.length) {
    out.push({ text: text.slice(last), bold, italic, color });
  }
  return out.length > 0 ? out : [{ text, bold, italic, color }];
}

function splitItalicAndSub(
  text: string,
  bold: boolean,
  color: string | undefined,
  ipaFontEnabled: boolean
): TextRun[] {
  if (!text) return [];
  // Match *italic* safely: not preceded/followed by *, opening * not followed by space, closing * not preceded by space
  const italicRegex = /(?<!\*)\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g;
  const out: TextRun[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = italicRegex.exec(text)) !== null) {
    if (m.index > last) {
      out.push(...splitIpaAndCode(text.slice(last, m.index), bold, color, ipaFontEnabled, false));
    }
    out.push(...splitIpaAndCode(m[1], bold, color, ipaFontEnabled, true));
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    out.push(...splitIpaAndCode(text.slice(last), bold, color, ipaFontEnabled, false));
  }
  return out.length > 0 ? out : splitIpaAndCode(text, bold, color, ipaFontEnabled, false);
}

/**
 * Parses **bold**, *italic*, [color:#HEX]...[/color], [blank:139], [___139___], [ins:1] / — [1] — / [1], [x]/[ ], [IPA: ...], /IPA/, `code`, and <br>/[br] inline formatting markers.
 */
export function parseInlineRuns(
  input: string,
  ipaFontEnabled = true
): TextRun[] {
  const runs: TextRun[] = [];
  const tokenRegex =
    /\[color:(#[0-9a-fA-F]{3,8})\]([\s\S]*?)\[\/color\]|\*\*([\s\S]+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      runs.push(
        ...splitItalicAndSub(
          input.slice(lastIndex, match.index),
          false,
          undefined,
          ipaFontEnabled
        )
      );
    }
    if (match[1] !== undefined) {
      const hex = match[1];
      const inner = match[2];
      const boldRegex = /\*\*([\s\S]+?)\*\*/g;
      let innerLast = 0;
      let bMatch: RegExpExecArray | null;
      while ((bMatch = boldRegex.exec(inner)) !== null) {
        if (bMatch.index > innerLast) {
          runs.push(
            ...splitItalicAndSub(
              inner.slice(innerLast, bMatch.index),
              false,
              hex,
              ipaFontEnabled
            )
          );
        }
        runs.push(...splitItalicAndSub(bMatch[1], true, hex, ipaFontEnabled));
        innerLast = bMatch.index + bMatch[0].length;
      }
      if (innerLast < inner.length) {
        runs.push(
          ...splitItalicAndSub(inner.slice(innerLast), false, hex, ipaFontEnabled)
        );
      }
    } else if (match[3] !== undefined) {
      const inner = match[3];
      const colorRegex = /\[color:(#[0-9a-fA-F]{3,8})\]([\s\S]*?)\[\/color\]/g;
      let innerLast = 0;
      let cMatch: RegExpExecArray | null;
      while ((cMatch = colorRegex.exec(inner)) !== null) {
        if (cMatch.index > innerLast) {
          runs.push(
            ...splitItalicAndSub(
              inner.slice(innerLast, cMatch.index),
              true,
              undefined,
              ipaFontEnabled
            )
          );
        }
        runs.push(
          ...splitItalicAndSub(cMatch[2], true, cMatch[1], ipaFontEnabled)
        );
        innerLast = cMatch.index + cMatch[0].length;
      }
      if (innerLast < inner.length) {
        runs.push(
          ...splitItalicAndSub(
            inner.slice(innerLast),
            true,
            undefined,
            ipaFontEnabled
          )
        );
      }
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < input.length) {
    runs.push(
      ...splitItalicAndSub(
        input.slice(lastIndex),
        false,
        undefined,
        ipaFontEnabled
      )
    );
  }

  return runs.length > 0 ? runs : [{ text: input, bold: false }];
}

export function renderInlineReact(
  input: string,
  defaultBoldColor?: string,
  ipaFontEnabled = true,
  monoCss = DEFAULT_MONO_CSS,
  boldBgGradient?: string,
  scale = 1
): React.ReactNode {
  const runs = parseInlineRuns(input, ipaFontEnabled);
  if (
    runs.length === 1 &&
    !runs[0].bold &&
    !runs[0].italic &&
    !runs[0].color &&
    !runs[0].isIpa &&
    !runs[0].isCode &&
    !runs[0].isLineBreak &&
    !runs[0].blankNumber &&
    !runs[0].insertMarker &&
    !runs[0].checkbox
  ) {
    return runs[0].text;
  }
  return runs.map((run, i) => {
    if (run.isLineBreak) {
      return React.createElement('br', { key: i });
    }
    if (run.insertMarker) {
      return React.createElement(
        'span',
        {
          key: i,
          style: {
            display: 'inline-block',
            whiteSpace: 'nowrap',
            fontWeight: 700,
            letterSpacing: '0.01em',
            margin: `0 ${Math.max(1.5, Math.round(2.5 * scale * 10) / 10)}px`,
            color: run.color || undefined,
          },
        },
        `— [${run.insertMarker}] —`
      );
    }
    if (run.checkbox) {
      return React.createElement(
        'span',
        {
          key: i,
          style: {
            display: 'inline-block',
            fontSize: '1.08em',
            lineHeight: 1,
            verticalAlign: '-0.06em',
            marginRight: `${Math.max(2, Math.round(3 * scale))}px`,
            fontWeight: 600,
            color: run.color || undefined,
          },
        },
        run.checkbox === 'checked' ? '☑' : '☐'
      );
    }
    if (run.blankNumber) {
      const widthPx = Math.round(66 * scale);
      const borderW = Math.max(0.8, 1.15 * scale);
      const marginX = Math.max(1.5, Math.round(3 * scale * 10) / 10);
      return React.createElement(
        'span',
        {
          key: i,
          style: {
            display: 'inline-block',
            position: 'relative',
            width: `${widthPx}px`,
            height: '0.88em',
            verticalAlign: 'baseline',
            borderBottom: `${borderW}px solid currentColor`,
            margin: `0 ${marginX}px`,
            lineHeight: 1,
            color: run.color || undefined,
          },
        },
        React.createElement(
          'span',
          {
            style: {
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: `${Math.max(0.5, 1.2 * scale)}px`,
              textAlign: 'center',
              fontSize: '0.76em',
              fontWeight: 700,
              lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '0.01em',
              whiteSpace: 'nowrap',
            },
          },
          `${run.blankNumber}.`
        )
      );
    }
    if (!run.bold && !run.italic && !run.color && !run.isIpa && !run.isCode) return run.text;
    const style: React.CSSProperties = {};
    if (run.color) {
      style.color = run.color;
    } else if (run.bold && defaultBoldColor) {
      style.color = defaultBoldColor;
    }
    if (run.bold) {
      style.fontWeight = 700;
      if (boldBgGradient) {
        style.background = boldBgGradient;
        style.padding = '0 2px';
        style.borderRadius = '2px';
      }
    }
    if (run.italic) {
      style.fontStyle = 'italic';
    }
    if (run.isIpa) {
      style.fontFamily = IPA_FONT_CSS;
      style.letterSpacing = '0.01em';
    } else if (run.isCode) {
      style.fontFamily = monoCss;
      style.fontSize = '0.92em';
    }
    return React.createElement('span', { key: i, style }, run.text);
  });
}

export function stripFormattingMarkers(input: string): string {
  return input
    .replace(/<br\s*\/?>|\[br\]/gi, '\n')
    .replace(/\[blank:\s*([^\]]+)\]/gi, '__________')
    .replace(/\[_{2,}\s*([^\s_\]]+)\s*_{2,}\]/g, '__________')
    .replace(/\[ins:\s*([1-4])\]/gi, '— [$1] —')
    .replace(/\[x\]/gi, '☑')
    .replace(/\[ \]/g, '☐')
    .replace(/\[color:#[0-9a-fA-F]{3,8}\]([\s\S]*?)\[\/color\]/g, '$1')
    .replace(/\[IPA:\s*([^\]]+)\]/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/(?<!\*)\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g, '$1');
}
