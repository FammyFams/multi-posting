import { File, UploadType } from 'expo-file-system';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';
import { NetworkError, type FileUploader } from '../platforms/http';

export class WaitingForWifi extends NetworkError {
  readonly code = 'waiting_for_wifi';
  constructor() {
    super('Waiting for Wi-Fi.', false);
  }
}

export function createUploader(wifiOnly: () => Promise<boolean>): FileUploader {
  return {
    async upload({ fileUri, method, url, headers, onProgress }) {
      if (await wifiOnly()) {
        const state = await getNetworkStateAsync().catch(() => null);
        if (state?.type !== NetworkStateType.WIFI || state.isConnected === false) throw new WaitingForWifi();
      }
      let started = false;
      try {
        const task = new File(fileUri).createUploadTask(url, {
          uploadType: UploadType.BINARY_CONTENT,
          httpMethod: method,
          headers,
          sessionType: 'background',
          onProgress: ({ bytesSent, totalBytes }) => onProgress(bytesSent, totalBytes),
        });
        // Native transfers can complete before the first JS progress event arrives.
        started = true;
        const result = await task.uploadAsync();
        if (result.status <= 0) throw new NetworkError('No upload response.', true);
        return {
          status: result.status,
          headers: Object.fromEntries(Object.entries(result.headers).map(([k, v]) => [k.toLowerCase(), v])),
          bodyText: result.body,
        };
      } catch {
        throw new NetworkError('Video transfer failed.', started);
      }
    },
  };
}
