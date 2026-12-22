import { describe, expect, it } from 'vitest';
import { moveBy } from '../../../src/domain/order';

describe('moveBy', () => {
  it('moves up and down by one place', () => {
    expect(moveBy(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveBy(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
  });
  it('refuses to move past either end or an unknown id', () => {
    expect(moveBy(['a', 'b'], 'a', -1)).toBeNull();
    expect(moveBy(['a', 'b'], 'b', 1)).toBeNull();
    expect(moveBy(['a', 'b'], 'z', 1)).toBeNull();
  });
  it('does not change the input', () => {
    const ids = ['a', 'b', 'c'];
    moveBy(ids, 'c', -1);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
});
