import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Hono } from 'hono';
import { isAuthorizedMcpRequest } from './auth/mcp-authorization.js';
import { config } from './config.js';
import { displayPath, resolveAllowed } from './paths.js';
import { listDirEntries, readTextFile, runTerminal, searchText, writeTextFile } from './tools.js';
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
    <a href="/ui/editor" style="margin-left:12px">Editor →</a>
    <a href="/ui/browser" style="margin-left:12px">Navegador remoto →</a></p>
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
async function openPath(path,isDir){if(isDir)return;location.href='/ui/editor?path='+encodeURIComponent(path)}
async function doSearch(){const c=document.getElementById('content');c.textContent='buscando…';
 const d=await api('/ui/api/search',{pattern:document.getElementById('q').value});c.textContent=d.results||d.error}
document.addEventListener('click',async e=>{const el=e.target;const p=el.dataset?.path;if(!p)return;
 if(el.className==='dir'){const r=await fetch('/ui/api/tree?path='+encodeURIComponent(p),{headers:H});el.outerHTML=await r.text();return}
 openPath(p)});
tree();
</script>`);

const EDITOR_PAGE = html(`<nav><div style="padding:4px 0"><button class="btn" onclick="newFile()">＋ Archivo</button> <button class="btn" onclick="newDir()">＋ Carpeta</button></div><div id="tree">cargando…</div></nav>
<main>
 <p><span id="path">—</span> <button class="btn" id="save" disabled onclick="save()">Guardar (Ctrl+S)</button>
    <button class="btn" id="diff" disabled onclick="showDiff()">Diff</button>
    <a href="/ui">← File browser</a> <span id="status"></span></p>
 <div id="editor" style="height:60vh;border-bottom:1px solid #444"></div>
<div style="padding:4px 12px"><form id="tf" style="display:flex;gap:6px"><input id="tcwd" placeholder="cwd (opcional)" style="width:20%"><input id="tcmd" placeholder="comando…" style="flex:1" autocomplete="off"><button class="btn">Run</button></form><pre id="tout" style="max-height:20vh;overflow:auto;font-size:12px;margin:4px 0"></pre></div>
</main>
<script src="https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js"></script>
<script>
const t=localStorage.getItem('tok')||prompt('Token de acceso:');
localStorage.setItem('tok',t);
const H={'X-Workspace-MCP-Token':t};
const path=new URLSearchParams(location.search).get('path')||'';
document.getElementById('path').textContent=path||'(elegí un archivo en el árbol)';
async function api(p,body){const r=await fetch(p,{method:body?'POST':'GET',headers:{...H,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 if(r.status===401){alert('Token inválido');localStorage.removeItem('tok');location.reload();throw 0}
 return r.json()}
async function tree(){const r=await fetch('/ui/api/tree',{headers:H});const d=await r.text();document.getElementById('tree').innerHTML=d}
document.addEventListener('click',async e=>{const el=e.target;const p=el.dataset?.path;if(!p)return;
 if(el.className==='dir'){const r=await fetch('/ui/api/tree?path='+encodeURIComponent(p),{headers:H});el.outerHTML=await r.text();return}
 location.href='/ui/editor?path='+encodeURIComponent(p)});
let editor;
require.config({paths:{vs:'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs'}});
require(['vs/editor/editor.main'],async()=>{
 editor=monaco.editor.create(document.getElementById('editor'),{theme:'vs-dark',automaticLayout:true});
 if(path){
  const d=await api('/ui/api/file?path='+encodeURIComponent(path));
  if(d.error){document.getElementById('status').textContent=d.error;return}
  editor.setValue(d.content);
  const ext=path.split('.').pop();
  const langs={ts:'typescript',js:'javascript',json:'json',md:'markdown',css:'css',html:'html',py:'python',sh:'shell',yml:'yaml',yaml:'yaml',sql:'sql'};
  monaco.editor.setModelLanguage(editor.getModel(),langs[ext]||'plaintext');
  document.getElementById('save').disabled=false;
  document.getElementById('diff').disabled=false;
 }
 editor.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyS,save);
});
let diffOn=false,fileModel;
async function showDiff(){
 if(diffOn){editor.setModel(fileModel);diffOn=false;document.getElementById('diff').textContent='Diff';return}
 if(!path)return;
 const repo=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'.',"diff":false;
