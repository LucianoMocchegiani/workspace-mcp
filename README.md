# workspace-mcp

Servidor MCP que pone carpetas autorizadas de una PC a disposición de un agente: leer, buscar y escribir archivos, además de búsqueda web opcional y ejecución de comandos opcional.

## Herramientas

| Tool | Qué hace |
|---|---|
| `list_roots` | Muestra las carpetas habilitadas y el modo |
| `list_dir` | Lista el contenido de una carpeta (hasta 3 niveles) |
| `read_file` | Lee texto con números de línea; permite `offset` y `limit` |
| `find_files` | Busca archivos por glob |
| `search_text` | Busca texto o expresiones regulares |
| `write_file` | Crea o reemplaza archivos (no se registra en solo lectura) |
| `edit_file` | Reemplaza texto exacto (no se registra en solo lectura) |
| `internet_search` | Busca en Brave Search; requiere API key |
| `run_terminal` | Ejecuta un comando único; requiere habilitación explícita |
| `browser_open`, `browser_screenshot`, `browser_key_down`, `browser_key_up`, `browser_tap_key` | Abre una web local permitida, devuelve capturas y permite jugar con teclado; `browser_tap_key` mantiene una tecla entre 1 y 2000 ms y la libera automáticamente |
| `browser_click` | Hace click resolviendo el objetivo por selector CSS, texto visible, rol (link/botón) o label/placeholder, con `first`/`last` como prefijo o sufijo |
| `browser_type` | Escribe en un campo (reemplaza el contenido) y opcionalmente pulsa Enter |
| `browser_extract` | Extrae texto, links o tablas de la página o de un selector (más barato que una captura) |
| `browser_axtree` | Snapshot de accesibilidad como texto: roles, nombres y estado de los elementos |
| `browser_reload`, `browser_errors`, `browser_close` | Recarga, consulta errores de consola y cierra el navegador |
| `desktop_screenshot` | Captura la pantalla real de Windows (o un rectángulo) y devuelve la imagen PNG; requiere habilitación explícita |
| `desktop_click` | Mueve el mouse a (x, y) y hace click izquierdo o derecho, simple o doble |
| `desktop_type` | Escribe texto en la ventana activa (los saltos de línea son Enter) |
| `desktop_keys` | Envía una combinación en sintaxis SendKeys (`^c` = Ctrl+C, `%{F4}` = Alt+F4, `{ENTER}`) |
| `image_generate` | Genera una imagen con GPT Image (OpenAI) y la devuelve como PNG; requiere `WORKSPACE_MCP_OPENAI_API_KEY` y tiene costo por uso |

En Agent Runtime, con el identificador de servidor `workspace`, las herramientas aparecen como `workspace__read_file`, etc.

## Uso con Docker

El Compose de este repositorio ejecuta **solo workspace-mcp**. No inicia Agent Runtime, PostgreSQL ni otros servicios: podés desplegar el MCP por separado y conectarlo a un Runtime existente.

```powershell
Copy-Item .env.example .env
# Editar .env: definir WORKSPACE_MCP_TOKEN y WORKSPACE_MCP_WORKSPACE.
# WORKSPACE_MCP_WORKSPACE es una ruta del host; por ejemplo D:/Workspace/projects.
docker compose up -d --build
```

El servidor queda publicado en `127.0.0.1:3020`. Para revisar su estado y logs:

```powershell
docker compose ps
docker compose logs -f workspace-mcp
```

La carpeta de `WORKSPACE_MCP_WORKSPACE` es el único volumen del host montado dentro del contenedor, en `/workspace`. Compose configura `/workspace` como raíz permitida. No se publica el contenido del disco fuera de esa carpeta.

Para habilitar el navegador, configurá `WORKSPACE_MCP_ENABLE_BROWSER=true` y una lista de orígenes en `WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS` (separados por `;`). Usá `*` para permitir cualquier sitio público (loopback y rangos privados siguen bloqueados). Con Docker Desktop, el frontend del juego puede ser `http://host.docker.internal:5173`; agregá también el origen/puerto del servidor WebSocket si es distinto. Reconstruí el servicio:

```powershell
# En .env:
# WORKSPACE_MCP_ENABLE_BROWSER=true
# WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS=http://host.docker.internal:5173;http://host.docker.internal:8080
docker compose up -d --build --force-recreate workspace-mcp
```

Desde Runtime, usá `browser_open` y luego `browser_screenshot`; `browser_key_down`/`browser_key_up` mantienen y liberan controles, y `browser_tap_key` hace una pulsación acotada que siempre se libera automáticamente. Abrí el juego también en tu navegador para entrar como segundo jugador. Solo se permite navegar/cargar recursos en los orígenes listados. El navegador es headless y no comparte la sesión ni las cookies de tu navegador personal.

El control del escritorio (`desktop_*`) **no funciona en Docker**: opera la pantalla y el teclado de la sesión de Windows donde corre el proceso. Se habilita con `WORKSPACE_MCP_ENABLE_DESKTOP=true` al correrlo fuera de Docker (`npm run dev`) con `WORKSPACE_MCP_READ_ONLY=false`. El agente puede mover el mouse, tipear en la ventana activa y capturar la pantalla; usalo solo en una cuenta de confianza. Para recortar un área, pasale `x`, `y`, `width`, `height` a `desktop_screenshot`.

