import {readFile} from 'node:fs/promises';

export async function checkImages(page, assert) {
  async function openRoute(route) {
    await page.goto(new URL('#' + route, page.url()).href);
    await page.locator('body[data-view="' + route + '"]').waitFor();
  }
  const el = key => page.locator('[data-image="' + key + '"]');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 320, 240);
    ctx.fillStyle = 'red';
    ctx.fillRect(80, 60, 100, 60);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const fixture = {name:'sample.png', mimeType:'image/png', buffer:Buffer.from(png,'base64')};
  const exportBytes = async () => {
    const pending = page.waitForEvent('download');
    await el('download').click();
    return readFile(await (await pending).path());
  };
  await openRoute('compress');
  await el('file').setInputFiles(fixture);
  await el('preview').waitFor();
  await el('kb').fill('5');
  await el('run').click();
  await el('result').waitFor();
  const jpeg = await exportBytes();
  assert.equal(jpeg[0], 255);
  assert.equal(jpeg[1], 216);
  assert.ok(jpeg.length <= 5000);
  await el('kb').fill('3');
  assert.equal(await el('download').isEnabled(), false);

  await openRoute('redact');
  await el('file').setInputFiles(fixture);
  await el('preview').waitFor();
  await el('preview').scrollIntoViewIfNeeded();
  const bounds = await el('preview').boundingBox();
  await page.mouse.move(bounds.x + 0.2 * bounds.width, bounds.y + 0.2 * bounds.height);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 0.7 * bounds.width, bounds.y + 0.7 * bounds.height);
  await page.mouse.up();
  assert.equal(await el('count').innerText(), '1 area');
  const masked = await exportBytes();
  const samples = await page.evaluate(async value => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + value;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [img.width,img.height,...ctx.getImageData(100,100,1,1).data,...ctx.getImageData(2,2,1,1).data];
  }, masked.toString('base64'));
  assert.deepEqual(samples, [320,240,0,0,0,255,255,255,255,255]);
  await el('undo').click();
  assert.equal(await el('download').isEnabled(), false);
  await el('manual').locator('summary').click();
  await el('manual').getByLabel('Width').fill('10');
  await el('manual').getByLabel('Height').fill('10');
  await el('add').click();
  assert.equal(await el('count').innerText(), '1 area');
  await el('clear').click();
  assert.equal(await el('download').isEnabled(), false);
  await openRoute('home');
}
