-- Private submitted mixes; drafts remain in the existing music workspace.
CREATE TABLE net_music_proposals (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL UNIQUE,
 workspace_revision INTEGER NOT NULL CHECK(workspace_revision>=1),
 publication_id TEXT NOT NULL REFERENCES net_publications(id) ON DELETE CASCADE,
 publisher_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 proposer_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 track_title TEXT NOT NULL,
 object_key TEXT NOT NULL UNIQUE,
 byte_size INTEGER NOT NULL CHECK(byte_size>44 AND byte_size<=100000000),
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','accepted','rejected')),
 review_state TEXT NOT NULL DEFAULT 'pending' CHECK(review_state IN ('pending','testing')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(publisher_id<>proposer_id)
);
CREATE INDEX net_music_proposals_received ON net_music_proposals(publisher_id,created_at);
CREATE INDEX net_music_proposals_sent ON net_music_proposals(proposer_id,created_at);
CREATE TRIGGER net_music_proposal_sent AFTER INSERT ON net_music_proposals
BEGIN
 INSERT INTO net_notifications(id,recipient_id,actor_id,category,event_type,source_id)
 VALUES('music-proposal:'||NEW.id,NEW.publisher_id,NEW.proposer_id,'collaboration','music_proposal_submitted',NEW.id);
END;
CREATE TRIGGER net_music_proposal_decided AFTER UPDATE OF status ON net_music_proposals
WHEN OLD.status='submitted' AND NEW.status IN ('accepted','rejected')
BEGIN
 UPDATE net_notifications SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id='music-proposal:'||NEW.id;
 INSERT INTO net_notifications(id,recipient_id,actor_id,category,event_type,source_id)
 VALUES('music-proposal-response:'||NEW.id,NEW.proposer_id,NEW.publisher_id,'collaboration','music_proposal_'||NEW.status,NEW.id);
END;
CREATE TRIGGER net_music_proposal_cleanup AFTER DELETE ON net_music_proposals
BEGIN
 INSERT INTO net_music_asset_cleanup(object_key) VALUES(OLD.object_key) ON CONFLICT(object_key) DO NOTHING;
END;
