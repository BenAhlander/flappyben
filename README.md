# Flappy Ben

A one-tap flying game in three.js, with one leaderboard shared by everyone who plays.

- `public/` is the game. `src/worker.js` is the score server, a Cloudflare Worker with a SQLite Durable Object.
- Run it locally: `npm install`, then `npm run dev`.
- Deploy: `npm run deploy`, or connect this repository in Cloudflare under Workers & Pages. The Worker must be named `flappyben`.
- The board keeps the best score for each username and shows the top 10. The server times every run, so impossible scores are refused. It cannot catch every cheat, and usernames have no password.
- Players build their own flyer. Selfies are stored in the player's browser only and are never sent to the server.
