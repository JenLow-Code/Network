# Music workspace — private notation first (2 December 2026)

Release target: a real personal Christmas arrangement with two independently editable parts, no fixture data. The existing Capture / Create / Collaborate navigation remains one workspace.

## Implemented in this change
- Owner-only authenticated D1 project snapshots with server-confirmed creation, revision checks, serialized autosaves and explicit failure reporting. No browser business-data persistence.
- Capture two named scores with tempo, metre, pitches, duration and tone. Use the same tempo/metre for synchronized parts. Piano doux plus Orgue or Synthé are existing approximate synthesized keyboard tones.
- Create references written notation directly. Web Audio renders each score at playback, schedules all tracks on one clock, supports mute/solo and conservative mix headroom. The arrangement references the editable score, rather than a stale WAV.
- Existing MIDI/PDF export logic remains in the score editor. No public publishing is added.

## Release gate
Apply api/network/migrations/0005_music_workspaces.sql through the Core migration process. Deploy gateway before frontend; verify authenticated GET/POST/PATCH/DELETE, outsider denied, stale revision rejected, and two browser sessions. Test score create/edit/reload, two tracks starting at zero, playback, mute/solo and PDF/MIDI export. Do not mark the feature live before these checks.

## Not in this release
R2 is not enabled. Uploaded audio, custom samples, recording, imported scores needing binary persistence and private shared invitations are not enabled. Collaborate is still the existing surface; owner/co-owner/active/passive participant roles, membership consent, editing rights, server-backed project conversation, and concurrent edit resolution are future work. Python engine/OMR and production deployment require separate verification.

## Next milestones
Capture: private file storage and recording, verified samples, score import/OMR, versioned source files.
Create: independent instrument tracks with shared tempo/meter, score/section editor, playback, mix export, backups and recovery.
Collaborate: same workspace, role-aware controls, invite/accept/revoke, server-authorized membership, attribution, proposals, one project conversation and revision history. Keep publication separate from private creation.
