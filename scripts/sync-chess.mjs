import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SNAPSHOT_PATH = path.join(ROOT_DIR, 'src', 'data', 'clubSnapshot.json');

const USER_AGENT = 'YumeStarfront/1.0 (https://www.chess.com/club/club-d823d67a)';
const DEFAULT_CLUB_SLUG = process.env.CLUB_SLUG || 'club-d823d67a';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchChessApi(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'application/json',
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Chess.com API ${res.status} for ${url}`);
  }
  return res.json();
}

function getRecentYearMonths(count = 2) {
  const now = new Date();
  const months = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    months.push({ year: y, month: m, key: `${y}/${m}` });
  }
  return months;
}

function extractBestRating(stats) {
  if (!stats) return 800;
  const candidates = [
    stats.chess_rapid?.last?.rating,
    stats.chess_blitz?.last?.rating,
    stats.chess_daily?.last?.rating,
    stats.chess_bullet?.last?.rating,
  ].filter((n) => typeof n === 'number' && n > 0);
  if (candidates.length === 0) return 800;
  return Math.max(...candidates);
}

function determineWinner(whiteResult, blackResult) {
  if (whiteResult === 'win') return 'white';
  if (blackResult === 'win') return 'black';
  return 'draw';
}

export async function syncClubData(
  clubSlug = DEFAULT_CLUB_SLUG,
  log = console.log,
  { uploadToSupabase = false } = {}
) {
  log(`[Sync] Fetching club profile for "${clubSlug}"...`);
  const clubProfile = await fetchChessApi(`https://api.chess.com/pub/club/${clubSlug}`);
  if (!clubProfile) {
    throw new Error(`Club "${clubSlug}" not found on Chess.com`);
  }

  const membersRaw = await fetchChessApi(`https://api.chess.com/pub/club/${clubSlug}/members`);
  const memberMap = new Map();

  const addBucket = (list, tier) => {
    for (const entry of list || []) {
      const username = entry.username.toLowerCase();
      if (!memberMap.has(username)) {
        memberMap.set(username, {
          username,
          displayName: entry.username,
          url: entry.url,
          joined: entry.joined || null,
          activityTier: tier,
        });
      }
    }
  };

  addBucket(membersRaw?.weekly, 'weekly');
  addBucket(membersRaw?.monthly, 'monthly');
  addBucket(membersRaw?.all_time, 'all_time');

  const roster = Array.from(memberMap.values());
  log(`[Sync] Found ${roster.length} unique members. Fetching stats...`);

  // Fetch ratings politely
  for (const member of roster) {
    try {
      const stats = await fetchChessApi(`https://api.chess.com/pub/player/${member.username}/stats`);
      member.ratings = {
        rapid: stats?.chess_rapid?.last?.rating || null,
        blitz: stats?.chess_blitz?.last?.rating || null,
        bullet: stats?.chess_bullet?.last?.rating || null,
        daily: stats?.chess_daily?.last?.rating || null,
      };
      member.bestRating = extractBestRating(stats);
    } catch {
      member.ratings = { rapid: null, blitz: null, bullet: null, daily: null };
      member.bestRating = 800;
    }
    await sleep(45);
  }

  // Fetch recent games for weekly + monthly active members to discover intra-club clashes
  const activeMembers = roster.filter(
    (m) => m.activityTier === 'weekly' || m.activityTier === 'monthly'
  );
  const recentMonths = getRecentYearMonths(2);
  const gameMap = new Map();

  log(`[Sync] Scanning ${recentMonths.map((m) => m.key).join(', ')} archives for ${activeMembers.length} active members...`);

  for (const member of activeMembers) {
    for (const ym of recentMonths) {
      try {
        const archive = await fetchChessApi(
          `https://api.chess.com/pub/player/${member.username}/games/${ym.key}`
        );
        for (const g of archive?.games || []) {
          const white = g.white?.username?.toLowerCase();
          const black = g.black?.username?.toLowerCase();
          if (!white || !black) continue;
          if (!memberMap.has(white) || !memberMap.has(black)) continue;
          if (white === black) continue;

          if (!gameMap.has(g.url)) {
            gameMap.set(g.url, {
              id: g.url,
              url: g.url,
              endTime: g.end_time,
              timeClass: g.time_class || 'rapid',
              timeControl: g.time_control || '',
              rated: Boolean(g.rated),
              rules: g.rules || 'chess',
              white: {
                username: white,
                rating: g.white.rating || 800,
                result: g.white.result,
              },
              black: {
                username: black,
                rating: g.black.rating || 800,
                result: g.black.result,
              },
              winnerSide: determineWinner(g.white.result, g.black.result),
            });
          }
        }
      } catch {
        // Ignore individual archive failures so sync stays resilient
      }
      await sleep(45);
    }
  }

  // Fetch recent official club matches for Orbital Strike bonuses
  log(`[Sync] Checking official club team matches...`);
  const matchesRaw = await fetchChessApi(`https://api.chess.com/pub/club/${clubSlug}/matches`);
  const recentMatches = [
    ...(matchesRaw?.in_progress || []),
    ...(matchesRaw?.finished || []).slice(-6),
  ];

  const matchPerformances = [];
  for (const mRef of recentMatches) {
    try {
      const matchId = mRef['@id']?.split('/').pop();
      if (!matchId) continue;
      const matchData = await fetchChessApi(`https://api.chess.com/pub/match/${matchId}`);
      if (!matchData?.teams) continue;

      const ourTeam = [matchData.teams.team1, matchData.teams.team2].find((t) =>
        t?.['@id']?.toLowerCase().endsWith(`/${clubSlug.toLowerCase()}`)
      );
      if (!ourTeam?.players) continue;

      for (const p of ourTeam.players) {
        const uname = p.username?.toLowerCase();
        if (!uname || !memberMap.has(uname)) continue;
        let wins = 0;
        if (p.played_as_white === 'win') wins += 1;
        if (p.played_as_black === 'win') wins += 1;
        if (wins > 0) {
          matchPerformances.push({
            id: `match-${matchId}-${uname}`,
            matchId,
            matchName: matchData.name,
            matchUrl: matchData.url,
            endTime: matchData.end_time || matchData.start_time || Math.floor(Date.now() / 1000),
            username: uname,
            wins,
          });
        }
      }
    } catch {
      // Ignore individual match fetch errors
    }
    await sleep(45);
  }

  const intraClubGames = Array.from(gameMap.values()).sort((a, b) => a.endTime - b.endTime);

  const snapshot = {
    syncedAt: new Date().toISOString(),
    club: {
      slug: clubSlug,
      name: clubProfile.name,
      url: clubProfile.url,
      icon: clubProfile.icon,
      membersCount: clubProfile.members_count,
      matchesSummary: {
        finished: matchesRaw?.finished?.length || 0,
        inProgress: matchesRaw?.in_progress?.length || 0,
        registered: matchesRaw?.registered?.length || 0,
      },
    },
    roster,
    intraClubGames,
    matchPerformances: matchPerformances.sort((a, b) => a.endTime - b.endTime),
  };

  await fs.mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
  await fs.writeFile(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2), 'utf8');
  log(
    `[Sync] Done! ${roster.length} members, ${intraClubGames.length} intra-club games, ${matchPerformances.length} match board wins saved.`
  );

  if (uploadToSupabase) {
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const supabaseKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();
    const passcode = process.env.YUME_ADMIN_PASSCODE || '';

    if (supabaseUrl && supabaseKey) {
      log('[Sync] Uploading snapshot to Supabase...');
      const sb = createClient(supabaseUrl, supabaseKey);
      const { error } = await sb.rpc('save_war_snapshot', {
        p_club_slug: clubSlug.toLowerCase(),
        p_payload: snapshot,
        p_passcode: passcode,
      });
      if (error) {
        throw new Error(`Supabase upload failed: ${error.message}`);
      }
      log('[Sync] Supabase war_snapshots updated!');
    } else {
      log('[Sync] SUPABASE_URL / SUPABASE_ANON_KEY not set — skipped remote upload.');
    }
  }

  return snapshot;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncClubData(DEFAULT_CLUB_SLUG, console.log, { uploadToSupabase: true }).catch((err) => {
    console.error('[Sync Error]', err);
    process.exit(1);
  });
}
