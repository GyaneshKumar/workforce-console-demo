// People who decide in the supply chain processes. Elena Marsh, Claire Bennett, Priya Raman, Leila
// Haddad and Tom Gallagher are the same people as in Source to Pay; the rest are new to the supply chain offering. All fictional.

export interface SupplyChainRole {
  id: string;
  role: string;
  personName: string;
  /** Finance roles are shown with a Finance tag: landed cost and reserves need them. */
  finance: boolean;
}

export const SUPPLY_CHAIN_ROLES: SupplyChainRole[] = [
  { id: 'buyer-planner', role: 'Buyer-planner', personName: 'Marcus Lindqvist', finance: false },
  { id: 'buyer-planner-lead', role: 'Buyer-planner lead', personName: 'Aisha Okonjo', finance: false },
  { id: 'supply-planner', role: 'Supply planner', personName: 'Ken Tanaka', finance: false },
  { id: 'inventory-lead', role: 'Inventory lead', personName: 'Sofia Marchetti', finance: false },
  { id: 'trade-compliance-lead', role: 'Trade compliance lead', personName: 'Priya Raman', finance: false },
  { id: 'export-compliance-manager', role: 'Export compliance manager', personName: 'Daniel Osei', finance: false },
  { id: 'order-management-lead', role: 'Order management lead', personName: 'Grace Whitfield', finance: false },
  { id: 'commodity-manager', role: 'Commodity manager', personName: 'Leila Haddad', finance: false },
  { id: 'quality-engineer', role: 'Quality engineer', personName: 'Ravi Menon', finance: false },
  { id: 'receiving-lead', role: 'Receiving lead', personName: 'Tom Gallagher', finance: false },
  { id: 'logistics-lead', role: 'Logistics lead', personName: 'Hana Kowalczyk', finance: false },
  { id: 'customer-service-lead', role: 'Customer service lead', personName: 'Joel Mensah', finance: false },
  { id: 'cost-accountant', role: 'Cost accountant', personName: 'Tomas Novak', finance: true },
  { id: 'controller', role: 'Controller', personName: 'Claire Bennett', finance: true },
  { id: 'cfo', role: 'CFO', personName: 'Elena Marsh', finance: true },
];

export function findSupplyChainRole(id: string): SupplyChainRole | undefined {
  return SUPPLY_CHAIN_ROLES.find((r) => r.id === id);
}
