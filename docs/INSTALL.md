# Installing a FortuneBlock pool

Paths below are examples: the pool in `/opt/ftb-nodejs-pool`, the node and its data in `/opt/ftb`, all run by the user `ftbpool`
(the systemd templates in `deployment/systemd/` use these paths). The live deployment this repo was built from instead uses
`/root/claude/ftb-nodejs-pool` and `/root/claude/ftb/data` directly (no dedicated `ftbpool` system user) -- adjust the paths below
to whichever convention your own install follows.

## 1. FortuneBlock node and wallet

FortuneBlock Core is a Raptoreum/Dash based node: `https://github.com/FortuneBlockTeam/fortuneblock` (MIT), tag `v4.0.1`. The releases page ships a Linux binary (Ubuntu 22.04, built against a
newer glibc than Debian 10's `2.28` -- confirmed it will NOT run as-is on an older host: `GLIBC_2.29`/`2.32`/`2.33`/`2.34` not found), so on an old-glibc host build from source.

The source uses its own `depends` system (boost, OpenSSL, libevent, GMP, immer, zeromq, cmake ...). Two real build issues were hit and fixed here, worth knowing before you repeat the build:

* `depends/packages/boost.mk`'s `$(package)_config_libraries` lists `system` among the Boost libraries to build (`filesystem,system,thread,test`) -- modern Boost (1.77 here) no longer builds `system`
  as a real library (folded into header-only), so `bootstrap.sh` refuses it outright. Fix: drop `system` from that list (`filesystem,thread,test`).
* `src/fortune_payment.cpp` is listed in `libfortuneblock_consensus_a_SOURCES` (so the static consensus lib used by the daemon builds fine), but it is ALSO pulled into the separate shared/dynamic
  `libfortuneblockconsensus_la` pkg-config target, whose own `_CPPFLAGS` only has secp256k1/dashbls include paths -- not `$(BITCOIN_INCLUDES)`/leveldb, even though the file `#include`s
  `validation.h`/`rpc/server.h`. That shared library isn't needed for a pool/wallet deployment, so `./configure --without-gui --without-libs` sidesteps it rather than restructuring the source list.

On an old-glibc/old-GCC host (Debian 10 ships GCC 8.3, dashbls needs a newer C++17 standard library than that), reuse (or set up once) a modern GCC via conda/micromamba rather than building a
whole separate chroot -- this pool's own build used an existing `gcc 12.4.0`/`cmake 4.4.3` micromamba environment already set up for another coin, at `/root/claude/toolchain-tdc/env`. Put it first
on `PATH` for every step below (`depends`, `autogen.sh`, `configure`, `make`). RAM matters more than CPU here on a tight host: use `-j2` or `-j1`, not `-j$(nproc)`, if the box is already running
other services and swapping.

```
export PATH=/path/to/toolchain-tdc/env/bin:$PATH   # gcc 12+, only if the host's own compiler is too old
git clone --branch v4.0.1 https://github.com/FortuneBlockTeam/fortuneblock.git && cd fortuneblock
# build dependencies: curl build-essential libtool autotools-dev automake pkg-config python3 bsdmainutils patch bison cmake xz-utils unzip
# then apply the boost.mk fix described above before running this:
make -C depends HOST=x86_64-pc-linux-gnu NO_QT=1 -j2
./autogen.sh
CONFIG_SITE=$PWD/depends/x86_64-pc-linux-gnu/share/config.site ./configure --without-gui --without-libs
make -j2                                                    # src/fortuneblockd, src/fortuneblock-cli, src/fortuneblock-wallet
```

`/opt/ftb/data/ftb.conf` (mainnet default ports from `src/chainparams.cpp`: P2P 27777; the RPC port is NOT fixed by the coin, pick one locally -- 27776 was used here):

```
server=1
listen=1
daemon=0
rpcuser=ftbpool
rpcpassword=<a long random password>
rpcbind=127.0.0.1
rpcallowip=127.0.0.1
rpcport=27776
port=27777
maxconnections=40
dbcache=450
txindex=1
```

**No official chain snapshot/bootstrap was found for FortuneBlock** (its own `explorer.fortuneblock.xyz` and `fortuneblock.xyz` were unreachable -- HTTP 522 -- when this was written; check again,
a project this size may publish one later). Absent that, the node syncs from genesis over its DNS seeds (`sanjose.fortuneblock.xyz`, `dubai.fortuneblock.xyz`, `saopaulo.fortuneblock.xyz`,
`mumbai.fortuneblock.xyz`, `tokyo.fortuneblock.xyz`, all baked into `chainparams.cpp`) -- this takes a while at ~477000 blocks and growing. `fortuneblock-cli getblockchaininfo` shows `blocks` catching
up to `headers`.

The default wallet of the node is the pool wallet. Unlike some sibling Dash-lineage coins, a freshly `createwallet`-ed wallet here is **plain (non HD) by default** -- upgrade it to HD explicitly so a
single mnemonic backs up the whole keypool, and re-back-up after:

```
fortuneblock-cli createwallet "ftbpool"
fortuneblock-cli -rpcwallet=ftbpool upgradetohd ""                     # "" = generate a fresh random BIP39 mnemonic
fortuneblock-cli -rpcwallet=ftbpool dumphdinfo                          # {hdseed, mnemonic, mnemonicpassphrase} -- THE backup, show it to the operator and keep it offline, chmod 600 the file
fortuneblock-cli -rpcwallet=ftbpool getnewaddress "pool"                 # F... (or 7... for a P2SH address): the pool address (poolServer.poolAddress)
```

## 2. fortunehash helper

The helper is a tiny program around the node's own `HashFortune`; it is linked against the static libraries of the node build (so the hash is exactly the node's). fortunehash is a GhostRider-family
construction (same idea: a chain of core hash functions plus three CryptoNight sub-hashes, chosen by the previous block hash) but NOT bit-identical to Raptoreum's own GhostRider -- it uses 11 core
hash functions and 14 total rounds (grouped 5/5/1 around the three CryptoNight steps), not GhostRider's 15/18 -- confirmed by diffing FortuneBlock's own `src/hash.h`/`src/hash_selection.cpp`
against Raptoreum's real upstream source, not assumed from the similar structure (see poolpayminer's own `src/crypto/fortunehash/` module, a separate algorithm family from its `ghostrider/` one).

