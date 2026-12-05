import { FlowId, ProcessScope } from '../types/console';

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatProcessLabel(process: ProcessScope | FlowId): string {
  switch (process) {
    case 'inventory':
      return 'Inventory';
    case 'source-to-pay':
      return 'Source to Pay';
    case 'trade-compliance':
      return 'Trade compliance';
    default:
      return 'All processes';
  }
}
