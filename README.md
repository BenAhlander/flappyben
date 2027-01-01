# Flappy Ben

A one-tap flying game in three.js, with one leaderboard shared by everyone who plays.

- `public/` is the game. `src/worker.js` is the score server, a Cloudflare Worker with a SQLite Durable Object.
- Run it locally: `npm install`, then `npm run dev`.
- Deploy: `npm run deploy`, or connect this repository in Cloudflare under Workers & Pages. The Worker must be named `flappyben`.
- The board keeps the best score for each username and shows the top 10. The server times every run, so impossible scores are refused. It cannot catch every cheat, and usernames have no password.
- Players build their own flyer. The full selfie stays in the player's browser. A small thumbnail of the face is stored with their high score and shown on the public leaderboard; the game says so before a photo is used, and removing the photo takes it off the board.

## Bosses

Every 30 points a boss replaces the next eight pillars (`public/js/boss.js`). `ORDER` is who comes when, `KINDS` holds each boss with a `gap` setting that makes it easier or harder, `edges()` moves the walls and `VOLLEYS` are the dragon's fireballs.

## Sky, powerups and music

`public/js/sky.js` paints day, sunset and night and fades between them; `main.js` decides which by score. `public/js/power.js` has the three powerups. `public/js/music.js` writes the score as you play.
