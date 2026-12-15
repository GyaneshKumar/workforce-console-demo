// Export classification and licensing (process 13). TC-1 proposes a control class and tariff
// heading for a new part from its specification, citing the values and precedents used. TC-2 works
// out, shipment by shipment, whether the destination needs a licence and whether one on file has
// the balance to cover it. Classes, groups and codes here are Norvik's own illustrative scheme, not
// a statement of any regulation. Fictional parts and customers.

export type ControlClass = 'A' | 'B' | 'C';

export const CLASS_LABEL: Record<ControlClass, string> = {
  A: 'Class A: low control',
  B: 'Class B: information security',
  C: 'Class C: high control',
};

export interface PartSpec {
  part: string;
  name: string;
  family: 'optical transceiver' | 'memory module' | 'power device';
  dataRateGbps: number;
  /** Length of user-accessible encryption keys, in bits; 0 when there is none. */
  encryptionKeyBits: number;
  /** Rated for temperatures beyond -55 to 125 °C, or radiation hardened. */
  extremeEnvironment: boolean;
}

export interface Precedent {
  part: string;
  family: PartSpec['family'];
  controlClass: ControlClass;
  tariffHeading: string;
}

export const TARIFF_HEADING: Record<PartSpec['family'], string> = {
  'optical transceiver': '8517.62',
  'memory module': '8473.30',
  'power device': '8541.29',
};

export const NEW_PART: PartSpec = {
  part: 'NX-1600',
  name: '1.6T optical transceiver, 8 lanes',
  family: 'optical transceiver',
  dataRateGbps: 1600,
  encryptionKeyBits: 256,
  extremeEnvironment: false,
};

export const PRECEDENTS: Precedent[] = [
  { part: 'NX-800', family: 'optical transceiver', controlClass: 'B', tariffHeading: '8517.62' },
  { part: 'NX-800L', family: 'optical transceiver', controlClass: 'A', tariffHeading: '8517.62' },
  { part: 'NX-400S', family: 'optical transceiver', controlClass: 'B', tariffHeading: '8517.62' },
  { part: 'MX-64', family: 'memory module', controlClass: 'A', tariffHeading: '8473.30' },
];

export interface Classification {
  controlClass: ControlClass;
  tariffHeading: string;
  /** The spec values the proposal rests on. */
  reasons: string[];
  /** Past parts of the same family with the same class. */
  agreeingPrecedents: string[];
  confidence: 'High' | 'Medium' | 'Low';
}

/** TC-1: rules first, then precedents for confidence. */
export function classify(spec: PartSpec, precedents: Precedent[]): Classification {
  const reasons: string[] = [];
  let controlClass: ControlClass = 'A';
  if (spec.extremeEnvironment) {
    controlClass = 'C';
    reasons.push('Rated for extreme environments');
  } else if (spec.encryptionKeyBits > 56) {
    controlClass = 'B';
    reasons.push(`User-accessible encryption, ${spec.encryptionKeyBits}-bit keys (above 56)`);
  } else {
    reasons.push(spec.encryptionKeyBits > 0 ? `Encryption limited to ${spec.encryptionKeyBits}-bit keys` : 'No user-accessible encryption');
  }
  reasons.push(`Product family: ${spec.family}, ${spec.dataRateGbps.toLocaleString('en-US')} Gb/s`);
  const sameFamily = precedents.filter((p) => p.family === spec.family);
  const agreeing = sameFamily.filter((p) => p.controlClass === controlClass).map((p) => p.part);
  const confidence = agreeing.length >= 2 ? 'High' : agreeing.length === 1 ? 'Medium' : 'Low';
  return { controlClass, tariffHeading: TARIFF_HEADING[spec.family], reasons, agreeingPrecedents: agreeing, confidence };
}

export type DestinationGroup = 1 | 2 | 3;

export const GROUP_LABEL: Record<DestinationGroup, string> = {
  1: 'Group 1: allied destinations',
  2: 'Group 2: licence for controlled items',
  3: 'Group 3: embargoed',
};

export interface Shipment {
  order: string;
  customer: string;
  region: string;
  group: DestinationGroup;
  qty: number;
  value: number;
}

export const SHIPMENTS: Shipment[] = [
  { order: 'SO-7710', customer: 'Halvard Networks', region: 'Western Europe', group: 1, qty: 200, value: 310_000 },
  { order: 'SO-7714', customer: 'Kestrel Data Systems', region: 'North America', group: 1, qty: 120, value: 186_000 },
  { order: 'SO-7721', customer: 'Tanjong Cloud', region: 'South-East Asia', group: 2, qty: 160, value: 248_000 },
  { order: 'SO-7725', customer: 'Meridia Telecom', region: 'South Asia', group: 2, qty: 140, value: 217_000 },
  { order: 'SO-7730', customer: 'Orvan Trading', region: 'Embargoed destination', group: 3, qty: 40, value: 62_000 },
];

export interface Licence {
  id: string;
  covers: ControlClass[];
  groups: DestinationGroup[];
  /** Value still available on the licence. */
  balance: number;
}

export type ShipmentOutcome = 'No licence needed' | 'Ship on licence' | 'Hold: licence balance short' | 'Hold: licence needed' | 'Prohibited';

export interface ShipmentCheck {
  shipment: Shipment;
  outcome: ShipmentOutcome;
  licenceId: string | null;
  balanceAfter: number | null;
}

/** TC-2: licence determination in order date order, drawing down the licence balance as it goes. */
export function determineLicences(controlClass: ControlClass, shipments: Shipment[], licences: Licence[]): ShipmentCheck[] {
  const balances = new Map(licences.map((l) => [l.id, l.balance]));
  return shipments.map((s) => {
    if (s.group === 3) return { shipment: s, outcome: 'Prohibited', licenceId: null, balanceAfter: null };
    if (controlClass === 'A' || s.group === 1) return { shipment: s, outcome: 'No licence needed', licenceId: null, balanceAfter: null };
    const licence = licences.find((l) => l.covers.includes(controlClass) && l.groups.includes(s.group));
    if (!licence) return { shipment: s, outcome: 'Hold: licence needed', licenceId: null, balanceAfter: null };
    const balance = balances.get(licence.id) ?? 0;
    if (balance < s.value) return { shipment: s, outcome: 'Hold: licence balance short', licenceId: licence.id, balanceAfter: balance };
    balances.set(licence.id, balance - s.value);
    return { shipment: s, outcome: 'Ship on licence', licenceId: licence.id, balanceAfter: balance - s.value };
  });
}

export function canShip(check: ShipmentCheck): boolean {
  return check.outcome === 'No licence needed' || check.outcome === 'Ship on licence';
}
