# DBZ Tabletop — Score Entertainment CCG

A lightweight browser tabletop for the **original Score Entertainment Dragon Ball Z Collectible Card Game**. Uses the Buu Saga rulebook as its guidance baseline. This is not Fusion World, Panini, the 2005 remake, or a full automated rules engine.

## Included

- Private two-player rooms, chat, reconnecting, and solo practice controlling both seats.
- Main Personality stack (levels 1–3, 4, or 5), manual MP level / anger / power-stage counters, Mastery and Sensei cards, declared Tokui-Waza.
- Life Deck, hand, Combat, Non-Combat, Drills, Allies, Dragon Balls, Battleground/Location, discard, removed-from-game, and private Sensei Deck areas.
- Three-card draw, single-card damage flips, private deck searches, shuffling, rejuvenation, and manual card movement.
- Pre-game Sensei swaps select all choices together, reveal selected cards, exchange against the original top Life Deck cards, and shuffle once. Card eligibility/capacity remains manual.
- Original seven-step turn guidance: Draw, Non-Combat, Power Up, Declare, Combat, Discard, Rejuvenation. Declare/skip Combat controls the path.
- Power-up helper uses imported MP PUR (+1 for declared Tokui-Waza) and gives Allies one stage. Counters can be adjusted for exceptions. Starting stage count defaults to five; apply Double Power manually.
- Controller-authorized Dragon Ball transfer for captures; no arbitrary manipulation of the opponent's private cards.
- Desktop drag/drop and mobile tap/select/move controls.

There is no pre-dealt opening hand, separate life pile, energy zone, or automatic mulligan. Host chooses the first player after players resolve alignment and Double Power. At five anger, players manually resolve level changes, reset anger, adjust stages, discard applicable Drills, and check Most Powerful Personality victory. PAT, costs, Endurance, Dragon Ball damage exceptions, combat action timing, card-specific effects, and all victory conditions stay manual. Flip damage one card at a time so effects can be resolved between flips. During an attack, both players see the attacking card and its printed damage. The defender can choose a matching card, take the hit, or resolve a special defense on the table. The response window stays open through a refresh and keeps unplayed cards private.

The home page contains site news. The Arena is available at `/arena/`; old `/play/` links and legacy root room invitations redirect to the Arena. The shared card catalog opens at `/cards/` as a set directory with logos and published card counts. Each set has a persistent URL such as `/cards/frieza-saga/`; refresh stays in that set, and Reset only clears that set's search/type/style filters. `/cards/all/` provides cross-set browsing. Every card has a shareable URL such as `/cards/frieza-saga/011` or `/cards/saiyan-saga/p1`; card details include a Copy link button. Direct visits and refreshes open that card, with card-specific social previews. The deck builder is at `/decks/`. Practice decks still use placeholder MP levels and repeated cards. For actual play, build from the available collection or import your Score card list and optional image URLs. New Score rooms use a separate server namespace and cookie; old Fusion World room links and deck imports are not compatible.

Arena refresh restores the current solo practice game and selected seat from tab-local session storage, including the shuffled deck, hands, positions, counters, log, and Undo. Multiplayer refresh verifies the existing room cookie and reconnects automatically; opening an invite does not claim a seat until Join is selected. Leave table clears automatic restoration. Storage failure is reported in solo practice, and reconnect failures keep the saved room available for retry.


## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the local URL. Use two different browser profiles (or one private window) for multiplayer testing. A seat is remembered in that browser for seven days. Reopen the same invite and choose **Join / resume this table**. One active tab per seat; a new connection closes the previous tab's connection. Rooms expire after seven days without gameplay/join activity. Practice is local and is not saved.

## Deploy on Cloudflare

