import {readFile} from 'node:fs/promises';

export async function checkAccess(page, assert) {
  async function visit(route) {
    await page.goto(new URL('#' + route, page.url()).href);
    await page.locator('body[data-view="' + route + '"]').waitFor();
  }
  const button = name => page.getByRole('button', {name, exact:true});
  await visit('reader');
  await page.getByLabel('Text to read').fill('Baca <b>sekarang</b>\nA second line.');
  await button('Open reader').click();
  await page.getByRole('combobox', {name:'Text size', exact:true}).selectOption('large');
  await page.getByRole('combobox', {name:'Line spacing', exact:true}).selectOption('wide');
  const article = page.getByRole('article', {name:'Reading text'});
  assert.equal(await article.getAttribute('data-size'), 'large');
  assert.equal(await article.getAttribute('data-spacing'), 'wide');
  assert.equal(await article.locator('b').count(), 0);
  assert.match(await article.innerText(), /<b>sekarang<\/b>/);
  await button('Edit text').click();
  assert.match(await page.getByLabel('Text to read').inputValue(), /second line/);

  await visit('captions');
  const upload = page.locator('.acc-file');
  await upload.setInputFiles({name:'sample.srt', mimeType:'text/plain', buffer:Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nSelamat pagi!')});
  const preview = page.getByLabel('Output preview');
  await page.locator('.acc-preview').filter({hasText:'Selamat pagi'}).waitFor();
  await page.getByLabel('Export format').selectOption('vtt');
  await page.getByLabel('Shift in seconds').fill('0.125');
  assert.match(await preview.textContent(), /00:00:01\.125 --> 00:00:02\.125/);
  await page.getByLabel('Shift in seconds').fill('-2');
  assert.equal(await button('Download VTT').isEnabled(), false);
  await page.getByLabel('Export format').selectOption('txt');
  const download = page.waitForEvent('download');
  await button('Download TXT').click();
  assert.equal(await readFile(await (await download).path(), 'utf8'), 'Selamat pagi!\n');
  await visit('home');
}
