import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePages, pagePreset, outputFilename, assemblePDF } from '../src/pdfs.js';

test('PDF selection preserves ordering, repetitions, descending ranges and spacing', () => {
  assert.deepEqual(parsePages('4, 3-1, 2, 5 – 6, 1-1', 6), [4, 3, 2, 1, 2, 5, 6, 1]);
});

test('PDF selection catches malformed ranges and rejects missing or out-of-range pages', () => {
  for (const text of ['', '5-', '0', '-1', '7-4', '1.5', '1,', '2..4', '1 2', '1-2-3']) {
    assert.throws(() => parsePages(text, 6));
  }
  assert.throws(() => parsePages('1', 0));
  assert.throws(() => parsePages('1-1000,1', 1000), /output/);
});

test('PDF presets choose the correct pages for odd and even counts', () => {
  assert.deepEqual(parsePages(pagePreset('odd', 5), 5), [1, 3, 5]);
  assert.deepEqual(parsePages(pagePreset('even', 6), 6), [2, 4, 6]);
  assert.deepEqual(parsePages(pagePreset('reverse', 3), 3), [3, 2, 1]);
  assert.deepEqual(parsePages(pagePreset('all', 1), 1), [1]);
  assert.equal(pagePreset('even', 1), '');
});

test('PDF download names have a single extension and no path separators', () => {
  assert.equal(outputFilename('Book.PDF.pdf'), 'Book.pdf');
  assert.equal(outputFilename('A/B:C'), 'A_B_C.pdf');
  assert.equal(outputFilename('NUL.pdf'), '_NUL.pdf');
  assert.throws(() => outputFilename(' .pdf'));
});

test('PDF round trip combines real documents and preserves reordered and repeated pages', async () => {
  await import('../src/vendor/pdf-lib.js');
  const { PDFDocument } = globalThis.PDFLib;
  async function source(...widths) {
    const original = await PDFDocument.create();
    for (const width of widths) original.addPage([width, 400]);
    return { pdf: await PDFDocument.load(await original.save()) };
  }
  async function widths(bytes) {
    const result = await PDFDocument.load(bytes);
    return result.getPages().map(page => page.getWidth());
  }
  const a = await source(221, 222, 223);
  const b = await source(310);
  const merged = await assemblePDF(PDFDocument, [b, a]);
  const selected = await assemblePDF(PDFDocument, [a], [3, 1, 3]);
  assert.deepEqual(await widths(merged), [310, 221, 222, 223]);
  assert.deepEqual(await widths(selected), [223, 221, 223]);
  assert.equal(a.pdf.getPageCount(), 3);
});
