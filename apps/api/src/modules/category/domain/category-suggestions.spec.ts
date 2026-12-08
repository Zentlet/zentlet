import { describe, expect, it } from 'vitest';

import { sanitizeCategorySuggestions } from './category-suggestions';

describe('sanitizeCategorySuggestions', () => {
  it('drops non-emoji, composed-emoji, gray and repeated suggestions and keeps at most 4', () => {
    const sanitized = sanitizeCategorySuggestions([
      { icon: '🍔', color: '#FDDCC4' },
      { icon: '🍔', color: '#CFF0D6' },
      { icon: 'food', color: '#CFF0D6' },
      { icon: '👍🏽', color: '#CFF0D6' },
      { icon: '🍕', color: '#EEEEEE' },
      { icon: '🥗', color: '#CFF0D6' },
      { icon: '🍜', color: '#F9D5DF' },
      { icon: '🌮', color: '#FCE8B2' },
      { icon: '🍣', color: '#CFE3F7' },
    ]);

    expect(sanitized?.map((suggestion) => suggestion.icon)).toEqual(['🍔', '🥗', '🍜', '🌮']);
  });

  it('moves a saturated color into the pastel range and keeps pastel colors as they are', () => {
    const [saturated, pastel] = sanitizeCategorySuggestions([
      { icon: '🍔', color: '#FF0000' },
      { icon: '🥗', color: '#CFF0D6' },
    ]) ?? [];

    expect(saturated?.color).toMatch(/^#[0-9A-F]{6}$/);
    expect(saturated?.color).not.toBe('#FF0000');
    expect(pastel?.color).toBe('#CFF0D6');
  });

  it('returns null when nothing valid is left or nothing was sent', () => {
    expect(sanitizeCategorySuggestions([{ icon: 'x', color: '#000000' }])).toBeNull();
    expect(sanitizeCategorySuggestions(null)).toBeNull();
    expect(sanitizeCategorySuggestions(undefined)).toBeNull();
  });
});
