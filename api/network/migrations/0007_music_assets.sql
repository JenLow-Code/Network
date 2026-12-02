-- Private R2 objects. A reservation counts toward quota before bytes are written.
CREATE TABLE net_music_assets (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL REFERENCES net_music_workspaces(id) ON DELETE CASCADE,
 uploader_id TEXT REFERENCES net_identity_profiles(id) ON DELETE SET NULL,
 byte_size INTEGER NOT NULL CHECK(byte_size>0 AND byte_size<=16777216),
 mime_type TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','ready')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX net_music_assets_workspace ON net_music_assets(workspace_id,state);

-- Survives workspace/account deletion, so failed R2 cleanup can be retried.
CREATE TABLE net_music_asset_cleanup (
 object_key TEXT PRIMARY KEY NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER net_music_asset_cleanup_on_delete AFTER DELETE ON net_music_assets
BEGIN
 INSERT INTO net_music_asset_cleanup(object_key) VALUES(OLD.workspace_id||'/'||OLD.id) ON CONFLICT(object_key) DO NOTHING;
END;
