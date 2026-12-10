import { describe, expect, it } from 'vitest';
import { shortcutKeys } from './Tooltip';

// Node's navigator is not a Mac, so these are the Windows and Linux words.
describe('shortcutKeys', () => {
  it('names each key of the first shortcut', () => {
    expect(shortcutKeys('Control+K')).toEqual(['Ctrl', 'K']);
    expect(shortcutKeys('Control+Enter')).toEqual(['Ctrl', 'Enter']);
    expect(shortcutKeys('Shift+ArrowLeft ArrowRight')).toEqual(['Shift', '←']);
  });
  it('capitalises a letter and keeps a symbol', () => {
    expect(shortcutKeys('s')).toEqual(['S']);
    expect(shortcutKeys('/')).toEqual(['/']);
  });
  it('has nothing for no shortcut', () => {
    expect(shortcutKeys(null)).toEqual([]);
  });
});
