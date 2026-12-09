# Dragon Ball Z Hi-Tech backgrounds

This revision removes the rear portrait on 57 cataloged Dragon Ball Z Hi-Tech Personalities. Both WebP sizes are lossless. Majin Buu #197 at 2120 × 2968 matches the approved preview pixel for pixel.

The native SVGs in `native/masters/` retain their original frame, gameplay components and character artwork. Run `python3 tools/card-corrections/dbz-hi-tech-no-silhouettes/native/rebuild.py` in a fresh checkout to reconstruct the edited paint and centering layers. The original pixels and the small, lossless patch files are the source of those layers. Pillow is required.

The release manifest records the original and revised paths, hashes, dimensions, changed pixels and native source for every card. Run `python3 tools/card-corrections/dbz-hi-tech-no-silhouettes/verify_pixels.py` to compare all 114 exports with their reviewed difference masks. The reviewed WebPs retain the protected pixels from the published prior exports. When rebuilding the release, use the same foreground and export masks. Rendering a native SVG by itself can produce small differences at antialiased edges.

The display image and download use the existing card IDs and finishes. Legacy saved-deck URLs keep their Hi-Tech treatment. GT follows its own visual direction.
