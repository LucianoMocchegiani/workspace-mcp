export function escapeTerminalOutput(text: string): string {
  return text.replaceAll('\0', '\\u0000');
}
