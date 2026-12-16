import type { ProgressReporter } from '../core/adapter';

export interface HttpResponse {
  status: number;
  /** Both transports return lower-case header names. */
  headers: Record<string, string>;
  bodyText: string;
}
export interface HttpClient {
  request(request: {
    method: 'GET' | 'POST' | 'PUT';
    url: string;
    headers: Record<string, string>;
    body?: string;
  }): Promise<HttpResponse>;
}
export interface FileUploader {
  upload(request: {
    fileUri: string;
    method: 'POST' | 'PUT';
    url: string;
    headers: Record<string, string>;
    onProgress: ProgressReporter;
  }): Promise<HttpResponse>;
}
export class HttpError extends Error {
  constructor(readonly response: HttpResponse) {
    super('HTTP ' + response.status);
  }
}
export class NetworkError extends Error {
  constructor(
    message: string,
    readonly maybeSent: boolean,
  ) {
    super(message);
  }
}
export function requireSuccess(response: HttpResponse): HttpResponse {
  if (response.status < 200 || response.status >= 300) throw new HttpError(response);
  return response;
}
export function fetchHttpClient(timeoutMs = 30000): HttpClient {
  return {
    async request({ url, ...options }) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        const headers: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });
        return { status: response.status, headers, bodyText: await response.text() };
      } catch {
        throw new NetworkError(
          controller.signal.aborted ? 'Request timed out.' : 'Connection failed.',
          options.method !== 'GET',
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
