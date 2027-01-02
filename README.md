# Flappy Ben

A one-tap flying game in three.js, with one leaderboard shared by everyone who plays.

- `public/` is the game. `src/worker.js` is the score server, a Cloudflare Worker with a SQLite Durable Object.
- Run it locally: `npm install`, then `npm run dev`.
- Deploy: `npm run deploy`, or connect this repository in Cloudflare under Workers & Pages. The Worker must be named `flappyben`.
- The board keeps the best score for each username and shows the top 10. The server times every run, so impossible scores are refused. It cannot catch every cheat, and usernames have no password.
- Players build their own flyer. The full selfie stays in the player's browser. A small thumbnail of the face is stored with their high score and shown on the public leaderboard; the game says so before a photo is used, and removing the photo takes it off the board.

## Bosses

Every 30 points a boss replaces the next eight pillars, and each one is a different little game (`public/js/fights.js` has the rules, `public/js/boss.js` the characters).

| Points | Boss | The game |
| --- | --- | --- |
| 30 | Big Bertha | Dodge what she fires from a far-off slingshot, or tap to bat it back |
| 60 | Captain Moo | Seen from behind: tilt, drag, mouse or arrow keys to steer |
| 90 | Lord Heartburn | Weave around fireballs |
| 120 | Admiral Squeak | Water ski behind him and jump the ducklings |
| 150 | Tropical Tony | Every flap fires a seed: blast through the fruit |

The tables at the top of `fights.js` list all eight attacks of each boss, so that is the place to make one easier or harder.

## Speed and grandpa mode

`speedAt` and `spaceAt` in `public/js/main.js` make the world faster and spread obstacles out to match. `GRANDPA` holds the easier rules; those scores are never sent to the leaderboard.

## Sky, powerups and music

`public/js/sky.js` paints day, sunset and night and fades between them; `main.js` decides which by score. `public/js/power.js` has the three powerups and the golden snitch (`SNITCH` sets how rare and how hard to catch it is). `public/js/music.js` writes the score as you play.
