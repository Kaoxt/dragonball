# Score Z and GT publication handoff

The December 19 check matched all 3,296 live card IDs to GitHub main at 0500c23e42740d9c129a1a2e148202c2818be2b2. The 83 additions in this package were absent from both catalogs. Recheck by stable ID before importing.

| Batch | Finished fronts | Action |
| --- | ---: | --- |
| Z League, earlier batch | 50 | Import under Dragon Ball Z Promotional Cards, League Promos. |
| Super 17 | 31 | Import numbers 151–154, Pre1–Pre6, P2–P4, P6, OP18–OP29 and OP31–OP35. Pre5 includes the corrected leading Starburst icon. |
| GT Judge | 2 | Import J1 and J3 under Dragon Ball GT Promotional Cards, Judge Promos. |
| League, final batch | 40 | All four Z and 36 GT records are live. |

## Integrate with the current site

1. Start from current main. Use publication-checklist.csv to reconcile by game, release, printed number and stable ID. For the 40 already live, retain the latest rules and assets there, including the later Starburst changes. The source commit for those additions is 1c0dc28a138e06a526307e52b50ee2a106e5f79f.
2. For the 83 additions, merge catalog-additions.json by ID into the current catalog and copy the corresponding public/ files to matching repository paths. Each asset-manifest.json entry gives its source SHA-256, dimensions and catalog field. Set the game on the earlier Z League rows to Dragon Ball Z as on the later League integration. Register the GT Judge subset under GT promos and keep the six Super 17 previews filed with Super 17. Preserve existing deck codes when appending missing IDs. Apply the existing format, character, deck-limit, foil and Arena registration logic to these records.
3. Electric Leg Catch (Super 17 Pre5) uses the approved leading Starburst icon ahead of Endurance 2. The native editable master and linked materials are under editable/Pre5. Both lossless exports match a render of the revised master. Their pixel comparisons are recorded in evidence/card-audits/super-17-pre5-electric-leg-catch.json.
4. Run the repository’s card, deck-code, route and release checks. Verify all 123 stable IDs on the public catalog, their gallery and deep links, both image sizes and the applicable foil switches. A successful source commit alone does not establish public availability.

Super 17 P1, P5, OP17 and OP30 already match existing card IDs on main and the live catalog. The four have been omitted from the import. Preserve their current site revisions.

## Production inventory

production-backlog.csv lists the separate 178 unmatched Score fronts from the remaining-card workbook, 131 Z and 47 GT. The release and number identify each printing. The 83 additions and 40 already-published League entries are separate from these 178. A scan, similar card title or alternate foil did not establish a finished matching front. Refer to the workbook for original-print links and excluded editions.

## Full editable releases

- Z League — https://drive.google.com/drive/folders/126IT2povw03CkivQZy2EhC7YU0ROKJXq
- Super 17 — https://drive.google.com/drive/folders/1i7MTC5VCMFD5SnFhIMcxzqGAIOOQs4Cq
- GT Judges — https://drive.google.com/file/d/1TK8OE1MH-KVk0vSe85GSQxaNFQo0mI91/view
- Final 40 League originals — https://drive.google.com/drive/folders/1cWJR6t7UwtZ3O07jGY6WFsPjePGdVMox
- Remaining-card workbook — https://chatgpt.com/library?file_id=libfile_fde3_f-60763253491c8191967ba9c6da75fe78_0826945166ac8191946bec838abbcd52&account_id=personal

The checksums.sha256 file covers every other file in this handoff. To check an extracted copy, run sha256sum -c checksums.sha256 from the extracted directory.
