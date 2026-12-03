import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRichTextStyle, readRichTextRanges, reconcileRichTextRanges, richTextSegments } from '../src/utils/richText.ts';

test('rich text formatting applies only to the selected characters', () => {
  const ranges = applyRichTextStyle([], 2, 6, { color: '#9ccbff', bold: true });
  assert.deepEqual(richTextSegments('abcdefgh', ranges), [
    { start: 0, end: 2, text: 'ab', style: {} },
    { start: 2, end: 6, text: 'cdef', style: { color: '#9ccbff', bold: true, italic: undefined, backgroundColor: undefined, size: undefined } },
    { start: 6, end: 8, text: 'gh', style: {} },
  ]);
});

test('clearing a partial selection preserves formatting outside it', () => {
  const original = [{ start: 0, end: 10, color: '#ffffff' }];
  assert.deepEqual(applyRichTextStyle(original, 3, 7, null), [
    { start: 0, end: 3, color: '#ffffff' },
    { start: 7, end: 10, color: '#ffffff' },
  ]);
});

test('adding another effect preserves existing selected color', () => {
  assert.deepEqual(applyRichTextStyle([{ start: 0, end: 5, color: '#9ccbff' }], 0, 5, { italic: true }), [{ start: 0, end: 5, color: '#9ccbff', italic: true }]);
});

test('invalid stored ranges are ignored or clamped to the text', () => {
  assert.deepEqual(readRichTextRanges({ richTextRanges: [{ start: -4, end: 99, italic: true }, { start: 3, end: 3, bold: true }] }, 5), [{ start: 0, end: 5, italic: true }]);
});

test('editing plain text shifts later formatting and removes replaced formatting', () => {
  assert.deepEqual(reconcileRichTextRanges('hello world', 'hello brave world', [{ start: 6, end: 11, bold: true }]), [{ start: 12, end: 17, bold: true }]);
  assert.deepEqual(reconcileRichTextRanges('hello world', 'hello earth', [{ start: 6, end: 11, bold: true }]), []);
});
