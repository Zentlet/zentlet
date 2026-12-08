import type { CategoryIconSuggestion } from './category';

const MAX_SUGGESTIONS = 4;
const PASTEL_LIGHTNESS_RANGE = [0.84, 0.92] as const;
const PASTEL_SATURATION_RANGE = [0.4, 0.95] as const;
const GRAY_MAX_SATURATION = 0.08;

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const COMPOSED_EMOJI = /‍|[\u{1F3FB}-\u{1F3FF}]|[\u{1F1E6}-\u{1F1FF}]/u;
const SIX_DIGIT_HEX = /^#?([0-9a-f]{6})$/i;

function isSimpleEmoji(value: string): boolean {
  const text = value.trim();
  return [...graphemeSegmenter.segment(text)].length === 1 && PICTOGRAPHIC.test(text) && !COMPOSED_EMOJI.test(text);
}

function clamp(value: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, value));
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const position = (offset + hue / 30) % 12;
    const value = lightness - chroma * Math.max(-1, Math.min(position - 3, 9 - position, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase();
}

function toPastel(hex: string): string | null {
  const match = SIX_DIGIT_HEX.exec(hex.trim());
  if (!match) {
    return null;
  }

  const digits = match[1];
  const [red, green, blue] = [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16) / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  if (saturation < GRAY_MAX_SATURATION) {
    return null;
  }

  const hueSextant =
    max === red ? ((green - blue) / delta + 6) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  return hslToHex(
    hueSextant * 60,
    clamp(saturation, PASTEL_SATURATION_RANGE),
    clamp(lightness, PASTEL_LIGHTNESS_RANGE),
  );
}

export function sanitizeCategorySuggestions(
  suggestions: readonly CategoryIconSuggestion[] | null | undefined,
): CategoryIconSuggestion[] | null {
  const seenIcons = new Set<string>();
  const sanitized: CategoryIconSuggestion[] = [];

  for (const suggestion of suggestions ?? []) {
    const icon = suggestion.icon.trim();
    const color = toPastel(suggestion.color);
    if (!color || !isSimpleEmoji(icon) || seenIcons.has(icon)) {
      continue;
    }
    seenIcons.add(icon);
    sanitized.push({ icon, color });
    if (sanitized.length === MAX_SUGGESTIONS) {
      break;
    }
  }

  return sanitized.length > 0 ? sanitized : null;
}
