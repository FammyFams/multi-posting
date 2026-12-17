import { z } from 'zod';
import type {
  AccountGroup,
  ConnectedAccount,
  LocalVideo,
  PublishDestination as Destination,
  PublishJob,
  DestinationStatus,
  GroupDefaults,
  ClassifiedError,
} from '../core/types';
import { uuid } from '../core/ids';
import { assertTransition, transitions } from '../core/stateMachine';
import { redact } from '../engine/logger';
import { serialize, type SqlDatabase } from './sql';

const str = z.string(),
  bool = z.boolean(),
  num = z.number(),
  strings = z.array(str);
const platform = z.enum(['youtube', 'instagram']);
const youtube = {
  privacy: z.enum(['private', 'unlisted', 'public']),
  madeForKids: bool,
  categoryId: str,
  tags: strings,
};
const defaults = z.strictObject({
  hashtags: strings,
  youtube: z.strictObject({ ...youtube, titleTemplate: str, descriptionTemplate: str }),
  instagram: z.strictObject({ captionTemplate: str, shareToFeed: bool }),
});
const snapshot = z.strictObject({
  accountId: str.min(1),
  remoteId: str.min(1),
  platform,
  mode: z.enum(['live', 'demo']),
  displayName: str,
  handle: str.nullable(),
});
const metadata = z.discriminatedUnion('platform', [
  z.strictObject({ ...youtube, platform: z.literal('youtube'), title: str, description: str }),
  z.strictObject({ platform: z.literal('instagram'), caption: str, shareToFeed: bool }),
]);
const progress = z.strictObject({
  uploadSessionUrl: str.optional(),
  containerId: str.optional(),
  bytesUploaded: num.optional(),
  remoteMediaId: str.optional(),
  permalink: str.optional(),
  remoteNotice: str.optional(),
  pendingSideEffect: z
    .enum(['yt_init_session', 'yt_upload', 'ig_create_container', 'ig_upload', 'ig_publish'])
    .optional(),
});
const classified = z.strictObject({
  kind: z.enum([
    'network',
    'rate_limited',
    'quota_exceeded',
    'auth',
    'identity_mismatch',
    'validation',
    'remote_processing',
    'unknown_outcome',
    'permanent',
  ]),
  code: str,
  message: str,
  retryAfterMs: num.optional(),
});
function parse<T>(column: string, value: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(value));
  } catch {
    throw new Error('Corrupt JSON in ' + column);
  }
}
function encode(value: unknown) {
  return JSON.stringify(value, (key, item: unknown) => {
    if (
      /^(?:(?:access|refresh|id)_?token|authorization|token|client_?secret)$/i.test(key) ||
      (typeof item === 'string' &&
        /(?:[?&](?:access_token|refresh_token|client_secret)=|\bBearer\s+)/i.test(item))
    )
      throw new Error('Credentials cannot be persisted');
    return item;
  });
}
function sanitized(e: ClassifiedError) {
  return { kind: e.kind, message: redact(e.message), code: redact(e.code), retryAfterMs: e.retryAfterMs };
}
type Row = Omit<Destination, 'snapshot' | 'metadata' | 'progress' | 'lastError' | 'isRepost'> & {
  snapshot_json: string;
  metadata_json: string;
  progress_json: string;
  last_error_json: string | null;
  is_repost: number;
};
const destSelect = `SELECT id,job_id jobId,account_id accountId,platform,snapshot_json,metadata_json,status,is_repost,
 progress_json,attempt_count attemptCount,next_attempt_at nextAttemptAt,last_error_json,
 created_at createdAt,updated_at updatedAt,completed_at completedAt FROM destinations`;
