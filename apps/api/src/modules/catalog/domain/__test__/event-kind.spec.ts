import { describe, expect, it } from 'vitest';
import { classify } from '@/modules/catalog/domain/event-kind.js';
import { errorCode } from '@test/unit/domain-error.js';

describe('what an event is', () => {
  it('takes the category from the type', () => {
    expect(classify({ type: 'treks' })).toEqual({
      type: 'treks',
      category: 'outdoors',
      suggestedType: null,
    });
    expect(classify({ type: 'treks', category: 'outdoors' })).toEqual({
      type: 'treks',
      category: 'outdoors',
      suggestedType: null,
    });
  });

  it('takes a category alone, as before there were types', () => {
    expect(classify({ category: 'music' })).toEqual({
      type: null,
      category: 'music',
      suggestedType: null,
    });
    expect(classify({})).toEqual({ type: null, category: 'other', suggestedType: null });
  });

  it('keeps a word of the organizer when no type fits', () => {
    expect(classify({ suggestedType: 'Kite flying' })).toEqual({
      type: null,
      category: 'other',
      suggestedType: 'Kite flying',
    });
  });

  it('refuses two answers that contradict each other', () => {
    expect(errorCode(() => classify({ type: 'garba', category: 'dance' }))).toBe(
      'event.wrong_category',
    );
    expect(errorCode(() => classify({ type: 'garba', suggestedType: 'Garba' }))).toBe(
      'event.type_and_suggestion',
    );
    // Whoever calls it something of their own stands under no category
    expect(errorCode(() => classify({ category: 'music', suggestedType: 'Kite flying' }))).toBe(
      'event.wrong_category',
    );
    expect(classify({ category: 'other', suggestedType: 'Kite flying' })).toMatchObject({
      category: 'other',
    });
  });
});
