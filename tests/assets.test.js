import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createAssetBundle} from '../src/lib/assets.js';
test('every terminal deployment pins its entrypoint, CSS and internal module graph to one version',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ta-assets-'));
 try{
  for(const dir of ['public/js','public/css','src/shared'])fs.mkdirSync(path.join(root,dir),{recursive:true});
  fs.writeFileSync(path.join(root,'public/index.html'),'<head><link href="/css/styles.css"></head><script type="module" src="/js/app.js"></script>');
  fs.writeFileSync(path.join(root,'public/js/app.js'),"import '/shared/toolkit.js';");
  fs.writeFileSync(path.join(root,'public/css/styles.css'),'body{}');
  fs.writeFileSync(path.join(root,'src/shared/toolkit.js'),'export const value=1;');
  const a=createAssetBundle(root);assert.ok(a.html.includes(`src="${a.prefix}/js/app.js"`));assert.ok(a.html.includes(`href="${a.prefix}/css/styles.css"`));assert.ok(a.html.includes(`"/shared/":"${a.prefix}/shared/"`));assert.ok(a.html.includes(`"/js/":"${a.prefix}/js/"`));assert.equal(a.version,createAssetBundle(root).version);
  fs.writeFileSync(path.join(root,'src/shared/toolkit.js'),'export const value=2;');assert.notEqual(createAssetBundle(root).version,a.version);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
