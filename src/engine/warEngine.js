import {
  FACTIONS,
  FACTION_ORDER,
  SECTORS,
  SECTOR_ADJACENCY,
} from '../data/starMapConfig';

const TIER_PRIORITY = { weekly: 3, monthly: 2, all_time: 1 };

export function assignFactions(roster, overrides = {}) {
  const assignments = {};
  const counts = { aether: 0, crimson: 0, obsidian: 0 };

  // Apply explicit overrides first
  const unassigned = [];
  for (const m of roster) {
    const uname = m.username.toLowerCase();
    const override = overrides[uname];
    if (override && FACTIONS[override]) {
      assignments[uname] = override;
      counts[override] += 1;
    } else {
      unassigned.push(m);
    }
  }

  // Sort remaining by activity tier then rating descending, then snake-draft across factions
  unassigned.sort((a, b) => {
    const tierDiff = (TIER_PRIORITY[b.activityTier] || 0) - (TIER_PRIORITY[a.activityTier] || 0);
    if (tierDiff !== 0) return tierDiff;
    const rDiff = (b.bestRating || 800) - (a.bestRating || 800);
    if (rDiff !== 0) return rDiff;
    return a.username.localeCompare(b.username);
  });

  unassigned.forEach((member, idx) => {
    const cycle = Math.floor(idx / FACTION_ORDER.length);
    const pos = idx % FACTION_ORDER.length;
    const factionIndex = cycle % 2 === 0 ? pos : FACTION_ORDER.length - 1 - pos;
    const factionId = FACTION_ORDER[factionIndex];
    assignments[member.username.toLowerCase()] = factionId;
    counts[factionId] += 1;
  });

  return assignments;
}

function cloneSectors(sectorsMap) {
  const copy = {};
  for (const [id, s] of Object.entries(sectorsMap)) {
    copy[id] = {
      ...s,
      history: [...s.history],
    };
  }
  return copy;
}

function createInitialSectors() {
  const map = {};
  for (const s of SECTORS) {
    map[s.id] = {
      ...s,
      owner: s.initialOwner,
      shield: s.initialShield,
      captures: 0,
      history: [],
    };
  }
  return map;
}

