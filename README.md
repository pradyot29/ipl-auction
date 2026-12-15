# IPL Auction

2027 data and startup scaffold. No auction gameplay or public deployment yet.

Use Node 22.14+ and npm from the repository root.

- `npm ci` installs the locked workspace dependencies.
- `npm run summary` validates the data and reports sets in auction order.
- `npm run lint` checks TypeScript and JavaScript.
- `npm run dev` runs Vite and Express together. Vite proxies /api and /socket.io to port 3000.
- `npm run build` type-checks and compiles both apps. Then `npm start` serves client/dist, /api/health and Socket.IO from one Node process on http://localhost:3000 (override PORT in production). Keep the root working directory and allow WebSocket upgrades when hosting.

## Data

Shared types and exports live in shared. The React client displays counts only. Three.js, Fiber, Drei and Zustand are installed for later work.

The six PDF pages in resources supply players.json. Dates use DD/MM/YYYY and ages are as printed. Blank fields are null. Matches use the 2026 IPL column, excluding career totals. Overseas means country differs from India.

To regenerate with Python 3.10+ in a virtual environment, run `python -m pip install pdfplumber==0.11.11`, then `python scripts/parse.py` and `npm run summary`. Python is unnecessary for hosting.

Teams use the supplied purse and slot figures. Amounts are integer lakh (100 per crore). Edit LSG overseasSlots in shared/data/teams.json to change the assumed four slots. Color pairs follow [Tightknit](https://tightknit.ai/team-colors/ipl/), which marks RCB approximate.

## Auction engine

Run `npm test` from the root. Import Auction from server/auction.ts and pass the shared players and teams arrays. Each instance owns one independent room. Optional constructor settings are openingMs, resetMs, callMs and increments (ascending inclusive fromLakh and stepLakh pairs starting at zero).

Call start() for LIVE, then advance() to open a lot. After SOLD or UNSOLD, advance() opens the next lot, enters BREAK, or completes the auction. Call advance() again to leave BREAK. The accelerated round is a single group in original order.

Drive tick(ms) with elapsed milliseconds from a monotonic server clock. Tick before applying any command and keep the baseline current while paused. Only active lot time accumulates. A lot opens for 20 seconds, each valid bid resets to 10 seconds, and two 2-second calls follow expiry. Bids remain open during both calls. Fast mode runs at twice normal speed.

bid(teamCode, amountLakh), tick(ms), skip() and end() return new events in order. Use snapshot() for current state and history(offset) for replay. Invalid bids throw without changing the lot. Use pause(), resume() and setSpeed('fast' or 'normal') for host controls. Skip and end settle any leading bid immediately. Skipping an unbid main lot sends it to the retry queue. End closes the auction even while paused. The caller handles host authorization and transport.

Current overseas count is eight minus overseasSlots. The purse reserve protects the minimum squad budget, without guaranteeing enough eligible players remain in the pool.

## Multiplayer

After building, run `npm start` and open http://localhost:3000. Create a room with 1–10 humans including the host. Share the invite link or ask friends to open the same site and enter the five-character code. When hosting locally, choose the Wi-Fi address if multiple interfaces appear. Friends must be able to reach the host on the same network and port. For remote play use one publicly reachable HTTPS Node instance with WebSocket support. The app does not publish itself.

Each person locks one team and presses Ready. Once all human picks are in, all remaining franchises are bots. Start opens the first stats review. Results last 2.5 seconds and set breaks last 5 seconds at normal speed. Bots use the scouting and bidding rules below, checked against the same engine as humans.

The browser stores a private session token per room in local storage. Return with the same browser profile and site address to restore the seat. Names alone cannot reclaim a seat. A new connection using a valid token supersedes the previous connection. An offline guest without a pick releases their seat. Picked teams stay human until the host permanently assigns an offline team to a bot. Host privileges stay with the original session.

Room state lives in one process and disappears on restart or after six hours without accepted actions or auction progress. Heartbeats do not extend this period. Socket.IO uses intent acknowledgements, public state snapshots and periodic clock samples. Clients send the list number, round and exact offered price. The server determines identity, eligibility, timing and order of acceptance.

Run `npm test -- server/rooms.test.ts` for the loopback integration test. It uses three real Socket.IO clients and an injected server clock to exercise multiple lots and expiry without waiting hours.

## Bot scouting and simulation

Run `npm run simulate` for 20 complete fast-mode auctions using seed 2027. Add `-- --details` for all 200 team results. The simulation advances a virtual clock directly to bids and expiry, using the same BotDesk, Auction and input files as live rooms. Mean prices exclude unsold lots. A dash indicates no sales. The top ten ranks individual transactions across runs, so a player can appear more than once.

Edit profiles in server/bots.ts to adjust aggression, bluff frequency and starting needs. These needs are scenario assumptions because the resource files omit retained rosters. Pace and spin come from bowling style. Young or left-handed batters and left-handed all-rounders are proxy finishers because batting position is missing. Purchases remove corresponding needs, including human purchases before bot replacement.

The room shares a scouting signal across franchises, then applies individual opinions, role fit, budget and personality. A team keeps one bid ceiling per lot. Ordinary reaction times are 0.8–4 seconds. A late entry deliberately waits longer. Bluffs change timing only. No phantom bids are submitted. The model is tuned for gameplay and does not predict real auction prices.

## Playing in a browser

The game uses React Three Fiber for the auction hall. Low graphics skips the 3D scene and starts enabled on phones, coarse pointers and devices requesting reduced motion. Use the checkbox in the auction header to change it. The country icons are local SVGs. West Indies uses a cricket symbol. Photos are bundled locally. Missing photos show country-colored initials and a role icon. The squad dialog lists auction purchases. Live standings and exports include the retained roster.

To test three people on one computer, run `npm run build` then `npm start`. Open http://localhost:3000 in the first tab, choose three humans and create a room. Open two fresh tabs manually and paste the first tab's address into both. Use three different display names and pick different teams. Click Ready in all three, then start from the host. Avoid Duplicate Tab because it can copy the original session. Each tab reconnects with its own session token. To return after closing a tab, enter the same name and room code from the same browser and origin.

Check the next legal bid, leading team, countdown and feed. Tap a reaction to share it, or tap a franchise row to see its purchases. Skip settles the current leader, or marks the lot unsold if nobody bid. The host can assign a disconnected team to a bot from its squad dialog.

## Offline player data

Run `npm run fetch:players` at the root with Node 22.14+ before building. The committed dataset already works offline. The script skips completed records, checkpoints JSON under shared/data, writes JPEGs to client/public/players, and prints player-data-report.txt. Raw responses and the large Cricsheet archive stay under .player-cache and are ignored by Git. To reprocess cached source files use `npm run fetch:players -- --rebuild`. To refresh one player use `npm run fetch:players -- --only "Daryl Mitchell"`. Bulk match archives are reused. For a new bulk snapshot use an empty .player-cache and --rebuild. Build again after changing data. Never run the fetcher in a game request or a deployment startup command.

Edit scripts/providers/config.ts to change priority. Wikipedia search requires a cricket description and birth-date match. Cricbuzz uses its public profile sitemap. ESPN profile IDs come from biographies where available. A blocked host is skipped. Photos from Commons carry individual author and license information in player-photos.json. Cricbuzz copyright and redistribution permissions have not been verified. Review these before public redistribution.

[Cricsheet](https://cricsheet.org/) scorecards and register are used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The script aggregates match records, excludes super overs and computes recent batting innings or bowling figures, latest first. Recorded T20s are archive totals and may omit competitions. They are kept separate from career totals. Full requires all requested career metrics, five form results and season data. Partial and missing profiles display only basic available statistics and auction-list information. A dash means unknown. No zeroes are invented for missing PDF cells.

Manual overrides in shared/data/overrides.json use a lowercase player slug. Example values below are illustrative. After editing, run the fetch command and build. All override fields are optional.

```json
{
  "bevon-jacobs": {
    "photoUrl": "https://example.org/portrait.jpg",
    "credit": "Photographer name",
    "license": "Permission details",
    "stats": { "t20": { "matches": 60, "runs": 1296 }, "recent": ["39(23)"] }
  }
}
```

The host can set capped, uncapped and fast review durations from 1 to 120 seconds in Review settings. Associates use the uncapped time. Changing speed or settings keeps the fraction left in the current review. Skip preview opens bidding without placing a bid. During bidding, Skip settles the lot. Team fit uses the estimated role gaps configured in server/bots.ts and updates on purchases. The entire stats dataset ships with the client. Only same-origin local JPEGs are preloaded.

## Live and final screens

In the lobby, open Shortlist to search or star players. This private list is stored per room and display name on the device. Press Space during bidding when the page has focus. Inputs, other focused buttons and open dialogs keep their own keyboard behavior. Sound is generated locally via Web Audio after a user gesture. The optional auctioneer requires an installed English speech voice. Background tabs silence the audio effects.

Skip player closes the lot and honors a current bid. Skip all uncapped players is permanent for the room. It settles any current uncapped lot and removes remaining uncapped players from both rounds, including previous unsold retries. Capped and associate players are unaffected. Shortening an auction can leave teams below 18.

Standings combine the [IPL retention announcement](https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced) with [the reported withdrawals and trade](https://www.cricbuzz.com/cricket-news/141290/pbks-purse-up-to-inr-24.6-cr-after-jansen-withdrawal-shedge-trade). Starting budgets follow the supplied game configuration. Role groupings are estimates, editable in shared/data/retained.json. The balance score sums the overlap of actual and target role shares and rounds to 100 points. Best squad requires 18 players. Auction MVP goes to the highest purchase price, including ties. Buy assessments compare percentage premiums above reserve, not performance. Download each final squad as a local PNG from the results screen.

## QA and mobile performance

Run `npm run qa:auction` for the reproducible three-client, seven-bot Socket.IO test. It runs the full main and accelerated auctions in fast mode on loopback with an injected clock. It compares each broadcast across all clients, checks sequential revisions, and independently reconciles every balance, overseas count and squad size. Run `npm test` for reconnect, pause, race, expiry, input and other regression tests. A bid at the first zero can still win during calls. At the final hammer deadline the sale is settled first.

The bid limit is five attempts per rolling second per seat, including rejected attempts. Reconnecting keeps that window. Chat accepts only the six reaction options. Names are normalized and limited to 24 characters. Use Low graphics for 2D. On phones, turning Low graphics off selects 3D Lite with batched geometry and reduced rendering resolution. If sustained rendering drops below 30 FPS for two consecutive two-second samples, full 3D switches to Lite and Lite switches to 2D.

## Deploy on Render

Use New > Blueprint, connect pradyot29/ipl-auction, choose main and render.yaml at the root, then Deploy Blueprint. Keep the single Free Docker service. NODE_ENV=production is in the Blueprint. Render supplies PORT and RENDER automatically. No secrets or client URL are needed.

The Node 20 image builds the app and runs npm start. Node 20 is end-of-life, so plan a runtime upgrade. Express serves the UI and /health on the same origin as Socket.IO. One process holds all rooms in memory. Sticky sessions are unnecessary. Restarts, sleep and redeploys clear rooms. Avoid pushing during play.

Open the HTTPS URL several minutes early after 15 minutes of inactivity. Check /health for {"ok":true}, create a two-person room and join from a phone on cellular data. Pick different teams, ready up and check the countdown, bids, purse changes and reconnect across several lots.

Public builds include only credited Commons photos. Missing photos use avatars. The original PDF is only needed for re-parsing and is excluded from Git.
