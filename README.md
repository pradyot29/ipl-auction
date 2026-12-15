# IPL Auction 2027

**[Play the live game →](https://ipl-auction-p84n.onrender.com/)** · [How to play](#how-to-play) · [Screenshots](#screenshots) · [Run locally](#run-locally)

Take charge of an IPL franchise and bid against friends from your phone or laptop. Start with your retained squad, decide how much to spend on each player, and finish with a suggested playing XI and four impact substitutes.

**1–10 friends** · **10 franchises** · **281 available players** · **39 auction sets**

[![Live auction showing PBKS leading the bidding for Bevon Jacobs, DC’s next bid and the current squad](docs/screenshots/auction.jpg)](https://ipl-auction-p84n.onrender.com/)

## How to play

1. **Host a room.** [Open the game](https://ipl-auction-p84n.onrender.com/), enter a display name and choose the number of humans, including yourself. Pick one to play solo against nine bots.
2. **Invite friends.** Share the invite link or five-character room code. Each person locks in a franchise and selects **I’m ready**. Bots take the remaining teams.
3. **Build a shortlist.** Star targets in the lobby before the host selects **Start auction**. Look for the star when your player comes up.
4. **Bid.** Read the player card during preview. Once bidding opens, tap **BID** or press **Space** on desktop. The button shows the exact next price. A new bid resets the clock, even during “Going twice”.
5. **Share your team.** At the end, expand **View squad** to see every retained player and purchase. Download the team PNG to share your squad, suggested XI and four impact options.

> **Before game night** — Open the link a few minutes early. The free Render service can take about a minute to wake up. Rejoin from the same browser profile and device to recover your seat. Rooms live in memory, so a restart or deployment clears them.

## Screenshots

| Live bidding on mobile | My Squad | Final team card |
| :---: | :---: | :---: |
| ![Mobile bidding with player stats, upcoming batters and the next bid](docs/screenshots/mobile.jpg) | ![Delhi Capitals squad grouped by role with salary and overseas markers](docs/screenshots/squad.jpg) | ![Sample DC results with Daryl Mitchell, the suggested starting eleven and four impact options](docs/screenshots/results.jpg) |
| See the next players in the set. | Tap the bottom strip to open the roster. | Review the XI and export a PNG. |

These screenshots come from a short demo auction. The results show Delhi Capitals after one purchase.

## Make the most of your purse

- **Check the forecast.** On desktop, **My Squad** stays beside the bidding area. On mobile, tap the squad strip. “If you win” shows the projected purse and overseas count. Tap another franchise to scout its roster.
- **Keep enough for 18 players.** Squads can have up to 25 players and eight overseas players. The game reserves ₹30 lakh for each player still needed to reach 18 after your purchase.
- **Know the next bid.** The opening bid is the reserve price. After that, the increment depends on the current bid.

| Current bid | Next increment |
| --- | ---: |
| Below ₹1 Cr | ₹5 L |
| ₹1 Cr to below ₹2 Cr | ₹10 L |
| ₹2 Cr to below ₹5 Cr | ₹20 L |
| ₹5 Cr and above | ₹25 L |

For example, DC starts with 16 players and ₹39.50 Cr. The first purchase would bring DC to 17, so the maximum opening spend is ₹39.20 Cr. The remaining ₹30 L covers one more player.

## Host controls

| Control | Effect |
| --- | --- |
| Speed | Switch between 1×, 2×, 3×, 4× and 5× for everyone. At 5× the opening timer is four seconds and a bid resets it to two. |
| Review settings | Adjust preview durations or open bidding immediately with **Skip preview**. |
| Pause / Resume | Freeze the auction clock while friends reconnect. |
| Skip player | Settle the leading bid or send the unsold player to the accelerated round. |
| Skip set | Settle the leading bid and move past the remaining players in that set. Skipped lots stay out of the accelerated round. |
| Skip all uncapped players | Remove remaining uncapped lots, including retries. |
| End auction | Settle any leading bid and open the results. |

Unsold players get one more chance in the accelerated round. For a smoother experience on older phones, enable **Low graphics**. The audio controls adjust the crowd, bid sounds and auctioneer calls.

## Run locally

Use Node.js 22.14+ and npm. Run these commands from a terminal.

```sh
git clone https://github.com/pradyot29/ipl-auction.git
cd ipl-auction
npm ci
npm run dev
```

Open the URL printed by Vite. For a production-style run, stop the development servers and use the following commands.

```sh
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). Express serves the built client and Socket.IO on the same port. Set `PORT` to override the default. Check [the live health endpoint](https://ipl-auction-p84n.onrender.com/health) for service status.

### Project guide

| Directory | What’s inside |
| --- | --- |
| [client](client/) | React, TypeScript, Vite, Tailwind and a Three.js auction hall rendered with React Three Fiber |
| [server](server/) | Express, Socket.IO, authoritative auction timers, bid validation, rooms and bots |
| [shared](shared/) | Player data, retained squads, franchise budgets, lineup selection and event types |
| [scripts](scripts/) | PDF extraction, offline data collection, simulations and multiplayer checks |

| Command | Purpose |
| --- | --- |
| `npm run summary` | Validate the active player pool, sets and franchise totals |
| `npm test` | Run Vitest unit and multiplayer integration tests |
| `npm run lint` | Check TypeScript and JavaScript with ESLint |
| `npm run simulate` | Simulate 20 all-bot auctions |
| `npm run qa:auction -- --5x` | Run a full auction with three simulated humans and seven bots at 5× |

### Hosting

The [Dockerfile](Dockerfile) builds the client and server together. On Render, choose **New → Blueprint**, connect the repository and select [render.yaml](render.yaml) on the main branch. Keep one instance because rooms are in memory. The Blueprint sets `NODE_ENV=production` and Render supplies `PORT`. Avoid redeploying during a game.

### Data and credits

The [auction list](shared/data/players.json) preserves all 282 original list numbers. [Availability settings](shared/data/availability.json) exclude Jake Fraser-McGurk from bidding and record two post-retention departures. The ten teams start with 182 active retained players. [Squad roles](shared/data/retained.json) are editable estimates. The [lineup selector](shared/lineup.ts) weighs role coverage and player prices, with up to four overseas starters.

The game reads local photos and statistics. **Recorded T20s** covers available [Cricsheet](https://cricsheet.org/) scorecards, aggregated under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Coverage can differ from career totals. A dash means the value is unavailable. See [player statistics](shared/data/player-stats.json) and [photo credits and licenses](shared/data/player-photos.json). The screenshots include a resized [Bevon Jacobs photograph by JaumeBG](https://commons.wikimedia.org/wiki/File:Bevon_Jacobs.jpg), licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

<details>
<summary>Refresh player data or regenerate the lists</summary>

The committed data is ready to play. Run the fetcher separately from the game server and rebuild after updates.

```sh
npm run fetch:players -- --only "Daryl Mitchell"
npm run fetch:players
npm run build
```

Edit [overrides](shared/data/overrides.json) by player slug or change [provider priority](scripts/providers/config.ts). The fetcher caches responses in `.player-cache`. Review photo permissions before publishing refreshed files.

To regenerate the lists, place the original auction and retention PDFs in `resources/`. They are excluded from Git. Install `pdfplumber` in a Python virtual environment, then run `python scripts/parse.py`, `python scripts/retained.py` and `npm run summary`. Check the retained roles after parsing.

</details>

---

An unofficial cricket auction simulator for friends. No affiliation with the IPL, BCCI or any franchise.
