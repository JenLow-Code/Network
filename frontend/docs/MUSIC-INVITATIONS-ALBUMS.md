# Music workspace — invitations and albums

## Ownership
- Existing direct conversation service and consent constraints own message delivery. Network migration 0009 sends the message in the same SQLite transaction as the membership insertion; the existing membership notification is linked to that message.
- The message ID equals the server-generated invitation ID. The chat card only interprets a link when these IDs match. The existing membership API owns acceptance, rejection, revocation and roles. No message grants access by itself.
- Old pending invitations without a corresponding message retain the existing music-hub fallback. New invitations are handled in Messages; notification opens that direct conversation.
- Albums are optional owner-scoped collections of workspace IDs. One album per song, no silent reassignment, no copied song content and no inherited permissions. The album title alone is visible to authorized members of a song.
- The private workspace conversation stores authenticated messages separately from score revisions. Accepted collaborators can read; owner, co-owner and active roles can write; passive roles remain read-only. Conversation is visible with at least two accepted participants. No new timer. The legacy published conversation is unchanged.
- The cassette summary reuses the landing-page draft and optional existing cover component. Counts exclude pending invitations and are hidden for one participant. No new polling.

## Release gate
Apply api/network/migrations/0010_music_invitation_messages_albums.sql after Network 0005–0008 and Core direct conversations migrations. Use the existing Core database migration procedure, not a new database. Verify migration on staging, gateway integration, frontend type/build, consent and multi-account acceptance before production. Existing conversation and invitation data must be retained. No production migration is part of this commit.

## User validation
MUSIC-COL-01: owner creates a solo project; cassette shows title and start date without a count.
MUSIC-COL-02: owner invites an accepted contact with a role; recipient receives one message and notification, without access before acceptance.
MUSIC-COL-03: recipient joins in Messages; workspace opens with correct role, count updates on reload, sender sees accepted state.
MUSIC-COL-04: recipient declines or owner revokes; no workspace access; unrelated accounts cannot read invitation.
MUSIC-ALB-01: owner creates album, adds and removes songs; existing song data stays intact.
MUSIC-ALB-02: collaborator sees album title but does not gain access to other songs or album editing.
MUSIC-COL-05: active participant sends a message; owner reads it on re-opening; passive participant reads but cannot send; revoked participant loses access.

Release reconciliation: migration 0010 follows the separate adaptation-proposal migration 0009. Preserve the existing finished-song publication form (audio or authorized official link); Capture references never publish automatically. Reposts point to eligible original recordings only. Existing collaboration role behavior is unchanged.