function decode({
  snapshot_json,
  metadata_json,
  progress_json,
  last_error_json,
  is_repost,
  ...row
}: Row): Destination {
  const frozen = parse('snapshot_json', snapshot_json, snapshot);
  const meta = parse('metadata_json', metadata_json, metadata);
  if (
    frozen.accountId !== row.accountId ||
    frozen.platform !== row.platform ||
    meta.platform !== row.platform ||
    !Object.hasOwn(transitions, row.status)
  )
    throw new Error('Inconsistent destination ' + row.id);
  return {
    ...row,
    snapshot: frozen,
    metadata: meta,
    isRepost: is_repost === 1,
    progress: parse('progress_json', progress_json, progress),
    lastError: last_error_json === null ? null : parse('last_error_json', last_error_json, classified),
  };
}
const accountSelect = `SELECT id,platform,mode,remote_id remoteId,display_name displayName,handle,avatar_url avatarUrl,auth_status authStatus,connected_at connectedAt,last_verified_at lastVerifiedAt FROM accounts`;
const videoSelect = `SELECT id,asset_id assetId,fingerprint,local_uri localUri,size_bytes sizeBytes,duration_ms durationMs,width,height,mime_type mimeType,created_at createdAt FROM videos`;
export class DuplicateDestinationError extends Error {
  constructor(readonly accountIds: string[]) {
    super('Video already scheduled for these accounts');
    this.name = 'DuplicateDestinationError';
  }
}
export class DestinationConflictError extends Error {
  constructor() {
    super('Destination changed or missing');
  }
}
export type DestinationInput = Pick<Destination, 'snapshot' | 'metadata'> & {
  id?: string;
  status?: 'draft' | 'queued';
};
type Patch = Partial<
  Pick<
    Destination,
    'status' | 'progress' | 'attemptCount' | 'nextAttemptAt' | 'lastError' | 'completedAt' | 'updatedAt'
  >
