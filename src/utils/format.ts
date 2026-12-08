import { FlowId } from '../types/console';

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatProcessLabel(process: FlowId): string {
  switch (process) {
    case 'source-to-pay':
      return 'Source to Pay';
  }
}