```
cd /opt/ftb-nodejs-pool/hasher && make FTB=/path/to/built/fortuneblock-src            # the build tree from step 1
# a static binary that runs on any Linux (build it where the node is built): make FTB=... STATIC=-static
```

Check it against the chain: `node test/test-real-blocks.js` (ships with real headers from heights 100-1900, pulled from this pool's own validating node once it had synced past them -- regenerate
with higher, harder-difficulty heights once the node is fully synced, for a stronger self-test). A hash takes a similar order of time to GhostRider's; `hasher.threads` helper processes work in
parallel (each share is one hash).

## 3. Redis

Use a dedicated instance with a password and AOF (`deployment/redis-pool.conf.example`, unit `ftb-pool-redis`, port 6410).

## 4. The pool

```
cd /opt/ftb-nodejs-pool && npm install --production
cp config_examples/ftb.json config.json      # then edit it
```

Edit `config.json`: `poolHost`, `poolServer.poolAddress` (the wallet address of step 1), the ports and the certificate for TLS (`poolServer.sslCert/sslKey`), `redis`, `api.password`,
`node.password` or `node.passwordFile`, `blockUnlocker.poolFee` and `donations`, `payments`. **Keep `payments.dryRun: true` until the rehearsal below.**

```
cp deployment/systemd/*.service /etc/systemd/system/ && systemctl daemon-reload
systemctl enable --now ftb-pool-redis ftb-node
systemctl enable --now ftb-pool ftb-pool-api ftb-pool-unlocker ftb-pool-payments ftb-pool-charts
node test/test-ftb-proposal.js config.json        # the node itself validates a block built by the pool (needs the synchronised node; refuses with "downloading blocks" during IBD, that's expected)
```

The pool runs as separate modules (`init.js -module=pool|api|unlocker|payments|chartsDataCollector`), each in its own unit. Until payouts are proven, restrict the stratum ports with `poolServer.allowIPs`.
Point a miner at it: `poolpayminer -a fortunehash -o your.pool:5600 -u <an F... address> -p x`.

## 5. Website

Copy `website_example/` to the web root, set `poolHost`, the contact and links in `config.js`, and proxy `/api` to the pool API on 127.0.0.1:8152 (`deployment/apache-vhost.conf.example` exposes only the
read-only methods).

## 6. Rehearse the payments

1. `payments.dryRun: true`: the log of `ftb-pool-payments` shows what would be paid.
2. Fund the pool wallet with a few coins (or wait for the first block), credit a small balance in Redis to your own test addresses (`<coin>:workers:<address>`, field `balance`), set `payments.onlyAccounts`
   to them, `dryRun: false`, and watch the payout confirm.
3. Remove the test accounts from Redis and set `onlyAccounts` to `[]`.

Good to know: block rewards can be spent after 100 blocks (COINBASE_MATURITY, about 3.3 hours at the 2 minute block time); `deployment/pause-payments.sh` stops new payouts at once; the wallet must stay
unlocked and online for the payouts (leave the pool wallet unencrypted with only small balances in it). Of a block the pool only gets what is left after the smartnode payment (0% below 10 registered
smartnodes network-wide, else 20% before height 266800 / 50% after -- check the real live count with `fortuneblock-cli smartnode count`, field `total`, before assuming either number) and the mandatory
5% "fortune" fee the template demands; the base subsidy itself (500 FTB) halves every 260000 blocks (`nSubsidyHalvingInterval`, see `GetBlockSubsidy` in `src/validation.cpp`) -- a plain Bitcoin-style
halving, unlike Raptoreum's own irregular step-down schedule.