>;
export function createRepositories(db: SqlDatabase, generate = uuid, now = Date.now) {
  function op<A extends unknown[], T>(fn: (...args: A) => Promise<T>) {
    return (...args: A) => serialize(db, () => fn(...args));
  }
  const run = (sql: string, ...args: (string | number | null)[]) => db.runAsync(sql, args);
  async function setMembers(id: string, ids: string[]) {
    await run('DELETE FROM group_members WHERE group_id=?', id);
    for (const [i, account] of ids.entries())
      await run('INSERT INTO group_members VALUES(?,?,?)', id, account, i);
  }
  async function getDestination(id: string) {
    const row = await db.getFirstAsync<Row>(destSelect + ' WHERE id=?', [id]);
    return row ? decode(row) : null;
  }
  async function existing(videoId: string, ids: string[]) {
    if (!ids.length) return [];
    const rows = await db.getAllAsync<Row>(
      destSelect +
        ` WHERE video_id=? AND account_id IN (${ids.map(() => '?').join(',')}) AND is_repost=0 AND status<>'cancelled'`,
      [videoId, ...ids],
    );
    return rows.map(decode);
  }
  async function insert(jobId: string, videoId: string, d: DestinationInput, repost: boolean, at: number) {
    const id = d.id ?? generate();
    const s = snapshot.parse(d.snapshot),
      m = metadata.parse(d.metadata);
    if (s.platform !== m.platform) throw new Error('Metadata platform mismatch');
    try {
      await run(
        `INSERT INTO destinations(id,job_id,video_id,account_id,platform,snapshot_json,metadata_json,status,is_repost,progress_json,created_at,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,'{}',?,?)`,
        id,
        jobId,
        videoId,
        s.accountId,
        s.platform,
        encode(s),
        encode(m),
        d.status ?? 'queued',
        Number(repost),
        at,
        at,
      );
    } catch (error) {
      if (/destinations_no_dupes|destinations\.video_id, destinations\.account_id/i.test(String(error)))
        throw new DuplicateDestinationError([s.accountId]);
      throw error;
    }
    return id;
  }
  async function createJobWithDestinations(j: PublishJob, items: readonly DestinationInput[]) {
    const ids: string[] = [];
    await db.withTransactionAsync(async () => {
      const conflicts = await existing(
        j.videoId,
        items.map((d) => d.snapshot.accountId),
      );
      if (conflicts.length) throw new DuplicateDestinationError(conflicts.map((d) => d.accountId));
      await run(
        'INSERT INTO jobs VALUES(?,?,?,?,?,?,?)',
        j.id,
        j.videoId,
        j.caption,
        encode(strings.parse(j.groupIds)),
        j.rightsConfirmedAt,
        j.consentVersion,
        j.createdAt,
      );
      for (const item of items) ids.push(await insert(j.id, j.videoId, item, false, j.createdAt));
    });
    return ids;
  }
  async function updateDestination(id: string, patch: Patch, expected: DestinationStatus) {
    if (patch.status !== undefined) assertTransition(expected, patch.status);
    await db.withTransactionAsync(async () => {
      const d = await getDestination(id);
      if (!d || d.status !== expected) throw new DestinationConflictError();
      const next = { ...d, ...patch };
      const at = patch.updatedAt ?? now();
      const err = next.lastError ? encode(classified.parse(sanitized(next.lastError))) : null;
      const result = await run(
        `UPDATE destinations SET status=?,progress_json=?,attempt_count=?,next_attempt_at=?,last_error_json=?,updated_at=?,completed_at=? WHERE id=? AND status=?`,
        next.status,
        encode(progress.parse(next.progress)),
        next.attemptCount,
        next.nextAttemptAt,
        err,
        at,
        next.completedAt,
        id,
        expected,
      );
      if (!result.changes) throw new DestinationConflictError();
      const manual =
        next.status === 'queued' &&
        ['failed', 'needs_authorization', 'needs_verification'].includes(expected);
      await run(
        'INSERT INTO destination_events(destination_id,from_status,to_status,at,detail) VALUES(?,?,?,?,?)',
        id,
        expected,
        next.status,
        at,
        manual ? 'retry:' + d.attemptCount : (next.lastError?.kind ?? null),
      );
    });
  }
  return {
    upsertAccount: op(async (a: ConnectedAccount) => {
      await run(
        `INSERT INTO accounts VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(platform,mode,remote_id) DO UPDATE SET
 display_name=excluded.display_name,handle=excluded.handle,avatar_url=excluded.avatar_url,auth_status=excluded.auth_status,last_verified_at=excluded.last_verified_at`,
        a.id,
        a.platform,
        a.mode,
        a.remoteId,
        a.displayName,
        a.handle,
        a.avatarUrl,
        a.authStatus,
        a.connectedAt,
        a.lastVerifiedAt,
      );
      return db.getFirstAsync<ConnectedAccount>(
        accountSelect + ' WHERE platform=? AND mode=? AND remote_id=?',
        [a.platform, a.mode, a.remoteId],
      );
    }),
    listAccounts: op(() => db.getAllAsync<ConnectedAccount>(accountSelect + ' ORDER BY connected_at,id')),
    getAccount: op((id: string) => db.getFirstAsync<ConnectedAccount>(accountSelect + ' WHERE id=?', [id])),
    setAuthStatus: op((id: string, status: ConnectedAccount['authStatus']) =>
      run('UPDATE accounts SET auth_status=? WHERE id=?', status, id),
    ),
    deleteAccount: op((id: string) => run('DELETE FROM accounts WHERE id=?', id)),
    createGroup: op((g: AccountGroup) =>
      db.withTransactionAsync(async () => {
        await run(
          'INSERT INTO groups VALUES(?,?,?,?,?,?)',
          g.id,
          g.name,
          encode(defaults.parse(g.defaults)),
          g.sortOrder,
          g.createdAt,
          g.updatedAt,
        );
        await setMembers(g.id, g.memberAccountIds);
      }),
    ),
    renameGroup: op((id: string, name: string) =>
      run('UPDATE groups SET name=?,updated_at=? WHERE id=?', name, now(), id),
    ),
    deleteGroup: op((id: string) => run('DELETE FROM groups WHERE id=?', id)),
    updateDefaults: op((id: string, value: GroupDefaults) =>
      run(
        'UPDATE groups SET defaults_json=?,updated_at=? WHERE id=?',
        encode(defaults.parse(value)),
        now(),
        id,
      ),
    ),
    setMembers: op((id: string, ids: string[]) =>
      db.withTransactionAsync(async () => {
        await setMembers(id, ids);
        await run('UPDATE groups SET updated_at=? WHERE id=?', now(), id);
      }),
    ),
    listGroups: op(async (): Promise<AccountGroup[]> => {
      const groups = await db.getAllAsync<
        Omit<AccountGroup, 'defaults' | 'memberAccountIds'> & { defaults_json: string }
      >(
        'SELECT id,name,defaults_json,sort_order sortOrder,created_at createdAt,updated_at updatedAt FROM groups ORDER BY sort_order,id',
      );
      const members = await db.getAllAsync<{ group_id: string; account_id: string }>(
        'SELECT * FROM group_members ORDER BY position',
      );
      return groups.map(({ defaults_json, ...g }) => ({
        ...g,
        defaults: parse('defaults_json', defaults_json, defaults),
        memberAccountIds: members.filter((m) => m.group_id === g.id).map((m) => m.account_id),
      }));
    }),
    upsertByFingerprint: op(async (v: LocalVideo) => {
      await run(
        'INSERT INTO videos VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(fingerprint) DO UPDATE SET local_uri=excluded.local_uri',
        v.id,
        v.assetId,
        v.fingerprint,
        v.localUri,
        v.sizeBytes,
        v.durationMs,
        v.width,
        v.height,
        v.mimeType,
        v.createdAt,
      );
      return db.getFirstAsync<LocalVideo>(videoSelect + ' WHERE fingerprint=?', [v.fingerprint]);
    }),
    getVideo: op((id: string) => db.getFirstAsync<LocalVideo>(videoSelect + ' WHERE id=?', [id])),
    getJob: op(async (id: string): Promise<PublishJob | null> => {
      const row = await db.getFirstAsync<Omit<PublishJob, 'groupIds'> & { group_ids_json: string }>(
        'SELECT id,video_id videoId,caption,group_ids_json,rights_confirmed_at rightsConfirmedAt,consent_version consentVersion,created_at createdAt FROM jobs WHERE id=?',
        [id],
      );
      if (!row) return null;
      const { group_ids_json, ...job } = row;
      return { ...job, groupIds: parse('group_ids_json', group_ids_json, strings) };
    }),
    getDestination: op(getDestination),
    updateDestination: op(updateDestination),
    createJobWithDestinations: op(createJobWithDestinations),
    findExistingDestinations: op(existing),
    listRunnable: op(async (at: number) =>
      (
        await db.getAllAsync<Row>(
          destSelect +
            " WHERE status IN ('queued','uploading','processing','publishing') AND (next_attempt_at IS NULL OR next_attempt_at<=?) ORDER BY created_at,rowid",
          [at],
        )
      ).map(decode),
    ),
    // Reauthorization goes through queued. Preserve the last remote phase across that detour.
    resumePhase: op(async (id: string) => {
      const row = await db.getFirstAsync<{ to_status: DestinationStatus }>(
        `SELECT to_status FROM destination_events WHERE destination_id=?
         AND (to_status IN ('processing','publishing') OR detail='remote_processing')
         ORDER BY id DESC LIMIT 1`,
        [id],
      );
      return row?.to_status === 'processing' || row?.to_status === 'publishing' ? row.to_status : null;
    }),
    retryBaseline: op(async (id: string) => {
      const row = await db.getFirstAsync<{ detail: string }>(
        "SELECT detail FROM destination_events WHERE destination_id=? AND detail LIKE 'retry:%' ORDER BY id DESC LIMIT 1",
        [id],
      );
      return row ? Number(row.detail.slice(6)) : 0;
    }),
    createRepost: op(async (id: string) => {
      const d = await getDestination(id);
      const job = await db.getFirstAsync<{ video_id: string }>(
        'SELECT video_id FROM destinations WHERE id=?',
        [id],
      );
      if (!d || !job) throw new DestinationConflictError();
      return insert(d.jobId, job.video_id, { snapshot: d.snapshot, metadata: d.metadata }, true, now());
    }),
    getSetting: op(async <T>(key: string, schema: z.ZodType<T>) => {
      const row = await db.getFirstAsync<{ value_json: string }>(
        'SELECT value_json FROM settings WHERE key=?',
        [key],
      );
      return row ? parse('value_json', row.value_json, schema) : null;
    }),
    setSetting: op((key: string, value: z.infer<ReturnType<typeof z.json>>) => {
      encode({ [key]: value });
      return run('INSERT OR REPLACE INTO settings VALUES(?,?)', key, encode(z.json().parse(value)));
    }),
  };
}
export type Repositories = ReturnType<typeof createRepositories>;
