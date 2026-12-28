import { describe, expect, it } from 'vitest';
import { TOPICS } from '../../src/guide/topics';

describe('pool guide', () => {
  it('has unique topics that all say something', () => {
    const all = TOPICS.flatMap((g) => g.topics);
    expect(all).toHaveLength(26);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const t of all) for (const x of t.text) expect(x.length, t.id).toBeGreaterThan(40);
  });
});
