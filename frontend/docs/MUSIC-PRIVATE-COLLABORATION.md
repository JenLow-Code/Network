# Private music collaboration — 2 December 2026

Second release, separate from the personal score deployment. Accepted contacts are the invitation candidates; explicit invitee consent is required. Membership is project-scoped, not public and not automatically inherited from a contact relationship. Roles: owner, co-owner, active, passive. Only owner deletes the project; owners/co-owners manage non-owner participants, co-owners cannot grant/revoke co-owner access. Passive members view/play without editing. Edits use optimistic revision checks, not simultaneous character-level merge. The server verifies all write permissions and stamps changed file attribution. Other participants do not receive the owner's email.

Invitations generate a Collaboration notification, which opens the music hub; pending invitations can be accepted or declined there. Refresh the hub to obtain collaborators' latest saved revisions. Conflicts prevent overwrites; conflict resolution and real-time merged editing are not implemented. Existing project conversation infrastructure is not yet attached to these private projects.

Migration 0006 must be applied to both staging and production before deploying the new gateway. Run cross-account/role tests and verify no stale revision overwrites and no passive controls. R2 remains separately gated; no audio upload is claimed.
