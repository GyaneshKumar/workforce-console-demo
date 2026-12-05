import { CallLog } from '../callLog.ts';
import { isAllowedHost } from '../config.ts';

export class OdooError extends Error {
  constructor(
    message: string,
    readonly kind: 'auth' | 'unreachable' | 'blocked_host' | 'server',
    readonly status?: number,
  ) {
    super(message);
    this.name = 'OdooError';
  }
}

export interface OdooClientOptions {
  url: string;
  db: string;
  apiKey: string;
  sandboxHosts: string[];
  log?: CallLog;
  connectorId?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

type Domain = unknown[];

/**
 * Minimal client for Odoo 19's JSON-2 API: POST /json/2/<model>/<method>
 * with the API key as a bearer token. XML-RPC and JSON-RPC are not used:
 * Odoo plans to remove them in version 20.
 */
export class OdooClient {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: OdooClientOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async call<T = unknown>(
    model: string,
    method: string,
    body: Record<string, unknown> = {},
    direction: 'read' | 'write' = 'read',
  ): Promise<T> {
    const operation = `${model}.${method}`;
    const started = Date.now();
    const requestHash = CallLog.hash(body);
    const record = (outcome: 'succeeded' | 'failed' | 'refused', error?: string) =>
      this.opts.log?.add({
        at: new Date().toISOString(),
        connector: this.opts.connectorId ?? 'odoo',
        operation,
        direction,
        outcome,
        ms: Date.now() - started,
        requestHash,
        ...(error ? { error } : {}),
      });

    if (!isAllowedHost(this.opts.url, this.opts.sandboxHosts)) {
      const msg = `Host of ${this.opts.url} is not on the sandbox list`;
      record('refused', msg);
      throw new OdooError(msg, 'blocked_host');
    }

    let res: Response;
    try {
      res = await this.fetchImpl(`${this.opts.url}/json/2/${model}/${method}`, {
        method: 'POST',
        headers: {
          Authorization: `bearer ${this.opts.apiKey}`,
          'X-Odoo-Database': this.opts.db,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 20_000),
      });
    } catch (err) {
      const msg = `Odoo did not answer: ${(err as Error).message}`;
      record('failed', msg);
      throw new OdooError(msg, 'unreachable');
    }

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const payload = (await res.json()) as { message?: string };
        if (payload?.message) detail = payload.message;
      } catch {
        // body was not JSON; keep the status text
      }
      const kind = res.status === 401 || res.status === 403 ? 'auth' : 'server';
      const msg = `Odoo ${operation} failed (${res.status}): ${detail}`;
      record('failed', msg);
      throw new OdooError(msg, kind, res.status);
    }

    const data = (await res.json()) as T;
    record('succeeded');
    return data;
  }

  searchRead<T = Record<string, unknown>>(
    model: string,
    domain: Domain,
    fields: string[],
    extra: Record<string, unknown> = {},
  ): Promise<T[]> {
    return this.call<T[]>(model, 'search_read', { domain, fields, ...extra });
  }

  searchCount(model: string, domain: Domain): Promise<number> {
    return this.call<number>(model, 'search_count', { domain });
  }

  create(model: string, vals: Record<string, unknown>[]): Promise<number[]> {
    return this.call<number[]>(model, 'create', { vals_list: vals }, 'write');
  }

  write(model: string, ids: number[], vals: Record<string, unknown>): Promise<boolean> {
    return this.call<boolean>(model, 'write', { ids, vals }, 'write');
  }

  action(model: string, ids: number[], method: string, context: Record<string, unknown> = {}): Promise<unknown> {
    return this.call(model, method, { ids, context }, 'write');
  }
}
