import { Hono } from 'hono';
import { isAuthorizedMcpRequest } from './auth/mcp-authorization.js';
import { config } from './config.js';
import { listDirEntries, readTextFile, searchText } from './tools.js';
import { browserClose, browserFrame, browserInput, browserNavigate, gitDiff } from './ui-browser.js';

const auth = (c: { req: { header(name: string): string | undefined } }) =>
  isAuthorizedMcpRequest(c.req.header('X-Workspace-MCP-Token'), config.token);

function html(body: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>workspace-mcp UI</title><style>
body{font-family:ui-monospace,monospace;margin:0;display:flex;height:100vh}
nav{width:340px;overflow:auto;border-right:1px solid #ccc;padding:8px}
main{flex:1;overflow:auto;padding:12px}
ul{list-style:none;padding-left:16px;margin:0}
.dir{color:#06c;cursor:pointer}.file{cursor:pointer;color:#333}
#content{white-space:pre-wrap;font-size:13px}
.btn{padding:4px 10px;cursor:pointer}
input{padding:6px;width:70%}
</style></head><body>${body}</body></html>`;
}

const TREE_PAGE = html(`<nav><div id="tree">cargando…</div></nav>
<main>
 <p><input id="q" placeholder="buscar texto en el workspace (regex)"><button class="btn" onclick="doSearch()">Buscar</button>
    <button class="btn" onclick="doDiff()">Git diff</button>
    <a href="/ui/browser">Navegador remoto →</a></p>
 <pre id="content"></pre>
</main>
<script>
const t=localStorage.getItem('tok')||prompt('Token de acceso:');
localStorage.setItem('tok',t);
const H={'X-Workspace-MCP-Token':t};
async function api(p,body){const r=await fetch(p,{method:body?'POST':'GET',headers:{...H,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){alert('Token inválido');localStorage.removeItem('tok');location.reload();throw 0}
 return r.json()}
async function tree(){const r=await fetch('/ui/api/tree',{headers:H});const d=await r.text();document.getElementById('tree').innerHTML=d}
async function openPath(path,isDir){if(isDir)return;
 const d=await api('/ui/api/file?path='+encodeURIComponent(path));
 document.getElementById('content').textContent=d.content}
async function doSearch(){const c=document.getElementById('content');c.textContent='buscando…';
 const d=await api('/ui/api/search',{pattern:document.getElementById('q').value});c.textContent=d.results||d.error}
async function doDiff(){const c=document.getElementById('content');c.textContent='…';
 const repo=prompt('Ruta del repo (ej. /workspace/proyecto):');if(!repo)return;
 const d=await api('/ui/api/diff',{repo});c.textContent=d.diff||d.error}
document.addEventListener('click',async e=>{const el=e.target;const p=el.dataset?.path;if(!p)return;
 if(el.className==='dir'){const r=await fetch('/ui/api/tree?path='+encodeURIComponent(p),{headers:H});el.outerHTML=await r.text();return}
 openPath(p)});
tree();
</script>`);

const BROWSER_PAGE = html(`<p><input id="url" placeholder="https://www.linkedin.com/login"><button class="btn" onclick="go()">Ir</button>
<button class="btn" onclick="reload()">Recargar</button>
<button class="btn" onclick="typeIn()">Tipear texto</button> <button class="btn" onclick="keyIn()">Enviar tecla</button>
<a href="/ui">← File browser</a> <span id="status"></span></p>
<canvas id="c" width="1280" height="720" style="border:1px solid #444;cursor:crosshair;display:block"></canvas>
<div id="kb" style="margin-top:8px;max-width:700px"></div>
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
// Teclado virtual: cada tecla envía su carácter por la API, sin depender del foco de la página.
let upper=false;
const rowChars=['1234567890','@._-#+','abcdefghijklmnopqrstuvwxyz',''];
function vkBtn(label,ch,special){const b=document.createElement('button');b.className='btn';b.textContent=label;
 b.onclick=async()=>{if(special){await api('/ui/api/browser/input',{type:'key',key:ch})}
  else{await api('/ui/api/browser/input',{type:'type',text:upper?ch.toUpperCase():ch});if(upper)toggleShift()}
  document.getElementById('status').textContent=label+' ✓'};
 return b}
function toggleShift(){upper=!upper;document.getElementById('shift').textContent=upper?'MAYS ON':'Mays'}
const kb=document.getElementById('kb');
for(const row of rowChars){const div=document.createElement('div');
 for(const ch of row)div.appendChild(vkBtn(ch,ch,false));kb.appendChild(div)}
const actions=document.createElement('div');
for(const [label,key] of [['Mays','__shift'],['Backspace','Backspace'],['Tab','Tab'],['Enter','Enter'],['Espacio','__space']])
 actions.appendChild(label==='Mays'
  ?(()=>{const b=vkBtn('Mays','',true);b.id='shift';b.onclick=toggleShift;return b})()
  :vkBtn(label,key==='__space'?' ':key,true));
kb.appendChild(actions);
reload();
</script>`);

export function createUiApp(): Hono {
  const app = new Hono();

  // Las páginas HTML no exigen token: lo pide el JS del navegador en el primer fetch.
  app.get('/ui', (c) => c.html(TREE_PAGE));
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
      const content = await readTextFile(path, 1, 2000);
      return c.json({ content });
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

  app.post('/ui/api/diff', async (c) => {
    if (!auth(c)) return c.json({ error: 'Unauthorized' }, 401);
    const { repo } = await c.req.json<{ repo: string }>();
    try {
      const diff = await gitDiff(repo, config.roots);
      return c.json({ diff });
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
