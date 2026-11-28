# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/alinsyirahainun-rgb/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/alinsyirahainun-rgb/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads DefiLlama's frozen protocol snapshot, scores every protocol that records no
token by what a token would be worth if today's record held, ranks 200 of them, and gives each one a farm
plan with a cost and a time per step. The dashboard renders that board three ways — the ranked radar, a
protocol's detail view with the model's own arithmetic, and the methodology page carrying the measured table
the model's k curve comes from.

The model is not a table of names. On the snapshot's 128 protocols whose token already trades, the market
cap / TVL multiple falls as a protocol grows: k = 0.667 × 10^(−0.5 × log10(TVL / $5M)), fitted over those
128 pairs with near-zero median bias. On top of that floor value the radar applies a growth weight, a
maturity window (how long the protocol has run with no token) and a structural weight per category (a risk
curator monetises a fee, not a token). Every constant is stated on the Methodology view.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
python tools/shot.py out screenshots 1
node cli/makefun.mjs check --kit . --repo . --transcripts transcripts.tar.gz
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
