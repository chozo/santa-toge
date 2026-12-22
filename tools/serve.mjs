// 開発用サーバー。index.html・src/・assets/ に加え、public/ の中身をルートのパスで返す。
// tools/qa/ が作る qa-local-*.html もルートで開ける。
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';

const root=new URL('../',import.meta.url),port=Number(process.env.PORT)||8080;
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg'};
createServer(async(req,res)=>{
 try{
  // URL の正規化後に残る %2f などの細工を避けるため、使う文字を限定する。
  const {pathname}=new URL(req.url,'http://localhost');
  if(!/^\/[\w./-]*$/.test(pathname))throw new Error('bad path');
  const file=pathname==='/'?'index.html':/^\/(?:index\.html$|qa-local-[\w-]+\.html$|src\/|assets\/)/.test(pathname)?pathname.slice(1):'public'+pathname;
  const body=await readFile(new URL(file,root));
  res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});
  res.end(body);
 }catch{
  res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});res.end('Not found');
 }
}).listen(port,'127.0.0.1',()=>console.log(`http://127.0.0.1:${port}/`));
