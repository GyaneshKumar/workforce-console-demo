import React from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  MinusCircle,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  AccessLevel,
  ConnectorStatus,
  McpLifecycleStatus,
  ToolCallLogEntry,
} from '../../types/console';

/** Status is never colour alone: every badge includes a small status dot/icon + text label on white. */
export const ConnectorStatusBadge: React.FC<{ status: ConnectorStatus }> = ({ status }) => {
  switch (status) {
    case 'Connected':
      return (
        <span className="wc-badge">
          <span className="wc-dot wc-dot-sage" aria-hidden="true" />
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>Connected</span>
        </span>
      );
    case 'Degraded':
      return (
        <span className="wc-badge">
          <span className="wc-dot wc-dot-tan" aria-hidden="true" />
          <AlertTriangle size={14} aria-hidden="true" />
          <span>Degraded</span>
        </span>
      );
    case 'Disconnected':
      return (
        <span className="wc-badge">
          <span className="wc-dot wc-dot-brick" aria-hidden="true" />
          <WifiOff size={14} aria-hidden="true" />
          <span>Disconnected</span>
        </span>
      );
    case 'Not configured':
      return (
        <span
          className="wc-badge"
          style={{
            border: '1px dashed var(--wc-border-dashed)',
            color: 'var(--wc-navy-muted)',
          }}
        >
          <MinusCircle size={14} aria-hidden="true" />
          <span>Not configured</span>
        </span>
      );
  }
};

export const McpStatusBadge: React.FC<{ status: McpLifecycleStatus }> = ({ status }) => {
  switch (status) {
    case 'Approved':
      return (
        <span className="wc-badge">
          <span className="wc-dot wc-dot-sage" aria-hidden="true" />
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>Approved</span>
        </span>
      );
    case 'Proposed':
      return (
        <span className="wc-badge-data">
          <Sparkles size={14} aria-hidden="true" />
          <span>Proposed</span>
        </span>
      );
    case 'In review':
      return (
        <span className="wc-badge">
          <span className="wc-dot wc-dot-tan" aria-hidden="true" />
          <Eye size={14} aria-hidden="true" />
          <span>In review</span>
        </span>
      );
    case 'Disabled':
      return (
        <span className="wc-badge">
          <span className="wc-dot wc-dot-brick" aria-hidden="true" />
          <Ban size={14} aria-hidden="true" />
          <span>Disabled</span>
        </span>
      );
    case 'Deprecated':
      return (
        <span
          className="wc-badge"
          style={{
            border: '1px dashed var(--wc-border-dashed)',
            color: 'var(--wc-navy-muted)',
          }}
        >
          <Archive size={14} aria-hidden="true" />
          <span>Deprecated</span>
        </span>
      );
  }
};

export const ToolResultBadge: React.FC<{ result: ToolCallLogEntry['result'] }> = ({ result }) => {
  if (result === 'Success') {
    return (
      <span className="wc-badge">
        <span className="wc-dot wc-dot-sage" aria-hidden="true" />
        <CheckCircle2 size={14} aria-hidden="true" />
        <span>Success</span>
      </span>
    );
  }
  if (result === 'Blocked') {
    return (
      <span className="wc-badge">
        <span className="wc-dot wc-dot-tan" aria-hidden="true" />
        <Ban size={14} aria-hidden="true" />
        <span>Blocked</span>
      </span>
    );
  }
  return (
    <span className="wc-badge">
      <span className="wc-dot wc-dot-brick" aria-hidden="true" />
      <AlertTriangle size={14} aria-hidden="true" />
      <span>Error</span>
    </span>
  );
};

export const AccessLevelPill: React.FC<{ level: AccessLevel }> = ({ level }) => {
  if (level === 'None') {
    return (
      <span
        className="wc-badge"
        style={{
          color: 'var(--wc-navy-muted)',
          fontWeight: 400,
        }}
      >
        None
      </span>
    );
  }
  if (level === 'Read') {
    return <span className="wc-badge-data">Read</span>;
  }
  if (level === 'Propose') {
    return (
      <span className="wc-badge">
        <span className="wc-dot wc-dot-tan" aria-hidden="true" />
        <span>Propose</span>
      </span>
    );
  }
  return (
    <span className="wc-badge" style={{ borderColor: 'var(--wc-border-strong)' }}>
      <span className="wc-dot wc-dot-sage" aria-hidden="true" />
      <span>Write</span>
    </span>
  );
};

export const UptimeSparkline: React.FC<{ series: number[] }> = ({ series }) => {
  const width = 92;
  const height = 24;
  const hasData = series.some((v) => v > 0);
  if (!hasData) {
    return (
      <span className="inline-flex items-center gap-1 text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
        <Clock size={13} aria-hidden="true" />
        <span>No telemetry</span>
      </span>
    );
  }

  const minVal = Math.min(...series, 94);
  const maxVal = Math.max(...series, 100);
  const range = Math.max(0.5, maxVal - minVal);
  const stepX = width / Math.max(1, series.length - 1);

  const points = series
    .map((val, idx) => {
      const x = idx * stepX;
      const y = height - 4 - ((val - minVal) / range) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const latest = series[series.length - 1];

  return (
    <div className="inline-flex items-center gap-2">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-label={`Uptime ${latest}%`}
      >
        <polyline
          fill="none"
          stroke="var(--wc-navy)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
      <span className="text-[13px] font-medium tabular-nums">{latest.toFixed(1)}%</span>
    </div>
  );
};
