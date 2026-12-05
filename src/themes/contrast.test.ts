import { describe, expect, it } from 'vitest';
import { checkAll } from './contrast';

describe('kontras WCAG AA semua tema', () => {
  it('tidak ada pasangan di bawah 4.5:1', () => {
    expect(checkAll()).toEqual([]);
  });
});
