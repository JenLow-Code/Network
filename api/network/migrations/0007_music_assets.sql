-- Private R2 objects. A reservation counts toward quota before bytes are written.
CREATE TABLE net_music_assets (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL REFERENCES net_music_workspaces(id) ON DELETE CASCADE,
 uploader_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 byte_size INTEGER NOT NULL CHECK(byte_size>0 AND byte_size<=16777216),
 mime_type TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','ready')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX net_music_assets_workspace ON net_music_assets(workspace_id,state);
