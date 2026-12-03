import React from 'react';
import { FACTIONS } from '../data/starMapConfig';
import { Play, Pause, SkipBack, SkipForward, Radio, ExternalLink } from 'lucide-react';

export default function TimelineControls({
  frameIndex,
  maxFrame,
  isPlaying,
  speedMs,
  activeEvent,
  onTogglePlay,
  onChangeFrame,
  onCycleSpeed,
  onJumpLive,
}) {
  const speedLabel = speedMs <= 220 ? '5x' : speedMs <= 450 ? '2x' : '1x';

  const getBadgeStyle = (ev) => {
    if (!ev) {
      return { bg: 'rgba(148,163,184,0.14)', color: '#94a3b8', label: 'INITIAL' };
    }
    if (ev.captured) {
      const c = FACTIONS[ev.attackerFaction]?.color || '#00F0FF';
      return { bg: `${c}25`, color: c, label: 'CAPTURED' };
    }
    if (ev.isCrit) {
      return { bg: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', label: 'CRIT UPSET' };
    }
    if (ev.eventType === 'spar') {
      return { bg: 'rgba(52, 211, 153, 0.18)', color: '#34d399', label: 'SHIELD SPAR' };
    }
    if (ev.eventType === 'draw') {
      return { bg: 'rgba(148, 163, 184, 0.16)', color: '#cbd5e1', label: 'STALEMATE' };
    }
    if (ev.eventType === 'orbital') {
      return { bg: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', label: 'ORBITAL' };
    }
    const c = FACTIONS[ev.attackerFaction]?.color || '#00F0FF';
    return { bg: `${c}20`, color: c, label: 'STRIKE' };
  };

  const badge = getBadgeStyle(activeEvent);

  return (
    <div className="timeline-bar">
      <div className="timeline-controls">
        <button
          className="icon-btn"
          onClick={onTogglePlay}
          title={isPlaying ? 'Pause Replay' : 'Replay War'}
        >
          {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          {isPlaying ? 'PAUSE' : 'REPLAY'}
        </button>

        <button
          className="icon-btn"
          onClick={() => onChangeFrame(Math.max(0, frameIndex - 1))}
          disabled={frameIndex <= 0}
          title="Previous Battle"
        >
          <SkipBack size={14} />
        </button>

        <button
          className="icon-btn"
          onClick={() => onChangeFrame(Math.min(maxFrame, frameIndex + 1))}
          disabled={frameIndex >= maxFrame}
          title="Next Battle"
        >
          <SkipForward size={14} />
        </button>

        <input
          type="range"
          min={0}
          max={maxFrame}
          value={frameIndex}
          onChange={(e) => onChangeFrame(Number(e.target.value))}
          className="timeline-slider"
          aria-label="War Timeline Scrubber"
        />

        <span className="frame-counter">
          BATTLE {frameIndex} / {maxFrame}
        </span>

        <button className="icon-btn" onClick={onCycleSpeed} title="Playback Speed">
          {speedLabel}
        </button>

        <button
          className="icon-btn"
          onClick={onJumpLive}
          disabled={frameIndex === maxFrame}
          style={{
            borderColor: frameIndex === maxFrame ? 'rgba(0,240,255,0.45)' : undefined,
            color: frameIndex === maxFrame ? 'var(--cyan)' : undefined,
          }}
        >
          <Radio size={13} /> LIVE
        </button>
      </div>

      <div className="active-event-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span
            className="event-badge"
            style={{
              background: badge.bg,
              color: badge.color,
              border: `1px solid ${badge.color}55`,
            }}
          >
            {badge.label}
          </span>
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {activeEvent
              ? activeEvent.summary
              : 'Season Launch — All 3 Factions hold symmetrical sectors around neutral Yume Core.'}
          </span>
        </div>

        {activeEvent?.url && (
          <a
            href={activeEvent.url}
            target="_blank"
            rel="noreferrer"
            className="ext-link"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            Chess.com <ExternalLink size={12} />
          </a>
        )}
      </div>
    </div>
  );
}