Para habilitar comandos de terminal, configurá `WORKSPACE_MCP_ENABLE_TERMINAL=true` en `.env` y recreá el servicio:

```powershell
docker compose up -d --build --force-recreate workspace-mcp
```

Para habilitar búsqueda web, definí `WORKSPACE_MCP_BRAVE_API_KEY` en `.env` y recreá el servicio. Las consultas se envían a Brave; la herramienta devuelve resultados y URLs, pero no abre las páginas.

Para habilitar la generación de imágenes, definí `WORKSPACE_MCP_OPENAI_API_KEY` en `.env` y reiniciá el servicio. `image_generate` usa `gpt-image-2.5-flare` con calidad `low` por defecto (~$0.006 por imagen 1024×1024); acepta `size` (`1024x1024`, `1024x1536`, `1536x1024`) y `quality` (`low`, `medium`, `high`, `auto`). La imagen vuelve como PNG en base64 y queda guardada en `messages.tool_result` como cualquier captura.

## Conexión desde Agent Runtime

Agregá un servidor MCP con el identificador `workspace` y estos valores, adaptando la URL según dónde corra Runtime:

- Runtime en Docker Desktop y MCP en el host: `http://host.docker.internal:3020/mcp`.
- Runtime nativo en el mismo host: `http://localhost:3020/mcp`.
- Runtime en otro host/red: configurá la URL alcanzable del MCP y exponelo detrás de TLS y un proxy/firewall apropiados; no publiques el servicio directamente a Internet.

Configuración conceptual del servidor:

```json
{
  "workspace": {
    "url": "http://host.docker.internal:3020/mcp",
    "auth": null,
    "headers": {
      "X-Workspace-MCP-Token": "<WORKSPACE_MCP_TOKEN>"
    },
    "optional": true
  }
}
```

`optional: true` permite que Runtime siga funcionando si el MCP no está disponible. El token MCP es un secreto de servicio: guardá el mismo valor en la configuración de Runtime y en `.env` del MCP. En Agent Runtime, las tools quedan bajo el prefijo `workspace__`.

Para que Runtime resuelva el login de usuario contra workspace-mcp, configurá en **Admin → Auth** la introspección `http://host.docker.internal:3020/auth/me` (Runtime en Docker Desktop) o `http://localhost:3020/auth/me` (Runtime nativo). En workspace-mcp, `WORKSPACE_MCP_AUTH_USERNAME`, `WORKSPACE_MCP_AUTH_PASSWORD` y `WORKSPACE_MCP_AUTH_USER_ID` deben estar configurados juntos; el password debe tener al menos 12 caracteres. El `userId` debe permanecer estable, porque Runtime lo usa para aislar conversaciones.

El Bearer de usuario obtenido mediante `POST /auth/login` es independiente del `WORKSPACE_MCP_TOKEN`: el primero autentica al usuario frente a Runtime; el segundo autoriza a Runtime a llamar las herramientas MCP.

## Ejecución nativa

La modalidad nativa es útil para desarrollo. En este caso, las raíces permitidas son rutas reales del host y se separan con `;` en Windows:

```powershell
npm install
npx playwright install chromium
Copy-Item .env.example .env
# Configurar WORKSPACE_MCP_ROOTS y WORKSPACE_MCP_TOKEN en .env.
npm run dev
```

Por defecto escucha en `127.0.0.1:3020`. Para producción, usar `npm run build` y `npm start`.

## Seguridad

- Solo se puede acceder a `WORKSPACE_MCP_ROOTS`. Las rutas que salen de esas raíces mediante `..` o symlinks/junctions se rechazan.
- Secretos bloqueados para lectura y escritura: `.env`, `.env.*` (salvo `.env.example`), `*.pem`, `*.key`, `*.pfx`, `*.p12`, `id_rsa*` y `.npmrc`.
- No escribe dentro de `.git`; búsquedas y listados omiten directorios como `node_modules`, `.git` y `dist`.
- `/mcp` exige `X-Workspace-MCP-Token: <WORKSPACE_MCP_TOKEN>`; no usa el Bearer de Agent Runtime. Usá un secreto aleatorio de al menos 24 caracteres y no lo compartas.
- El puerto Docker se publica solo en loopback (`127.0.0.1`). Para acceso remoto, usa un proxy con TLS, autenticación y reglas de red adecuadas.
- `run_terminal` ejecuta comandos arbitrarios con los permisos del proceso dentro del contenedor. Está deshabilitada por defecto; si se activa, el proceso puede acceder a los montajes disponibles en el contenedor.
- Playwright está deshabilitado por defecto; al habilitarlo, la navegación y las solicitudes HTTP/WebSocket se restringen a los orígenes exactos configurados. El valor `*` permite cualquier sitio http/https, pero siguen bloqueados loopback y rangos privados (`localhost`, `127.x`, `10.x`, `172.16–31.x`, `192.168.x`, `169.254.x`, además de los equivalentes IPv6). Abrir el navegador solo para servicios de confianza.
- El login local es para un propietario configurado por entorno, no un sistema multiusuario. Las sesiones duran 8 horas, se guardan en memoria y se invalidan al reiniciar.
- `internet_search` consulta Brave; sus resultados son contenido externo no confiable.
- Los comandos tienen un timeout máximo de 120 segundos y la salida se limita a 64 KiB.
