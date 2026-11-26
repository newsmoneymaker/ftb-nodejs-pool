/**
 * Block subsidy of FortuneBlock mainnet: a direct port of GetBlockSubsidy() in the node's src/validation.cpp --
 * a plain Bitcoin-style halving every 260000 blocks (nSubsidyHalvingInterval), base 500 FTB: `500 / 2^halvings`.
 * Amounts in atomic units (1 FTB = 1e8). This is the GROSS nominal subsidy only, BEFORE the smartnode payment and
 * the mandatory 5% "fortune" tax (both already honored exactly from the live getblocktemplate by lib/blockBuilder.js,
 * never re-derived here -- see critical-kcn-lcn-devreward-wrong-value-bug memory) and before transaction fees.
 * This function is only used for display, e.g. a rough estimate on the website/API; the pool reads the exact
 * reward actually paid to its own blocks from its wallet.
 **/
const FTB_BASE = 100000000;
const HALVING_INTERVAL = 260000;

exports.minerReward = function (height) {
	if (!(height > 0)) return 0;
	let prevHeight = height - 1;
	let halvings = Math.floor(prevHeight / HALVING_INTERVAL);
	let subsidy = 500 / Math.pow(2, halvings);
	return Math.round(subsidy * FTB_BASE);
};
