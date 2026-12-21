# let-me-live

One shared garden, two pots. The vanilla JavaScript app and the Worker use the same simulation. No frontend build, runtime packages or visitor accounts.

## Local

Use Node 22.13+ or 24 LTS. Run `./start.command` on macOS or run these commands from the project root.

```sh
npm ci
npm run dev
```

The dev command applies pending local migrations before starting Wrangler on http://localhost:8787. Keep the same folder, database binding and browser profile. Local D1 lives under `.wrangler/state`. Neither Git nor a source archive backs up that directory. The offline simulator resets on reload and never writes to D1.

Open the localhost URL Wrangler prints. Use the supplied empty configuration for local play. Localhost accepts votes without Turnstile when its secret is unset. Remote voting fails closed. Keep local and production D1 separate. If you have already configured production keys, use a clean copy of this folder for local play.

Vote once and refresh. The same browser should show the recorded choice. A private browser profile counts as another participant. The local Worker catches up on read even without scheduled events.

## First Cloudflare deploy

1. From the project directory run

   ```sh
   npx wrangler login
   npx wrangler d1 create garden
   ```

   If asked to change the config automatically, decline. Replace the zero database_id in wrangler.jsonc with the returned UUID. Keep one binding named DB.

2. On Cloudflare, enable your Workers subdomain if needed. Create a **Managed** Turnstile widget for the hostname `let-me-live.YOUR-SUBDOMAIN.workers.dev` without https or a path. If you change the Worker name, use the matching hostname. Copy its public site key into TURNSTILE_SITE_KEY. Keep the secret separate.

3. Optional one-shot Web Push. Run `node keys.mjs` once privately. Set VAPID_PUBLIC in wrangler.jsonc and replace CONTACT with your real mailto address. Save the full one-line VAPID_PRIVATE JSON in a password manager. Never put it in Git. If you skip push, leave its fields empty and omit the VAPID_PRIVATE command below.

4. Initialize the remote database and publish. Run each secret command separately and paste its value at the prompt.

   ```sh
   npx wrangler d1 migrations apply garden --remote
   npx wrangler deploy
   npx wrangler secret put TURNSTILE_SECRET
   npx wrangler secret put VAPID_PRIVATE
   ```

5. Open the published URL. The first garden API visit starts the season, rounded down to five minutes. Confirm a vote persists across refresh. For reminders, vote and tap Remind me next round. On iPhone add the site to the Home Screen first and vote from the installed app. Check that the Worker has a scheduled trigger of */5 * * * *.

## Making changes

- Change plant defaults, vote effects and round settlement in `public/simulation.js`. Keep action IDs stable. Add the corresponding icon in `public/app.js`. Run `npm run simulator` to regenerate the offline HTML after edits.
- Edit live controls in `public/index.html` and `public/app.js`, shared drawing in `public/scene.js` and layout in `public/style.css`. Simulator controls live in `simulator.template.html`.
- Route requests in `worker.js`. Checkpoint persistence and history are in `server/garden.js`. Run `npm test` for local SQLite checks without opening ports.
- For new state fields add seed defaults. For changes to the meaning or type of an existing field, explicitly convert old values on read. Keep historical checkpoints intact.

## Keeping data across releases

Run `npm run db:backup` for a local SQL export. Keep a second copy outside this folder. For an existing remote garden, reuse its database ID and Worker name. Skip database creation. Confirm the account and target before running the following from the project root.

```sh
mkdir -p backups
npx wrangler d1 export garden --remote --output "backups/garden-remote-$(date +%Y%m%d-%H%M%S).sql"
npx wrangler d1 migrations list garden --remote
```

Check the export before updating. Keep exports private. The original unversioned schema can adopt migrations 0001 and 0002 without recreating tables. For future changes append a new numbered SQL file in `migrations/`. Never edit a migration already applied. Test locally, apply reviewed changes with `npx wrangler d1 migrations apply garden --remote`, then deploy. Keep older code compatible during rollout.

