import { MRP_SHORTAGE_TO_PO } from './processes/mrp-shortage-to-po/scenario';
import { INVENTORY_OPTIMIZATION } from './processes/inventory-optimization/scenario';
import { EXPORT_CLASSIFICATION_LICENSING } from './processes/export-classification-licensing/scenario';
import { RESTRICTED_PARTY_SCREENING } from './processes/restricted-party-screening/scenario';
import { IMPORT_DUTY_LANDED_COST } from './processes/import-duty-landed-cost/scenario';
import { ORDER_MANAGEMENT } from './processes/order-management/scenario';
import { DEMAND_SUPPLY_PLANNING } from './processes/demand-supply-planning/scenario';
import { SALES_OPERATIONS_PLANNING } from './processes/sales-operations-planning/scenario';
import { SUPPLIER_SOURCING_QUALIFICATION } from './processes/supplier-sourcing-qualification/scenario';
import { SUPPLIER_COLLABORATION_ASN } from './processes/supplier-collaboration-asn/scenario';
import { OUTSIDE_PROCESSING } from './processes/outside-processing/scenario';
import { SUPPLIER_QUALITY } from './processes/supplier-quality/scenario';
import { END_OF_LIFE_BUYS } from './processes/end-of-life-buys/scenario';
import { RECEIVING_PUTAWAY } from './processes/receiving-putaway/scenario';
import { CYCLE_COUNTS } from './processes/cycle-counts/scenario';
import { DIE_BANK_WIP } from './processes/die-bank-wip/scenario';
import { DUTY_RECOVERY_FTA } from './processes/duty-recovery-fta/scenario';
import type { ProcessStatus, ScenarioDefinition } from './types';

// One line per working process. A process branch adds its import and its entry here, and
// nothing else outside its own folder under processes/.
export const SCENARIOS: ScenarioDefinition[] = [
  MRP_SHORTAGE_TO_PO,
  INVENTORY_OPTIMIZATION,
  EXPORT_CLASSIFICATION_LICENSING,
  RESTRICTED_PARTY_SCREENING,
  IMPORT_DUTY_LANDED_COST,
  ORDER_MANAGEMENT,
  DEMAND_SUPPLY_PLANNING,
  SALES_OPERATIONS_PLANNING,
  SUPPLIER_SOURCING_QUALIFICATION,
  SUPPLIER_COLLABORATION_ASN,
  OUTSIDE_PROCESSING,
  SUPPLIER_QUALITY,
  END_OF_LIFE_BUYS,
  RECEIVING_PUTAWAY,
  CYCLE_COUNTS,
  DIE_BANK_WIP,
  DUTY_RECOVERY_FTA,
];

export function findScenario(processId: string): ScenarioDefinition | undefined {
  return SCENARIOS.find((s) => s.processId === processId);
}

export function processStatus(processId: string): ProcessStatus {
  return findScenario(processId) ? 'Working' : 'Planned';
}

/** The scenario built from its default inputs. */
export function defaultInputs(def: ScenarioDefinition): Record<string, number> {
  return Object.fromEntries(def.inputs.map((i) => [i.id, i.defaultValue]));
}
