# Publication architecture — first refactor slice

The root AGENTS.md is the engineering standard. This slice keeps the API contracts unchanged.

- PublicationGallery: feed filtering, editorial rhythm and masonry arrangement only.
- ProfilePublicationFeed: profile-specific ordering and feature controls.
- PublicationCard / PublicationTile: canonical card composition with an explicit open, select or preview interaction.
- BibleVerseCard, CassetteArtwork, DreamPhaseCard: content-type visuals.
- PublicationAudioControl: playback.
- publicationTileLayout: adaptive sizing rules.
- publicationNavigation: canonical route resolver.
- Semence search and references: data lookup and selection/preview adapters; no separate publication artwork.
- DetailLayout: page canvas measured at the content rail, rather than a separate 760px cap.

Verification still required: typecheck; verify:layout; verify:music-routing; desktop/tablet/phone light/dark checks; open/select/preview Bible/music/talent/aspiration; long verses; missing/private reference and selection pagination; navigation with the desktop sidebar expanded and collapsed. No backend changes.

Follow-up decomposition candidates: MusicSketchStudio, DreamExperience, MusicCreateExperience, SemenceInspirations, my-space, and the Network profile gateway. Separate these by cohesive behavior, preserving existing contracts and tests.