The existing `dragonball` Worker serves [dragonballocg.com](https://dragonballocg.com). It uses static assets, Durable Objects and private R2 card storage. Keep Cloudflare connected to the generated `cloudflare-production` branch; `main` contains the much larger source and artwork archive.

### Publish a site update

For bug fixes requested by the site owner, automatically merge the fix into `main` once the relevant tests and required GitHub checks and reviews pass. Follow the release steps below and verify the fix on the live site. If the owner requests a preview or a hold, leave the change unmerged.

For routine website UI changes requested by the site owner, deploy and verify the change as part of the request unless the owner asks for a preview or a hold. Run the relevant tests first, then follow the release steps below without waiting for a separate deployment request.

1. Commit the reviewed source changes to `main`.
2. Wait for **Security checks**. Routine UI changes reuse the verified artwork audit when every protected input matches. Application tests, the dependency audit, Wrangler checks and CodeQL still run. Artwork, card data, core rules, dependencies, tests and unknown paths require a full audit, as does a missing cache.
3. **Publish Cloudflare package** creates the small production commit after the checks pass. It rejects superseded source commits; never edit the generated branch directly or merge `main` into it.
4. Wait for **Workers Builds: dragonball** on that production commit, then verify the changed page on the live site. A successful source check alone does not mean the update is live.

The first run after an artwork/audit-input change creates the small reusable verification record. Later site-only updates avoid downloading the full card archive. The scheduled weekly check always performs the complete audit; the manual **Security checks** action also offers `full_audit`.

### Deployment configuration and local verification

See [Small Cloudflare deployments](docs/small-deployments.md) for the exact build settings, local package verification, image-storage guarantees and rollback procedure. Keep original image bytes and immutable storage receipts intact. Do not replace this flow with a direct source-branch Cloudflare build or a complete Git-object cache.

## Importing decks

Text import: enter comma-separated Main Personality card IDs in consecutive level order, and optional Mastery, Sensei, and Tokui-Waza. Paste only the cards shuffled into the Life Deck:

```text
3 SAIYAN-001 Card name
3 SAIYAN-002 Another card
```

Use set-qualified IDs to distinguish repeated card numbers. Names are optional. JSON supports fuller metadata:

```json
{
  "personalities": [
    {"id":"GOKU-L1", "name":"Goku level 1", "pur":2, "maxStages":10, "image":"https://your-art-host/level1.webp"},
    {"id":"GOKU-L2", "name":"Goku level 2", "pur":3},
    {"id":"GOKU-L3", "name":"Goku level 3", "pur":3}
  ],
  "mastery":{"id":"YOUR-MASTERY"},
  "sensei":{"id":"YOUR-SENSEI"},
  "tokui":"Red",
  "senseiDeck":[{"id":"YOUR-SENSEI-CARD", "qty":1}],
  "cards":[{"id":"SAIYAN-001", "name":"Your card", "qty":3, "image":"https://your-art-host/card.webp"}]
}
```

This is a schema example, not a legal or complete deck. `pur` defaults to 1 and `maxStages` to 10; verify imported personality values. The importer warns on the normal 50–85 total size (90 for Namekian Tokui-Waza) including starting MP/Mastery/Sensei cards, and warns on more than three copies. Warnings can be overridden for card or format exceptions; they are not tournament validation. Sensei Deck capacity, Named cards, Dragon Ball sets, alignment, and other restrictions are checked by players. Up to 90 Life Deck and 90 Sensei Deck cards are accepted as technical bounds, not as a statement of legality.

Missing images fall back to names and IDs. Use artwork you are entitled to use. Images are fetched directly from imported HTTPS URLs with no referrer; arbitrary HTML/scripts are never rendered.

## Resource and privacy design

Static HTML/CSS/JS plus one Cloudflare Durable Object per room using hibernating WebSockets. No containers, image generation, or game-state polling. State persists after actions. Rooms expire after seven days without game/join activity; logs are capped at 80 entries. Creation/join is limited to ten requests/minute/IP per Cloudflare location, and sockets to 35 actions/10 seconds/connection with 48 KB messages. These controls are not a billing cap.

The server filters private hands, Sensei Decks, and Life Deck order per seat. Only the player who explicitly searches their Life Deck sees its sorted contents, and the search is logged. Shuffling uses Web Crypto with rejection sampling and refreshes card IDs. Invite links let the first visitor claim the second seat; there is no spectator role. Keep invites private. Lost cookies require a new room.

## Validation

```sh
npm test
npm run check
npx playwright install chromium
npm run test:e2e
```

Unit tests cover Score setup, Life Deck damage, private information, batch Sensei swaps, turn branches, rejuvenation, manual counters, captures, and old-format rejection. Browser tests cover two-player play/resume, chat escaping, full-room rejection, and mobile controls.

## Rules reference

[Score Buu Saga rulebook archive](https://retrodbzccg.com/rules/dragon-ball-z-ccg-rulebook-buu-saga/) · [Original Score rulebook PDF](https://lackeyccg.com/dbzccg/dbzccg_rules.pdf)

Guidance checked October 8, 2026. Agree on your format and applicable rulings before play. Unofficial fan project, not affiliated with Score Entertainment or the Dragon Ball rights holders.

## Deck builder and home

The home page uses static news posts with expandable details and shared responsive navigation. Edit `public/index.html` to publish news. No admin or posting service is required.

The deck builder imports `public/cards/catalog.js`, so future catalog additions appear automatically. It supports filtering, card previews, quantity controls, Main Personality levels, Mastery, Sensei, Life Deck and Sensei Deck, named decks, duplication, deletion, and JSON export. Decks autosave to `score-builder-v1` in this browser; there is no account or cross-device sync. Export backups before clearing browser data. Tabletop “Load deck” includes a saved-deck picker on the same origin.

Deck checks reuse the tabletop importer's guidance and flag missing MP levels. They are advisory, not format legality enforcement. Published personality level and PUR metadata are retained; verify cards with missing metadata manually.

## Dragon Ball community and accounts

The forum at `/forums/` adapts the forum implementation from `Kaoxt/site` (The Kollection). The UI, editor, categories, topic/reply permissions, likes, follows, mentions, profiles and moderation are reused with a crimson theme. Kollection accounts and posts are not copied. Initial categories are Announcements (admin only), General, Decks & Strategies, Rules & Rulings, and Feedback and Suggestions. Open Feedback and Suggestions to find the Game Bugs and Issues subforum above **Start New Topic**.

**Follow** on a forum sends an in-app notification when another member starts a topic there. Each subforum has its own Follow button. Opening an alert in the forum or account inbox marks it as read. Unfollowing stops future alerts and keeps the existing history.

Use **Quote** on a post or type `@name` to notify a member. A typed tag matches a unique public display name containing letters A–Z, numbers or underscores, regardless of case. Choose a suggestion to identify a member with a shared name, spaces or other characters. A quote and tag in the same post produce one alert per person. Tags inside quotes and code stay silent.

Administrators and moderators can hide the **Edited** note when saving a topic or reply they have permission to edit. The timestamp stays in the database. The checkbox applies to that edit only.

Registration and login live at `/account/`. Users register with a username and a 8–128 character password. Passwords use salted scrypt (N=32768, r=8, p=3). Only hashed session tokens and recovery codes are stored. Sessions use HttpOnly, SameSite=Lax, Secure cookies on HTTPS and expire after 30 days. Password changes/recovery revoke old sessions and rotate recovery codes. Recovery requires the code saved by the user; email recovery is not configured.

A separate SQLite Durable Object named `Community` stores accounts and forum data. The `v2-community` migration and COMMUNITY binding are managed through Wrangler. The existing game room namespace and data are unchanged. No external identity provider or separately provisioned D1 database is needed. Database batches execute atomically using `transactionSync`. Authentication attempts and forum writes have durable rate limits; writes require a same-origin JSON request. Public forum responses do not expose account hashes or session information.

Initial owner setup requires the single-use owner setup token. An explicit October 19 owner request also grants administrator access once to the established Kaoxt identity, matched by its existing member UUID, login, and completed identity-migration record. This grant does not apply to new accounts with the same name, change credentials, or override a later deliberate demotion. Its SHA-256 hash is in `src/community/owner-key.js`; the plaintext token is never shipped in repository or public assets. Owner setup records its completion in the database. To recover ownership operationally, an authorized repository/Cloudflare administrator must deliberately rotate the bootstrap hash and owner-claimed database state; registering first never grants privileges. The admin UI is `/forums/admin/`. Members may edit their own visible posts for 24 hours. Only administrators can delete posts, change categories, moderate, or publish Announcements.

`npm test` checks account sessions, password recovery, origin enforcement, owner setup, posting permissions, moderation, pagination, transaction rollback and safe editor rendering, in addition to existing gameplay tests. The local Workers runtime smoke script verifies the SQL adapter and scrypt with workerd.

### Registration security check (Cloudflare Turnstile)

The registration form supports a dark, responsive Turnstile Managed widget. Activation requires creating a widget in Cloudflare Turnstile with hostnames `dragonballocg.com` and `dragonball.kurtfelton.workers.dev`, then adding `TURNSTILE_SITE_KEY` (Text) and `TURNSTILE_SECRET_KEY` (Secret) to the `dragonball` Worker's Settings → Variables and Secrets. Deploy the settings together. Do not put the secret in source control. Pre-clearance is not required.

Until both keys are provisioned, a completely unconfigured deployment retains the existing registration flow; it must not be described as CAPTCHA-protected. Partial configuration blocks registration. Once configured, registration always validates the single-use token with Cloudflare Siteverify on the server, including hostname and `register` action, before looking up or creating an account. Missing, expired, replayed, invalid or unverifiable tokens cannot create accounts. Login and existing sessions remain available. The browser disables submission until verification succeeds, resets the widget after rejected submissions, and offers retry on loading errors. `/api/auth/config` exposes only readiness and the public site key.

## Approved card templates

The [card-template collection](tools/card-templates/README.md) stores approved production references, reusable vector frames, layout coordinates, and design rules. The Combat Master is approved; other card types remain pending until their masters are finished and approved. These source files are kept outside `public` and do not change existing cards or gameplay.


## Admin file uploads

Administrators open `/admin/` from their account menu. The page uses the existing
Dragon Ball OCG session and role checks; no new accounts or owner bootstrap are
introduced. Community moderation remains at `/forums/admin/`.

Upload ZIP, PNG, JPG, or WebP source files up to 2 GiB. The browser sends 8 MiB
parts to `/api/admin/uploads`, checks SHA-256 on every part, and persists progress
in the existing Community SQLite database. Reselect the same file to resume
within six days. The server checks the filename, size, first-part file signature,
part sizes/checksums, and completed object metadata. Transfers are serialized to
bound memory use and avoid completing/deleting a file during a part write.

The dedicated `UPLOADS` R2 binding is declared without a bucket ID so Wrangler
4.45+ can provision it during the existing Cloudflare Workers build/deploy. R2
must be enabled on the account, and the build token must permit R2 provisioning.
Wrangler preserves the binding on subsequent deployments. If provisioning is
not permitted, create a dedicated bucket in Cloudflare and set its `bucket_name`
on this binding, then redeploy. Do not bind an unrelated production artwork
bucket. No R2 public bucket, public listing, CORS change, or extra API secret is
needed. The admin UI reports when the binding is absent and disables uploads.

Completed files are private until an administrator selects **Copy link**. This
creates an unguessable download URL under `/api/files/` that works without a
login, including HEAD and single-range requests for resumable downloads. Anyone
with the link can download it. **Revoke link** invalidates the old URL; sharing
again creates a new URL. **Delete** revokes access, removes the temporary R2
object or incomplete multipart upload, and deletes its transfer metadata. It
never edits card records, Git assets, or published card images. A link alone
does not grant upload/delete or administrator permissions.

Staging is limited to 100 files, 10 incomplete transfers, and 20 GiB of declared
file sizes. Incomplete transfers should be deleted when no longer needed; R2's
default incomplete-multipart lifecycle also applies. Completed uploads remain
until explicitly deleted. Batch labels and filename search organize source
files; this feature does not automatically import card ZIP contents.

Validation: `npm test` covers access checks, origin checks, invalid files,
checksums, retries, quota enforcement, share/revoke, byte ranges, cleanup, and
completion recovery. `node tests/uploads-runtime.mjs` runs a 388 MiB transfer
(49 parts) against isolated local Workers, SQLite and R2, then verifies download,
revocation and deletion without touching production data.

### Forum sections

Use `/forums/admin/#sections` to add, rename, describe and order section headings. Use the **Forums** tab to assign existing or new forums to a section and set their order within that section. Existing forums migrate into the original **Dragon Ball OCG** section without changing forum IDs, topics, permissions or links. The forum index renders separate section panels, and `/forums/#section/<id>` lists one section. Breadcrumbs follow **Home > Forum > Category > Topic** (Home is the forum index, followed by the section heading, child forum/category, and topic), resolving current names and parent assignments after moves. Section and forum changes require administrator access.
