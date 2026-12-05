-- Preserve existing object IDs and metadata; remove legacy byte-size CHECKs.
-- Apply in one D1 migration transaction after backup and verification.
DROP TRIGGER net_music_asset_validate_references;
DROP TRIGGER net_music_asset_reconcile_references;
DROP TRIGGER net_music_asset_cleanup_on_delete;
CREATE TABLE net_music_assets_next (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL REFERENCES net_music_workspaces(id) ON DELETE CASCADE,
 uploader_id TEXT REFERENCES net_identity_profiles(id) ON DELETE SET NULL,
 byte_size INTEGER NOT NULL CHECK(byte_size>0),
 mime_type TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','ready')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 attached INTEGER NOT NULL DEFAULT 0 CHECK(attached IN (0,1))
);
INSERT INTO net_music_assets_next(id,workspace_id,uploader_id,byte_size,mime_type,state,created_at,attached)
 SELECT id,workspace_id,uploader_id,byte_size,mime_type,state,created_at,attached FROM net_music_assets;
DROP TABLE net_music_assets;
ALTER TABLE net_music_assets_next RENAME TO net_music_assets;
CREATE INDEX net_music_assets_workspace ON net_music_assets(workspace_id,state);
CREATE TRIGGER net_music_asset_cleanup_on_delete AFTER DELETE ON net_music_assets
BEGIN
 INSERT INTO net_music_asset_cleanup(object_key) VALUES(OLD.workspace_id||'/'||OLD.id) ON CONFLICT(object_key) DO NOTHING;
END;

CREATE TRIGGER net_music_asset_validate_references BEFORE UPDATE OF document ON net_music_workspaces
WHEN EXISTS (
 SELECT 1 FROM json_tree(NEW.document) j
 WHERE j.key IN ('localFileId','instrumentSampleLocalId','scoreLocalId','localAudioId','coverLocalId')
 AND j.type='text' AND j.value<>''
 AND NOT EXISTS (SELECT 1 FROM net_music_assets a WHERE a.workspace_id=NEW.id AND a.state='ready' AND j.value='r2:'||NEW.id||':'||a.id)
)
BEGIN SELECT RAISE(ABORT,'invalid_music_asset_reference'); END;
CREATE TRIGGER net_music_asset_reconcile_references AFTER UPDATE OF document ON net_music_workspaces
BEGIN
 UPDATE net_music_assets SET attached=1 WHERE workspace_id=NEW.id AND attached=0 AND EXISTS (
 SELECT 1 FROM json_tree(NEW.document) j WHERE j.key IN ('localFileId','instrumentSampleLocalId','scoreLocalId','localAudioId','coverLocalId') AND j.value='r2:'||NEW.id||':'||net_music_assets.id
 );
 DELETE FROM net_music_assets WHERE workspace_id=NEW.id AND attached=1 AND NOT EXISTS (
 SELECT 1 FROM json_tree(NEW.document) j WHERE j.key IN ('localFileId','instrumentSampleLocalId','scoreLocalId','localAudioId','coverLocalId') AND j.value='r2:'||NEW.id||':'||net_music_assets.id
 );
END;

DROP TRIGGER net_music_proposal_sent;
DROP TRIGGER net_music_proposal_decided;
DROP TRIGGER net_music_proposal_cleanup;
CREATE TABLE net_music_proposals_next (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL UNIQUE,
 workspace_revision INTEGER NOT NULL CHECK(workspace_revision>=1),
 publication_id TEXT NOT NULL REFERENCES net_publications(id) ON DELETE CASCADE,
 publisher_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 proposer_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 track_title TEXT NOT NULL,
 object_key TEXT NOT NULL UNIQUE,
 byte_size INTEGER NOT NULL CHECK(byte_size>44),
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','accepted','rejected')),
 review_state TEXT NOT NULL DEFAULT 'pending' CHECK(review_state IN ('pending','testing')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(publisher_id<>proposer_id)
);
INSERT INTO net_music_proposals_next SELECT * FROM net_music_proposals;
DROP TABLE net_music_proposals;
ALTER TABLE net_music_proposals_next RENAME TO net_music_proposals;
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

CREATE TABLE net_music_transfers (
 id TEXT PRIMARY KEY NOT NULL,
 owner_profile_id TEXT NOT NULL REFERENCES net_identity_profiles(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL CHECK(purpose IN ('workspace','publication','proposal')),
 scope_id TEXT NOT NULL,
 object_key TEXT NOT NULL UNIQUE,
 upload_id TEXT NOT NULL,
 byte_size INTEGER NOT NULL CHECK(byte_size>0),
 mime_type TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','finishing','ready','consumed','aborting')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX net_music_transfers_owner ON net_music_transfers(owner_profile_id,state,updated_at);
CREATE TRIGGER net_music_transfer_publication_guard BEFORE INSERT ON net_publications
WHEN NEW.audio_object_key LIKE 'music-transfer/%' AND NOT EXISTS (
 SELECT 1 FROM net_music_transfers t WHERE t.object_key=NEW.audio_object_key
 AND t.owner_profile_id=NEW.owner_profile_id AND t.purpose='publication' AND t.state='ready' AND t.mime_type=NEW.audio_mime
)
BEGIN SELECT RAISE(ABORT,'invalid_music_transfer'); END;
CREATE TRIGGER net_music_transfer_publication_consume AFTER INSERT ON net_publications
WHEN NEW.audio_object_key LIKE 'music-transfer/%'
BEGIN UPDATE net_music_transfers SET state='consumed',updated_at=CURRENT_TIMESTAMP WHERE object_key=NEW.audio_object_key; END;
CREATE TRIGGER net_music_transfer_proposal_guard BEFORE INSERT ON net_music_proposals
WHEN NEW.object_key LIKE 'music-transfer/%' AND NOT EXISTS (
 SELECT 1 FROM net_music_transfers t WHERE t.object_key=NEW.object_key
 AND t.owner_profile_id=NEW.proposer_id AND t.purpose='proposal' AND t.scope_id=NEW.publication_id
 AND t.state='ready' AND t.mime_type='audio/wav' AND t.byte_size=NEW.byte_size
)
BEGIN SELECT RAISE(ABORT,'invalid_music_transfer'); END;
CREATE TRIGGER net_music_transfer_proposal_consume AFTER INSERT ON net_music_proposals
WHEN NEW.object_key LIKE 'music-transfer/%'
BEGIN UPDATE net_music_transfers SET state='consumed',updated_at=CURRENT_TIMESTAMP WHERE object_key=NEW.object_key; END;
CREATE TRIGGER net_music_transfer_cleanup AFTER DELETE ON net_music_transfers
WHEN OLD.state<>'consumed'
BEGIN INSERT INTO net_music_asset_cleanup(object_key) VALUES(OLD.object_key) ON CONFLICT(object_key) DO NOTHING; END;
