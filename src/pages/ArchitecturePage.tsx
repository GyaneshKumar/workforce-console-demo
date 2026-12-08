import React from 'react';
import { Layers } from 'lucide-react';
import { ARCHITECTURE_LAYERS } from '../data/mockData';

interface ArchitecturePageProps {
  tourTargetId?: string;
}

export const ArchitecturePage: React.FC<ArchitecturePageProps> = ({ tourTargetId }) => {
  const highlightStyle =
    tourTargetId === 'architecture-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="architecture-region" style={highlightStyle} className="space-y-5">
      <section className="wc-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl min-w-0 flex-1">
          <h2 className="font-display text-[28px] font-medium leading-tight wc-wrap-anywhere">
            Five-layer operational architecture
          </h2>
          <p className="text-[15px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            How human accountability, Supervisor control rules, digital employees, bounded capabilities, and enterprise systems of record connect.
          </p>
        </div>
        <Layers size={18} className="shrink-0" />
      </section>

      <div className="space-y-5">
        {ARCHITECTURE_LAYERS.map((layer) => (
          <section key={layer.id} className="wc-card p-5 sm:p-6 space-y-4">
            <div className="space-y-1 min-w-0">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                {layer.layerNumber}
              </div>
              <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">{layer.title}</h3>
              <p className="text-[13px] max-w-2xl wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                {layer.purpose}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {layer.boxes.map((box) => (
                <div key={box.name} className="wc-tile-cream p-4 space-y-1.5 min-w-0">
                  <div className="text-[15px] font-medium wc-wrap-anywhere">{box.name}</div>
                  <p className="text-[15px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {box.does}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
