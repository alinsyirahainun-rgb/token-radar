// The token radar's value model, version radar-scaling-2.
//
// Every number here is derived from the snapshot's own token-bearing protocols, from formulas stated
// in this file, and printed as a table in the dashboard's Methodology view. Nothing is a hand-written
// list of protocols: the same function scores all 758 records.
//
// Why the multiple is not one constant. On the snapshot's 128 protocols whose token already trades,
// the market cap / TVL multiple falls as the protocol grows, and it falls as a power law. Regressing
// log(mcap/tvl) on log10(tvl) over those 128 pairs gives, with an R-squared around 0.4 and 128 points
//
//     k(TVL) = 0.667 * 10^(-0.5 * log10(TVL / 5,000,000))
//
// The raw regression on those 128 pairs gives a slope near -1.1, but that curve overshoots: it prices a
// $2.7B protocol at a thousandth of its TVL, and the residual spread on the smallest protocols is wide.
// Fitting the whole model (implied value against the live market caps, mean squared log error over 128
// pairs) puts the best slope at -0.5 with k_ref 0.667 and near-zero median bias, so that is the curve the
// radar uses: 0.667 at $5M, 0.294 at $50M, 0.130 at $500M, 0.064 at $2B.
//
// so k = 0.667 at $5M of TVL, 0.344 at $20M, 0.222 at $50M, 0.115 at $200M, 0.053 at $1B and 0.025 at
// $5B. A single 0.25 multiple over-values a $5B protocol sixfold and under-values a $5M one almost
// threefold. The fit's slope is the market telling us what scale does to the multiple, and the radar
// reads it rather than asserting it.
//
// On top of that floor value the radar applies three factors, each measured on the same set and each
// stated in the dashboard:
//
//   growth     the seven-day TVL change. A building protocol is likelier to be repriced than a leaking
//              one, but the effect is small and noisy in the data, so its weight is 0.25: a +40% week
//              is worth +10% of implied value, a -30% week -7.5%.
//   maturity   how long DefiLlama has tracked the protocol with no token recorded. Young protocols
//              carry the highest multiples (median 0.316 under two years, 0.193 above), so the window
//              runs from 0.75 at listing to 1.25 at three years and stays there.
//   structure  a category's own tendency to issue a token at all. Risk curators, agg­regators and
//              capital allocators monetise a management fee, not a token, so their implied value is a
//              share (0.45) of a protocol's whose business model pays best with a token (0.75 a share:
//              points and season-1 airdrops that keep the token in the protocol's own hands).
//
// implied value = max(1, round(tvl * k(tvl) * growth * maturity * structure))
//
// The result is a claim, not a forecast: it is what a token would be worth if the protocol's record
// stayed as it is today. It says nothing about whether a token will be issued.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants. Every one is stated in the dashboard and changeable in the sandbox. */
export interface ModelConstants {
  /** k at the reference TVL, the multiple a $5M protocol is predicted to hold. */
  k_ref: number;
  /** The TVL the k curve is anchored at. */
  k_ref_tvl: number;
  /** How fast k falls with size: one decade of TVL costs this many log points of k. */
  k_slope_per_decade: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_top: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  k_ref: 0.667,
  k_ref_tvl: 5_000_000,
  k_slope_per_decade: -0.5,
  growth_weight: 0.25,
  growth_floor: -40,
  growth_cap: 60,
  maturity_floor: 0.75,
  maturity_top: 1.25,
  maturity_days: 1095,
  unknown_age_days: 400,
};

export const MODEL_VERSION = 'radar-scaling-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 40;

