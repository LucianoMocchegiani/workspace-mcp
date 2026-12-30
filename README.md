# workspace-mcp

Servidor MCP que pone carpetas autorizadas de una PC a disposición de un agente: leer, buscar y escribir archivos, además de búsqueda web opcional y ejecución de comandos opcional.

**Para qué está destinado:** darle a un agente (Agent Runtime, Claude, etc.) un entorno de trabajo aislado por proyecto. Cada instancia del servidor monta una carpeta del host como único sandbox (`/workspace`), con token propio, así el agente solo ve lo que debe ver: los repos de ese workspace, ni más ni menos. Está pensado para correr en Docker, una instancia por workspace, en un VPS o en tu PC.

## Crear un workspace nuevo

`scripts/ws-create.sh` clona los repos que le pases en una carpeta nueva y genera el `README.md` (índice) automáticamente:

```bash
./scripts/ws-create.sh <nombre> <repo-url>... [repo-url...]
# Ejemplo:
./scripts/ws-create.sh phinx https://github.com/LucianoMocchegiani/agent-runtime
```

El índice queda en `<workspace>/README.md`; el agente lo lee al empezar y sabe qué repos tiene disponibles. Para agregar repos después, corré el script de nuevo o cloná a mano y agregá la línea al índice.

Después agregá el servicio en docker-compose apuntando `WORKSPACE_MCP_HOST_DIR` a la carpeta creada.

## Uso recomendado: un servicio por workspace

Cada workspace es una instancia independiente del servidor, con su propia carpeta, token y URL pública. Así un agente conectado al workspace A no ve nada del workspace B. Todos los servicios pueden compartir el mismo `docker-compose.yml`; solo cambia la carpeta montada, el token y el host de Traefik:

```yaml
services:
  phinx-workspace-mcp:
    image: ghcr.io/lucianomocchegiani/workspace-mcp:latest
    restart: unless-stopped
    environment:
      WORKSPACE_MCP_ROOTS: /workspace
      WORKSPACE_MCP_HOST: 0.0.0.0
      WORKSPACE_MCP_PORT: 3040
      WORKSPACE_MCP_TOKEN: "<token-unico-de-este-workspace>"
      WORKSPACE_MCP_ENABLE_TERMINAL: "true"
      WORKSPACE_MCP_READ_ONLY: "false"
      # Opcional: búsqueda web y navegador
      # WORKSPACE_MCP_BRAVE_API_KEY: "<brave-key>"
      # WORKSPACE_MCP_ENABLE_BROWSER: "true"
      # WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS: "*"   # preferí un allowlist explícito
      # WORKSPACE_MCP_BROWSER_STORAGE_STATE: /workspace/linkedin-storage-state.json
    volumes:
      # Carpeta creada por ws-create.sh, montada como único sandbox
      - /srv/agent-sandbox/phinx:/workspace
    ports:
      - "127.0.0.1:3040:3040"   # solo loopback; el acceso externo va por Traefik
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 1g
    cpus: 2
    labels:
      - traefik.enable=true
      - "traefik.http.routers.phinx-ws.rule=Host(`phinx-workspace-mcp.ejemplo.xyz`)"
      - traefik.http.routers.phinx-ws.entrypoints=websecure
      - traefik.http.routers.phinx-ws.tls.certresolver=letsencrypt
      - traefik.http.routers.phinx-ws.service=phinx-ws
      - traefik.http.services.phinx-ws.loadbalancer.server.port=3040

  # Otro workspace = copiar el bloque, cambiar carpeta/token/host/puerto
  faciliter-workspace-mcp:
    image: ghcr.io/lucianomocchegiani/workspace-mcp:latest
    restart: unless-stopped
    environment:
      WORKSPACE_MCP_ROOTS: /workspace
      WORKSPACE_MCP_HOST: 0.0.0.0
      WORKSPACE_MCP_PORT: 3040
      WORKSPACE_MCP_TOKEN: "<otro-token>"
      WORKSPACE_MCP_ENABLE_TERMINAL: "true"
      WORKSPACE_MCP_READ_ONLY: "false"
    volumes:
      - /srv/agent-sandbox/faciliter:/workspace
    ports:
      - "127.0.0.1:3041:3040"
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 1g
    cpus: 2
    labels:
      - traefik.enable=true
      - "traefik.http.routers.faciliter-ws.rule=Host(`faciliter-workspace-mcp.ejemplo.xyz`)"
      - traefik.http.routers.faciliter-ws.entrypoints=websecure
      - traefik.http.routers.faciliter-ws.tls.certresolver=letsencrypt
      - traefik.http.routers.faciliter-ws.service=faciliter-ws
      - traefik.http.services.faciliter-ws.loadbalancer.server.port=3040
```

Flujo completo para un workspace nuevo:

```bash
# 1. Crear la carpeta con los repos y el índice
./scripts/ws-create.sh miws https://github.com/org/repo-a https://github.com/org/repo-b

# 2. Generar un token único y ponerlo en el compose
openssl rand -hex 24

# 3. Copiar el bloque de servicio, cambiar nombre/carpeta/token/host de Traefik
# 4. docker compose up -d miws-workspace-mcp

# 5. En Agent Runtime, agregar el MCP con la URL pública y el header del token:
#    { "miws": { "url": "https://miws-workspace-mcp.ejemplo.xyz/mcp",
#                "headers": { "X-Workspace-MCP-Token": "<token>" }, "optional": true } }
```

Recomendaciones de hardening (ya incluidas en el ejemplo): `cap_drop: [ALL]`, `no-new-privileges`, límites de memoria/CPU, puerto publicado solo en loopback y Traefik con TLS al frente. `WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS: "*"` es cómodo para pruebas pero permite que el agente navegue a cualquier sitio (con SSRF contra servicios locales bloqueado); en producción preferí listar los orígenes exactos.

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

En Agent Runtime, con el identificador de servidor `workspace`, las herramientas aparecen como `workspace__read_file`, etc.

## Uso con Docker

El Compose de este repositorio ejecuta **solo workspace-mcp**. No inicia Agent Runtime, PostgreSQL ni otros servicios: podés desplegar el MCP por separado y conectarlo a un Runtime existente.

```powershell
Copy-Item .env.example .env
# Editar .env: definir WORKSPACE_MCP_TOKEN y WORKSPACE_MCP_HOST_DIR.
# WORKSPACE_MCP_HOST_DIR es una ruta del host; por ejemplo D:/Workspace/projects.
docker compose up -d --build
```

El servidor queda publicado en `127.0.0.1:3020`. Para revisar su estado y logs:

```powershell
docker compose ps
docker compose logs -f workspace-mcp
```

La carpeta de `WORKSPACE_MCP_HOST_DIR` es el único volumen del host montado dentro del contenedor, en `/workspace`. Compose configura `/workspace` como raíz permitida. No se publica el contenido del disco fuera de esa carpeta.

Para habilitar el navegador, configurá `WORKSPACE_MCP_ENABLE_BROWSER=true` y una lista de orígenes en `WORKSPACE_MCP_BROWSER_ALLOWED_ORIGINS` (separados por `;`). Usá `*` para permitir cualquier host http/https, incluidos loopback y rangos privados (ojo: eso habilita SSRF contra servicios locales). Con Docker Desktop, el frontend del juego puede ser `http://host.docker.internal:5173`; agregá también el origen/puerto del servidor WebSocket si es distinto. Reconstruí el servicio:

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
- `internet_search` consulta Brave; sus resultados son contenido externo no confiable.
- Los comandos tienen un timeout máximo de 120 segundos y la salida se limita a 64 KiB.
