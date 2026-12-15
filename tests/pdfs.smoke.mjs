import { readFile } from 'node:fs/promises';

export async function checkPDFs(page, assert) {
  const home = page.url().split('#')[0];
  const upload = page.locator('.pdf-workspace input[type=file]');
  const button = name => page.getByRole('button', { name, exact: true });
  async function fixture(name, widths) {
    const bytes = await page.evaluate(async pageWidths => {
      const pdf = await globalThis.PDFLib.PDFDocument.create();
      for (const width of pageWidths) pdf.addPage([width, 400]);
      return Array.from(await pdf.save());
    }, widths);
    return { name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) };
  }
  async function downloadPages(label) {
    const [file] = await Promise.all([page.waitForEvent('download'), button(label).click()]);
    const bytes = await readFile(await file.path());
    return page.evaluate(async array => {
      const pdf = await globalThis.PDFLib.PDFDocument.load(new Uint8Array(array));
      return pdf.getPages().map(sheet => sheet.getWidth());
    }, Array.from(bytes));
  }

  await page.goto(home + '#merge');
  await upload.waitFor({ state: 'attached' });
  const first = await fixture('first.pdf', [211, 212, 213]);
  const second = await fixture('second.pdf', [317]);
  await upload.setInputFiles([first, second]);
  await button('Move second.pdf up').click();
  assert.deepEqual(await downloadPages('Merge and download'), [317, 211, 212, 213]);
  await button('Remove first.pdf').click();
  assert.equal(await button('Merge and download').isDisabled(), true);

  await page.goto(home + '#extract');
  const input = page.getByLabel('Pages to keep', { exact: true });
  await page.locator('.pdf-select').waitFor({ state: 'attached' });
  await upload.setInputFiles(first);
  await input.fill('1-4');
  assert.equal(await button('Extract and download').isDisabled(), true);
  await button('Odd pages').click();
  assert.equal(await input.inputValue(), '1, 3');
  await input.fill('3-2, 1, 1');
  assert.deepEqual(await downloadPages('Extract and download'), [213, 212, 211, 211]);
  await page.goto(home + '#home');
}
