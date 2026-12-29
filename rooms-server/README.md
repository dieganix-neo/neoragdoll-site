# NEO rooms

The server behind online racing on [neoragdoll.co.uk](https://neoragdoll.co.uk/tools/racing). It keeps the list of rooms and passes messages between the people in them. Everything is in memory and nothing is stored. One Durable Object does it all, which fits in Cloudflare's free plan.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/dieganix-neo/neoragdoll-site/tree/main/rooms-server)

It gives itself the address `rooms.neoragdoll.co.uk`, so it has to be in the account that has that domain.

`npm run dev` runs it on port 8799, `npm test` tests it. The messages are listed at the top of `src/rooms.js`.
