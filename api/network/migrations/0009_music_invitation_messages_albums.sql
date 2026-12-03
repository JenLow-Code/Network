-- Membership remains the source of consent; this trigger atomically delivers its message.
-- Existing direct conversation and notification constraints are reused.
CREATE TRIGGER net_music_invitation_message AFTER INSERT ON net_music_memberships
WHEN NEW.status='pending'
BEGIN
 INSERT INTO net_conversations(id,contact_id)
 SELECT NEW.id,c.id FROM net_contacts c
 WHERE c.status='accepted' AND ((c.profile_a=NEW.profile_id AND c.profile_b=NEW.invited_by)
 OR (c.profile_b=NEW.profile_id AND c.profile_a=NEW.invited_by))
 ON CONFLICT(contact_id) DO NOTHING;
 INSERT INTO net_messages(id,conversation_id,sender_id,client_message_id,body)
 SELECT NEW.id,v.id,NEW.invited_by,'music-invite-'||NEW.id,
 'Je t’invite à collaborer sur ce morceau.'||char(10)||'https://network.jenlow.net/music-invitation/'||NEW.id
 FROM net_conversations v JOIN net_contacts c ON c.id=v.contact_id
 WHERE c.status='accepted' AND ((c.profile_a=NEW.profile_id AND c.profile_b=NEW.invited_by)
 OR (c.profile_b=NEW.profile_id AND c.profile_a=NEW.invited_by));
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM net_messages WHERE id=NEW.id)
 THEN RAISE(ABORT,'music_invitation_delivery_failed') END;
END;

-- One optional album per song. Album membership never grants workspace access.
CREATE TABLE net_music_albums (
 id TEXT PRIMARY KEY NOT NULL,
 owner_profile_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 120),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX net_music_albums_owner ON net_music_albums(owner_profile_id,created_at);
CREATE TABLE net_music_album_songs (
 workspace_id TEXT PRIMARY KEY NOT NULL REFERENCES net_music_workspaces(id) ON DELETE CASCADE,
 album_id TEXT NOT NULL REFERENCES net_music_albums(id) ON DELETE CASCADE,
 added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX net_music_album_songs_album ON net_music_album_songs(album_id,added_at);
CREATE TRIGGER net_music_album_same_owner BEFORE INSERT ON net_music_album_songs
WHEN NOT EXISTS(SELECT 1 FROM net_music_albums a JOIN net_music_workspaces w
 ON w.owner_profile_id=a.owner_profile_id WHERE a.id=NEW.album_id AND w.id=NEW.workspace_id)
BEGIN SELECT RAISE(ABORT,'music_album_owner_required'); END;

-- Workspace conversation is not a revision of the editable musical document.
CREATE TABLE net_music_workspace_messages (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 id TEXT UNIQUE NOT NULL,
 workspace_id TEXT NOT NULL REFERENCES net_music_workspaces(id) ON DELETE CASCADE,
 sender_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 client_message_id TEXT NOT NULL CHECK(length(client_message_id) BETWEEN 1 AND 100),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 4000),
 sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(workspace_id,sender_id,client_message_id)
);
CREATE INDEX net_music_workspace_messages_history ON net_music_workspace_messages(workspace_id,seq DESC);
