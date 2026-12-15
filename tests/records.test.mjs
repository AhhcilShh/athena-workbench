import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareLists, generateLetters, parseRecipients } from '../src/records.js';

test('list comparison keeps leading zeros, order, and first spelling', () => {
  const result = compareLists(' 001 \r\n002\nABC\nABC\n \n001', '1\nabc\n002\nXYZ');
  assert.deepEqual(result, {
    onlyA: ['001', 'ABC'], common: ['002'], onlyB: ['1', 'abc', 'XYZ'],
    counts: [5, 4], duplicates: [2, 0]
  });
});

test('case and whitespace options act independently', () => {
  const a = ' Åse \nSam\nSam Smith', b = 'åse\nsam\nSam  Smith';
  assert.deepEqual(compareLists(a,b,{ ignoreCase: true }).common, ['Åse','Sam']);
  assert.deepEqual(compareLists(a,b,{ ignoreCase: true, trim: false }).onlyA, [' Åse ','Sam Smith']);
});

test('repeated values match one-for-one when deduplication is off', () => {
  const result = compareLists('x\nx\ny\nX', 'X\ny\nY\nx', { ignoreCase: true, unique: false });
  assert.deepEqual(result.onlyA, ['X']);
  assert.deepEqual(result.onlyB, ['Y']);
  assert.deepEqual(result.common, ['x', 'x', 'y']);
});

test('empty and oversized lists', () => {
  assert.deepEqual(compareLists('', ' 1 \r2').onlyB, ['1', '2']);
  assert.throws(() => compareLists('1\n'.repeat(25001), ''), /25,000/);
  assert.throws(() => compareLists('', '1'.repeat(1048577)), /characters/);
});

test('batch letters accept tabular data, repeated fields and quoted line breaks', () => {
  const data = parseRecipients('\uFEFFFirst name\tRoom\nDewi\t"Room B\n2nd floor"\n\nDio\t04');
  assert.deepEqual(generateLetters('Hi {{ First name }}!\n{{Room}} · {{First name}}', data),
    ['Hi Dewi!\nRoom B\n2nd floor · Dewi', 'Hi Dio!\n04 · Dio']);
});

test('recipient values remain literal, including unsafe property names', () => {
  const data = parseRecipients('__proto__;name\n{{name}};<i>$&</i>', ';');
  assert.deepEqual(generateLetters('{{__proto__}} {{name}}', data), ['{{name}} <i>$&</i>']);
});

test('reject missing and duplicate headers, ragged records and files beyond limits', () => {
  for (const source of ['name,name\na,b','name,\na,b','{id},age\n1,2','id,a\n1']) {
    assert.throws(() => parseRecipients(source, ','));
  }
  assert.throws(() => parseRecipients('ID\n' + '001\n'.repeat(501)), /500/);
  assert.throws(() => parseRecipients('ID\n' + '1'.repeat(1048576)), /MiB/);
});

test('letters reject unknown, unclosed and missing field values', () => {
  const data = parseRecipients('name,room\nRina,4\nAdi,');
  for (const pattern of ['{{missing}}','{{name','{{name}} {{','{{name}} }}','Hi']) {
    assert.throws(() => generateLetters(pattern, data));
  }
  assert.throws(() => generateLetters('{{room}}', data), /Recipient 2/);
  assert.deepEqual(generateLetters('{{name}}', data), ['Rina', 'Adi']);
  assert.throws(() => generateLetters('{{name}}', parseRecipients('name')), /at least one/);
});

test('letter expansion is bounded before large values repeat', () => {
  const data = parseRecipients('name\n' + 'x'.repeat(51000));
  assert.throws(() => generateLetters('{{name}}{{name}}', data), /too long/);
});
