import { expect, jest, test } from '@jest/globals';
import { openDatabase } from '../../data/openDatabase';
import { sqljsDatabase } from '../../data/__testutils__/sqljsDatabase';
import { migrate } from '../../data/migrations';
import { buildMetadata } from '../../core/captions';
import { createAppServices } from '../appServices';
import { createUploader } from '../uploader';

jest.mock('../../data/openDatabase', () => ({ openDatabase: jest.fn() }));
jest.mock('../googleAuth', () => ({}));
jest.mock('../metaAuth', () => ({}));
jest.mock('../secureStore', () => ({ secureKeyValueStore: {} }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-media-library', () => ({}));
jest.mock('expo-crypto', () => {
  let n = 0;
  return { randomUUID: () => String(++n) };
});
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI' },
  getNetworkStateAsync: async () => ({ type: 'CELLULAR', isConnected: true }),
}));

const mockFiles = new Map<string, string>();
const mockUpload =
  jest.fn<() => Promise<{ status: number; headers: Record<string, string>; body: string }>>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///documents' },
  UploadType: { BINARY_CONTENT: 0 },
  Directory: class {
    uri: string;
    constructor(path: string, name: string) {
      this.uri = path + '/' + name;
    }
    create() {}
  },
  File: class {
    uri: string;
    size = 500;
    constructor(path: string | { uri: string }, name: string) {
      this.uri = typeof path === 'string' ? path : path.uri + '/' + name;
    }
    get parentDirectory() {
      return { uri: this.uri.slice(0, this.uri.lastIndexOf('/')) };
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    async copy(target: { uri: string }) {
      mockFiles.set(target.uri, this.uri);
    }
    async digest() {
      return 'ab'.repeat(32);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    createUploadTask() {
      return { uploadAsync: mockUpload };
    }
  },
}));

test('memoized services run a four-account demo without network or vault access, then clean up', async () => {
  const db = await sqljsDatabase();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  const [app, other] = await Promise.all([createAppServices(), createAppServices()]);
  expect(other).toBe(app);
  expect(openDatabase).toHaveBeenCalledTimes(1);
  const accounts = await app.accounts.addDemoAccounts();
  expect(accounts).toHaveLength(4);
  const candidate = {
    assetId: 'picker',
    previewUri: 'file:///exact.mov',
    durationMs: 5000,
    width: 1080,
    height: 1920,
    sizeBytes: null,
    mimeType: null,
    createdAt: null,
    isInCloud: false,
  };
  const [video, duplicate] = await Promise.all([app.media.persist(candidate), app.media.persist(candidate)]);
  expect(duplicate).toEqual(video);
  expect(video.fingerprint).toBe('sha256:' + 'ab'.repeat(32));
  expect(mockFiles.size).toBe(1);
  expect(mockFiles.get(video.localUri)).toBe(candidate.previewUri);
  await app.settings.update({ deleteLocalCopiesAfterPublish: true });
  const group = await app.groups.create('Demo');
  await app.groups.setMembers(
    group.id,
    accounts.map((a) => a.id),
  );
  const updates: Record<string, number>[] = [];
  const unsubscribe = app.publishing.subscribe((value) => updates.push(value));
  await app.publishing.publish({
    video,
    caption: 'demo',
    groupIds: [group.id],
    consentVersion: '1',
    rightsConfirmedAt: 1,
    destinations: accounts.map((a) => ({
      accountId: a.id,
      metadata: buildMetadata(a.platform, group.defaults, 'demo'),
    })),
  });
  for (let i = 0; i < 3; i++) await app.publishing.resume();
  unsubscribe();
  expect((await app.publishing.history())[0]?.destinations.map((d) => d.status)).toEqual(
    Array(4).fill('published'),
  );
  expect(updates.some((value) => Object.values(value).includes(1))).toBe(true);
  expect(updates.at(-1)).toEqual({});
  expect(mockFiles.size).toBe(0);
  expect(mockUpload).not.toHaveBeenCalled();
  const restored = await app.media.persist(candidate);
  expect(restored.id).toBe(video.id);
  expect(mockFiles.has(restored.localUri)).toBe(true);
});

test('Wi-Fi preflight prevents dispatch and ambiguous upload failures require reconciliation', async () => {
  const request = {
    method: 'PUT' as const,
    url: 'https://example.invalid',
    headers: {},
    fileUri: 'file:///exact.mov',
    onProgress: jest.fn(),
  };
  await expect(createUploader(async () => true).upload(request)).rejects.toMatchObject({
    code: 'waiting_for_wifi',
    maybeSent: false,
  });
  expect(mockUpload).not.toHaveBeenCalled();
  const uploader = createUploader(async () => false);
  mockUpload.mockRejectedValueOnce(new Error('connection closed'));
  await expect(uploader.upload(request)).rejects.toMatchObject({ maybeSent: true });
  mockUpload.mockResolvedValueOnce({ status: 201, headers: { Location: 'path' }, body: 'ok' });
  await expect(uploader.upload(request)).resolves.toEqual({
    status: 201,
    headers: { location: 'path' },
    bodyText: 'ok',
  });
});
