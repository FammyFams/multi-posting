import { serialize, type SqlDatabase } from './sql';
const migrations = [
  `
CREATE TABLE accounts(
 id TEXT PRIMARY KEY NOT NULL, platform TEXT NOT NULL CHECK(platform IN ('youtube','instagram')),
 mode TEXT NOT NULL CHECK(mode IN ('live','demo')), remote_id TEXT NOT NULL, display_name TEXT NOT NULL,
 handle TEXT, avatar_url TEXT, auth_status TEXT NOT NULL, connected_at INTEGER NOT NULL,last_verified_at INTEGER,
 UNIQUE(platform,mode,remote_id));
CREATE TABLE groups(id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL UNIQUE COLLATE NOCASE,
 defaults_json TEXT NOT NULL,sort_order INTEGER NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE group_members(group_id TEXT NOT NULL REFERENCES groups ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts ON DELETE CASCADE,position INTEGER NOT NULL,PRIMARY KEY(group_id,account_id));
CREATE TABLE videos(id TEXT PRIMARY KEY NOT NULL,asset_id TEXT,fingerprint TEXT NOT NULL UNIQUE,local_uri TEXT NOT NULL,
 size_bytes INTEGER NOT NULL,duration_ms INTEGER NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,mime_type TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE jobs(id TEXT PRIMARY KEY NOT NULL,video_id TEXT NOT NULL REFERENCES videos,caption TEXT NOT NULL,
 group_ids_json TEXT NOT NULL,rights_confirmed_at INTEGER NOT NULL,consent_version TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE destinations(id TEXT PRIMARY KEY NOT NULL,job_id TEXT NOT NULL REFERENCES jobs ON DELETE CASCADE,
 video_id TEXT NOT NULL,account_id TEXT NOT NULL,platform TEXT NOT NULL,snapshot_json TEXT NOT NULL,metadata_json TEXT NOT NULL,
 status TEXT NOT NULL,is_repost INTEGER NOT NULL DEFAULT 0,progress_json TEXT NOT NULL,attempt_count INTEGER NOT NULL DEFAULT 0,
 next_attempt_at INTEGER,last_error_json TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,completed_at INTEGER);
CREATE UNIQUE INDEX destinations_no_dupes ON destinations(video_id,account_id) WHERE is_repost=0 AND status <> 'cancelled';
CREATE INDEX destinations_status ON destinations(status,next_attempt_at);
CREATE TABLE destination_events(id INTEGER PRIMARY KEY AUTOINCREMENT,destination_id TEXT NOT NULL REFERENCES destinations ON DELETE CASCADE,
 from_status TEXT,to_status TEXT NOT NULL,at INTEGER NOT NULL,detail TEXT);
CREATE INDEX events_destination ON destination_events(destination_id,id);
CREATE TABLE settings(key TEXT PRIMARY KEY NOT NULL,value_json TEXT NOT NULL);
`,
];
export function migrate(db: SqlDatabase) {
  return serialize(db, async () => {
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (!version || version.user_version > migrations.length) throw new Error('Unsupported database version');
    for (const [index, sql] of migrations.entries()) {
      if (index < version.user_version) continue;
      await db.withTransactionAsync(async () => {
        await db.execAsync(sql);
        await db.execAsync('PRAGMA user_version = ' + (index + 1));
      });
    }
  });
}
