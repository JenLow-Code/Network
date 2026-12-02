-- Additive, owner-only Network workspace storage. No public visibility or demo seed.
-- Apply through the Core/Network D1 migration process before deploying the gateway.
CREATE TABLE net_music_workspaces (
 id TEXT PRIMARY KEY NOT NULL,
 owner_profile_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 document TEXT NOT NULL CHECK(json_valid(document)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX net_music_workspaces_owner ON net_music_workspaces(owner_profile_id,updated_at DESC);
