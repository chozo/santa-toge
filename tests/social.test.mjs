import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url)),html=file('index.html').toString('utf8');
const meta=Object.fromEntries([...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]+)">/g)].map(([,k,v])=>[k,v]));
const size=b=>{assert.equal(b.toString('latin1',1,4),'PNG');return[b.readUInt32BE(16),b.readUInt32BE(20)];};
test('SNS共有用のタグが公開URLを指し、画像の実寸と一致する',()=>{
 const url='https://game.chozo.net/santa-toge/';
 assert.equal(meta['og:url'],url);assert.equal(html.match(/<link rel="canonical" href="([^"]+)">/)[1],url);
 assert.equal(meta['og:image'],url+'ogp.png');assert.equal(meta['og:title'],'サンタクロース峠');assert.equal(meta['twitter:card'],'summary_large_image');
 assert.deepEqual(size(file('public/ogp.png')),[+meta['og:image:width'],+meta['og:image:height']]);assert.deepEqual(size(file('public/ogp.png')),[1200,630]);
});
test('ファビコンは public/ にあり、相対パスで参照する',()=>{
 assert.match(html,/<link rel="icon" href="\.\/favicon\.svg" type="image\/svg\+xml">/);assert.match(html,/<link rel="apple-touch-icon" href="\.\/favicon\.png" sizes="180x180">/);
 assert.match(file('public/favicon.svg').toString('utf8'),/^<svg [^>]*viewBox="0 0 64 64"/);assert.deepEqual(size(file('public/favicon.png')),[180,180]);
});
