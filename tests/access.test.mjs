import test from 'node:test';
import assert from 'node:assert/strict';
import {convertCaptions, parseCaptions, speechChunks, localVoices} from '../src/access.js';

const srt = '1\r\n00:00:01,005 --> 00:00:03,010\r\n<b>Ready</b>\r\nfor work?\r\n\r\n2\r\n00:00:59,980 --> 00:01:02,000\r\nLet’s go!\r\n';
const vtt = '\uFEFFWEBVTT\nKind: captions\n\nNOTE Test\nmetadata\n\nclip-a\n00:01.005 --> 00:03.010 align:start\n<v Alex>Ready\nfor work?\n\nclip-b\n00:59.980 --> 01:02.000\nLet’s go!\n';

test('WebVTT metadata and SRT formatting normalize to the same cues', () => {
  assert.deepEqual(parseCaptions(vtt), parseCaptions(srt));
  assert.deepEqual(parseCaptions(srt)[0], {start:1005, end:3010, text:'Ready\nfor work?'});
});

test('Subtitle times shift across minutes and reach zero exactly', () => {
  const cues = parseCaptions(srt);
  assert.match(convertCaptions(cues, 'vtt', 0.025), /00:01:00\.005 --> 00:01:02\.025/);
  assert.match(convertCaptions(cues, 'srt', -1.005), /00:00:00,000 --> 00:00:02,005/);
  assert.equal(cues[0].start, 1005);
  assert.throws(() => convertCaptions(cues, 'srt', -1.006), /before zero/);
  for (const n of [NaN, Infinity, 86401, 0.0015]) assert.throws(() => convertCaptions(cues, 'vtt', n), /shift/);
});

test('Subtitles round trip through SRT and WebVTT without changing cue text', () => {
  const cues = parseCaptions('00:00:00,200 --> 00:00:02,050\n2 < 3 &amp; 4 &gt; 1\nTentu.');
  for (const format of ['srt', 'vtt']) {
    assert.deepEqual(parseCaptions(convertCaptions(cues, format)), cues);
  }
  assert.equal(convertCaptions(cues, 'txt', -100), '2 < 3 & 4 > 1 Tentu.\n');
});

test('Invalid cues, missing breaks and oversized or binary files fail clearly', () => {
  const bad = [
    '', 'WEBVTT\n\nNOTE Empty', '00:01.999 --> 00:00.123\nHello',
    '1\n00:61.500 --> 00:64.000\nHello', '00:01.000 --> 00:03.000\n',
    '00:01.000 --> 00:03.000\nTest\n00:04.000 --> 00:06.000\nNext',
    '\0', 'é'.repeat(530000)
  ];
  for (const text of bad) assert.throws(() => parseCaptions(text));
});

test('Speech is limited to verified local voices and favors Indonesian and English', () => {
  const voices = ['es-ES','en-US','id-ID'].map(lang => ({lang, name:lang, localService:true}));
  voices.push({name:'Network',lang:'en-GB',localService:false},{name:'Unknown',lang:'id-ID'});
  assert.deepEqual(localVoices(voices).map(v => v.lang), ['id-ID','en-US','es-ES']);
});

test('Speech chunks bound utterance length and retain emoji in long words', () => {
  const line = 'Halo, dunia! ' + '😊'.repeat(300) + ' ' + 'baca teks ini '.repeat(30);
  const chunks = speechChunks(line);
  assert.ok(chunks.every(x => x.length <= 180 && !/[\uD800-\uDFFF]/u.test(x)));
  assert.equal(chunks.join('').replace(/\s/g,''), line.replace(/\s/g,''));
  assert.deepEqual(speechChunks('  '), []);
});