function findBestTargetSector(sectorsMap, attackerFaction, defenderFaction, allowAnywhere = false) {
  const ownedIds = Object.values(sectorsMap)
    .filter((s) => s.owner === attackerFaction)
    .map((s) => s.id);

  let candidates = [];
  if (ownedIds.length === 0 || allowAnywhere) {
    candidates = Object.values(sectorsMap).filter((s) => s.owner !== attackerFaction);
  } else {
    const adjacentSet = new Set();
    for (const id of ownedIds) {
      for (const nId of SECTOR_ADJACENCY[id] || []) {
        if (sectorsMap[nId] && sectorsMap[nId].owner !== attackerFaction) {
          adjacentSet.add(nId);
        }
      }
    }
    candidates = Array.from(adjacentSet).map((id) => sectorsMap[id]);
    if (candidates.length === 0) {
      candidates = Object.values(sectorsMap).filter((s) => s.owner !== attackerFaction);
    }
  }

  if (candidates.length === 0) return { sourceId: null, target: null };

  candidates.sort((a, b) => {
    const score = (sec) => {
      let val = 0;
      if (defenderFaction && sec.owner === defenderFaction) val += 45;
      if (sec.isCore) val += 35;
      else if (sec.ring === 1) val += 18;
      val += (sec.maxShield - sec.shield) * 8;
      if (sec.shield <= 2) val += 15;
      return val;
    };
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const target = candidates[0];
  const sourceId =
    ownedIds.find((id) => (SECTOR_ADJACENCY[id] || []).includes(target.id)) ||
    ownedIds[0] ||
    null;

  return { sourceId, target };
}

function findLowestShieldFriendlySector(sectorsMap, factionId) {
  const friendly = Object.values(sectorsMap).filter(
    (s) => s.owner === factionId && s.shield < s.maxShield
  );
  if (friendly.length === 0) return null;
  friendly.sort((a, b) => a.shield - b.shield || a.ring - b.ring);
  return friendly[0];
}

export function simulateWar(snapshot, overrides = {}) {
  const roster = snapshot?.roster || [];
  const factionOf = assignFactions(roster, overrides);

  const playerStats = {};
  for (const m of roster) {
    const uname = m.username.toLowerCase();
    playerStats[uname] = {
      username: uname,
      displayName: m.displayName || m.username,
      faction: factionOf[uname],
      bestRating: m.bestRating || 800,
      ratings: m.ratings || {},
      activityTier: m.activityTier,
      url: m.url,
      wins: 0,
      losses: 0,
      draws: 0,
      damageDealt: 0,
      captures: 0,
      crits: 0,
      orbitalWins: 0,
      sparBoosts: 0,
      warScore: 0,
    };
  }

  // Merge intra-club games + official club match wins into chronological stream
  const events = [];
  for (const g of snapshot?.intraClubGames || []) {
    events.push({ kind: 'game', endTime: g.endTime, data: g });
  }
  for (const mp of snapshot?.matchPerformances || []) {
    events.push({ kind: 'orbital', endTime: mp.endTime, data: mp });
  }
  events.sort((a, b) => a.endTime - b.endTime);

  let currentSectors = createInitialSectors();
  const frames = [
    {
      index: 0,
      event: null,
      sectors: cloneSectors(currentSectors),
    },
  ];

  const timelineEvents = [];

  for (const item of events) {
    if (item.kind === 'game') {
      const g = item.data;
      const wUser = g.white.username.toLowerCase();
      const bUser = g.black.username.toLowerCase();
      const wFaction = factionOf[wUser];
      const bFaction = factionOf[bUser];
      if (!wFaction || !bFaction) continue;

      if (g.winnerSide === 'draw') {
        if (playerStats[wUser]) {
          playerStats[wUser].draws += 1;
          playerStats[wUser].warScore += 1;
        }
        if (playerStats[bUser]) {
          playerStats[bUser].draws += 1;
          playerStats[bUser].warScore += 1;
        }

        const ev = {
          id: g.id,
          eventType: 'draw',
          endTime: g.endTime,
          timeClass: g.timeClass,
          url: g.url,
          attackerFaction: wFaction,
          defenderFaction: bFaction,
          winnerUsername: wUser,
          loserUsername: bUser,
          winnerRating: g.white.rating,
          loserRating: g.black.rating,
          damage: 0,
          isCrit: false,
          captured: false,
          sourceSectorId: null,
          targetSectorId: null,
          summary: `${wUser} drew ${bUser} (${g.timeClass}) — Stalemate Skirmish`,
        };
        timelineEvents.push(ev);
        frames.push({
          index: frames.length,
          event: ev,
          sectors: cloneSectors(currentSectors),
        });
        continue;
      }

      const winnerIsWhite = g.winnerSide === 'white';
      const winnerUser = winnerIsWhite ? wUser : bUser;
      const loserUser = winnerIsWhite ? bUser : wUser;
      const winnerRating = winnerIsWhite ? g.white.rating : g.black.rating;
      const loserRating = winnerIsWhite ? g.black.rating : g.white.rating;
      const winnerFaction = factionOf[winnerUser];
      const loserFaction = factionOf[loserUser];

      // Allied sparring (same faction)
      if (winnerFaction === loserFaction) {
        const repairTarget = findLowestShieldFriendlySector(currentSectors, winnerFaction);
        let repaired = false;
        if (repairTarget) {
          currentSectors[repairTarget.id].shield = Math.min(
            repairTarget.maxShield,
            currentSectors[repairTarget.id].shield + 1
          );
          repaired = true;
        }
        if (playerStats[winnerUser]) {
          playerStats[winnerUser].sparBoosts += 1;
          playerStats[winnerUser].warScore += 1;
        }

        const ev = {
          id: g.id,
          eventType: 'spar',
          endTime: g.endTime,
          timeClass: g.timeClass,
          url: g.url,
          attackerFaction: winnerFaction,
          defenderFaction: loserFaction,
          winnerUsername: winnerUser,
          loserUsername: loserUser,
          winnerRating,
          loserRating,
          damage: 0,
          repaired,
          isCrit: false,
          captured: false,
          sourceSectorId: null,
          targetSectorId: repairTarget?.id || null,
          summary: repairTarget
            ? `${winnerUser} sparred ${loserUser} — +1 Shield to ${repairTarget.name}`
            : `${winnerUser} sparred ${loserUser} — Fleet Drills Complete`,
        };
        if (repairTarget) {
          currentSectors[repairTarget.id].history.unshift(ev);
        }
        timelineEvents.push(ev);
        frames.push({
          index: frames.length,
          event: ev,
          sectors: cloneSectors(currentSectors),
        });
        continue;
      }

      // Rival Clash!
      const baseDmg = g.timeClass === 'rapid' || g.timeClass === 'daily' ? 2 : 1;
      const isCrit = loserRating - winnerRating >= 100;
      const damage = baseDmg + (isCrit ? 1 : 0);

      const { sourceId, target } = findBestTargetSector(
        currentSectors,
        winnerFaction,
        loserFaction,
        false
      );

      let captured = false;
      const prevOwner = target ? currentSectors[target.id].owner : null;

      if (target) {
        const sec = currentSectors[target.id];
        const nextShield = sec.shield - damage;
        if (nextShield <= 0) {
          sec.owner = winnerFaction;
          sec.shield = Math.min(sec.maxShield, 2);
          sec.captures += 1;
          captured = true;
        } else {
          sec.shield = nextShield;
        }
      }

      if (playerStats[winnerUser]) {
        playerStats[winnerUser].wins += 1;
        playerStats[winnerUser].damageDealt += damage;
        if (isCrit) playerStats[winnerUser].crits += 1;
        if (captured) playerStats[winnerUser].captures += 1;
        playerStats[winnerUser].warScore += damage * 2 + (captured ? 5 : 0) + (isCrit ? 2 : 0);
      }
      if (playerStats[loserUser]) {
        playerStats[loserUser].losses += 1;
      }

      const ev = {
        id: g.id,
        eventType: 'clash',
        endTime: g.endTime,
        timeClass: g.timeClass,
        url: g.url,
        attackerFaction: winnerFaction,
        defenderFaction: prevOwner || loserFaction,
        winnerUsername: winnerUser,
        loserUsername: loserUser,
        winnerRating,
        loserRating,
        damage,
        isCrit,
        captured,
        sourceSectorId: sourceId,
        targetSectorId: target?.id || null,
        summary: target
          ? captured
            ? `${winnerUser} defeated ${loserUser} (${g.timeClass}) — CAPTURED ${target.name}!`
            : `${winnerUser} defeated ${loserUser} (${g.timeClass}) — -${damage} Shield on ${target.name}`
          : `${winnerUser} defeated ${loserUser} (${g.timeClass}) — Sector Supremacy!`,
      };

      if (target) {
        currentSectors[target.id].history.unshift(ev);
      }

      timelineEvents.push(ev);
      frames.push({
        index: frames.length,
        event: ev,
        sectors: cloneSectors(currentSectors),
      });
    } else if (item.kind === 'orbital') {
      const mp = item.data;
      const faction = factionOf[mp.username];
      if (!faction) continue;

      const damage = mp.wins * 2;
      const { sourceId, target } = findBestTargetSector(currentSectors, faction, null, true);
      let captured = false;
      const prevOwner = target ? currentSectors[target.id].owner : null;

      if (target) {
        const sec = currentSectors[target.id];
        if (sec.shield - damage <= 0) {
          sec.owner = faction;
          sec.shield = Math.min(sec.maxShield, 2);
          sec.captures += 1;
          captured = true;
        } else {
          sec.shield -= damage;
        }
      }

      if (playerStats[mp.username]) {
        playerStats[mp.username].orbitalWins += mp.wins;
        playerStats[mp.username].damageDealt += damage;
        if (captured) playerStats[mp.username].captures += 1;
        playerStats[mp.username].warScore += damage * 2 + (captured ? 5 : 0);
      }

      const ev = {
        id: mp.id,
        eventType: 'orbital',
        endTime: mp.endTime,
        timeClass: 'club match',
        url: mp.matchUrl,
        attackerFaction: faction,
        defenderFaction: prevOwner,
        winnerUsername: mp.username,
        loserUsername: mp.matchName,
        winnerRating: playerStats[mp.username]?.bestRating || 800,
        loserRating: null,
        damage,
        isCrit: false,
        captured,
        sourceSectorId: sourceId,
        targetSectorId: target?.id || null,
        summary: target
          ? captured
            ? `ORBITAL STRIKE: ${mp.username} won in "${mp.matchName}" — CAPTURED ${target.name}!`
            : `ORBITAL STRIKE: ${mp.username} won in "${mp.matchName}" — -${damage} Shield on ${target.name}`
          : `ORBITAL STRIKE: ${mp.username} won in "${mp.matchName}"`,
      };

      if (target) {
        currentSectors[target.id].history.unshift(ev);
      }

      timelineEvents.push(ev);
      frames.push({
        index: frames.length,
        event: ev,
        sectors: cloneSectors(currentSectors),
      });
    }
  }

  return {
    frames,
    events: timelineEvents,
    factionOf,
    playerStats: Object.values(playerStats).sort((a, b) => b.warScore - a.warScore || b.bestRating - a.bestRating),
  };
}

export function computeFactionStandings(sectorsMap, playerStats) {
  const standings = {};
  for (const fId of FACTION_ORDER) {
    const members = playerStats.filter((p) => p.faction === fId);
    const ownedSectors = Object.values(sectorsMap).filter((s) => s.owner === fId);
    const vp = ownedSectors.reduce((sum, s) => sum + s.vp, 0);
    const totalWins = members.reduce((sum, m) => sum + m.wins + m.orbitalWins, 0);
    const totalCaptures = members.reduce((sum, m) => sum + m.captures, 0);
    const commander = members[0] || null;

    standings[fId] = {
      ...FACTIONS[fId],
      memberCount: members.length,
      sectorsCount: ownedSectors.length,
      vp,
      totalWins,
      totalCaptures,
      commander,
    };
  }
  return FACTION_ORDER.map((id) => standings[id]).sort(
    (a, b) => b.vp - a.vp || b.sectorsCount - a.sectorsCount || b.totalWins - a.totalWins
  );
}

export function buildClubNewsReport(clubName, standings, events) {
  const leader = standings[0];
  const recentCaptures = events.filter((e) => e.captured).slice(-5).reverse();

  const lines = [
    `=== ${clubName} // STARFRONT WAR REPORT ===`,
    `Leading Faction: ${leader.name} (${leader.vp} VP | ${leader.sectorsCount} Sectors)`,
    '',
    'FACTION STANDINGS:',
    ...standings.map(
      (f, idx) =>
        `${idx + 1}. ${f.name} — ${f.vp} VP | ${f.sectorsCount} Sectors | Commander: ${
          f.commander ? `@${f.commander.displayName}` : 'TBD'
        }`
    ),
    '',
    'RECENT SECTOR CAPTURES:',
    ...(recentCaptures.length > 0
      ? recentCaptures.map((e) => `- ${e.summary} (${e.url})`)
      : ['- No sectors flipped yet — challenge a rival faction member today!']),
    '',
    'Play Rapid, Blitz, or Daily games against rival faction members on Chess.com to capture sectors!',
  ];
  return lines.join('\n');
}
