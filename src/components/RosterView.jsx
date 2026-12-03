import React, { useMemo, useState } from 'react';
import { FACTIONS, FACTION_ORDER } from '../data/starMapConfig';
import { Copy, RotateCcw, Award, Lock, Unlock, Globe } from 'lucide-react';

export default function RosterView({
  playerStats,
  overrides,
  supabaseConnected,
  isAdminUnlocked,
  onUnlockAdmin,
  onLockAdmin,
  onOverrideFaction,
  onResetOverrides,
  adminError,
}) {
  const [search, setSearch] = useState('');
  const [factionFilter, setFactionFilter] = useState('all');
  const [copiedOverrides, setCopiedOverrides] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPassPrompt, setShowPassPrompt] = useState(false);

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

  const submitPasscode = async (e) => {
    e.preventDefault();
    const ok = await onUnlockAdmin(passcodeInput);
    if (ok) {
      setShowPassPrompt(false);
      setPasscodeInput('');
    }
  };

  return (
    <div className="hud-panel roster-panel">
      {/* Global Sync / Admin Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '10px 14px',
          marginBottom: 14,
          borderRadius: 10,
          background: 'rgba(5, 8, 17, 0.72)',
          border: `1px solid ${
            isAdminUnlocked
              ? 'rgba(52, 211, 153, 0.45)'
              : supabaseConnected
                ? 'rgba(0, 240, 255, 0.3)'
                : 'var(--border-subtle)'
          }`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            className="event-badge"
            style={{
              background: supabaseConnected
                ? 'rgba(0, 240, 255, 0.14)'
                : 'rgba(148, 163, 184, 0.14)',
              color: supabaseConnected ? 'var(--cyan)' : 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Globe size={12} />
            {supabaseConnected ? 'SUPABASE GLOBAL SYNC' : 'LOCAL PREVIEW MODE'}
          </span>

          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            {!supabaseConnected
              ? 'Add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY to .env.local to share team edits with everyone.'
              : isAdminUnlocked
                ? 'Admin Unlocked — team changes save to Supabase for ALL club members!'
                : 'Viewing shared global roster. Swaps right now are local preview only until Admin Unlocked.'}
          </span>
        </div>

        {supabaseConnected && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isAdminUnlocked ? (
              <button className="action-btn" onClick={onLockAdmin}>
                <Lock size={14} /> Lock Admin
              </button>
            ) : showPassPrompt ? (
              <form
                onSubmit={submitPasscode}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <input
                  type="password"
                  className="search-input"
                  style={{ minWidth: 150, padding: '6px 10px' }}
                  placeholder="Admin passcode..."
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="action-btn primary">
                  Unlock
                </button>
                <button
                  type="button"
                  className="action-btn"
                  onClick={() => setShowPassPrompt(false)}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                className="action-btn primary"
                onClick={async () => {
                  // Try empty passcode first in case club has open mode enabled
                  const openMode = await onUnlockAdmin('');
                  if (!openMode) setShowPassPrompt(true);
                }}
              >
                <Unlock size={14} /> Admin Unlock
              </button>
            )}
          </div>
        )}
      </div>

      {adminError && (
        <div
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            borderRadius: 8,
            background: 'rgba(255, 46, 99, 0.14)',
            border: '1px solid rgba(255, 46, 99, 0.4)',
            color: '#fda4af',
            fontSize: '0.82rem',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {adminError}
        </div>
      )}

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
              <th>
                Assigned Faction ({isAdminUnlocked ? 'Global Save' : 'Local Preview'})
              </th>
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
