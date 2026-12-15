export async function checkOffline(page, assert) {
  const home = page.url().split('#')[0];
  const button = label => page.getByRole('button', { name: label, exact: true });
  const status = button('Available offline');
  await button('Save for offline').click();
  await status.waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const before = await page.evaluate(() => localStorage.getItem('athena-workbench:v1'));
  try {
    await page.context().setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await status.waitFor();
    await page.goto(home + '#merge');
    await page.locator('.pdf-workspace input[type=file]').waitFor({ state: 'attached' });
    assert.equal(await page.evaluate(() => typeof globalThis.PDFLib?.PDFDocument), 'function');
  } finally {
    await page.context().setOffline(false);
  }
  await status.click();
  await button('Save for offline').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('athena-workbench:v1')), before);
  const remains = await page.evaluate(async () => (await caches.keys())
    .some(name => name.startsWith('athena-workbench:offline:' + new URL('.', location.href).href + ':')));
  assert.equal(remains, false);
  await page.goto(home + '#home');
}
