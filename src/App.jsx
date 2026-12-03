import React, { useEffect, useMemo, useState } from 'react';
import initialSnapshot from './data/clubSnapshot.json';
import initialOverrides from './data/factionOverrides.json';
import {
  simulateWar,
  computeFactionStandings,
  buildClubNewsReport,
} from './engine/warEngine';
import {
  isSupabaseConfigured,
  supabase,
  fetchGlobalOverrides,
  fetchGlobalSnapshot,
  verifyAdminPasscode,
  saveGlobalFactionOverride,
  resetGlobalFactionOverrides,
  saveGlobalSnapshot,
} from './lib/supabase';
import StarMap from './components/StarMap';
import SectorInspector from './components/SectorInspector';
import TimelineControls from './components/TimelineControls';
import RosterView from './components/RosterView';
import {
  Map as MapIcon,
  Users,
  BookOpen,
  RefreshCw,
  FileText,
  ExternalLink,
  Crown,
} from 'lucide-react';

export default function App() {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [overrides, setOverrides] = useState(() => {
    try {
      const saved = localStorage.getItem('yume_faction_overrides');
      return saved ? { ...initialOverrides, ...JSON.parse(saved) } : initialOverrides;
    } catch {
      return initialOverrides;
    }
  });

  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState(() => {
    try {
      return sessionStorage.getItem('yume_admin_passcode') || '';
    } catch {
      return '';
    }
  });
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [adminError, setAdminError] = useState('');

  const [tab, setTab] = useState('map');
  const [selectedSectorId, setSelectedSectorId] = useState('S00');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  // Load shared overrides & snapshot from Supabase + subscribe to realtime updates
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;

    let cancelled = false;
    const clubSlug = initialSnapshot.club.slug;

    async function loadFromSupabase() {
      try {
        const [globalOverrides, globalSnapshot] = await Promise.all([
          fetchGlobalOverrides(),
          fetchGlobalSnapshot(clubSlug),
        ]);
        if (cancelled) return;

        setSupabaseConnected(true);
        if (globalOverrides) {
          setOverrides({ ...initialOverrides, ...globalOverrides });
        }
        if (globalSnapshot && globalSnapshot.syncedAt >= initialSnapshot.syncedAt) {
          setSnapshot(globalSnapshot);
        }

        // Re-verify stored session passcode if present
        if (adminPasscode) {
          const ok = await verifyAdminPasscode(adminPasscode);
          if (!cancelled) setIsAdminUnlocked(ok);
        }
      } catch (err) {
        if (!cancelled) {
          setSupabaseConnected(false);
          console.warn('Supabase sync unavailable:', err.message);
        }
      }
    }

    loadFromSupabase();

    const channel = supabase
      .channel('yume-starfront-global')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'faction_overrides' },
        async () => {
          try {
            const latest = await fetchGlobalOverrides();
            if (!cancelled && latest) {
              setOverrides({ ...initialOverrides, ...latest });
            }
          } catch {
            // ignore transient errors
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'war_snapshots' },
        async () => {
          try {
            const latestSnap = await fetchGlobalSnapshot(clubSlug);
            if (!cancelled && latestSnap) {
              setSnapshot(latestSnap);
            }
          } catch {
            // ignore transient errors
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, []);

  const war = useMemo(() => simulateWar(snapshot, overrides), [snapshot, overrides]);
  const maxFrame = war.frames.length - 1;

  const [frameIndex, setFrameIndex] = useState(maxFrame);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(450);

  useEffect(() => {
    setFrameIndex(maxFrame);
    setIsPlaying(false);
  }, [maxFrame]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    if (frameIndex >= maxFrame) {
      setIsPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setFrameIndex((prev) => Math.min(maxFrame, prev + 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [isPlaying, frameIndex, maxFrame, speedMs]);

  const currentFrame = war.frames[frameIndex] || war.frames[maxFrame];
  const standings = useMemo(
    () => computeFactionStandings(currentFrame.sectors, war.playerStats),
    [currentFrame.sectors, war.playerStats]
  );

  const selectedSector = currentFrame.sectors[selectedSectorId] || currentFrame.sectors.S00;
  const recentFeed = useMemo(
    () => war.events.slice(0, frameIndex).slice(-12).reverse(),
    [war.events, frameIndex]
  );

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (frameIndex >= maxFrame) setFrameIndex(0);
      setIsPlaying(true);
    }
  };

  const handleCycleSpeed = () => {
    setSpeedMs((prev) => (prev === 850 ? 450 : prev === 450 ? 200 : 850));
  };

  const handleUnlockAdmin = async (passcode) => {
    setAdminError('');
    try {
      const ok = await verifyAdminPasscode(passcode);
      if (ok) {
        setIsAdminUnlocked(true);
        setAdminPasscode(passcode);
        try {
          sessionStorage.setItem('yume_admin_passcode', passcode);
        } catch {
          // ignore
        }
        return true;
      }
      if (passcode !== '') {
        setAdminError('Wrong admin passcode.');
      }
      return false;
    } catch (err) {
      setAdminError(`Supabase error: ${err.message}`);
      return false;
    }
  };

  const handleLockAdmin = () => {
    setIsAdminUnlocked(false);
    setAdminPasscode('');
    setAdminError('');
    try {
      sessionStorage.removeItem('yume_admin_passcode');
    } catch {
      // ignore
    }
  };

  const handleSyncLive = async () => {
    setIsSyncing(true);
    setSyncMessage('Syncing Chess.com PubAPI...');
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.ok && data.snapshot) {
        setSnapshot(data.snapshot);
        if (supabaseConnected && isAdminUnlocked) {
          await saveGlobalSnapshot(data.snapshot.club.slug, data.snapshot, adminPasscode);
          setSyncMessage(
            `Synced ${data.snapshot.roster.length} members & ${data.snapshot.intraClubGames.length} games (Saved to Supabase!)`
          );
        } else {
          setSyncMessage(
            `Synced ${data.snapshot.roster.length} members & ${data.snapshot.intraClubGames.length} games`
          );
        }
      } else {
        throw new Error(data.error || 'Sync failed');
      }
    } catch {
      setSyncMessage('Static build detected — run "npm run sync" locally to update snapshot.');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncMessage(''), 4500);
    }
  };

  const handleCopyReport = async () => {
    const report = buildClubNewsReport(snapshot.club.name, standings, war.events);
    await navigator.clipboard.writeText(report);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2200);
  };

  const handleOverrideFaction = async (username, factionId) => {
    const uname = username.toLowerCase();
    const next = { ...overrides, [uname]: factionId };
    setOverrides(next);
    setAdminError('');

    if (supabaseConnected && isAdminUnlocked) {
      try {
        await saveGlobalFactionOverride(uname, factionId, adminPasscode);
      } catch (err) {
        setAdminError(`Failed to save globally: ${err.message}`);
      }
    } else {
      try {
        localStorage.setItem('yume_faction_overrides', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const handleResetOverrides = async () => {
    setOverrides(initialOverrides);
    setAdminError('');

    if (supabaseConnected && isAdminUnlocked) {
      try {
        await resetGlobalFactionOverrides(adminPasscode);
      } catch (err) {
        setAdminError(`Failed to reset globally: ${err.message}`);
      }
    } else {
      try {
        localStorage.removeItem('yume_faction_overrides');
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="app-shell">
      {/* Top Command Header */}
      <header className="hud-panel top-bar">
        <div className="brand-cluster">
          {snapshot.club.icon && (
            <img
              src={snapshot.club.icon}
              alt={snapshot.club.name}
              className="club-avatar"
            />
          )}
          <div>
            <h1 className="brand-title">
              <span>{snapshot.club.name} // STARFRONT</span>
              <span className="pill-live">
                {supabaseConnected ? 'GLOBAL LIVE' : 'SECTOR WAR'}
              </span>
            </h1>
            <div className="brand-sub">
              {snapshot.roster.length} Pilots · {snapshot.intraClubGames.length} Intra-Club Clashes · Synced{' '}
              {new Date(snapshot.syncedAt).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="top-actions">
          <div className="nav-tabs">
            <button
              className={`tab-btn ${tab === 'map' ? 'active' : ''}`}
              onClick={() => setTab('map')}
            >
              <MapIcon size={15} /> Star Map
            </button>
            <button
              className={`tab-btn ${tab === 'roster' ? 'active' : ''}`}
              onClick={() => setTab('roster')}
            >
              <Users size={15} /> Fleet Roster
            </button>
            <button
              className={`tab-btn ${tab === 'rules' ? 'active' : ''}`}
              onClick={() => setTab('rules')}
            >
              <BookOpen size={15} /> War Rules
            </button>
          </div>

          <button className="action-btn" onClick={handleCopyReport}>
            <FileText size={14} />
            {copiedReport ? 'Copied Report!' : 'Copy War Report'}
          </button>

          <button
            className="action-btn primary"
            onClick={handleSyncLive}
            disabled={isSyncing}
          >
            <RefreshCw size={14} className={isSyncing ? 'spin' : ''} />
            {isSyncing ? 'Syncing...' : 'Sync Live'}
          </button>
        </div>
      </header>

      {syncMessage && (
        <div
          className="hud-panel"
          style={{
            padding: '8px 14px',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.78rem',
            color: 'var(--cyan)',
            borderColor: 'rgba(0,240,255,0.4)',
          }}
        >
          {syncMessage}
        </div>
      )}

      {/* 3-Faction Standings Strip */}
      <section className="factions-strip">
        {standings.map((f, idx) => (
          <div
            key={f.id}
            className="hud-panel faction-card"
            style={{
              '--faction-color': f.color,
              '--faction-tint': f.bgTint,
            }}
          >
            <div className="faction-card-top">
              <div className="faction-name">
                <span className="faction-kanji">{f.kanji}</span>
                <span>{f.name}</span>
                {idx === 0 && <Crown size={15} color="#fbbf24" title="Leading Faction" />}
              </div>
              <div className="faction-vp" style={{ color: f.color }}>
                {f.vp} VP
              </div>
            </div>
            <div className="faction-meta">
              <span>
                Sectors: <strong>{f.sectorsCount}</strong>
              </span>
              <span>
                Wins: <strong>{f.totalWins}</strong>
              </span>
              <span>
                Pilots: <strong>{f.memberCount}</strong>
              </span>
              <span>
                Commander:{' '}
                <strong>{f.commander ? f.commander.displayName : 'TBD'}</strong>
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* Main Content Area */}
      {tab === 'map' && (
        <main className="war-grid">
          <div className="hud-panel map-panel">
            <div className="map-header">
              <span>ORBITAL HOLOMAP · CLICK ANY SECTOR TO INSPECT</span>
              <div className="map-legend">
                {standings.map((f) => (
                  <span key={f.id} className="legend-dot">
                    <span className="legend-swatch" style={{ background: f.color }} />
                    {f.shortName}
                  </span>
                ))}
                <span className="legend-dot">
                  <span className="legend-swatch" style={{ background: '#94a3b8' }} />
                  NEUTRAL
                </span>
              </div>
            </div>

            <StarMap
              sectorsMap={currentFrame.sectors}
              selectedSectorId={selectedSectorId}
              onSelectSector={(id) => setSelectedSectorId(id)}
              activeEvent={currentFrame.event}
            />

            <TimelineControls
              frameIndex={frameIndex}
              maxFrame={maxFrame}
              isPlaying={isPlaying}
              speedMs={speedMs}
              activeEvent={currentFrame.event}
              onTogglePlay={handleTogglePlay}
              onChangeFrame={(idx) => {
                setIsPlaying(false);
                setFrameIndex(idx);
              }}
              onCycleSpeed={handleCycleSpeed}
              onJumpLive={() => {
                setIsPlaying(false);
                setFrameIndex(maxFrame);
              }}
            />
          </div>

          <aside className="side-column">
            <SectorInspector
              sector={selectedSector}
              sectorsMap={currentFrame.sectors}
              onSelectSector={(id) => setSelectedSectorId(id)}
            />

            <div className="hud-panel feed-panel">
              <div className="panel-title">
                <span>Live War Feed</span>
                <a
                  href={snapshot.club.url}
                  target="_blank"
                  rel="noreferrer"
                  className="ext-link"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  Open Club <ExternalLink size={11} />
                </a>
              </div>

              <div className="history-list" style={{ maxHeight: 220 }}>
                {recentFeed.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    Move the timeline forward or hit Replay to watch battles unfold.
                  </div>
                ) : (
                  recentFeed.map((ev) => {
                    const color =
                      ev.eventType === 'spar'
                        ? '#34d399'
                        : ev.eventType === 'draw'
                          ? '#94a3b8'
                          : standings.find((s) => s.id === ev.attackerFaction)?.color || '#00F0FF';
                    return (
                      <div
                        key={ev.id}
                        className="history-item"
                        style={{ borderLeftColor: color, cursor: ev.targetSectorId ? 'pointer' : 'default' }}
                        onClick={() => {
                          if (ev.targetSectorId) setSelectedSectorId(ev.targetSectorId);
                        }}
                      >
                        <div>{ev.summary}</div>
                        <div className="history-item-meta">
                          <span>
                            {new Date(ev.endTime * 1000).toLocaleString()} · {ev.timeClass}
                          </span>
                          {ev.url && (
                            <a
                              href={ev.url}
                              target="_blank"
                              rel="noreferrer"
                              className="ext-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Game ↗
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </main>
      )}

      {tab === 'roster' && (
        <RosterView
          playerStats={war.playerStats}
          overrides={overrides}
          supabaseConnected={supabaseConnected}
          isAdminUnlocked={isAdminUnlocked}
          onUnlockAdmin={handleUnlockAdmin}
          onLockAdmin={handleLockAdmin}
          onOverrideFaction={handleOverrideFaction}
          onResetOverrides={handleResetOverrides}
          adminError={adminError}
        />
      )}

      {tab === 'rules' && (
        <div className="hud-panel rules-grid">
          <div className="rule-card">
            <h3>1. Rival Clashes (Internal 1v1s)</h3>
            <p>
              Play any Rapid, Blitz, or Daily game on Chess.com against a clubmate from a rival
              faction. When the game ends, your fleet automatically attacks an adjacent enemy sector:
            </p>
            <ul>
              <li>
                <strong>Blitz / Bullet Win:</strong> 1 Sector Shield Damage
              </li>
              <li>
                <strong>Rapid / Daily Win:</strong> 2 Sector Shield Damage
              </li>
              <li>
                <strong>Upset Critical (+100 Elo underdog):</strong> +1 Bonus Damage
              </li>
              <li>
                <strong>Capture:</strong> Dropping a sector to 0 Shield flips ownership!
              </li>
            </ul>
          </div>

          <div className="rule-card">
            <h3>2. Allied Sparring & Orbital Strikes</h3>
            <p>
              Every game you play still helps your faction—even sparring teammates or representing
              the club externally:
            </p>
            <ul>
              <li>
                <strong>Same-Faction Game:</strong> Repairs +1 Shield on your weakest border node.
              </li>
              <li>
                <strong>Official Club Match Win:</strong> Drops a 2-DMG Orbital Strike anywhere on
                the map.
              </li>
            </ul>
          </div>

          <div className="rule-card">
            <h3>3. Global Teams via Supabase</h3>
            <p>
              All 57 members of <strong>{snapshot.club.name}</strong> start balanced across{' '}
              <strong>Aether Protocol</strong>, <strong>Crimson Eclipse</strong>, and{' '}
              <strong>Obsidian Singularity</strong>.
            </p>
            <p>
              When Supabase is connected, unlock Admin in <strong>Fleet Roster</strong> to save team
              changes globally in real time for every visitor.
            </p>
          </div>

          <div className="rule-card">
            <h3>4. Sharing & Deploying Free</h3>
            <p>
              Click <strong>Copy War Report</strong> anytime to paste an instant standings update into
              your Chess.com club news or Discord.
            </p>
            <p>
              Deploy free on Vercel, Netlify, or GitHub Pages, and add{' '}
              <code>VITE_SUPABASE_URL</code> + <code>VITE_SUPABASE_ANON_KEY</code> as environment
              variables.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
