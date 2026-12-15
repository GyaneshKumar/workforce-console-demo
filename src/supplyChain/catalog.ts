import type { SupplyChainGroup, SupplyChainGroupId, SupplyChainProcess } from './types';

export const SUPPLY_CHAIN_GROUPS: SupplyChainGroup[] = [
  { id: 'plan', name: 'Plan', summary: 'Know what is needed, and when.' },
  { id: 'buy', name: 'Buy', summary: 'Direct procurement: the parts that go into the product.' },
  { id: 'hold', name: 'Hold', summary: 'Inventory: the right stock, in the right place, valued correctly.' },
  { id: 'comply', name: 'Comply', summary: 'Trade compliance: nothing ships or lands that should not.' },
  { id: 'sell', name: 'Sell', summary: 'Promise, ship and support what customers order.' },
];

export const SUPPLY_CHAIN_PROCESSES: SupplyChainProcess[] = [
  // Plan
  {
    id: 'demand-supply-planning', number: 1, group: 'plan', core: false,
    name: 'Demand and supply planning',
    summary: 'Forecasts flow into MRP, and shortage signals reach buyers the day they appear.',
    agentCodes: ['PL-1', 'PL-2'], personDecides: 'Supply planner approves plan changes',
  },
  {
    id: 'sales-operations-planning', number: 2, group: 'plan', core: false,
    name: 'Sales and operations planning',
    summary: 'One monthly plan that sales, operations and finance agree, with the gaps priced.',
    agentCodes: ['PL-3'], personDecides: 'CFO and COO sign off the plan',
  },
  // Buy
  {
    id: 'supplier-sourcing-qualification', number: 3, group: 'buy', core: false,
    name: 'Supplier sourcing and qualification',
    summary: 'New sources are found, audited and approved before the first order.',
    agentCodes: ['SRC-1'], personDecides: 'Commodity manager approves a new source',
  },
  {
    id: 'mrp-shortage-to-po', number: 4, group: 'buy', core: true,
    name: 'MRP shortage to PO',
    summary: 'Shortages become released orders at contract price, on the agreed supplier split, with trade checks before release.',
    agentCodes: ['DP-1', 'DP-2'], personDecides: 'Buyer-planner approves the split; trade compliance clears any hold',
  },
  {
    id: 'supplier-collaboration-asn', number: 5, group: 'buy', core: false,
    name: 'Supplier collaboration and ship notices',
    summary: 'Confirmations, slips and ship notices are tracked line by line, and the cheapest recovery is found.',
    agentCodes: ['DP-3', 'DP-4'], personDecides: 'Buyer-planner lead approves expedite fees',
  },
  {
    id: 'outside-processing', number: 6, group: 'buy', core: false,
    name: 'Outside processing and subcontracting',
    summary: 'Material sent to subcontractors is tracked out and back, with yield and cost.',
    agentCodes: ['OSP-1'], personDecides: 'Buyer approves the subcontract order',
  },
  {
    id: 'supplier-quality', number: 7, group: 'buy', core: false,
    name: 'Supplier quality',
    summary: 'Incoming inspection is routed by risk, and rejects go back to the supplier with a claim.',
    agentCodes: ['DP-5', 'SQ-1'], personDecides: 'Quality engineer releases or rejects a lot',
  },
  {
    id: 'end-of-life-buys', number: 8, group: 'buy', core: false,
    name: 'End-of-life and last-time buys',
    summary: 'Each end-of-life notice becomes a sized last buy before the window closes.',
    agentCodes: ['DP-7'], personDecides: 'Buyer-planner lead approves the last buy quantity',
  },
  // Hold
  {
    id: 'receiving-putaway', number: 9, group: 'hold', core: false,
    name: 'Receiving and put-away',
    summary: 'Receipts are matched to the order and ship notice for part, quantity, lot and origin.',
    agentCodes: ['DP-5'], personDecides: 'Receiving lead settles receipt exceptions',
  },
  {
    id: 'inventory-optimization', number: 10, group: 'hold', core: true,
    name: 'Inventory optimization',
    summary: 'Excess and shortage risk is scored daily, supply is cut or moved, and reserves are booked before close.',
    agentCodes: ['INV-2', 'INV-3', 'INV-4', 'INV-6'], personDecides: 'Supply planner approves supply changes; Controller books the reserve',
  },
  {
    id: 'cycle-counts', number: 11, group: 'hold', core: false,
    name: 'Cycle counts and reconciliation',
    summary: 'Counts are planned by risk, and every adjustment comes with its likely cause.',
    agentCodes: ['INV-5'], personDecides: 'Inventory lead approves adjustments above tolerance',
  },
  {
    id: 'die-bank-wip', number: 12, group: 'hold', core: false,
    name: 'Die bank and WIP visibility',
    summary: 'Wafer, die and assembly stock is visible by stage, yield and age.',
    agentCodes: ['INV-1', 'INV-3'], personDecides: 'Inventory lead sets die bank targets',
  },
  // Comply
  {
    id: 'export-classification-licensing', number: 13, group: 'comply', core: true,
    name: 'Export classification and licensing',
    summary: 'New parts are classified from their specification, and each shipment is checked for a licence.',
    agentCodes: ['TC-1', 'TC-2'], personDecides: 'Export compliance manager approves codes and licence use',
  },
  {
    id: 'restricted-party-screening', number: 14, group: 'comply', core: true,
    name: 'Restricted party screening',
    summary: 'Customers, suppliers and their owners are screened, and again whenever a list changes.',
    agentCodes: ['TC-3'], personDecides: 'Export compliance manager holds or releases',
  },
  {
    id: 'import-duty-landed-cost', number: 15, group: 'comply', core: true,
    name: 'Import, duty and landed cost',
    summary: 'Entries are checked before filing, and finance accrues the true landed cost.',
    agentCodes: ['TC-4', 'TC-5'], personDecides: 'Trade compliance lead confirms the filing; Cost accountant updates standard cost',
  },
  {
    id: 'duty-recovery-fta', number: 16, group: 'comply', core: false,
    name: 'Duty recovery and trade agreements',
    summary: 'Overpaid duty is claimed back, and parts that qualify for a trade agreement are found.',
    agentCodes: ['TC-6'], personDecides: 'Trade compliance lead files the claim',
  },
  // Sell
  {
    id: 'order-management', number: 17, group: 'sell', core: true,
    name: 'Order management',
    summary: 'Orders are promised against real supply, and scarce stock is allocated by agreed rules.',
    agentCodes: ['OM-1', 'OM-2'], personDecides: 'Order management lead approves allocation in shortage',
  },
  {
    id: 'third-party-logistics', number: 18, group: 'sell', core: false,
    name: 'Third-party logistics and shipping',
    summary: 'Carriers are booked, shipments tracked, and proof of delivery triggers the invoice.',
    agentCodes: ['LOG-1'], personDecides: 'Logistics lead approves premium freight',
  },
  {
    id: 'returns-rma', number: 19, group: 'sell', core: false,
    name: 'Returns and RMA',
    summary: 'Returns are authorised against warranty, inspected and credited or replaced.',
    agentCodes: ['OM-3'], personDecides: 'Quality engineer decides the disposition',
  },
  {
    id: 'customer-service-order-status', number: 20, group: 'sell', core: false,
    name: 'Customer service and order status',
    summary: 'Customers get order status and delivery dates answered from live data.',
    agentCodes: ['OM-4'], personDecides: 'Customer service lead handles escalations',
  },
];

export function processesInGroup(group: SupplyChainGroupId): SupplyChainProcess[] {
  return SUPPLY_CHAIN_PROCESSES.filter((p) => p.group === group);
}

export function findSupplyChainProcess(id: string): SupplyChainProcess | undefined {
  return SUPPLY_CHAIN_PROCESSES.find((p) => p.id === id);
}

export const CORE_PROCESS_IDS = SUPPLY_CHAIN_PROCESSES.filter((p) => p.core).map((p) => p.id);
