import fs from 'fs';import path from 'path';
const root='public',out=[];
(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(f!=='manifest.json')out.push({url:p.slice(root.length+1).split(path.sep).join('/'),size:fs.statSync(p).size});}})(root);
fs.writeFileSync('public/manifest.json',JSON.stringify(out));console.log('manifest',out.length,'files',out.reduce((a,b)=>a+b.size,0));