## Updates

For manual updates use `npx wrangler deploy`. For automatic deployment, push this folder to a private GitHub repo. In Workers & Pages select the existing Worker, Settings, Builds, connect GitHub and choose main. Set the root to this folder, leave build command empty and deploy with `npx wrangler deploy`. Keep preview branches off unless you give them a separate database. Apply additive SQL migrations before deploying code that uses them. A Worker rollback does not undo database writes.

## Timing and limitations

- The scheduled handler wakes every five minutes to check both pots and deliver one-shot reminders. Votes resolve only at six hours per pot. If an invocation is late, a request also resolves missed rounds in order. Checkpoint uniqueness protects against concurrent settlement. An active viewer refreshes at the boundary and on returning to the tab. Each accepted vote is counted locally on confirmation. Shared totals use a rolling tally and round settlement reads the original votes.
- Each pot has 28 rounds to its first assessment. A surviving plant keeps growing. Pip unlocks the second pot even if it died before assessment. The journal replays up to 120 checkpoints. Plant balance is fictional. Left unattended the plant can die before day seven.
- The anonymous cookie blocks ordinary repeat votes on the same browser profile. Clearing cookies or using other profiles bypasses it. Turnstile limits bots. Reasons have a basic word and link filter. Add abuse controls and moderation before a large public launch.
- Reminders use a payload-free Web Push and store the endpoint until delivery or expiry. One pending reminder per endpoint. Sends up to 18 per run, retries transient errors for an hour. Supported endpoint hosts are in push.js. For high traffic use a queue. Protect D1 access as endpoints are private.
- The browser renders locally. Changes to the simulation affect the entire unsaved part of the current round, so deploy balance changes near a boundary.

## Owner controls

Read the [step-by-step owner guide](OWNER.md) or run `npm run owner -- --help` without connecting to Cloudflare.

Run `npm run owner -- --remote` in this folder on a Mac signed into Wrangler with D1 write access. Omit `-- --remote` for local testing. Apply the database migrations first. There is no public admin endpoint.

Use the number beside a comment. For example, `featured 3` floats comment 3 above its plant, alternating with the usual plant voice every eight seconds. Each pot has one featured comment. Use `top 3` to select a favorite, `hidden 3` to hide the text while keeping the vote, or `clear 3` to remove the selection. The vote panel shows up to three picks, featured first and then newest picks. Picks apply to the current round only. Active tabs check for changes every five minutes. Use next and back to browse and quit to exit.

The reset command asks for RESET BOTH before archiving votes, picks and checkpoints under negative plant IDs. Save the printed IDs for recovery. The next visit starts Pip on Day 1. Reload any open game tabs after resetting.

### Garden notes

Open simulator.html and choose Owner for an offline demo. Edit the announcement, switch automatic picks on or off and change the sample dropdowns. Reload to restore the examples.

After migration 0006 and deployment, use the owner menu. Enter `announce Pip needs a little sunshine!` to set or replace the shared announcement (160 characters maximum), or `unannounce` to remove it. Use `auto off` for manual highlights only or `auto on` to fill unused slots from recent comments in each current round. These settings apply to both plants and survive a garden reset. Manual highlights take priority. The filter uses simple rules for duplicates, links, spam and some profanity. Review comments regularly. Hiding an individual vote does not hide identical text submitted by another voter.

### Shared counts and comments

Enter `threshold 10` in the owner menu to publish shared totals after ten new votes per plant and round. The default is 5, and the valid range is 1–10000. A read publishes pending votes after five minutes even below the threshold. A voter sees their own vote immediately after successful submission, including on reload. Background tabs catch up when visible. Neither threshold nor cache changes affect settlement.

Each plant and round has a 20-minute D1 cache. On a miss the Worker considers up to 12 recent unmoderated comments plus owner picks and shows at most three highlights and five recent comments. The voter's own comment appears first in their vote panel. Moderation invalidates the cache for the next read. Unchanged comment lists are omitted from summary responses.
