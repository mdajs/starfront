import React, { useMemo } from 'react';
import { FACTIONS, MAP_DIMENSIONS, SECTORS, WARP_LANES } from '../data/starMapConfig';

function hexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function generateStars(count = 75) {
  const stars = [];
  let seed = 4219;
  for (let i = 0; i < count; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = (seed % 880) + 10;
    seed = (seed * 16807) % 2147483647;
    const y = (seed % 700) + 10;
    const r = ((seed % 3) + 1) * 0.55;
    const opacity = 0.18 + ((seed % 5) * 0.1);
    stars.push({ x, y, r, opacity });
  }
  return stars;
}

export default function StarMap({
  sectorsMap,
  selectedSectorId,
  onSelectSector,
  activeEvent,
}) {
  const stars = useMemo(() => generateStars(80), []);
  const { width, height, cx, cy, innerR, outerR } = MAP_DIMENSIONS;

  const getOwnerColor = (ownerId) => {
    if (!ownerId || !FACTIONS[ownerId]) return '#94a3b8';
    return FACTIONS[ownerId].color;
  };

  const targetSector = activeEvent?.targetSectorId ? sectorsMap[activeEvent.targetSectorId] : null;
  const sourceSector = activeEvent?.sourceSectorId ? sectorsMap[activeEvent.sourceSectorId] : null;
  const strikeColor = activeEvent?.attackerFaction
    ? getOwnerColor(activeEvent.attackerFaction)
    : '#00F0FF';

  return (
    <div className="svg-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="star-svg"
        role="img"
        aria-label="Yume Starfront Tactical Territory Map"
      >
        <defs>
          <filter id="neon-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="core-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0, 240, 255, 0.25)" />
            <stop offset="100%" stopColor="rgba(0, 240, 255, 0)" />
          </radialGradient>
        </defs>

        {/* Starfield */}
        {stars.map((st, idx) => (
          <circle
            key={idx}
            cx={st.x}
            cy={st.y}
            r={st.r}
            fill="#dbeafe"
            opacity={st.opacity}
          />
        ))}

        {/* Tactical Orbital Rings & Crosshairs */}
        <circle cx={cx} cy={cy} r={innerR} fill="none" stroke="rgba(148,163,184,0.13)" strokeDasharray="3 7" />
        <circle cx={cx} cy={cy} r={outerR} fill="none" stroke="rgba(148,163,184,0.13)" strokeDasharray="3 7" />
        <circle cx={cx} cy={cy} r={outerR + 46} fill="none" stroke="rgba(148,163,184,0.07)" />
        <line x1={cx} y1={25} x2={cx} y2={height - 25} stroke="rgba(148,163,184,0.06)" />
        <line x1={40} y1={cy} x2={width - 40} y2={cy} stroke="rgba(148,163,184,0.06)" />

        {/* Subtle Sector Territory Aura */}
        <circle cx={cx} cy={cy} r={90} fill="url(#core-aura)" />

        {/* Warp Lanes */}
        {WARP_LANES.map(([aId, bId]) => {
          const a = sectorsMap[aId];
          const b = sectorsMap[bId];
          if (!a || !b) return null;
          const contested = a.owner !== b.owner;
          const sameOwnerColor = getOwnerColor(a.owner);
          return (
            <line
              key={`${aId}-${bId}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={contested ? 'rgba(255, 255, 255, 0.34)' : sameOwnerColor}
              strokeOpacity={contested ? 0.55 : 0.25}
              strokeWidth={contested ? 1.8 : 1.4}
              className={contested ? 'lane-contested' : ''}
            />
          );
        })}

        {/* Active Strike Laser Beam */}
        {sourceSector && targetSector && activeEvent?.eventType !== 'spar' && (
          <line
            x1={sourceSector.x}
            y1={sourceSector.y}
            x2={targetSector.x}
            y2={targetSector.y}
            stroke={strikeColor}
            strokeWidth={3.2}
            filter="url(#neon-glow)"
            className="strike-beam"
          />
        )}

        {/* Active Target Pulse */}
        {targetSector && (
          <circle
            cx={targetSector.x}
            cy={targetSector.y}
            r={targetSector.isCore ? 46 : 34}
            fill="none"
            stroke={activeEvent?.repaired ? '#34d399' : strikeColor}
            className="pulse-ring"
          />
        )}

        {/* Sector Nodes */}
        {SECTORS.map((cfg) => {
          const sec = sectorsMap[cfg.id];
          const ownerColor = getOwnerColor(sec.owner);
          const isSelected = selectedSectorId === sec.id;
          const isCore = Boolean(sec.isCore);
          const radius = isCore ? 34 : sec.ring === 1 ? 25 : 21;
          const shieldPct = sec.maxShield > 0 ? sec.shield / sec.maxShield : 0;

          return (
            <g
              key={sec.id}
              onClick={() => onSelectSector(sec.id)}
              style={{ cursor: 'pointer' }}
            >
              {/* Selection Halo */}
              {isSelected && (
                <circle
                  cx={sec.x}
                  cy={sec.y}
                  r={radius + 11}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  opacity={0.85}
                />
              )}

              {/* Outer Shield Progress Ring */}
              <circle
                cx={sec.x}
                cy={sec.y}
                r={radius + 6}
                fill="none"
                stroke="rgba(148, 163, 184, 0.16)"
                strokeWidth={3}
              />
              <circle
                cx={sec.x}
                cy={sec.y}
                r={radius + 6}
                fill="none"
                stroke={ownerColor}
                strokeWidth={3}
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * (radius + 6)}`}
                strokeDashoffset={`${2 * Math.PI * (radius + 6) * (1 - shieldPct)}`}
                transform={`rotate(-90 ${sec.x} ${sec.y})`}
                opacity={0.9}
              />

              {/* Hex Node */}
              <polygon
                points={hexPoints(sec.x, sec.y, radius)}
                fill={sec.owner ? `${ownerColor}24` : 'rgba(148, 163, 184, 0.14)'}
                stroke={ownerColor}
                strokeWidth={isSelected ? 2.6 : 1.9}
                filter={isSelected || isCore ? 'url(#neon-glow)' : undefined}
              />

              {/* Node Inner Code / Kanji */}
              <text
                x={sec.x}
                y={sec.y - 1}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#f8fafc"
                fontFamily="Orbitron, sans-serif"
                fontWeight="700"
                fontSize={isCore ? '13' : '10.5'}
              >
                {isCore ? '夢-00' : sec.id}
              </text>

              {/* Shield Counter */}
              <text
                x={sec.x}
                y={sec.y + (isCore ? 14 : 11)}
                textAnchor="middle"
                fill={ownerColor}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fontSize="8.5"
              >
                SHD {sec.shield}/{sec.maxShield}
              </text>

              {/* Sector Label below node */}
              <text
                x={sec.x}
                y={sec.y + radius + 19}
                textAnchor="middle"
                fill="#cbd5e1"
                fontFamily="Space Grotesk, sans-serif"
                fontWeight="600"
                fontSize={isCore ? '12' : '10.5'}
                style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
              >
                {sec.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
