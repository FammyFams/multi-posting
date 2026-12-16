export function redact(text: string) {
  return text
    .replace(/(["']?\bauthorization["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\r\n,}]+)/gi, '$1[REDACTED]')
    .replace(
      /(["']?\b(?:access_token|refresh_token|code|client_secret|token)["']?\s*[:=]\s*)("(?:\\.|[^"\\])*"|'[^']*'|[^&\s,}]+)/gi,
      '$1[REDACTED]',
    )
    .replace(/\b(?:Bearer|OAuth)\s+[^\s,}"']+/gi, '[REDACTED]')
    .replace(/(token[\s:="'-]*)[a-z0-9_-]{41,}/gi, '$1[REDACTED]')
    .replace(/https?:\/\/\S+/gi, '[URL]');
}
export function createLogger(sink: (message: string) => void) {
  const log = (message: string) => sink(redact(message));
  return { log, info: log, warn: log, error: log };
}
