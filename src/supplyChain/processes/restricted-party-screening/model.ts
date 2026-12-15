// Restricted party screening (process 14). TC-3 screens each party and its owners against the
// restricted lists, learns from matches already cleared as false, and flags orders that do not fit
// the customer's pattern. The list, parties and owners are fictional.

export interface ListedEntity {
  id: string;
  name: string;
  list: string;
}

export const RESTRICTED_LIST: ListedEntity[] = [
  { id: 'RL-0412', name: 'Corvane Holdings Ltd', list: 'Entity list (illustrative)' },
  { id: 'RL-0977', name: 'Bastion Ridge Electronics', list: 'Sanctions list (illustrative)' },
  { id: 'RL-1203', name: 'Northgate Vector Trading Co', list: 'Entity list (illustrative)' },
  { id: 'RL-1388', name: 'Harbor Lynx Logistics', list: 'Denied parties (illustrative)' },
];

export interface Owner {
  name: string;
  sharePct: number;
}

export interface Party {
  id: string;
  name: string;
  kind: 'Customer' | 'Supplier' | 'Ship-to';
  owners: Owner[];
}

/** Matches a person already reviewed and cleared as not the listed entity. */
export interface ClearedMatch {
  partyId: string;
  listedId: string;
  clearedBy: string;
}

const SUFFIXES = new Set(['ltd', 'limited', 'pte', 'inc', 'co', 'llc', 'gmbh', 'sa', 'holdings', 'group']);

export function tokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !SUFFIXES.has(t));
}

/** Token overlap (Jaccard) after dropping company suffixes, 0 to 1. */
export function nameSimilarity(a: string, b: string): number {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  const inter = [...ta].filter((t) => tb.has(t)).length;
  return inter / new Set([...ta, ...tb]).size;
}

export const NAME_MATCH_THRESHOLD = 0.5;
/** Listed owners holding this share or more, together, make the party itself restricted. */
export const OWNERSHIP_THRESHOLD_PCT = 50;

export interface NameHit {
  listed: ListedEntity;
  score: number;
  /** Already reviewed and cleared as a false match. */
  cleared: boolean;
}

export interface ScreeningResult {
  party: Party;
  nameHits: NameHit[];
  listedOwners: { owner: Owner; listed: ListedEntity }[];
  listedOwnershipPct: number;
  status: 'Clear' | 'False match suppressed' | 'Possible name match' | 'Restricted by ownership';
}

export function screenParty(party: Party, list: ListedEntity[], cleared: ClearedMatch[]): ScreeningResult {
  const nameHits: NameHit[] = list
    .map((listed) => ({
      listed,
      score: nameSimilarity(party.name, listed.name),
      cleared: cleared.some((c) => c.partyId === party.id && c.listedId === listed.id),
    }))
    .filter((h) => h.score >= NAME_MATCH_THRESHOLD);
  const listedOwners = party.owners.flatMap((owner) => {
    const hit = list.find((l) => nameSimilarity(owner.name, l.name) >= 0.99);
    return hit ? [{ owner, listed: hit }] : [];
  });
  const listedOwnershipPct = listedOwners.reduce((s, o) => s + o.owner.sharePct, 0);
  let status: ScreeningResult['status'] = 'Clear';
  if (listedOwnershipPct >= OWNERSHIP_THRESHOLD_PCT) status = 'Restricted by ownership';
  else if (nameHits.some((h) => !h.cleared)) status = 'Possible name match';
  else if (nameHits.length) status = 'False match suppressed';
  return { party, nameHits, listedOwners, listedOwnershipPct, status };
}

export interface OrderSignal {
  order: string;
  qty: number;
  value: number;
  forecastQty: number;
  shipToIsForwarder: boolean;
}

export interface OrderFlags {
  multipleOfForecast: number;
  flags: string[];
}

export function orderFlags(o: OrderSignal): OrderFlags {
  const multiple = o.forecastQty > 0 ? o.qty / o.forecastQty : Infinity;
  const flags: string[] = [];
  if (multiple >= 2) flags.push(`Order is ${multiple.toFixed(1)}× the customer's forecast`);
  if (o.shipToIsForwarder) flags.push('Ships to a freight forwarder, not the customer');
  return { multipleOfForecast: multiple, flags };
}

export type Risk = 'High' | 'Medium' | 'Low';

export function overallRisk(result: ScreeningResult, flags: OrderFlags): Risk {
  if (result.status === 'Restricted by ownership' || result.status === 'Possible name match') return 'High';
  if (result.listedOwnershipPct > 0 || flags.flags.length >= 2) return 'Medium';
  return flags.flags.length ? 'Medium' : 'Low';
}

export const NEW_CUSTOMER: Party = {
  id: 'CUS-2291',
  name: 'Harbourline Distribution Pte Ltd',
  kind: 'Customer',
  owners: [
    { name: 'Corvane Holdings Ltd', sharePct: 60 },
    { name: 'Tan Wei Ming', sharePct: 25 },
    { name: 'Lumen Bay Capital', sharePct: 15 },
  ],
};

export const BATCH: Party[] = [
  { id: 'CUS-1180', name: 'Halvard Networks GmbH', kind: 'Customer', owners: [{ name: 'Halvard Family Trust', sharePct: 100 }] },
  { id: 'CUS-1764', name: 'Harbor Lynx Freight Pte Ltd', kind: 'Ship-to', owners: [{ name: 'Lynx Freight Group', sharePct: 100 }] },
  { id: 'SUP-1043', name: 'Oshiro Materials', kind: 'Supplier', owners: [{ name: 'Oshiro Industries', sharePct: 100 }] },
  { id: 'CUS-2017', name: 'Bastion Ridge Components', kind: 'Customer', owners: [{ name: 'Ridge Partners', sharePct: 100 }] },
];

export const CLEARED: ClearedMatch[] = [{ partyId: 'CUS-1764', listedId: 'RL-1388', clearedBy: 'Daniel Osei, 3 Nov' }];

export const ORDER: OrderSignal = { order: 'SO-7742', qty: 400, value: 1_200_000, forecastQty: 160, shipToIsForwarder: true };
