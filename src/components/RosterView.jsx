import React, { useMemo, useState } from 'react';
import { FACTIONS, FACTION_ORDER } from '../data/starMapConfig';
import { Copy, RotateCcw, Award } from 'lucide-react';

export default function RosterView({
  playerStats,
  overrides,
  onOverrideFaction,
  onResetOverrides,
}) {
  const [search, setSearch] = useState('');
  const [factionFilter, setFactionFilter] = useState('all');
  const [copiedOverrides, setCopiedOverrides] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return playerStats.filter((p) => {
      if (factionFilter !== 'all' && p.faction !== factionFilter) return false;
      if (q && !p.username.includes(q)) return false;
      return true;
    });
  }, [playerStats, search, factionFilter]);

  const overrideCount = Object.keys(overrides).length;

  const copyOverridesJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(overrides, null, 2));
    setCopiedOverrides(true);
    setTimeout(() => setCopiedOverrides(false), 2000);
  };

  return (
    <div className="hud-panel roster-panel">
      <div className="roster-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <input
            type="text"
            className="search-input"
            placeholder="Search club member..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="roster-select"
            value={factionFilter}
            onChange={(e) => setFactionFilter(e.target.value)}
            style={{ padding: '8px 12px', fontSize: '0.8rem' }}
          >
            <option value="all">All Factions ({playerStats.length})</option>
            {FACTION_ORDER.map((fId) => (
              <option key={fId} value={fId}>
                {FACTIONS[fId].name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {overrideCount > 0 && (
            <>
              <button className="action-btn" onClick={copyOverridesJson}>
                <Copy size={14} />
                {copiedOverrides ? 'Copied JSON!' : `Copy ${overrideCount} Override(s)`}
              </button>
              <button className="action-btn" onClick={onResetOverrides}>
                <RotateCcw size={14} /> Reset Auto-Balance
              </button>
            </>
          )}
        </div>
      </div>

      <div className="roster-table-wrap">
        <table className="roster-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Commander / Pilot</th>
              <th>Activity</th>
              <th>Peak Rating</th>
              <th>W - L - D</th>
              <th>Captures</th>
              <th>War Score</th>
              <th>Assigned Faction (Live Swap)</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p, idx) => {
              const f = FACTIONS[p.faction];
              return (
                <tr key={p.username}>
                  <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    #{idx + 1}
                  </td>
                  <td>
                    <a
                      href={p.url || `https://www.chess.com/member/${p.username}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: 'var(--text-primary)',
                        textDecoration: 'none',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      {idx < 3 && p.warScore > 0 && <Award size={14} color="#fbbf24" />}
                      {p.displayName}
                    </a>
                  </td>
                  <td>
                    <span
                      className="event-badge"
                      style={{
                        background:
                          p.activityTier === 'weekly'
                            ? 'rgba(0,240,255,0.14)'
                            : 'rgba(148,163,184,0.12)',
                        color: p.activityTier === 'weekly' ? 'var(--cyan)' : 'var(--text-muted)',
                      }}
                    >
                      {p.activityTier}
                    </span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{p.bestRating}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>
                    <span style={{ color: '#34d399' }}>{p.wins}</span> -{' '}
                    <span style={{ color: '#fb7185' }}>{p.losses}</span> -{' '}
                    <span style={{ color: '#94a3b8' }}>{p.draws}</span>
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>
                    {p.captures}
                    {p.crits > 0 && (
                      <span style={{ color: '#fbbf24', marginLeft: 6, fontSize: '0.72rem' }}>
                        ({p.crits} crit)
                      </span>
                    )}
                  </td>
                  <td style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: f.color }}>
                    {p.warScore}
                  </td>
                  <td>
                    <select
                      className="roster-select"
                      value={p.faction}
                      onChange={(e) => onOverrideFaction(p.username, e.target.value)}
                      style={{ borderColor: `${f.color}66`, color: f.color }}
                    >
                      {FACTION_ORDER.map((fId) => (
                        <option key={fId} value={fId} style={{ color: '#eef4ff' }}>
                          {FACTIONS[fId].name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
