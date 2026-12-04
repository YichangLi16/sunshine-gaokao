import {test} from 'node:test';
import assert from 'node:assert/strict';
import {campusSources, validMediaUrl} from './campus-media.js';
test('use the selected size, then distinct alternative photographs of this school',()=>{
 const p={src:'/campus/a.webp',heroSrc:'https://cdn.example/hero.jpg',fallbackSrcs:['https://cdn.example/backup.jpg','/campus/a.webp']};
 assert.deepEqual(campusSources(p,'hero'),['https://cdn.example/hero.jpg','/campus/a.webp','https://cdn.example/backup.jpg']);
});
test('do not send image requests to unsafe addresses or credential-bearing URLs',()=>{
 for(const u of ['//elsewhere/img','javascript:alert(1)','http://cdn.example/a.jpg','https://u:secret@cdn.example/a','/api/auth/session','/campus/../private'])assert.equal(validMediaUrl(u),false);
 assert.deepEqual(campusSources({src:'javascript:bad',fallbackSrcs:['https://cdn.example/a.jpg']}),['https://cdn.example/a.jpg']);
});
test('CDN configuration applies only to local assets',()=>{
 assert.deepEqual(campusSources({src:'/campus/a.webp',fallbackSrcs:['https://other.example/b.webp']},'card','https://cdn.example/'),['https://cdn.example/campus/a.webp','https://other.example/b.webp']);
 assert.deepEqual(campusSources(null),[]);
});