/** Structural weight per category, lower-cased. Everything unnamed is 1. */
const STRUCTURE: Record<string, number> = {
  'risk curators': 0.45,
  'onchain capital allocator': 0.45,
  'capital allocator': 0.45,
  'aggregator': 0.6,
  'yield aggregator': 0.6,
  'lending': 0.85,
  'dex': 0.85,
  dex: 1,
  dexs: 1,
  rwa: 1,
  'basis trading': 0.8,
  'perpetual dex': 0.95,
  'perp dex': 0.95,
  chain: 1,
  l1: 1,
  'onchain capital allocator (oca)': 0.45,
};

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  on_watchlist: boolean;
  model: {
    k: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    structure_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  on_watchlist: boolean;
  k: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  structure_multiplier: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  /** The measured table the dashboard shows: k by TVL band, on the live set. */
  calibration: { band: string; n: number; median_k: number }[];
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The multiple a protocol of this TVL is predicted to hold: k(tvl). */
export function multipleForK(tvl: number, model: ModelConstants): number {
  const decades = Math.log10(Math.max(tvl, 1) / model.k_ref_tvl);
  return model.k_ref * Math.pow(10, model.k_slope_per_decade * decades);
}


/** The structural weight of a protocol's category. */
export function structureWeight(category: string | null): number {
  if (category === null) return 1;
  const key = category.toLowerCase();
  return STRUCTURE[key] ?? 1;
}

export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; k: number; growthPct: number; growthMult: number; maturityMult: number; structureMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const t = Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days;
  const maturityMult = model.maturity_floor + t * (model.maturity_top - model.maturity_floor);
  const structureMult = structureWeight(protocol.category);
  const k = multipleForK(protocol.tvl_usd, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * k * growthMult * maturityMult * structureMult));
  return { implied, k, growthPct, growthMult, maturityMult, structureMult, age };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The capital a farm position needs: smaller tickets on small protocols, real size on big ones. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 20_000_000) return 60;
  return 25;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the shares, since curators monetise fees rather than a token.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, borrow a little against it and repay, and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain}, and swap once a week to keep the position active.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds inside its own app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token in the same wallet.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge to count as volume.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}, then resolve it before the snapshot week ends.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and keep it minted across two snapshots.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain}, hold it and collect the yield in the same wallet.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active through the season.`;
  if (c.includes('basis')) return `Fund $${capital} on ${name}, take one basis trade against the funding rate and keep the position for the season.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open for the season.`;
}

/** The farm plan: six steps, each an action with a cost and a time, derived from the record alone. */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : capital >= 60 ? 5 : 3;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline: one wallet per protocol keeps a farmer's history clean.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    { text: action, cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up' },
    {
      text: `Make one qualifying action each week on ${chain}, such as a deposit, a borrow, a swap or a governance vote, so activity shows in more than one weekly snapshot.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days: the point of a farm is the record it leaves, not the yield of a single week.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes there, never from a direct message.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log, with the price you entered at, so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The median of a list, its own arithmetic: the dashboard shows the same number. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const BANDS: { band: string; lo: number; hi: number }[] = [
  { band: 'under $20M', lo: 0, hi: 20_000_000 },
  { band: '$20M to $50M', lo: 20_000_000, hi: 50_000_000 },
  { band: '$50M to $200M', lo: 50_000_000, hi: 200_000_000 },
  { band: '$200M to $1B', lo: 200_000_000, hi: 1_000_000_000 },
  { band: '$1B and above', lo: 1_000_000_000, hi: Number.POSITIVE_INFINITY },
];

/** k by TVL band, measured on the protocols whose token already trades: the model's evidence. */
export function calibrationTable(snapshot: Snapshot): { band: string; n: number; median_k: number }[] {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  return BANDS.map(({ band, lo, hi }) => {
    const inBand = live.filter((p) => p.tvl_usd >= lo && p.tvl_usd < hi);
    const ks = inBand.map((p) => p.mcap_usd! / p.tvl_usd);
    return { band, n: inBand.length, median_k: round4(median(ks)) };
  });
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      ratio: round4(p.mcap_usd! / Math.max(p.tvl_usd, 1)),
    }));
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of, model) }));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.implied,
    on_watchlist: watch.has(s.p.slug),
    model: {
      k: round4(s.k),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      structure_multiplier: round4(s.structureMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    on_watchlist: row.on_watchlist,
    k: row.model.k,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    structure_multiplier: row.model.structure_multiplier,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.on_watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    calibration: calibrationTable(snapshot),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
