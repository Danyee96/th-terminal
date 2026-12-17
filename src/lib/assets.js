import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
/** Give the HTML, module graph and CSS one content-derived deployment URL. */
export function createAssetBundle(root){
 const hash=crypto.createHash('sha256');
 for(const dir of ['public/js','public/css','src/shared'])for(const file of fs.readdirSync(path.join(root,dir)).sort()){
  if(!/\.(js|css)$/.test(file))continue;hash.update(dir+'/'+file);hash.update(fs.readFileSync(path.join(root,dir,file)));
 }
 const original=fs.readFileSync(path.join(root,'public/index.html'),'utf8');hash.update(original);
 const admin=fs.existsSync(path.join(root,'public/admin.html'))?fs.readFileSync(path.join(root,'public/admin.html'),'utf8'):'';hash.update(admin);
 const version=hash.digest('hex').slice(0,16),prefix='/assets/'+version;
 const imports={'/js/':prefix+'/js/','/shared/':prefix+'/shared/'};
 const html=original.replace(/(src|href)="\/(js|css)\/([^\"]+)"/g,(_m,attr,dir,file)=>`${attr}="${prefix}/${dir}/${file}"`).replace('</head>',`<script type="importmap">${JSON.stringify({imports})}</script>\n</head>`);
 const adminHtml=admin.replace(/(src|href)="\/(js|css)\/([^\"]+)"/g,(_m,attr,dir,file)=>`${attr}="${prefix}/${dir}/${file}"`);
 return {version,prefix,html,adminHtml};
}
