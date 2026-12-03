import React from 'react';
import { FACTIONS, SECTOR_ADJACENCY } from '../data/starMapConfig';
import { Shield, Crosshair, ExternalLink, Compass } from 'lucide-react';

export default function SectorInspector({ sector, sectorsMap, onSelectSector }) {
  if (!sector) return null;

  const owner = sector.owner ? FACTIONS[sector.owner] : null;
  const ownerColor = owner ? owner.color : '#94a3b8';
  const adjacentIds = SECTOR_ADJACENCY[sector.id] || [];

  return (
    <div className="hud-panel inspector-panel">
      <div className="panel-title">
        <span>Sector Telemetry</span>
        <span className="sector-code">{sector.code} · {sector.vp} VP</span>
      </div>

      <div className="sector-hero">
        <div>
          <h2 className="sector-name" style={{ color: ownerColor }}>
            {sector.name}
          </h2>
          <div className="sector-code" style={{ marginTop: 3 }}>
            Owner:{' '}
            <strong style={{ color: ownerColor }}>
              {owner ? owner.name : 'Neutral (Unclaimed)'}
            </strong>
          </div>
        </div>
        <span
          className="event-badge"
          style={{
            background: owner ? owner.bgTint : 'rgba(148,163,184,0.14)',
            color: ownerColor,
            border: `1px solid ${ownerColor}66`,
          }}
        >
          {sector.captures} CAPTURES
        </span>
      </div>

      <div className="shield-bar-wrap">
        <div className="shield-bar-labels">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Shield size={13} color={ownerColor} /> SHIELD INTEGRITY
          </span>
          <span style={{ color: ownerColor, fontWeight: 700 }}>
            {sector.shield} / {sector.maxShield}
          </span>
        </div>
        <div
          className="shield-segments"
          style={{ gridTemplateColumns: `repeat(${sector.maxShield}, 1fr)` }}
        >
          {Array.from({ length: sector.maxShield }).map((_, i) => (
            <div
              key={i}
              className="shield-seg"
              style={{
                background: i < sector.shield ? ownerColor : 'rgba(148,163,184,0.16)',
                boxShadow: i < sector.shield ? `0 0 10px ${ownerColor}66` : 'none',
              }}
            />
          ))}
        </div>
      </div>

      <div className="trait-box">
        <strong style={{ color: '#e2e8f0' }}>Strategic Node:</strong> {sector.trait}
      </div>

      <div className="panel-title" style={{ marginBottom: 7, fontSize: '0.74rem' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Compass size={13} /> Connected Warp Lanes
        </span>
      </div>
      <div className="adjacent-chips">
        {adjacentIds.map((adjId) => {
          const adj = sectorsMap[adjId];
          const adjColor = adj?.owner && FACTIONS[adj.owner] ? FACTIONS[adj.owner].color : '#94a3b8';
          return (
            <button
              key={adjId}
              className="adj-chip"
              onClick={() => onSelectSector(adjId)}
              style={{ borderLeft: `3px solid ${adjColor}` }}
            >
              {adj?.name}
            </button>
          );
        })}
      </div>

      <div className="panel-title" style={{ marginBottom: 8, fontSize: '0.74rem' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Crosshair size={13} /> Sector Combat Log ({sector.history.length})
        </span>
      </div>

      <div className="history-list">
        {sector.history.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            No recorded skirmishes in this sector yet.
          </div>
        ) : (
          sector.history.slice(0, 20).map((ev) => {
            const atkColor = FACTIONS[ev.attackerFaction]?.color || '#00F0FF';
            return (
              <div
                key={ev.id}
                className="history-item"
                style={{ borderLeftColor: ev.repaired ? '#34d399' : atkColor }}
              >
                <div>{ev.summary}</div>
                <div className="history-item-meta">
                  <span>{new Date(ev.endTime * 1000).toLocaleDateString()} · {ev.timeClass}</span>
                  {ev.url && (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="ext-link"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    >
                      Game <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
