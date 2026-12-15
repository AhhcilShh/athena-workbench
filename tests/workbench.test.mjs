import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../src/core.js';
import { routes,tools,homeView,navView,filterTools,preferences } from '../src/workbench.js';

test('the original four links and all eight additions remain distinct',()=>{
  assert.equal(tools.length,12);
  assert.equal(new Set(routes.map(t=>t.key)).size,13);
  for (const key of ['tasks','handovers','csv','invoices','redact','compress','merge','extract','reader','captions','batch','compare']) {
    const nav = navView(key);
    assert.ok(nav.includes('href="#'+key+'"'));
    assert.equal((nav.match(/aria-current/g)||[]).length,1);
  }
});

test('search understands Indonesian terms, English queries, and classic product names',()=>{
  for (const [query,key] of [
    ['kompres FOTO','compress'],['gabung PDF','merge'],['sensor ktp','redact'],
    ['halaman PDF','extract'],['batch letters','batch'],['pergantian shift','handovers'],
    ['baca teks','reader'],['Billcraft','invoices'],['CleanSheet','csv'],['taskflow','tasks'],
    ['geser waktu','captions'],['bandingkan nama','compare']
  ]) assert.ok(filterTools(query,'all').some(t=>t.key===key), query);
});

test('natural search phrases work with punctuation and photo size targets',()=>{
  for (const [query,key] of [
    ['Cara mengecilkan ukuran foto 200 KB?', 'compress'],
    ['Saya mau kompres foto 100kb', 'compress'],
    ['bagaimana menggabungkan PDF?', 'merge'],
    ['How to compress my photo?', 'compress'],
    ['menyensor KTP', 'redact']
  ]) assert.equal(filterTools(query,'all')[0]?.key,key, query);
});

test('filters and favorites intersect with search',()=>{
  assert.deepEqual(filterTools('','favorites',['merge','oops']).map(t=>t.key),['merge']);
  assert.deepEqual(filterTools('merge','favorites',['tasks']),[]);
  assert.deepEqual(filterTools('',2).map(t=>t.key),['reader','captions']);
  assert.equal(filterTools('','all').length,12);
});

test('corrupt preferences cannot inject tools into the catalog',()=>{
  assert.deepEqual(preferences({getItem:()=>'{'}),{favorites:[],theme:'matrix',layout:'grid'});
  const saved = {favorites:['bad','reader','reader'],theme:'light',layout:'list'};
  assert.deepEqual(preferences({getItem:()=>JSON.stringify(saved)}),{...saved,favorites:['reader']});
});

test('only existing records add statistics and deadlines are escaped',()=>{
  const state=emptyState();
  assert.doesNotMatch(homeView(state),/bench-stats/);
  state.tasks.push({id:'test',status:'todo',due:'2026-12-20',title:'<invalid>'});
  assert.match(homeView(state),/bench-stats/);
  assert.match(homeView(state),/&lt;invalid&gt;/);
});
