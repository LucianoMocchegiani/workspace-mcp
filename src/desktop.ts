import { spawn } from 'node:child_process';
import { config } from './config.js';

function assertDesktop(): void {
  if (!config.desktopEnabled || config.readOnly) {
    throw new Error('El control del escritorio está deshabilitado. Configurá WORKSPACE_MCP_ENABLE_DESKTOP=true y WORKSPACE_MCP_READ_ONLY=false para habilitarlo.');
  }
}

/** Corre un script de PowerShell y devuelve su stdout. */
function powershell(script: string): Promise<string> {
  // ProgressPreference evita el ruido CLIXML que PowerShell escribe en stderr.
  const encoded = Buffer.from(`$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';${script}`, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-STA', '-OutputFormat', 'Text', '-EncodedCommand', encoded], { windowsHide: true });
    const out: string[] = [];
    const err: string[] = [];
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk.toString('utf8')));
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk.toString('utf8')));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) return resolve(out.join(''));
      const detail = err.join('').replace(/<Objs[\s\S]*<\/Objs>/g, '').trim().slice(0, 300);
      reject(new Error(`PowerShell falló (código ${code}): ${detail}`));
    });
  });
}

const CAPTURE = `
Add-Type -AssemblyName System.Windows.Forms,System.Drawing;
$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;
X Y W H
$bmp=New-Object System.Drawing.Bitmap $w,$h;
$g=[System.Drawing.Graphics]::FromImage($bmp);
$g.CopyFromScreen($x,$y,0,0,$bmp.Size);
$ms=New-Object System.IO.MemoryStream;
$bmp.Save($ms,[System.Drawing.Imaging.ImageFormat]::Png);
[Console]::Out.Write([Convert]::ToBase64String($ms.ToArray()))`;

function intArg(value: number | undefined): number {
  return value ?? 0;
}

export async function desktopScreenshot(rect?: { x?: number; y?: number; width?: number; height?: number }): Promise<string> {
  assertDesktop();
  const x = intArg(rect?.x);
  const y = intArg(rect?.y);
  for (const value of [x, y, rect?.width, rect?.height]) {
    if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
      throw new Error('x, y, width y height deben ser enteros positivos.');
    }
  }
  const size = rect?.width && rect?.height ? `$w=${rect.width};$h=${rect.height};` : '$w=$b.Width;$h=$b.Height;';
  const script = CAPTURE.replace('X Y W H', `$x=${x};$y=${y};${size}`);
  return powershell(script);
}

export async function desktopClick(x: number, y: number, button: 'left' | 'right' = 'left', double = false): Promise<string> {
  assertDesktop();
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error('x e y deben ser enteros.');
  const [down, up] = button === 'right' ? [8, 16] : [2, 4];
  const click = `[W.U]::mouse_event(${down},0,0,0,[UIntPtr]::Zero);[W.U]::mouse_event(${up},0,0,0,[UIntPtr]::Zero);`;
  const script = `
Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int X,int Y);[DllImport("user32.dll")] public static extern void mouse_event(uint f,uint dx,uint dy,uint d,UIntPtr e);' -Name U -Namespace W;
[W.U]::SetCursorPos(${x},${y});
Start-Sleep -Milliseconds 100;
${click}${double ? `Start-Sleep -Milliseconds 80;${click}` : ''}`;
  await powershell(script);
  return `Click ${button}${double ? ' doble' : ''} en (${x}, ${y})`;
}

/** Escapa los metacaracteres de SendKeys para que el texto se escriba literal. */
export function escapeSendKeys(text: string): string {
  return text.replace(/[\r\n]|[+^%~(){}[\]]/g, (char) => (char === '\n' || char === '\r' ? '{ENTER}' : `{${char}}`));
}

export async function desktopType(text: string): Promise<string> {
  assertDesktop();
  if (!text) throw new Error('El texto no puede estar vacío.');
  const b64 = Buffer.from(escapeSendKeys(text), 'utf8').toString('base64');
  await powershell(`
Add-Type -AssemblyName System.Windows.Forms;
[System.Windows.Forms.SendKeys]::SendWait([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')))`);
  return `Texto escrito (${text.length} caracteres)`;
}

/** Envía una combinación en sintaxis de SendKeys: ^c, %{F4}, {ENTER}, +{TAB}. */
export async function desktopKeys(keys: string): Promise<string> {
  assertDesktop();
  if (!keys) throw new Error('Las teclas no pueden estar vacías.');
  if (/[;'"$`\\]/.test(keys)) throw new Error('Las teclas no pueden incluir ; \' " $ ` \\');
  await powershell(`Add-Type -AssemblyName System.Windows.Forms;[System.Windows.Forms.SendKeys]::SendWait('${keys}')`);
  return `Teclas enviadas: ${keys}`;
}

/** Abre la herramienta de recortes de Windows (Win+Shift+S) y devuelve el recorte del portapapeles. */
export async function desktopSnip(): Promise<string> {
  assertDesktop();
  // shortcut: pisa el portapapeles del usuario y espera hasta 60 s a que recorte a mano.
  return powershell(`
Add-Type -AssemblyName System.Windows.Forms,System.Drawing;
Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);' -Name K -Namespace W;
[System.Windows.Forms.Clipboard]::Clear();
[W.K]::keybd_event(0x5B,0,0,[UIntPtr]::Zero);[W.K]::keybd_event(0x10,0,0,[UIntPtr]::Zero);[W.K]::keybd_event(0x53,0,0,[UIntPtr]::Zero);
[W.K]::keybd_event(0x53,0,2,[UIntPtr]::Zero);[W.K]::keybd_event(0x10,0,2,[UIntPtr]::Zero);[W.K]::keybd_event(0x5B,0,2,[UIntPtr]::Zero);
$deadline=(Get-Date).AddSeconds(60);
while((Get-Date) -lt $deadline){
  $img=[System.Windows.Forms.Clipboard]::GetImage();
  if($img){$ms=New-Object System.IO.MemoryStream;$img.Save($ms,[System.Drawing.Imaging.ImageFormat]::Png);[Console]::Out.Write([Convert]::ToBase64String($ms.ToArray()));exit 0}
  Start-Sleep -Milliseconds 500
}
[Console]::Error.Write('No aparecio ninguna captura en el portapapeles.');
exit 1`);
}
