const IMAGES_URL = 'https://api.openai.com/v1/images/generations';
const MODEL = 'gpt-image-2.5-flare';
const REQUEST_TIMEOUT_MS = 120_000;

export type ImageGenOptions = {
  size?: string;
  quality?: 'low' | 'medium' | 'high' | 'auto';
};

export function buildImageRequestBody(prompt: string, options: ImageGenOptions = {}): Record<string, unknown> {
  return {
    model: MODEL,
    prompt,
    quality: options.quality ?? 'low',
    size: options.size ?? '1024x1024',
  };
}

/** Genera una imagen con GPT Image y devuelve el PNG en base64. */
export async function generateImage(prompt: string, apiKey: string, options: ImageGenOptions = {}): Promise<string> {
  const normalizedPrompt = prompt.trim();
  if (normalizedPrompt.length < 2) {
    throw new Error('El prompt debe tener al menos 2 caracteres');
  }

  let response: Response;
  try {
    response = await fetch(IMAGES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(buildImageRequestBody(normalizedPrompt, options)),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new Error('La generación de imagen excedió el tiempo límite de 120 segundos');
    }
    throw new Error('No se pudo conectar con la API de OpenAI');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    if (response.status === 401 || response.status === 403) {
      throw new Error('OpenAI rechazó la API key; revisá WORKSPACE_MCP_OPENAI_API_KEY');
    }
    if (response.status === 429) {
      throw new Error('OpenAI alcanzó el límite de solicitudes; probá más tarde');
    }
    throw new Error(`OpenAI respondió con HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }

  const data = (await response.json()) as { data?: Array<{ b64_json?: string }> };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error('OpenAI no devolvió ninguna imagen');
  }
  return b64;
}
