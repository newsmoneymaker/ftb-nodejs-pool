# Changes

## 1.0.0

* First release: FortuneBlock (FTB, a Raptoreum/Dash based node with its own fortunehash algorithm) pool derived from rtm-nodejs-pool (itself derived from scash-nodejs-pool, veil-nodejs-pool,
  qwc-nodejs-pool and epic-nodejs-pool).
* `fortunehash` is a GhostRider-family construction but NOT bit-identical to Raptoreum's own GhostRider: 11 core hash functions and 14 total rounds (grouped 5/5/1 around three CryptoNight
  sub-hashes), confirmed against FortuneBlock's own `src/hash.h`/`src/hash_selection.cpp` by diffing against Raptoreum's real upstream source rather than assumed from the similar structure.
* The pool builds the blocks itself from `getblocktemplate` (`lib/blockBuilder.js`): a version 3 / type 5 coinbase (BIP34 height, extranonce, the pool's output, the smartnode / superblock /
  mandatory "fortune" fee payments exactly as the template demands, the node's `coinbase_payload`), the merkle branch and the 80 byte header; a solved block is sent with `submitblock`. The pool
  never re-derives the smartnode/fortune percentages itself -- it only ever honors the exact amounts the template itemizes, the same class of bug class fixed earlier on KCN/LCN.
* `lib/pool.js` speaks Bitcoin Stratum v1 as fortunehash miners (poolpayminer) parse it (prevhash with every 4 byte word reversed, version / ntime / nbits big endian, the nonce as the hex of the
  number, extranonce1 of 4 bytes and extranonce2 of 4 bytes). Job ids are per miner (`<job>.<n>`) and carry the difficulty of that miner: the miner applies a new difficulty with its next job.
* `hasher/ftbhash` calls the node's own `HashFortune`; it is linked against the built FortuneBlock Core tree (`make -C hasher FTB=...`).
* Payments and unlocker as in Bitcoin based pools (`sendmany`, `gettransaction`, coinbase maturity 100), base58 addresses (`F...`, `7...`).
* The variable difficulty of a worker is remembered across reconnects (`poolServer.diffMemoryMinutes`, default 15).
* Tests: address handling, the fortunehash of real mainnet blocks (pulled from the pool's own validating node, heights 100-1900), and a block built by the pool from a real node's template
  validated by that node as a proposal.
* Not yet checked on a block found on mainnet: the payout with the real wallet (`sendmany` with `subtractfeefrom`). `payments.dryRun` stays `true` until that happens, per the project's own
  new-coin-launch checklist.
