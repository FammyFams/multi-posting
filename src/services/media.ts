import { Directory, File, Paths } from 'expo-file-system';
import * as Picker from 'expo-image-picker';
import * as Library from 'expo-media-library';
import type { LocalVideo } from '../core/types';
import type { Repositories } from '../data/repositories';
import { serialize, type SqlDatabase } from '../data/sql';
import type { MediaAccess, MediaService, VideoCandidate } from './appServices.types';

function access(response: Library.PermissionResponse): MediaAccess {
  if (response.status === 'undetermined') return 'undetermined';
  return response.accessPrivileges ?? (response.granted ? 'all' : 'none');
}

function extension(uri: string) {
  return /\.([a-z0-9]{1,10})(?:[?#].*)?$/i.exec(uri)?.[1]?.toLowerCase();
}

function mime(ext?: string) {
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'mp4' || ext === 'm4v') return 'video/mp4';
  return null;
}

export function videosDirectory() {
  return new Directory(Paths.document, 'videos');
}

export function deleteVideoCopy(uri: string) {
  const file = new File(uri);
  if (file.parentDirectory.uri !== videosDirectory().uri) throw new Error('Invalid video location.');
  if (file.exists) file.delete();
}

async function fingerprint(file: File, size: number, candidate: VideoCandidate) {
  if (size < 1_000_000_000 && typeof file.digest === 'function') {
    const hash = await file.digest('SHA-256').catch(() => null);
    if (hash) return 'sha256:' + hash;
  }
  return [candidate.assetId ?? 'noasset', size, candidate.durationMs].join(':');
}

export function createMediaService(db: SqlDatabase, repo: Repositories, uuid: () => string): MediaService {
  // The repository replaces local_uri on conflict. Serialize imports so two concurrent
  // picks cannot both decide that a fingerprint needs a new file.
  let imports = Promise.resolve();
  async function persist(candidate: VideoCandidate): Promise<LocalVideo> {
    const { assetId, previewUri, width, height, durationMs } = candidate;
    // A picker may supply an asset id even without Photos access. Keep its exact file.
    const uri =
      assetId && (previewUri === assetId || previewUri.startsWith('ph://'))
        ? await new Library.Asset(assetId).getUri()
        : previewUri;
    const source = new File(uri);
    const ext = extension(uri) ?? (candidate.mimeType === 'video/quicktime' ? 'mov' : 'mp4');
    const directory = videosDirectory();
    directory.create({ intermediates: true, idempotent: true });
    const id = uuid();
    const file = new File(directory, id + '.' + ext);
    let keep = false;
    try {
      await source.copy(file);
      const sizeBytes = file.size;
      if (!sizeBytes) throw new Error('Could not read the selected video.');
      const key = await fingerprint(file, sizeBytes, candidate);
      const existing = await serialize(db, () =>
        db.getFirstAsync<{ id: string }>('SELECT id FROM videos WHERE fingerprint=?', [key]),
      );
      if (existing) {
        const video = await repo.getVideo(existing.id);
        if (video && new File(video.localUri).exists) return video;
      }
      const saved = await repo.upsertByFingerprint({
        id,
        assetId,
        fingerprint: key,
        localUri: file.uri,
        sizeBytes,
        durationMs,
        width,
        height,
        mimeType: candidate.mimeType ?? mime(ext) ?? (file.type || 'application/octet-stream'),
        createdAt: Date.now(),
      });
      if (!saved) throw new Error('Could not save video.');
      keep = true;
      return saved;
    } finally {
      if (!keep && file.exists) file.delete();
    }
  }

  return {
    getAccess: async () => access(await Library.getPermissionsAsync(false, ['video'])),
    requestAccess: async () => access(await Library.requestPermissionsAsync(false, ['video'])),
    presentLimitedPicker: () => Library.presentPermissionsPicker(['video']),
    async latestVideo() {
      const [asset] = await new Library.Query()
        .eq(Library.AssetField.MEDIA_TYPE, Library.MediaType.VIDEO)
        .orderBy({ key: Library.AssetField.CREATION_TIME, ascending: false })
        .limit(1)
        .exe();
      if (!asset) return null;
      const [duration, width, height, created, filename, isInCloud] = await Promise.all([
        asset.getDuration(),
        asset.getWidth(),
        asset.getHeight(),
        asset.getCreationTime(),
        asset.getFilename(),
        process.env.EXPO_OS === 'ios' ? asset.getIsInCloud() : false,
      ]);
      return {
        assetId: asset.id,
        previewUri: isInCloud ? asset.id : await asset.getUri(),
        // Native iOS and Android both return milliseconds (the d.ts comment saying "seconds" is wrong in SDK 58).
        durationMs: Math.round(duration ?? 0),
        width,
        height,
        sizeBytes: null,
        mimeType: mime(extension(filename)),
        createdAt: created, // milliseconds on both platforms
        isInCloud,
      };
    },
    async pickVideo() {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        preferredAssetRepresentationMode: Picker.UIImagePickerPreferredAssetRepresentationMode.Current,
        shouldDownloadFromNetwork: true,
      });
      const asset = result.assets?.[0];
      if (!asset) return null;
      return {
        assetId: asset.assetId ?? null,
        previewUri: asset.uri,
        durationMs: asset.duration ?? 0,
        width: asset.width,
        height: asset.height,
        sizeBytes: asset.fileSize ?? null,
        mimeType: asset.mimeType ?? mime(extension(asset.fileName ?? asset.uri)),
        createdAt: null,
        isInCloud: false,
      };
    },
    persist(candidate) {
      const task = imports.then(() => persist(candidate));
      imports = task.then(
        () => undefined,
        () => undefined,
      );
      return task;
    },
  };
}
