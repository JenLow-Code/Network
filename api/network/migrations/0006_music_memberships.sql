-- Project membership is independent of publication and requires consent.
CREATE TABLE net_music_memberships (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL REFERENCES net_music_workspaces(id) ON DELETE CASCADE,
 profile_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 invited_by TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('co-owner','active','passive')),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','revoked')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(profile_id<>invited_by),
 UNIQUE(workspace_id,profile_id)
);
CREATE INDEX net_music_memberships_profile ON net_music_memberships(profile_id,status,workspace_id);
CREATE TRIGGER net_music_invitation_event AFTER INSERT ON net_music_memberships
WHEN NEW.status='pending'
BEGIN
 INSERT INTO net_notifications(id,recipient_id,actor_id,category,event_type,source_id)
 VALUES(lower(hex(randomblob(16))),NEW.profile_id,NEW.invited_by,'collaboration','music_invited',NEW.id);
END;
CREATE TRIGGER net_music_invitation_response AFTER UPDATE OF status ON net_music_memberships
WHEN OLD.status='pending' AND NEW.status IN ('accepted','declined','revoked')
BEGIN
 UPDATE net_notifications SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP)
 WHERE recipient_id=NEW.profile_id AND event_type='music_invited' AND source_id=NEW.id;
END;
