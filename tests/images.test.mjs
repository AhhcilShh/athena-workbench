import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeToLimit, fitSize, maskBounds, imageSignature} from '../src/images.js';

test('Image scaling never enlarges or returns an empty dimension', () => {
  assert.deepEqual(fitSize(2400, 1600, 1200), [1200, 800]);
  assert.deepEqual(fitSize(600, 900, 1200), [600, 900]);
  assert.deepEqual(fitSize(1, 8000, 64), [1, 64]);
});

test('Image signature checks do not trust file extensions', () => {
  assert.equal(imageSignature([255,216,255]), 'JPEG');
  assert.equal(imageSignature([137,80,78,71,13,10,26,10]), 'PNG');
  assert.equal(imageSignature(Buffer.from('RIFF1234WEBP')), 'WebP');
  assert.throws(() => imageSignature(Buffer.from('<svg></svg>')), /Choose a JPEG/);
});

test('Masks cover all boundary pixels in either drag direction', () => {
  const a = {x:30.4,y:4.9}, b = {x:1.5,y:16.1};
  assert.deepEqual(maskBounds(a,b,50,50), [1,4,30,13]);
  assert.deepEqual(maskBounds(b,a,50,50), [1,4,30,13]);
  assert.deepEqual(maskBounds({x:-3,y:4},{x:64,y:90},20,30), [0,4,20,26]);
  assert.equal(maskBounds(a,a,50,50), null);
  assert.equal(maskBounds(a,b,1,1), null);
});

test('Compression selects a high-quality fit before changing dimensions', async () => {
  const encode = async (w,h,q) => ({size:Math.ceil(w*h*q),q});
  const {width,height,blob} = await encodeToLimit(1000, 500, 300000, encode);
  assert.deepEqual([width,height],[1000,500]);
  assert.ok(blob.size <= 300000 && blob.q > 0.59);
  const small = await encodeToLimit(1000,500,50000,encode);
  assert.ok(small.width < 1000 && small.blob.size <= 50000);
  const large = await encodeToLimit(1000,500,1000000,encode);
  assert.equal(large.blob.q,0.96);
});

test('Compression refuses impossible or invalid limits', async () => {
  const oversized = async () => ({size:4000});
  await assert.rejects(encodeToLimit(600,600,500,oversized), /cannot fit/);
  await assert.rejects(encodeToLimit(600,600,NaN,oversized), /Invalid/);
});
