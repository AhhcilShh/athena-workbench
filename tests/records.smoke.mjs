import { readFile } from 'node:fs/promises';

export async function checkRecords(page, assert) {
  const base = page.url().split('#')[0];
  const field = name => page.locator('#rec-' + name);
  await page.goto(base + '#compare');
  await field('example').click();
  assert.equal(await field('output').inputValue(), 'INV-0041\nINV-0044');
  await field('common').click();
  assert.equal(await field('output').inputValue(), 'INV-0042\nINV-0043');
  await field('unique').uncheck();
  await field('onlyA').click();
  assert.equal(await field('output').inputValue(), 'INV-0041\nINV-0043\nINV-0044');
  const report = page.waitForEvent('download');
  await field('report').click();
  assert.match(await readFile(await (await report).path(), 'utf8'), /"Only in B","INV-0045"/);

  await page.goto(base + '#batch');
  await field('template').fill('Hello {{Name}}');
  await field('file').setInputFiles({
    name: 'local.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Name,Room\nAyu,A1\nDimas,B2')
  });
  await field('next').click();
  assert.equal(await field('preview').inputValue(), 'Hello Dimas');
  await field('template').press('End');
  await page.getByRole('button', { name: '{{Room}}', exact: true }).click();
  assert.equal(await field('preview').inputValue(), 'Hello DimasB2');
  const letters = page.waitForEvent('download');
  await field('text').click();
  assert.match(await readFile(await (await letters).path(), 'utf8'), /Hello AyuA1[\s\S]*Hello DimasB2/);
  await field('template').fill('Hello {{Unknown}}');
  assert.equal(await field('text').isEnabled(), false);
  await page.goto(base + '#home');
}
