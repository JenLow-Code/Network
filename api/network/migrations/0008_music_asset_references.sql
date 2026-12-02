-- A reference can only be committed to a ready object in the same project.
-- Triggers execute inside the workspace revision update, preventing a race
-- between checking the media and reclaiming its last reference.
ALTER TABLE net_music_assets ADD COLUMN attached INTEGER NOT NULL DEFAULT 0 CHECK(attached IN (0,1));
UPDATE net_music_assets SET attached=1 WHERE EXISTS (
 SELECT 1 FROM net_music_workspaces w, json_tree(w.document) j
 WHERE w.id=net_music_assets.workspace_id AND j.key IN ('localFileId','instrumentSampleLocalId','scoreLocalId','localAudioId','coverLocalId')
 AND j.value='r2:'||w.id||':'||net_music_assets.id
);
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
