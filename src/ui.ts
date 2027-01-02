import { cp, mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Hono } from 'hono';
import { isAuthorizedMcpRequest } from './auth/mcp-authorization.js';
import { config } from './config.js';
import { MAX_READ_BYTES } from './tools.js';
import { displayPath, resolveAllowed } from './paths.js';
import { listDirEntries, readText, runTerminal, searchText, writeTextFile } from './tools.js';
import { browserClose, browserFrame, browserInput, browserNavigate, gitDiff } from './ui-browser.js';

const auth = (c: { req: { header(name: string): string | undefined } }) =>
  isAuthorizedMcpRequest(c.req.header('X-Workspace-MCP-Token'), config.token);

function html(body: string): string {
  // Tema y clases compartidas tomadas de agent-runtime (apps/ui/src/styles.css y components/ui).
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>workspace-mcp UI</title><style>
:root{color-scheme:dark;--bg:#0b0d14;--bg-input:#12151f;--bg-panel:#131a30;--bg-error:#331;
--text:#dfe3ee;--text-muted:#98a0b5;--text-strong:#f4f6fb;--border:#232838;--border-input:#333a4e;
--accent:#6c6cf5;--accent-hover:#8585ff;--error-text:#ff9999;--success:#43a047;
--radius:8px;--radius-sm:6px;--radius-lg:12px}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:ui-monospace,monospace;color:var(--text);background:var(--bg);display:flex;height:100vh;overflow:hidden}
*{scrollbar-width:thin;scrollbar-color:#49536a transparent}
.md-body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.6}
.md-body h1,.md-body h2,.md-body h3{margin:14px 0 8px;color:var(--text-strong)}
.md-body p{margin:8px 0}.md-body ul,.md-body ol{margin:8px 0 8px 22px}
.md-body code{background:var(--bg-input);padding:2px 5px;border-radius:4px;font-family:ui-monospace,monospace}
.md-body pre{background:var(--bg-input);padding:10px;border-radius:6px;overflow:auto;margin:8px 0}
.md-body pre code{padding:0;background:none}
.md-body a{color:var(--accent-hover)}.md-body blockquote{border-left:3px solid var(--border-input);padding-left:10px;color:var(--text-muted);margin:8px 0}
.md-body img{max-width:100%}.md-body table{border-collapse:collapse}.md-body td,.md-body th{border:1px solid var(--border);padding:4px 8px}
*::-webkit-scrollbar{width:8px;height:8px}
*::-webkit-scrollbar-track{background:transparent}
*::-webkit-scrollbar-thumb{background:#49536a;border:2px solid transparent;border-radius:999px;background-clip:padding-box}
nav{width:340px;overflow:auto;border-right:1px solid var(--border);padding:10px;background:var(--bg)}
main{flex:1;overflow:auto;padding:14px}
ul{list-style:none;padding-left:16px;margin:0}
a{color:var(--accent);text-decoration:none}
a:hover{color:var(--accent-hover);text-decoration:underline}
.dir{color:var(--accent);cursor:pointer;padding:1px 0}
.dir:hover{color:var(--accent-hover)}
.file{cursor:pointer;color:var(--text-muted);padding:1px 0}
.file:hover{color:var(--text-strong)}
#content{white-space:pre-wrap;font-size:13px;color:var(--text)}
#status{color:var(--text-muted)}
.panel{background:var(--bg-panel);border:1px solid var(--border);border-radius:var(--radius-lg);padding:12px}
.btn,.btn-secondary{min-height:34px;padding:6px 12px;color:var(--text);background:#20263b;border:1px solid var(--border-input);border-radius:var(--radius-sm);cursor:pointer;white-space:nowrap;font-family:inherit}
.btn:hover,.btn-secondary:hover{border-color:var(--accent)}
.btn:disabled,.btn-secondary:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{min-height:34px;padding:6px 12px;color:#07131a;background:var(--accent);border:1px solid var(--accent);border-radius:var(--radius-sm);cursor:pointer;font-weight:650;font-family:inherit}
.btn-primary:hover{background:var(--accent-hover)}
.btn-primary:disabled{opacity:.45;cursor:not-allowed}
input{padding:7px 10px;color:var(--text);background:var(--bg-input);border:1px solid var(--border-input);border-radius:var(--radius-sm);font-family:inherit;font-size:13px}
input:focus{outline:none;border-color:var(--accent)}
input::placeholder{color:var(--text-muted)}
.toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.chg-repo{color:var(--text-strong);font-size:12px;letter-spacing:.5px;margin:10px 0 4px}
.chg-repo b{color:var(--accent)}
.chg-file{cursor:pointer;color:var(--text-muted);padding:2px 0;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr-item{cursor:pointer;padding:2px 0;font-size:13px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sr-item:hover{color:var(--text)}
.sr-item b{color:var(--text)}
.chg-file:hover{color:var(--text-strong)}
.chg-badge{display:inline-block;min-width:18px;text-align:center;font-size:11px;color:var(--success);border:1px solid var(--border);border-radius:4px;padding:0 2px}
#tree ul{padding-left:16px}
/* Al expandir una carpeta se conserva su <li> título y se anida el <ul> de hijos dentro. */
li.dir>ul{margin:2px 0 2px 8px;border-left:1px solid var(--border)}
/* Layout estilo VS Code: barra de actividad + sidebar + editor */
.actbar{width:46px;border-right:1px solid var(--border);display:flex;flex-direction:column;align-items:center;padding-top:8px;gap:4px;flex-shrink:0}
.actbar button{background:none;border:none;color:var(--text-muted);font-size:20px;cursor:pointer;padding:7px 9px;border-radius:6px;line-height:1}
.actbar button:hover{color:var(--text-strong)}
.actbar button.on{color:var(--accent);background:#1b2138}
nav.views{width:300px;overflow:auto;border-right:1px solid var(--border);padding:10px;flex-shrink:0}
.vhead{display:flex;align-items:center;gap:4px;color:var(--text-strong);font-size:11px;letter-spacing:1px;margin-bottom:8px}
.vhead span{flex:1}
.icobtn{background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:15px;padding:3px 5px;border-radius:4px;line-height:1}
.icobtn:hover{color:var(--text-strong);background:#20263b}
#sres{white-space:pre-wrap;font-size:12px;color:var(--text);margin-top:8px;max-height:70vh;overflow:auto}
main{flex:1;min-width:0;overflow:auto;padding:14px}
</style></head><body>${body}</body></html>`;
}

const TREE_PAGE = html(`<nav><div id="tree">cargando…</div></nav>
<main>
 <div class="toolbar"><input id="q" style="flex:1" placeholder="buscar texto en el workspace (regex)"><button class="btn" onclick="doSearch()">Buscar</button>
    <a href="/ui/editor">Editor →</a>
    <a href="/ui/browser">Navegador remoto →</a></div>
 <pre id="content"></pre>
</main>
<script>
const t=localStorage.getItem('tok')||prompt('Token de acceso:');
localStorage.setItem('tok',t);
const H={'X-Workspace-MCP-Token':t};
async function api(p,body){const r=await fetch(p,{method:body?'POST':'GET',headers:{...H,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){alert('Token inválido');localStorage.removeItem('tok');location.reload();throw 0}
 return r.json()}
async function tree(){try{const r=await fetch('/ui/api/tree',{headers:H});if(!r.ok)throw new Error('HTTP '+r.status);const d=await r.text();document.getElementById('tree').innerHTML=d}catch(e){document.getElementById('tree').innerHTML='<span style="color:#f66">Error cargando árbol: '+e.message+' — revisá la consola (F12)</span>'}}
async function openPath(path,isDir){if(isDir)return;location.href='/ui/editor?path='+encodeURIComponent(path)}
async function toggleDir(el,p){
 const nested=el.querySelector(':scope>ul');
 if(nested){nested.style.display=nested.style.display==='none'?'':'none';return}
 const r=await fetch('/ui/api/tree?path='+encodeURIComponent(p),{headers:H});
 el.insertAdjacentHTML('beforeend',await r.text())}
async function doSearch(){const c=document.getElementById('content');c.textContent='buscando…';
 const d=await api('/ui/api/search',{pattern:document.getElementById('q').value});c.textContent=d.results||d.error}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-path]');const p=el?.dataset?.path;if(!p)return;
 if(el.classList.contains('dir'))return toggleDir(el,p);
 openPath(p)});
tree();
</script>`);

const EDITOR_MENU: [string, string][] = [['Open','open'],['Rename…','rename'],['Delete','delete'],['Cut','cut'],['Copy','copy'],['Copy Path','copypath'],['Paste','paste']];
const EDITOR_PAGE = html(`<div class="actbar">
 <button id="ab-exp" class="on" title="Explorer (Ctrl+Shift+E)" onclick="setView('exp')">🗂️</button>
 <button id="ab-src" title="Search (Ctrl+Shift+F)" onclick="setView('src')">🔍</button>
 <button id="ab-chg" title="Source Control (Ctrl+Shift+G)" onclick="setView('chg')">⎇</button>
</div>
<nav class="views">
 <div id="v-exp">
  <div class="vhead"><span>EXPLORER</span>
   <button class="icobtn" title="Nuevo archivo" onclick="newFile()">📄＋</button>
   <button class="icobtn" title="Nueva carpeta" onclick="newDir()">📁＋</button>
   <button class="icobtn" title="Colapsar carpetas" onclick="collapse()">⊟</button>
   <button class="icobtn" title="Refrescar" onclick="tree()">⟳</button>
  </div>
  <div id="tree">cargando…</div>
 </div>
 <div id="v-src" style="display:none">
  <div class="vhead"><span>SEARCH</span></div>
  <input id="q" style="width:100%" placeholder="buscar (regex)" onkeydown="if(event.key==='Enter')doSearch()">
  <div id="sres"></div>
 </div>
 <div id="v-chg" style="display:none">
  <div class="vhead"><span>SOURCE CONTROL</span><button class="icobtn" title="Refrescar" onclick="changes()">⟳</button></div>
  <div id="changes">…</div>
 </div>
</nav>
<div id="ctxmenu" style="display:none;position:fixed;z-index:99;background:var(--bg-panel);border:1px solid var(--border-input);border-radius:var(--radius-sm);min-width:160px;box-shadow:0 4px 16px #000a">
 ${EDITOR_MENU.map(([label,act])=>`<div data-act="${act}" style="padding:6px 12px;cursor:pointer;font-size:12px" onmouseover="this.style.background='var(--accent)'" onmouseout="this.style.background=''" onclick="ctxAct('${act}')">${label}</div>`).join('')}
</div>
<main>
 <div class="toolbar"><span id="path" style="color:var(--text-strong)">—</span> <button class="btn-primary" id="save" disabled onclick="save()">Guardar (Ctrl+S)</button>
    <button class="btn" id="diff" disabled onclick="showDiff()">Diff</button>
    <button class="btn" id="pv" style="display:none" onclick="togglePreview()">Preview</button>
    <a href="/ui">← File browser</a> <span id="status"></span></div>
 <div id="viewer" style="display:none;overflow:auto;height:60vh;border:1px solid var(--border);border-radius:var(--radius);padding:12px;background:var(--bg-panel)"></div>
 <div id="editor" style="height:60vh;border:1px solid var(--border);border-radius:var(--radius)"></div>
<div class="panel" style="margin-top:12px"><form id="tf" style="display:flex;gap:8px"><input id="tcwd" placeholder="cwd (opcional)" style="width:20%"><input id="tcmd" placeholder="comando…" style="flex:1" autocomplete="off"><button class="btn-primary">Run</button></form><pre id="tout" style="max-height:20vh;overflow:auto;font-size:12px;margin:8px 0 0;color:var(--text)"></pre></div>
</main>
<script src="https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js"></script>
<script src="https://cdn.jsdelivr.net/npm/marked@12/marked.min.js"></script>
<script>
const t=localStorage.getItem('tok')||prompt('Token de acceso:');
localStorage.setItem('tok',t);
const H={'X-Workspace-MCP-Token':t};
let path=new URLSearchParams(location.search).get('path')||'';
document.getElementById('path').textContent=path||'(elegí un archivo en el árbol)';
function setView(v){for(const [id,ab] of [['exp','ab-exp'],['src','ab-src'],['chg','ab-chg']]){
 document.getElementById('v-'+id).style.display=id===v?'':'none';
 document.getElementById(ab).classList.toggle('on',id===v)}
 if(v==='chg')changes()}
function collapse(){document.querySelectorAll('#tree li.dir>:scope>ul').forEach(u=>u.style.display='none')}
async function api(p,body){const r=await fetch(p,{method:body?'POST':'GET',headers:{...H,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){alert('Token inválido');localStorage.removeItem('tok');location.reload();throw 0}
 return r.json()}
async function tree(){try{const r=await fetch('/ui/api/tree',{headers:H});if(!r.ok)throw new Error('HTTP '+r.status);const d=await r.text();document.getElementById('tree').innerHTML=d}catch(e){document.getElementById('tree').innerHTML='<span style="color:#f66">Error cargando árbol: '+e.message+' — revisá la consola (F12)</span>'}}
async function changes(){const r=await fetch('/ui/api/changes',{headers:H});const d=await r.json();
 const el=document.getElementById('changes');
 el.innerHTML=d.repos?.length?d.repos.map(g=>'<div class="chg-repo">CHANGES <b>'+g.repo+'</b></div>'+g.files.map(f=>'<div class="chg-file" data-path="'+f.path+'"><span class="chg-badge">'+f.status+'</span> '+f.path.split('/').pop()+'</div>').join('')).join(''):'(sin cambios sin commitear)'}
async function doSearch(){const el=document.getElementById('sres');el.textContent='searching…';
 const d=await api('/ui/api/search',{pattern:document.getElementById('q').value});
 const txt=d.results||d.error||'';
 el.innerHTML=txt.split('\\\\n').map(l=>{const m=l.match(/^(.+):(\\\\d+): /);
  return m?'<div class="sr-item" data-path="'+m[1].replace(/"/g,'&quot;')+'" data-line="'+m[2]+'"><b>'+m[1]+':'+m[2]+'</b> '+l.slice(m[0].length)+'</div>':l}).join('\\\\n')}
async function toggleDir(el,p){
 const nested=el.querySelector(':scope>ul');
 if(nested){nested.style.display=nested.style.display==='none'?'':'none';return}
 const r=await fetch('/ui/api/tree?path='+encodeURIComponent(p),{headers:H});
 el.insertAdjacentHTML('beforeend',await r.text())}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-path]');const p=el?.dataset?.path;if(!p)return;
 if(el.classList.contains('dir'))return toggleDir(el,p);
 if(ready)return openInPlace(p,el.dataset?.line);pending=p});
let ctxPath='';
document.addEventListener('contextmenu',e=>{const el=e.target.closest('[data-path]');const m=document.getElementById('ctxmenu');
 if(!el||!m){m.style.display='none';return}
 e.preventDefault();ctxPath=el.dataset.path;m.style.display='';m.style.left=e.clientX+'px';m.style.top=e.clientY+'px'});
document.addEventListener('click',e=>{const m=document.getElementById('ctxmenu');if(m&&!m.contains(e.target))m.style.display='none'});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.getElementById('ctxmenu').style.display='none'});
async function ctxAct(act){document.getElementById('ctxmenu').style.display='none';if(!ctxPath)return;
 const name=ctxPath.split('/').pop();
 if(act==='open')return openInPlace(ctxPath);
 if(act==='copypath')return navigator.clipboard.writeText(ctxPath);
 if(act==='rename'){const n=prompt('New name:',name);if(!n||n===name)return;const r=await api('/ui/api/rename',{path:ctxPath,name:n});if(r.error)return alert(r.error);return tree()}
 if(act==='delete'){if(!confirm('Delete '+ctxPath+'?'))return;const r=await api('/ui/api/delete',{path:ctxPath});if(r.error)return alert(r.error);if(ctxPath===path)location.href='/ui/editor';return tree()}
 if(act==='cut'||act==='copy'){const r=await api('/ui/api/clipboard',{action:act,path:ctxPath});return alert(r.message||r.error)}
 if(act==='paste'){const r=await api('/ui/api/clipboard',{action:'paste',target:ctxPath});if(r.error)return alert(r.error);return tree()}}
let editor,ready=false,pending='';
let previewOn=false;
const IMG_EXT=['png','jpg','jpeg','gif','webp','bmp','ico'];
async function openInPlace(p,line){
 path=p;
 previewOn=false;
 document.getElementById('path').textContent=p;
 history.replaceState(null,'','/ui/editor?path='+encodeURIComponent(p));
 const ext=p.split('.').pop().toLowerCase();
 const isImg=IMG_EXT.includes(ext);
 const isMd=ext==='md',isSvg=ext==='svg';
 // botón Preview solo para md/svg; imágenes van directo al visor
 document.getElementById('pv').style.display=(isMd||isSvg)?'':'none';
 const viewer=document.getElementById('viewer');
 if(isImg){
  viewer.style.display='';document.getElementById('editor').style.display='none';
  viewer.innerHTML='<img src="/ui/api/raw?path='+encodeURIComponent(p)+'&t='+localStorage.getItem('tok')+'" style="max-width:100%;max-height:100%" alt="'+p+'">';
  document.getElementById('save').disabled=true;document.getElementById('diff').disabled=true;
  return}
 viewer.style.display='none';viewer.classList.remove('md-body');document.getElementById('editor').style.display='';
 const d=await api('/ui/api/file?path='+encodeURIComponent(p));
 if(d.error){document.getElementById('status').textContent=d.error;return}
 editor.setValue(d.content);
 const langs={ts:'typescript',js:'javascript',json:'json',md:'markdown',css:'css',html:'html',py:'python',sh:'shell',yml:'yaml',yaml:'yaml',sql:'sql'};
 monaco.editor.setModelLanguage(editor.getModel(),langs[ext]||'plaintext');
 document.getElementById('save').disabled=false;
 document.getElementById('diff').disabled=false;
 if(line){editor.revealLineInCenter(+line);editor.setPosition({lineNumber:+line,column:1});editor.focus()}
 if(new URLSearchParams(location.search).get('diff'))showDiff();
 if(isMd||isSvg){previewOn=true;document.getElementById('editor').style.display='none';document.getElementById('pv').textContent='← Markdown';renderPreview()}
}
async function renderPreview(){
 const viewer=document.getElementById('viewer');
 if(!path)return;
 const md=t=>{try{return window.marked?marked.parse(t):'<pre>'+t.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</pre>'}catch(e){return '<pre>'+t+'</pre>'}};
 if(document.getElementById('editor').style.display!=='none'){ // md/svg: editor visible, tomar su contenido
  viewer.innerHTML=md(editor.getValue());
 }else{
  viewer.innerHTML='<p>loading…</p>';
  const r=await fetch('/ui/api/raw?path='+encodeURIComponent(path)+'&t='+localStorage.getItem('tok'));
  viewer.innerHTML=md(await r.text());
 }
 viewer.style.display='';viewer.classList.add('md-body');
}
async function togglePreview(){
 const viewer=document.getElementById('viewer'),ed=document.getElementById('editor');
 if(previewOn){previewOn=false;viewer.style.display='none';ed.style.display='';document.getElementById('pv').textContent='Preview';return}
 previewOn=true;ed.style.display='none';document.getElementById('pv').textContent='← Markdown';
 renderPreview();
}
// Monaco se carga aparte: si el CDN falla, el árbol y el resto de la UI siguen funcionando.
function bootMonaco(){require.config({paths:{vs:'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs'}});
 require(['vs/editor/editor.main'],async()=>{
  editor=monaco.editor.create(document.getElementById('editor'),{theme:'vs-dark',automaticLayout:true});
  ready=true;
  if(pending){openInPlace(pending);pending=''}else if(path)openInPlace(path);
  editor.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyS,save);
 })}
if(window.require)bootMonaco();
else document.getElementById('tree').innerHTML='<span style="color:#f66">Error: no se pudo cargar Monaco desde el CDN (jsdelivr) — revisá la red/proxy y recargá</span>';
let diffOn=false,fileModel;
async function showDiff(){
 if(diffOn){editor.setModel(fileModel);diffOn=false;document.getElementById('diff').textContent='Diff';return}
 if(!path)return;
 // repo = primer segmento de la ruta; file = ruta relativa al repo para diff puntual
 const repo=path.split('/')[0];
 const file=path.includes('/')?path.slice(path.indexOf('/')+1):undefined;
 const d=await api('/ui/api/diff',{repo,file});
 if(d.error)return document.getElementById('status').textContent=d.error;
 if(!fileModel)fileModel=editor.getModel();
 const m=monaco.editor.createModel(d.diff||'(sin cambios sin commitear)','diff');
 editor.setModel(m);diffOn=true;document.getElementById('diff').textContent='← Volver al archivo';
}
async function save(){
 const r=await api('/ui/api/save',{path,content:editor.getValue()});
 document.getElementById('status').textContent=r.ok?'guardado ✓':r.error;
 setTimeout(()=>document.getElementById('status').textContent='',2000);
}
async function newFile(){const p=prompt('Ruta del nuevo archivo (relativa al workspace):');if(!p)return;
 const r=await api('/ui/api/new-file',{path:p});if(r.error)return alert(r.error);tree();location.href='/ui/editor?path='+encodeURIComponent(p)}
async function newDir(){const p=prompt('Ruta de la nueva carpeta:');if(!p)return;
 const r=await api('/ui/api/new-dir',{path:p});if(r.error)return alert(r.error);tree()}
document.getElementById('tf').addEventListener('submit',async e=>{e.preventDefault();
 const r=await api('/ui/api/terminal',{command:document.getElementById('tcmd').value,cwd:document.getElementById('tcwd').value||undefined});
 document.getElementById('tout').textContent=r.output??r.error;
 document.getElementById('tcmd').value='';tree();changes()});
// Clic en un archivo del panel Changes → abre el archivo en modo diff.
document.addEventListener('click',e=>{const el=e.target.closest('.chg-file');if(el)location.href='/ui/editor?path='+encodeURIComponent(el.dataset.path)+'&diff=1'});
tree();changes();
</script>`);

const BROWSER_PAGE = html(`<div class="toolbar"><input id="url" style="flex:1" placeholder="https://www.linkedin.com/login"><button class="btn-primary" onclick="go()">Ir</button>
<button class="btn" onclick="reload()">Recargar</button>
<button class="btn" onclick="typeIn()">Tipear texto</button> <button class="btn" onclick="keyIn()">Enviar tecla</button>
<a href="/ui">← File browser</a> <span id="status"></span></div>
<canvas id="c" width="1280" height="720" style="border:1px solid var(--border);border-radius:var(--radius);cursor:crosshair;display:block;background:#fff"></canvas>
<script>
const t=localStorage.getItem('tok')||prompt('Token de acceso:');
localStorage.setItem('tok',t);
const H={'X-Workspace-MCP-Token':t};
const c=document.getElementById('c'),ctx=c.getContext('2d');
async function api(p,body){const r=await fetch(p,{method:body?'POST':'GET',headers:{...H,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){alert('Token inválido');throw 0}return r.json()}
async function go(){const u=document.getElementById('url').value;document.getElementById('status').textContent='navegando…';
 await api('/ui/api/browser/navigate',{url:u});document.getElementById('status').textContent='ok';poll()}
async function reload(){await api('/ui/api/browser/navigate',{url:location.origin+'/ui'});poll()}
function poll(){setInterval(async()=>{try{
 const r=await fetch('/ui/api/browser/frame',{headers:H});
 if(r.status!==200)return;const d=await r.json();
 if(d.frame){const img=new Image();img.onload=()=>ctx.drawImage(img,0,0,c.width,c.height);img.src='data:image/jpeg;base64,'+d.frame}
}catch(e){}},400)}
function evPos(e){const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height}}
c.addEventListener('click',async e=>{const {x,y}=evPos(e);await api('/ui/api/browser/input',{type:'click',x:Math.round(x),y:Math.round(y)})});
c.addEventListener('contextmenu',e=>{e.preventDefault();api('/ui/api/browser/input',{type:'key',key:'Enter'})});
// Reenvío del teclado físico al navegador remoto; ignora los inputs locales (url, prompts) para no duplicar.
document.addEventListener('keydown',async e=>{
 const el=document.activeElement;
 if(el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.isContentEditable))return;
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 const special=['Enter','Tab','Backspace','Escape','Delete','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'];
 if(special.includes(e.key)){e.preventDefault();await api('/ui/api/browser/input',{type:'key',key:e.key});return}
 if(e.key.length===1){e.preventDefault();await api('/ui/api/browser/input',{type:'type',text:e.key})}
});
async function typeIn(){const text=prompt('Texto a tipear:');if(text)await api('/ui/api/browser/input',{type:'type',text})}
async function keyIn(){const key=prompt('Tecla (Enter, Tab, Escape, Backspace, ArrowDown…):');if(key)await api('/ui/api/browser/input',{type:'key',key})}
reload();
</script>`);

export function createUiApp(): Hono {
  const app = new Hono();

  // Las páginas HTML no exigen token: lo pide el JS del navegador en el primer fetch.
  app.get('/ui', (c) => c.html(TREE_PAGE));
  app.get('/ui/editor', (c) => c.html(EDITOR_PAGE));
  app.get('/ui/browser', (c) => c.html(BROWSER_PAGE));

  app.get('/ui/api/tree', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    try {
      const path = c.req.query('path') ?? config.roots[0];
      const entries = await listDirEntries(path);
      const rows = entries.map((e) => {
        const label = e.blocked ? `${e.name} [bloqueado]` : e.name;
        const cls = e.isDir ? 'dir' : 'file';
        return `<li class="${cls}" data-path="${e.path}" data-dir="${e.isDir}">${label}${e.isDir ? '/' : ''}</li>`;
      });
      return c.body(`<ul>${rows.join('')}</ul>`, 200, { 'Content-Type': 'text/html; charset=utf-8' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.get('/ui/api/file', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const path = c.req.query('path');
    if (!path) return c.json({ error: 'path requerido' }, 400);
    try {
      // Contenido crudo (readTextFile devuelve formato para el modelo: header + números de línea).
      const resolved = await resolveAllowed(path);
      const text = await readText(resolved, MAX_READ_BYTES);
      if (text === null) return c.json({ error: 'Binario o muy grande' }, 400);
      return c.json({ content: text });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  // Contenido binario crudo para el visor (imágenes/svg): mime según extensión.
  app.get('/ui/api/raw', async (c) => {
    // token por query: <img src> no puede mandar headers; solo acá para no filtrarlo en logs de otros endpoints
    const t = c.req.query('t') ?? c.req.header('X-Workspace-MCP-Token');
    if (!isAuthorizedMcpRequest(t, config.token)) return c.json({ error: 'Unauthorized' }, 401);
    const path = c.req.query('path');
    if (!path) return c.json({ error: 'path requerido' }, 400);
    try {
      const resolved = await resolveAllowed(path);
      const buf = await readFile(resolved);
      if (buf.length > MAX_READ_BYTES) return c.json({ error: 'Archivo muy grande' }, 400);
      const ext = (path.split('.').pop() || '').toLowerCase();
      const mime: Record<string, string> = {
        png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
        webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
      };
      return c.body(buf, 200, { 'Content-Type': mime[ext] ?? 'application/octet-stream' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/search', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { pattern, glob, path } = await c.req.json<{ pattern: string; glob?: string; path?: string }>();
    try {
      const results = await searchText(pattern, { glob, path });
      return c.json({ results });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.get('/ui/api/changes', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    try {
      const roots = await listDirEntries(config.roots[0]);
      const repos = [];
      for (const root of roots) {
        if (!root.isDir) continue;
        // git status --porcelain: solo repos con cambios
        const out = await runTerminal('git status --porcelain', root.path).catch(() => null);
        if (out === null) continue;
        // runTerminal devuelve output formateado para humanos; el stdout crudo está tras "stdout:"
        const raw = (out.split('stdout:\n')[1] ?? '').split('stderr:\n')[0];
        const files = raw.split('\n').filter(Boolean).map((l) => ({
          status: l.slice(0, 2).trim(),
          path: `${root.name}/${l.slice(3).trim()}`,
        }));
        if (files.length) repos.push({ repo: root.name, files });
      }
      return c.json({ repos });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/diff', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { repo, file } = await c.req.json<{ repo: string; file?: string }>();
    try {
      const diff = await gitDiff(repo, config.roots, file);
      return c.json({ diff });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/save', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { path, content } = await c.req.json<{ path: string; content: string }>();
    try {
      const message = await writeTextFile(path, content);
      return c.json({ ok: true, message });
    } catch (error) {
      const m = error instanceof Error ? error.message : 'error';
      return c.json({ error: m }, 400);
    }
  });

  app.post('/ui/api/new-file', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { path, content } = await c.req.json<{ path: string; content?: string }>();
    try {
      const message = await writeTextFile(path, content ?? '');
      return c.json({ ok: true, message });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/new-dir', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { path } = await c.req.json<{ path: string }>();
    try {
      const dir = await resolveAllowed(path, { write: true });
      await mkdir(dir, { recursive: true });
      return c.json({ ok: true, message: `Carpeta creada: ${displayPath(dir)}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/rename', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { path, name } = await c.req.json<{ path: string; name: string }>();
    try {
      const from = await resolveAllowed(path, { write: true });
      if (!name || name.includes('/') || name === '.' || name === '..') throw new Error('nombre inválido');
      const to = await resolveAllowed(`${dirname(path)}/${name}`, { write: true });
      await rename(from, to);
      return c.json({ ok: true, message: `Renombrado: ${displayPath(from)} → ${displayPath(to)}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/delete', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { path } = await c.req.json<{ path: string }>();
    try {
      const target = await resolveAllowed(path, { write: true });
      await rm(target, { recursive: true });
      return c.json({ ok: true, message: `Eliminado: ${displayPath(target)}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  const clip = new Map<string, { path: string; cut: boolean }>();
  const fileExists = async (p: string) => { try { await stat(p); return true; } catch { return false; } };
  app.post('/ui/api/clipboard', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { action, path, target } = await c.req.json<{ action: 'cut' | 'copy' | 'paste'; path?: string; target?: string }>();
    try {
      if (action === 'cut' || action === 'copy') {
        const p = await resolveAllowed(path ?? '', { write: action === 'cut' });
        clip.set('item', { path: p, cut: action === 'cut' });
        return c.json({ ok: true, message: `${action === 'cut' ? 'Cortado' : 'Copiado'}: ${displayPath(p)}` });
      }
      const item = clip.get('item');
      if (!item) throw new Error('clipboard vacío');
      // pegar sobre un archivo = pegar en su carpeta contenedora (como VS Code)
      let destDir = await resolveAllowed(target ?? '', { write: true });
      if (!(await stat(destDir)).isDirectory()) destDir = dirname(destDir);
      const dest = `${destDir}/${item.path.split('/').pop()}`;
      const destAllowed = await resolveAllowed(dest, { write: true });
      if (item.cut) {
        await rename(item.path, destAllowed);
        clip.delete('item');
      } else {
        // colisión en copy: nombre único tipo "file (copy).txt" en vez de fallar
        let d = destAllowed;
        if (await fileExists(d)) {
          const dot = d.lastIndexOf('.');
          const stem = dot > 0 ? d.slice(0, dot) : d;
          const ext = dot > 0 ? d.slice(dot) : '';
          let i = 2;
          do { d = await resolveAllowed(`${stem} (copy${i > 2 ? ' ' + i : ''})${ext}`, { write: true }); i++; } while (await fileExists(d));
        }
        await cp(item.path, d, { recursive: true });
      }
      return c.json({ ok: true, message: `Pegado en: ${displayPath(destAllowed)}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/terminal', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { command, cwd } = await c.req.json<{ command: string; cwd?: string }>();
    try {
      const output = await runTerminal(command, cwd);
      return c.json({ ok: true, output });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/browser/navigate', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { url } = await c.req.json<{ url: string }>();
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('protocolo no permitido');
      await browserNavigate(parsed.toString());
      return c.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.get('/ui/api/browser/frame', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    try {
      const frame = await browserFrame();
      return c.json({ frame });
    } catch {
      // Sin página abierta todavía: el cliente muestra el último frame o nada.
      return c.json({ frame: null });
    }
  });

  app.post('/ui/api/browser/input', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const action = await c.req.json<{ type: string; x?: number; y?: number; text?: string; key?: string }>();
    try {
      await browserInput(action);
      return c.json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'error';
      return c.json({ error: message }, 400);
    }
  });

  app.post('/ui/api/browser/close', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    await browserClose();
    return c.json({ ok: true });
  });

  return app;
}
