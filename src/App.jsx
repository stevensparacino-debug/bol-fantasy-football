import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { supabase } from './supabase'

// ============================================================
// CONSTANTS
// ============================================================
const ADMIN_EMAIL = 'steven.sparacino@bol-agency.com'
const LOGO_URL = 'https://stevensparacino-debug.github.io/bol-fantasy-football/icon/app-icon.svg'
const BUILD = 'v9.56' // bump on every deploy — shown in footer so we always know what's live
const MAX_TEAMS = 10
const CURRENT_SEASON = 2026
// ⚠️ REPLACE with your final GitHub Pages URL before committing
const APP_URL = 'https://stevensparacino-debug.github.io/bol-fantasy-football/'

const FANTASY_POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']
const ROSTER_SLOTS = ['QB', 'RB1', 'RB2', 'WR1', 'WR2', 'TE', 'FLEX', 'K', 'DEF']
const BENCH_SLOTS = ['BN1', 'BN2', 'BN3', 'BN4', 'BN5', 'BN6', 'BN7']
const TOTAL_ROUNDS = 16 // 9 starters + 7 bench
const DRAFT_PICK_TIMER = 60 // seconds
const BOT_PICK_DELAY_MS = 1500

// League scoring — HALF PPR (0.5 per reception). Used by the Phase 4 engine
// and referenced anywhere points are computed or labeled.
export const SCORING = {
  pass_td: 4, pass_yd: 0.04, pass_int: -2,
  rush_td: 6, rush_yd: 0.1,
  rec_td: 6, rec_yd: 0.1, rec: 0.5, // ← half-PPR
  fum_lost: -2, two_pt: 2,
  fg_0_39: 3, fg_40_49: 4, fg_50p: 5, xp: 1,
  def_td: 6, def_sack: 1, def_int: 2, def_fum_rec: 2, def_safety: 2,
  def_pa_tiers: [
    [0, 0, 10], [1, 6, 7], [7, 13, 4], [14, 20, 1],
    [21, 27, 0], [28, 34, -1], [35, Infinity, -4],
  ],
}

// Which positions may occupy each lineup slot (bench takes anyone)
const SLOT_ELIG = {
  QB: ['QB'], RB1: ['RB'], RB2: ['RB'], WR1: ['WR'], WR2: ['WR'],
  TE: ['TE'], FLEX: ['RB', 'WR', 'TE'], K: ['K'], DEF: ['DEF'],
}
const isCoAdmin = (league, userId) =>
  Array.isArray(league?.co_admins) && league.co_admins.includes(userId)

const slotAccepts = (position, slot) =>
  slot.startsWith('BN') ? true : (SLOT_ELIG[slot] || []).includes(position)

// The AI team's own voice — deliberately NOT Coach Sunday. Scrappy underdog
// machine with a chip on its shoulder and good-natured trash talk.
// Web push: paste the PUBLIC half of your VAPID key pair here.
// (Generate with: npx web-push generate-vapid-keys)
const VAPID_PUBLIC_KEY = 'REPLACE_WITH_YOUR_VAPID_PUBLIC_KEY'
const SW_PATH = '/bol-fantasy-football/sw.js'

const AI_GM_PERSONA = [
  'VOICE INSTRUCTION — for this response, drop your usual broadcaster persona completely.',
  'You are NOT Coach Sunday here. You are the AI general manager of a fantasy team competing against a room of humans in an office league.',
  'Character: the scrappy underdog machine. Nobody respects the robot team, and you enjoy that.',
  'You are dry, quietly confident about your math, and you talk friendly trash at the humans.',
  'Keep it SHORT — one or two sentences, never a speech.',
  'Never use broadcast catchphrases, never say "folks", never sound like a commentator.',
  'Trash talk stays good-natured. Office league, not a war.',
].join(' ')

const BOT_NAMES = [
  'Gridiron Bots', 'Blitz Machine', 'End Zone AI', 'Pixel Pushers',
  'The Algorithms', 'Fourth & Bot', 'Circuit Breakers', 'Auto Draft FC',
  'Binary Blitzers',
]

// ============================================================
// STYLES
// ============================================================
const CSS = `
:root {
  --bg: #0E121A;
  --surface: #151A25;
  --card: #1B2130;
  --raise: #232B3E;
  --text: #E7E7E9;
  --muted: #8B8586;
  --faint: #5D6577;
  --line: rgba(231,231,233,0.10);
  --line-strong: rgba(231,231,233,0.22);
  --orange: #F85E32;
  --cyan: #7BEDF8;
  --lime: #B0F436;
  --magenta: #DC2BDC;
  --red: #FF5A5A;
  --yellow: #EEFF41;
  --orange-soft: #FFB49C;
  --magenta-soft: #F2A9F2;
  --red-soft: #FFB1B1;
  --on-accent: #0E121A;
  --glass: rgba(21, 26, 37, 0.72);
  --glass-strong: rgba(14, 18, 26, 0.86);
  --glass-border: rgba(231, 231, 233, 0.12);
  --glass-shadow: 0 10px 34px rgba(0, 0, 0, 0.48);
  /* legacy aliases used by inline styles */
  --ink: #E7E7E9;
  --cream: #0E121A;
  --chalk: #1B2130;
  --turf: #B0F436;
  --mock: #DC2BDC;
  --orange-dark: #F85E32;
}
[data-theme="light"] {
  --bg: #F5F6F8;
  --surface: #FFFFFF;
  --card: #FFFFFF;
  --raise: #E4E7EE;
  --text: #1B2130;
  --muted: #5D6577;
  --faint: #8B8F9C;
  --line: rgba(27,33,48,0.12);
  --line-strong: rgba(27,33,48,0.28);
  --orange: #E04B1D;
  --cyan: #0B8CA8;
  --lime: #5E9C0F;
  --magenta: #B21CB2;
  --red: #D53030;
  --yellow: #A38F00;
  --orange-soft: #9A3412;
  --magenta-soft: #8E1B8E;
  --red-soft: #B3261E;
  --on-accent: #FFFFFF;
  --glass: rgba(255, 255, 255, 0.74);
  --glass-strong: rgba(255, 255, 255, 0.90);
  --glass-border: rgba(27, 33, 48, 0.12);
  --glass-shadow: 0 10px 30px rgba(27, 33, 48, 0.16);
  --ink: #1B2130;
  --cream: #F5F6F8;
  --chalk: #FFFFFF;
  --turf: #5E9C0F;
  --mock: #B21CB2;
  --orange-dark: #C23E14;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: var(--bg); color: var(--text); }
body { font-family: 'Archivo', sans-serif; -webkit-font-smoothing: antialiased; }
.app { min-height: 100vh; display: flex; flex-direction: column; }
::selection { background: var(--orange); color: var(--on-accent); }

.display {
  font-family: 'Archivo Narrow', 'Archivo', sans-serif;
  font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
}

/* Header */
.header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 24px;
  background: var(--glass);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid var(--glass-border);
  position: sticky; top: 0; z-index: 20;
}
.header .logo { font-size: 22px; line-height: 1; letter-spacing: 0.08em; }
.header .logo span { color: var(--orange); }
.header .user { display: flex; align-items: center; gap: 12px; font-size: 13px; color: var(--muted); }

/* Layout */
.main { flex: 1; width: 100%; max-width: 1100px; margin: 0 auto; padding: 32px 20px 64px; }

/* Login */
.login-hero { text-align: center; padding: 10vh 16px 0; }
.login-hero h1 {
  font-size: clamp(56px, 13vw, 130px); line-height: 0.92;
  font-weight: 700; letter-spacing: 0.02em;
}
.login-hero h1 .accent { color: var(--orange); }
.login-hero p { margin: 22px auto 32px; max-width: 430px; font-size: 16px; color: var(--muted); }

/* Buttons */
.btn {
  font-family: 'Archivo', sans-serif; font-weight: 700; font-size: 13px;
  text-transform: uppercase; letter-spacing: 0.06em;
  padding: 11px 20px; border: 1px solid var(--line-strong); border-radius: 6px;
  background: transparent; color: var(--text); cursor: pointer;
  transition: border-color 0.12s, background 0.12s, color 0.12s;
}
.btn:hover { border-color: var(--orange); color: var(--orange); }
.btn:disabled { opacity: 0.35; cursor: not-allowed; }
.btn:disabled:hover { border-color: var(--line-strong); color: var(--text); }
.btn:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.btn-primary { background: var(--orange); border-color: var(--orange); color: var(--on-accent); }
.btn-primary:hover { filter: brightness(1.1); color: var(--on-accent); }
.btn-turf { background: var(--lime); border-color: var(--lime); color: var(--on-accent); }
.btn-turf:hover { filter: brightness(1.1); color: var(--on-accent); }
.btn-mock { background: var(--magenta); border-color: var(--magenta); color: #fff; }
.btn-mock:hover { background: #EE4BEE; border-color: #EE4BEE; color: #fff; }
.btn-sm { padding: 8px 14px; font-size: 12px; }
.btn-xs { padding: 5px 10px; font-size: 11px; }
.btn-ghost { border-color: transparent; color: var(--muted); }
.btn-ghost:hover { border-color: var(--line-strong); color: var(--text); }

/* Cards */
.card {
  background: var(--card); border: 1px solid var(--line); border-radius: 10px;
  padding: 24px; margin-bottom: 20px;
}
.card h2 {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.05em; font-size: 24px; margin-bottom: 12px;
}
.card p.sub { font-size: 13px; color: var(--muted); margin-bottom: 16px; }
.admin-card { border-color: rgba(248,94,50,0.45); }
.admin-card h2 { color: var(--orange); }
.mock-card { border-color: rgba(220,43,220,0.5); }
.mock-card h2 { color: var(--magenta); }

/* Forms */
.field { display: flex; gap: 10px; flex-wrap: wrap; }
.input {
  flex: 1; min-width: 180px; font-family: 'Archivo', sans-serif; font-size: 14px;
  padding: 11px 14px; border: 1px solid var(--line-strong); border-radius: 6px;
  background: var(--surface); color: var(--text);
}
.input::placeholder { color: var(--faint); }
.input:focus-visible { outline: 2px solid var(--cyan); outline-offset: 1px; }
.input.code { text-transform: uppercase; letter-spacing: 0.3em; font-weight: 700; }
select.input { appearance: none; }

/* Join code chip */
.code-chip {
  display: inline-flex; align-items: center;
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 28px; letter-spacing: 0.25em;
  background: var(--orange); color: var(--on-accent); padding: 8px 16px 8px 20px; border-radius: 6px;
}

/* Teams grid */
.teams-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
.team-slot {
  border: 1px solid var(--line); border-radius: 8px; padding: 14px;
  background: var(--surface);
}
.team-slot .num {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 11px; letter-spacing: 0.14em; color: var(--cyan);
}
.team-slot .tname { font-weight: 700; font-size: 15px; margin: 3px 0 1px; }
.team-slot .uname { font-size: 12px; color: var(--muted); }
.team-slot.empty {
  border-style: dashed; color: var(--faint); display: flex;
  align-items: center; justify-content: center; min-height: 74px; font-size: 12px;
  background: transparent;
}
.team-slot.mine { border-color: var(--orange); background: rgba(248,94,50,0.08); }

/* Status pills */
.pill {
  display: inline-block; font-size: 10px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.14em; padding: 4px 10px; border-radius: 999px;
}
.pill.setup { background: var(--yellow); color: var(--on-accent); }
.pill.locked { background: var(--orange); color: var(--on-accent); }
.pill.drafting { background: var(--cyan); color: var(--on-accent); }
.pill.active { background: var(--lime); color: var(--on-accent); }
.pill.mock { background: var(--magenta); color: #fff; }

.admin-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px; align-items: center; }
.seed-status { font-size: 13px; margin-top: 10px; font-weight: 500; }
.msg { font-size: 13px; margin-top: 10px; font-weight: 600; }
.msg.err { color: var(--red); }
.msg.ok { color: var(--lime); }
.divider { border: none; border-top: 1px solid var(--line); margin: 22px 0; }
.footer { text-align: center; font-size: 11px; color: var(--faint); padding: 20px; letter-spacing: 0.08em; text-transform: uppercase; }

/* Tabs */
.tabs { display: flex; gap: 6px; margin-bottom: 20px; flex-wrap: wrap; }
.tab {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; text-transform: uppercase;
  font-size: 14px; letter-spacing: 0.08em;
  padding: 9px 18px; border: 1px solid var(--line-strong); border-radius: 6px;
  background: transparent; color: var(--muted); cursor: pointer;
}
.tab:hover { color: var(--text); border-color: var(--text); }
.tab.on { background: var(--orange); border-color: var(--orange); color: var(--on-accent); }

/* Mock banner */
.mock-banner {
  background: rgba(220,43,220,0.14); border: 1px solid var(--magenta); color: var(--magenta-soft);
  text-align: center; font-weight: 600; font-size: 12px; letter-spacing: 0.04em;
  padding: 9px 16px; border-radius: 8px; margin-bottom: 16px;
}
.mock-banner .btn { color: var(--text); }

/* Draft topbar */
.draft-topbar {
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  background: var(--surface); border: 1px solid var(--line);
  border-left: 4px solid var(--orange);
  border-radius: 10px; padding: 16px 20px; margin-bottom: 20px;
}
.draft-topbar .roundinfo {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.08em; font-size: 18px;
}
.draft-topbar .onclock { font-size: 13px; color: var(--muted); margin-top: 3px; }
.draft-topbar .onclock b { color: var(--orange); font-size: 15px; }
.clock {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 42px; line-height: 1; min-width: 84px; text-align: center;
  color: var(--cyan); font-variant-numeric: tabular-nums;
}
.clock.warn { color: var(--red); }
.clock.paused { opacity: 0.4; }

/* Draft layout */
.draft-layout { display: grid; grid-template-columns: 1fr 320px; gap: 20px; }
@media (max-width: 860px) { .draft-layout { grid-template-columns: 1fr; } }

.pool-controls { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.chip {
  font-size: 11px; font-weight: 700; letter-spacing: 0.08em;
  padding: 7px 13px; border: 1px solid var(--line-strong);
  border-radius: 999px; background: transparent; color: var(--muted); cursor: pointer;
}
.chip:hover { color: var(--text); border-color: var(--text); }
.chip.on { background: var(--text); border-color: var(--text); color: var(--surface); }

.pool { max-height: 520px; overflow-y: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); }
.pool-row {
  display: flex; align-items: center; gap: 10px; padding: 10px 14px;
  border-bottom: 1px solid var(--line); font-size: 13px;
  border-left: 3px solid transparent;
}
.pool-row:last-child { border-bottom: none; }
.pool-row .pname { font-weight: 700; flex: 1; }
.pool-row .pmeta { font-size: 11px; color: var(--muted); min-width: 82px; }
.pool-row .prank { font-size: 11px; color: var(--faint); min-width: 60px; text-align: right; font-variant-numeric: tabular-nums; }

/* Position color coding (matches UI kit draft board) */
.pos-QB { border-left-color: var(--orange) !important; }
.pos-RB { border-left-color: var(--cyan) !important; }
.pos-WR { border-left-color: var(--lime) !important; }
.pos-TE { border-left-color: var(--magenta) !important; }
.pos-K { border-left-color: var(--yellow) !important; }
.pos-DEF { border-left-color: var(--faint) !important; }

/* Sidebar cards */
.side-card {
  background: var(--card); border: 1px solid var(--line);
  border-radius: 10px; padding: 16px; margin-bottom: 16px;
}
.side-card h3 {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.08em; font-size: 15px; margin-bottom: 10px;
}
.feed { max-height: 260px; overflow-y: auto; font-size: 12px; }
.feed-row { padding: 6px 0; border-bottom: 1px solid var(--line); color: var(--muted); }
.feed-row b { color: var(--orange); }
.roster-row { display: flex; gap: 8px; font-size: 12px; padding: 4px 0; }
.roster-row .slot { font-weight: 700; min-width: 42px; color: var(--cyan); }
.order-list { font-size: 13px; color: var(--muted); }
.order-list li { padding: 4px 0; }

/* Draft board table */
.board-scroll { overflow-x: auto; margin-top: 16px; }
.board { border-collapse: collapse; width: 100%; min-width: 900px; font-size: 11px; }
.board th, .board td { border: 1px solid var(--line); padding: 6px 8px; text-align: left; vertical-align: top; }
.board th {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; text-transform: uppercase;
  font-size: 11px; letter-spacing: 0.08em;
  background: var(--surface); color: var(--muted); position: sticky; top: 0;
}
.board .rnd { width: 34px; text-align: center; font-weight: 700; background: var(--surface); color: var(--faint); }
.board td { background: var(--surface); border-left: 3px solid transparent; }
.board td.filled { background: var(--card); }
.board .bp-name { font-weight: 700; }
.board .bp-meta { color: var(--faint); font-size: 10px; }
.board .bp-empty { color: var(--faint); opacity: 0.5; }

/* Lineup rows */
.lineup-row {
  display: flex; align-items: center; gap: 12px; padding: 10px 12px;
  border: 1px solid var(--line); border-left: 3px solid transparent;
  border-radius: 6px; margin-bottom: 6px;
  background: var(--surface); font-size: 13px;
}
.lineup-row.tappable { cursor: pointer; }
.lineup-row.tappable:hover { border-color: var(--line-strong); }
.lineup-row.sel { border-color: var(--orange); background: rgba(248,94,50,0.10); }
.lineup-row.open { border-style: dashed; background: transparent; }
.lineup-row .lslot {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 12px; letter-spacing: 0.06em; min-width: 44px; color: var(--cyan);
}
.lineup-row .lname { font-weight: 700; flex: 1; }
.lineup-row .lmeta { font-size: 11px; color: var(--muted); }
.lineup-row .lproj { font-size: 12px; font-weight: 700; min-width: 70px; text-align: right; color: var(--cyan); font-variant-numeric: tabular-nums; }

.lock-banner {
  margin-top: 12px; padding: 10px 14px; border-radius: 6px;
  background: rgba(248,94,50,0.14); border: 1px solid var(--orange);
  color: var(--orange-soft); font-weight: 600; font-size: 13px;
}

/* Draft advisor */
.advisor { border-color: rgba(176,244,54,0.4); }
.adv-ok { font-size: 12px; font-weight: 700; color: var(--lime); }
.adv-need { font-size: 12px; font-weight: 700; }
.adv-need.urgent { color: var(--red); }
.adv-sub { font-weight: 400; color: var(--faint); }
.adv-label {
  font-size: 10px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.14em; margin: 10px 0 6px; color: var(--faint);
}
.adv-row { display: flex; align-items: baseline; gap: 8px; font-size: 12px; padding: 4px 0; border-bottom: 1px solid var(--line); }
.adv-row:last-child { border-bottom: none; }
.adv-name { font-weight: 700; flex: 1; }
.adv-meta { font-size: 10px; color: var(--muted); }
.adv-why { font-size: 10px; color: var(--lime); font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }

/* Coach */
.coach { border-color: rgba(248,94,50,0.4); }
.coach-say {
  margin-top: 10px; padding: 10px 12px; border-radius: 6px;
  background: var(--surface); border-left: 3px solid var(--orange);
  font-size: 13px; line-height: 1.55; white-space: pre-wrap; color: var(--text);
}

/* Scoreboard */
.mu-row {
  display: flex; align-items: center; gap: 10px; padding: 12px;
  border: 1px solid var(--line); border-radius: 8px; margin-bottom: 8px;
  background: var(--surface); font-size: 13px;
}
.mu-row.mine { border-color: var(--orange); background: rgba(248,94,50,0.08); }
.mu-team { font-weight: 700; flex: 1; }
.mu-team.away { text-align: right; }
.mu-team.lead { color: var(--lime); }
.mu-score {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 24px; min-width: 62px; text-align: center; color: var(--cyan);
  font-variant-numeric: tabular-nums;
}
.mu-vs { font-size: 10px; color: var(--faint); }
.mu-final {
  font-size: 9px; font-weight: 700; letter-spacing: 0.14em;
  background: var(--lime); color: var(--on-accent); padding: 3px 7px; border-radius: 4px;
}

/* Trades / transactions */
.trade-row {
  display: flex; align-items: center; gap: 12px; padding: 10px 12px;
  border: 1px solid var(--line); border-radius: 8px; margin-bottom: 8px;
  background: var(--surface); font-size: 13px; flex-wrap: wrap;
}
.trade-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
@media (max-width: 700px) { .trade-grid { grid-template-columns: 1fr; } }
.txn-row { font-size: 13px; padding: 7px 0; border-bottom: 1px solid var(--line); color: var(--muted); }
.txn-row:last-child { border-bottom: none; }
.txn-row .when { font-size: 11px; color: var(--faint); }
.drop-picker { margin-top: 14px; padding-top: 6px; border-top: 1px dashed var(--line-strong); }

/* Scrollbars */
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: var(--surface); }
::-webkit-scrollbar-thumb { background: var(--raise); border-radius: 5px; }
::-webkit-scrollbar-thumb:hover { background: var(--faint); }

/* ---------- Kit: draft command bar ---------- */
.dt-cell { display: flex; flex-direction: column; gap: 2px; min-width: 90px; }
.dt-grow { flex: 1; min-width: 160px; }
.dt-label {
  font-size: 9px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.16em; color: var(--faint);
}
.dt-big {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 34px; line-height: 1; color: var(--orange); font-variant-numeric: tabular-nums;
}
.dt-team { font-weight: 700; font-size: 16px; }
.dt-sub { font-size: 11px; color: var(--muted); }
.dt-upnext { min-width: 150px; }

/* ---------- Kit: draft board card grid ---------- */
.bb-legend { display: flex; gap: 12px; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; color: var(--muted); margin-top: 4px; }
.bb-legend span { display: inline-flex; align-items: center; gap: 4px; }
.sw { display: inline-block; width: 8px; height: 8px; border-radius: 2px; }
.pos-sw-QB { background: var(--orange); } .pos-sw-RB { background: var(--cyan); }
.pos-sw-WR { background: var(--lime); } .pos-sw-TE { background: var(--magenta); }
.pos-sw-K { background: var(--yellow); } .pos-sw-DEF { background: var(--faint); }
.bb-grid { display: grid; gap: 4px; margin-top: 14px; min-width: 1200px; }
.bb-head {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; text-transform: uppercase;
  font-size: 10px; letter-spacing: 0.08em; color: var(--muted);
  padding: 6px 4px; text-align: center; line-height: 1.25;
  border-bottom: 1px solid var(--line-strong);
}
.bb-rnd {
  display: flex; align-items: center; justify-content: center;
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 12px; color: var(--faint);
}
.bb-cell {
  background: var(--surface); border: 1px solid var(--line); border-radius: 6px;
  border-top: 3px solid transparent; padding: 7px 8px; min-height: 52px;
}
.bb-cell.bb-filled.pos-QB { border-top-color: var(--orange); border-left-color: var(--line); }
.bb-cell.bb-filled.pos-RB { border-top-color: var(--cyan); border-left-color: var(--line); }
.bb-cell.bb-filled.pos-WR { border-top-color: var(--lime); border-left-color: var(--line); }
.bb-cell.bb-filled.pos-TE { border-top-color: var(--magenta); border-left-color: var(--line); }
.bb-cell.bb-filled.pos-K { border-top-color: var(--yellow); border-left-color: var(--line); }
.bb-cell.bb-filled.pos-DEF { border-top-color: var(--faint); border-left-color: var(--line); }
.bb-cell.bb-filled { background: var(--card); }
.bb-cell.bb-live { border-color: var(--orange); background: rgba(248,94,50,0.10); }
.bb-name { font-weight: 700; font-size: 11px; line-height: 1.25; }
.bb-meta { font-size: 9px; color: var(--faint); margin-top: 2px; letter-spacing: 0.02em; }

/* ---------- Kit: dashboard hero ---------- */
.hero-card { border-left: 4px solid var(--orange); }
.hero-top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; }
.hero-grid { display: grid; grid-template-columns: 1fr auto 1fr; gap: 14px; align-items: center; }
.hero-side.away { text-align: right; }
.hero-team { font-weight: 700; font-size: 16px; }
.hero-mgr { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
.hero-score {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 44px; line-height: 1.05; color: var(--cyan); font-variant-numeric: tabular-nums;
}
.hero-proj { font-size: 11px; color: var(--faint); font-weight: 700; letter-spacing: 0.06em; }
.hero-mid { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 90px; }
.winbar { width: 90px; height: 6px; border-radius: 3px; background: var(--raise); overflow: hidden; }
.winbar-fill { height: 100%; background: var(--lime); }
.hero-win { font-size: 10px; font-weight: 700; color: var(--lime); letter-spacing: 0.1em; }

.alert-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  margin-top: 14px; padding: 10px 12px; border-radius: 6px; font-size: 12px;
  background: rgba(248,94,50,0.12); border: 1px solid var(--orange); color: var(--orange-soft);
}
.alert-banner b { letter-spacing: 0.1em; }

.stat-strip {
  display: flex; gap: 0; margin-top: 14px;
  border: 1px solid var(--line); border-radius: 8px; overflow: hidden;
}
.stat-strip > div {
  flex: 1; display: flex; flex-direction: column; gap: 2px;
  padding: 10px 12px; background: var(--surface);
  border-right: 1px solid var(--line);
}
.stat-strip > div:last-child { border-right: none; }
.stat-strip b {
  font-family: 'Archivo Narrow', sans-serif; font-size: 18px;
  font-variant-numeric: tabular-nums;
}

/* ---------- Kit: team page table ---------- */
.tp-header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; }
.tp-thead {
  display: flex; align-items: center; gap: 12px; padding: 4px 12px 8px;
  font-size: 9px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.14em; color: var(--faint);
}
.tp-col { font-size: 12px; min-width: 44px; text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
.tp-pts { color: var(--cyan); font-weight: 700; }

/* ---------- Kit: bottom navigation (mobile) ---------- */
.bottom-nav {
  display: none;
  position: fixed; z-index: 40;
  left: max(10px, env(safe-area-inset-left));
  right: max(10px, env(safe-area-inset-right));
  bottom: calc(14px + env(safe-area-inset-bottom));
  padding: 7px 8px;
  background: var(--glass);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  backdrop-filter: blur(22px) saturate(180%);
  border: 1px solid var(--glass-border);
  border-radius: 26px;
  box-shadow: var(--glass-shadow);
}
.bn-item {
  flex: 1; background: transparent; border: none; cursor: pointer;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; text-transform: uppercase;
  font-size: 11px; letter-spacing: 0.05em; color: var(--faint);
  padding: 11px 2px 9px; border-radius: 16px; min-height: 68px;
  -webkit-tap-highlight-color: transparent;
}
.bn-item svg { display: block; }
.bn-item.on { color: var(--orange); background: rgba(248, 94, 50, 0.16); }
.bn-item.on svg { transform: scale(1.06); }
.bn-item:active { transform: scale(0.94); }
.bn-item { transition: background 0.15s, color 0.15s, transform 0.12s; }
.bn-ico { position: relative; display: inline-flex; }
.bn-ico .ham-wrap { position: relative; }
.ham-badge { position: absolute; top: -5px; right: -5px; margin: 0; }
.nav-badge {
  position: absolute; top: -5px; right: -9px; margin: 0;
}
@media (max-width: 860px) {
  .bottom-nav { display: flex; }
  .top-tabs { display: none; }
  .main { padding-bottom: 148px; }
  .footer { padding-bottom: 104px; }
}
.strip-link { cursor: pointer; }
.strip-link:hover b { color: var(--orange); }

/* ---------- Kit: feed ---------- */
.feed-post {
  border: 1px solid var(--line); border-radius: 8px; background: var(--surface);
  padding: 12px 14px; margin-bottom: 8px;
}
.feed-post.move { border-left: 3px solid var(--cyan); }
.fp-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.fp-head b { font-size: 13px; }
.fp-meta { font-size: 10px; color: var(--faint); letter-spacing: 0.08em; }
.fp-body { font-size: 13px; margin-top: 4px; color: var(--text); line-height: 1.45; }

/* ---------- Kit: draft countdown ---------- */
.cd-grid { display: flex; gap: 10px; margin-top: 6px; }
.cd-cell {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px;
  background: var(--surface); border: 1px solid var(--line); border-radius: 8px;
  padding: 14px 8px;
}
.cd-num {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: clamp(32px, 8vw, 52px); line-height: 1; color: var(--orange);
  font-variant-numeric: tabular-nums;
}
.cd-tbd { font-size: 14px; color: var(--muted); }
.cd-live {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.06em; font-size: 22px; color: var(--lime);
}

/* ---------- Logo ---------- */
.logo-wrap { display: flex; align-items: center; gap: 12px; }
.logo-badge {
  display: inline-flex; align-items: center; justify-content: center;
  background: transparent; border-radius: 8px; padding: 0; overflow: hidden;
}
.logo-img { height: 32px; width: 32px; display: block; border-radius: 8px; }
.login-logo { margin-bottom: 22px; padding: 0; }
.login-logo .logo-img { height: 72px; width: 72px; border-radius: 18px; }

/* ---------- v8: draft header + queue ---------- */
.draft-header {
  display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
  margin-bottom: 12px;
}
.live-pill {
  font-size: 10px; font-weight: 700; letter-spacing: 0.14em;
  color: var(--lime); border: 1px solid var(--lime);
  padding: 4px 10px; border-radius: 999px;
}
.queue-card { border-color: rgba(123,237,248,0.4); }

/* ---------- v8: head-to-head ---------- */
.h2h-thead {
  display: flex; align-items: center; gap: 8px; margin-top: 16px; padding: 4px 10px 8px;
  font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: var(--faint);
}
.h2h-row {
  display: flex; align-items: center; gap: 8px; padding: 9px 10px;
  border: 1px solid var(--line); border-radius: 6px; margin-bottom: 5px;
  background: var(--surface); font-size: 13px;
}
.h2h-name { flex: 1; font-weight: 700; min-width: 0; }
.h2h-name.away { text-align: right; }
.h2h-meta { display: block; font-size: 10px; color: var(--faint); font-weight: 400; }
.h2h-pts { min-width: 48px; text-align: center; font-variant-numeric: tabular-nums; color: var(--muted); }
.h2h-pts.lead { color: var(--lime); font-weight: 700; }
.h2h-slot {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 11px;
  min-width: 38px; text-align: center; color: var(--cyan);
}

/* ---------- v8: injury tags + totals ---------- */
.inj-tag {
  display: inline-block; margin-left: 6px; font-size: 9px; font-weight: 700;
  letter-spacing: 0.08em; padding: 2px 6px; border-radius: 4px;
  background: var(--raise); color: var(--yellow); vertical-align: middle;
}
.inj-tag.bad { color: var(--red); }
.tot-row { border-top: 2px solid var(--line-strong); background: var(--card); font-weight: 700; }

/* ---------- v8: invite ---------- */
.invite-card { border-top: 1px dashed var(--line-strong); padding-top: 14px; margin-top: 4px; }
.member-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.member-chip {
  font-size: 11px; font-weight: 600; padding: 5px 10px; border-radius: 999px;
  background: var(--surface); border: 1px solid var(--line); color: var(--muted);
}

.mu-row.viewing { border-color: var(--cyan); }

/* ---------- commissioner weekly checklist ---------- */
.cw {
  border: 1px solid var(--orange); border-radius: 10px;
  background: var(--surface); padding: 16px; margin-bottom: 20px;
}
.cw-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
.cw-title {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.04em; font-size: 24px;
}
.cw-step {
  display: flex; gap: 12px; padding: 12px 0;
  border-top: 1px solid var(--line);
}
.cw-ico {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0;
  font-weight: 700; font-size: 13px;
  background: var(--raise); color: var(--muted);
}
.cw-step.done .cw-ico { background: var(--lime); color: var(--on-accent); }
.cw-step.todo .cw-ico { background: var(--orange); color: var(--on-accent); }
.cw-step.urgent .cw-ico { background: var(--red); color: #fff; }
.cw-step.blocked { opacity: 0.55; }
.cw-body { flex: 1; min-width: 0; }
.cw-body b { font-size: 14px; }
.cw-body p { font-size: 12px; color: var(--muted); margin-top: 3px; line-height: 1.5; }
.cw-hint { color: var(--orange) !important; font-weight: 600; }
.cw-btn { margin-top: 8px; }
.cw-cadence {
  display: flex; flex-direction: column; gap: 4px;
  background: var(--card); border: 1px solid var(--line);
  border-radius: 8px; padding: 10px 12px; margin-bottom: 12px;
  font-size: 11px; color: var(--muted); letter-spacing: 0.02em;
}
.cw-cadence b { color: var(--text); }
.cw-titlerow { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.cw-when {
  font-size: 9px; font-weight: 700; letter-spacing: 0.1em;
  text-transform: uppercase; color: var(--faint); white-space: nowrap;
}
.cw-step.late .cw-ico { background: var(--yellow); color: var(--on-accent); }
.cw-foot {
  font-size: 11px; color: var(--faint); margin-top: 12px;
  padding-top: 12px; border-top: 1px solid var(--line); line-height: 1.5;
}
@media (max-width: 700px) {
  .cw { padding: 14px 12px; }
  .cw-btn { width: 100%; }
  .cw-title { font-size: 20px; }
}

/* ---------- standalone / safe areas ---------- */
.header {
  padding-top: calc(14px + env(safe-area-inset-top));
  padding-left: calc(24px + env(safe-area-inset-left));
  padding-right: calc(24px + env(safe-area-inset-right));
}
.main {
  padding-left: calc(20px + env(safe-area-inset-left));
  padding-right: calc(20px + env(safe-area-inset-right));
}
.drawer { padding-top: 0; }

/* ---------- setup sheet ---------- */
.setup-sheet {
  position: fixed; z-index: 62; left: 50%; transform: translateX(-50%);
  bottom: 0; width: min(460px, 100%);
  background: var(--glass-strong);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid var(--glass-border);
  border-radius: 14px 14px 0 0; padding: 20px;
  padding-bottom: calc(20px + env(safe-area-inset-bottom));
  max-height: 88vh; overflow-y: auto;
  box-shadow: 0 -12px 40px rgba(0,0,0,0.5);
}
.setup-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.setup-block {
  border: 1px solid var(--line); border-radius: 10px;
  padding: 14px; margin-bottom: 12px; background: var(--surface);
}
.setup-step-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; font-size: 15px; }
.setup-num {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 50%;
  background: var(--raise); color: var(--text);
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 13px;
}
.setup-num.done { background: var(--lime); color: var(--on-accent); }
.setup-list { margin: 0; padding-left: 20px; font-size: 13px; color: var(--muted); line-height: 1.7; }
.setup-list li { margin-bottom: 2px; }
.nav-badge {
  display: inline-block; margin-left: 5px; min-width: 16px; padding: 1px 5px;
  background: var(--red); color: #fff; border-radius: 999px;
  font-size: 9px; font-weight: 700; vertical-align: middle;
}

/* ---------- champion banner ---------- */
.champ-card {
  position: relative; overflow: hidden;
  border-radius: 14px; margin-bottom: 20px;
  border: 1px solid var(--line-strong);
  background:
    radial-gradient(120% 90% at 50% -10%, rgba(248,94,50,0.26), transparent 62%),
    radial-gradient(90% 70% at 85% 110%, rgba(176,244,54,0.16), transparent 60%),
    var(--card);
}
.champ-inner { position: relative; z-index: 2; padding: 32px 22px 26px; text-align: center; }
.champ-kicker {
  font-size: 10px; font-weight: 700; letter-spacing: 0.2em;
  text-transform: uppercase; color: var(--faint);
}
.champ-trophy {
  font-size: 56px; line-height: 1; margin: 10px 0 4px;
  filter: drop-shadow(0 6px 18px rgba(248,94,50,0.45));
  animation: champ-bob 3.2s ease-in-out infinite;
}
@keyframes champ-bob {
  0%, 100% { transform: translateY(0) rotate(-3deg); }
  50%      { transform: translateY(-9px) rotate(3deg); }
}
.champ-label {
  display: block; font-size: 10px; font-weight: 700; letter-spacing: 0.22em;
  text-transform: uppercase; color: var(--orange); margin-bottom: 2px;
}
.champ-name {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.01em;
  font-size: clamp(32px, 8vw, 58px); line-height: 1.02; margin: 0;
  overflow-wrap: anywhere;
}
.champ-mgr {
  font-size: 12px; color: var(--muted); text-transform: uppercase;
  letter-spacing: 0.1em; margin-top: 6px;
}
.champ-final { font-size: 14px; color: var(--text); margin-top: 14px; }
.champ-final b { color: var(--lime); }
.champ-stats {
  display: flex; flex-wrap: wrap; gap: 0; margin-top: 20px;
  border: 1px solid var(--line); border-radius: 10px; overflow: hidden;
}
.champ-stats > div {
  flex: 1 1 25%; min-width: 88px; padding: 12px 8px;
  background: var(--surface); border-right: 1px solid var(--line);
  display: flex; flex-direction: column; gap: 3px;
}
.champ-stats > div:last-child { border-right: none; }
.champ-stats b {
  font-family: 'Archivo Narrow', sans-serif; font-size: 22px; line-height: 1;
  font-variant-numeric: tabular-nums;
}
.champ-stats span { font-size: 8px; font-weight: 700; letter-spacing: 0.12em; color: var(--faint); }
.champ-run { margin-top: 18px; text-align: left; }
.champ-run-head {
  display: block; font-size: 9px; font-weight: 700; letter-spacing: 0.16em;
  text-transform: uppercase; color: var(--faint); margin-bottom: 8px;
}
.champ-run-row {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 12px; margin-bottom: 5px; font-size: 13px;
  border: 1px solid var(--line); border-radius: 7px; background: var(--surface);
}
.champ-run-round {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 10px;
  letter-spacing: 0.08em; text-transform: uppercase; color: var(--cyan); min-width: 86px;
}
.champ-run-opp { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.champ-run-score {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-variant-numeric: tabular-nums; color: var(--lime);
}

/* confetti */
.champ-confetti { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
.champ-confetti i {
  position: absolute; top: -8%; display: block; border-radius: 1px; opacity: 0;
  animation-name: champ-fall; animation-timing-function: linear;
  animation-iteration-count: infinite;
}
@keyframes champ-fall {
  0%   { transform: translate3d(0, -40px, 0) rotate(0deg); opacity: 0; }
  8%   { opacity: 0.95; }
  85%  { opacity: 0.8; }
  100% { transform: translate3d(var(--drift), 460px, 0) rotate(var(--spin)); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .champ-confetti { display: none; }
  .champ-trophy { animation: none; }
}
@media (max-width: 700px) {
  .champ-inner { padding: 26px 14px 22px; }
  .champ-stats > div { flex: 1 1 50%; }
  .champ-run-round { min-width: 72px; font-size: 9px; }
}

/* ---------- playoff bracket ---------- */
.pb-card { border-left: 4px solid var(--lime); }
.pb-title {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.04em; font-size: 26px;
}
.pb-grid {
  display: grid; grid-template-columns: repeat(3, 1fr);
  gap: 14px; margin-top: 14px; align-items: start;
}
.pb-round { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.pb-round-head {
  font-size: 9px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.14em; color: var(--faint); padding-bottom: 2px;
  border-bottom: 1px solid var(--line);
}
.pb-game {
  border: 1px solid var(--line); border-radius: 8px;
  background: var(--surface); overflow: hidden;
}
.pb-game.ghost { opacity: 0.55; border-style: dashed; }
.pb-label {
  display: block; font-size: 8px; font-weight: 700; letter-spacing: 0.14em;
  text-transform: uppercase; color: var(--faint); padding: 6px 10px 0;
}
.pb-slot {
  display: flex; align-items: center; gap: 8px;
  padding: 9px 10px; font-size: 13px;
  border-bottom: 1px solid var(--line);
}
.pb-slot:last-child { border-bottom: none; }
.pb-slot.won { background: rgba(176,244,54,0.12); }
.pb-slot.won .pb-team { color: var(--lime); font-weight: 700; }
.pb-slot.lost { opacity: 0.5; }
.pb-slot.mine { box-shadow: inset 3px 0 0 var(--orange); }
.pb-slot.bye { background: rgba(123,237,248,0.08); border-radius: 8px; border: 1px solid var(--line); margin-top: 6px; }
.pb-slot.pb-tbd .pb-team { color: var(--faint); font-style: italic; }
.pb-seed {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 11px;
  color: var(--faint); min-width: 16px; text-align: center;
}
.pb-team { flex: 1; font-weight: 600; min-width: 0; overflow-wrap: anywhere; }
.pb-score {
  font-family: 'Archivo Narrow', sans-serif; font-size: 14px;
  font-variant-numeric: tabular-nums; color: var(--muted);
}
.pb-slot.won .pb-score { color: var(--lime); font-weight: 700; }
.pb-byes { margin-top: 4px; }
.pb-note { font-size: 11px; color: var(--faint); font-style: italic; }
.pb-champ {
  margin-top: 8px; font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 15px; color: var(--lime); letter-spacing: 0.04em;
}
.pb-foot {
  font-size: 11px; color: var(--faint); margin-top: 14px;
  padding-top: 12px; border-top: 1px solid var(--line); line-height: 1.5;
}
@media (max-width: 760px) {
  .pb-grid { grid-template-columns: 1fr; gap: 18px; }
  .pb-title { font-size: 22px; }
}

/* ---------- week schedule card ---------- */
.ws-card { border-left: 4px solid var(--cyan); }
.ws-title {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.04em; font-size: 22px;
}
.ws-count { display: flex; gap: 8px; margin-top: 8px; }
.ws-cell {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px;
  background: var(--surface); border: 1px solid var(--line);
  border-radius: 8px; padding: 12px 6px;
}
.ws-cell b {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: clamp(26px, 7vw, 40px); line-height: 1; color: var(--cyan);
  font-variant-numeric: tabular-nums;
}
.ws-cell span { font-size: 8px; font-weight: 700; letter-spacing: 0.14em; color: var(--faint); }
.ws-slate { margin-top: 4px; }
.ws-game {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 12px; margin-bottom: 5px; font-size: 13px;
  border: 1px solid var(--line); border-radius: 7px; background: var(--surface);
}
.ws-game.mine { border-color: var(--orange); background: rgba(248,94,50,0.07); }
.ws-game.live { border-color: var(--lime); }
.ws-time {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 11px;
  color: var(--muted); min-width: 62px; letter-spacing: 0.04em;
}
.ws-game.live .ws-time { color: var(--lime); }
.ws-teams { flex: 1; font-weight: 700; letter-spacing: 0.02em; min-width: 0; }
.ws-has { color: var(--orange); }
.ws-badge {
  font-size: 9px; font-weight: 700; letter-spacing: 0.1em;
  color: var(--orange); white-space: nowrap;
}

/* ---------- release sheet (add / drop) ---------- */
.release-sheet {
  position: fixed; z-index: 62; left: 50%; transform: translateX(-50%);
  bottom: 0; width: min(480px, 100%);
  background: var(--glass-strong);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid var(--glass-border);
  border-radius: 14px 14px 0 0; padding: 20px;
  padding-bottom: calc(20px + env(safe-area-inset-bottom));
  max-height: 86vh; overflow-y: auto;
  box-shadow: 0 -12px 40px rgba(0,0,0,0.5);
}
.release-list { max-height: 52vh; overflow-y: auto; }
.release-row {
  display: flex; align-items: center; gap: 10px;
  padding: 10px; margin-bottom: 6px; font-size: 13px;
  border: 1px solid var(--line); border-radius: 8px; background: var(--surface);
}
.release-row.blocked { opacity: 0.5; }
.release-row .lname { flex: 1; min-width: 0; font-weight: 700; }

/* ---------- per-player game locks ---------- */
.lineup-row.pl-locked { opacity: 0.62; }
.lineup-row.pl-locked .lname { color: var(--muted); }
.window-banner {
  margin-top: 12px; padding: 10px 14px; border-radius: 8px;
  background: rgba(176,244,54,0.10); border: 1px solid rgba(176,244,54,0.45);
  color: var(--text); font-size: 12px; line-height: 1.55;
}
.window-banner b { color: var(--lime); }

/* ---------- lineup swap picker ---------- */
.swap-cue {
  font-size: 9px; font-weight: 700; letter-spacing: 0.12em;
  color: var(--faint); min-width: 34px; text-align: right;
}
.swap-panel {
  border: 1px solid var(--orange); border-top: none;
  border-radius: 0 0 8px 8px; background: var(--surface);
  padding: 10px 12px; margin: -6px 0 8px;
}
.swap-head {
  display: flex; justify-content: space-between; align-items: center;
  font-size: 11px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.08em; color: var(--orange); margin-bottom: 8px;
}
.swap-opt {
  display: flex; align-items: center; gap: 10px;
  padding: 9px 10px; margin-bottom: 5px; cursor: pointer;
  border: 1px solid var(--line); border-radius: 6px; background: var(--card);
  font-size: 13px;
}
.swap-opt:last-child { margin-bottom: 0; }
.swap-opt:hover { border-color: var(--orange); }
.swap-slot {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 11px;
  color: var(--cyan); min-width: 38px;
}
.swap-name { flex: 1; font-weight: 700; min-width: 0; }
.swap-go {
  font-size: 9px; font-weight: 700; letter-spacing: 0.12em; color: var(--orange);
}

/* ---------- draft grades ---------- */
.dg-row {
  display: flex; align-items: center; gap: 12px;
  padding: 11px 14px; margin-bottom: 6px;
  border: 1px solid var(--line); border-radius: 8px; background: var(--surface);
}
.dg-rank { font-size: 12px; color: var(--faint); min-width: 18px; }
.dg-grade {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 22px;
  min-width: 44px; text-align: center; color: var(--cyan);
}
.dg-grade.g-A { color: var(--lime); }
.dg-grade.g-B { color: var(--cyan); }
.dg-grade.g-C { color: var(--yellow); }
.dg-name { flex: 1; font-weight: 700; font-size: 14px; min-width: 0; }
.dg-stat { display: flex; flex-direction: column; align-items: flex-end; min-width: 62px; }
.dg-stat b { font-family: 'Archivo Narrow', sans-serif; font-size: 17px; font-variant-numeric: tabular-nums; }
.dg-stat span { font-size: 8px; color: var(--faint); letter-spacing: 0.1em; }
@media (max-width: 560px) { .dg-stat:first-of-type { display: none; } }
.clock.ai-clock { color: var(--cyan); animation: pulse 1.2s ease-in-out infinite; }
@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.4 } }

/* ---------- v8.2: hamburger + drawer ---------- */
.hamburger {
  background: transparent; border: 1px solid var(--line-strong); border-radius: 6px;
  color: var(--text); font-size: 16px; line-height: 1; padding: 8px 11px; cursor: pointer;
}
.hamburger:hover { border-color: var(--orange); color: var(--orange); }
.drawer-backdrop {
  position: fixed; inset: 0; background: rgba(0,0,0,0.55); z-index: 60;
}
.drawer {
  position: fixed; top: 0; right: 0; bottom: 0; width: 272px; z-index: 61;
  background: var(--glass-strong);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
  border-left: 1px solid var(--glass-border);
  transform: translateX(100%); transition: transform 0.22s ease;
  display: flex; flex-direction: column; padding: 0;
}
.drawer.open { transform: translateX(0); }
@media (max-width: 480px) { .drawer { width: min(310px, 88vw); } }
/* Top bar sits clear of the notch/status bar in standalone mode */
.drawer-bar {
  display: flex; align-items: center; justify-content: space-between;
  gap: 10px; flex-shrink: 0;
  padding: 14px 16px;
  padding-top: calc(16px + env(safe-area-inset-top));
  border-bottom: 1px solid var(--line);
}
.drawer-bar-title {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.12em; font-size: 13px; color: var(--muted);
}
.drawer-close {
  background: transparent; border: 1px solid var(--line-strong); border-radius: 10px;
  color: var(--text); font-size: 15px; line-height: 1; cursor: pointer;
  width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center;
  -webkit-tap-highlight-color: transparent;
}
.drawer-close:hover { border-color: var(--orange); color: var(--orange); }
.drawer-scroll { flex: 1; overflow-y: auto; padding: 12px 10px; min-height: 0; }
.drawer-who { padding: 4px 10px 14px; border-bottom: 1px solid var(--line); margin-bottom: 12px; }
.drawer-name { font-weight: 700; font-size: 14px; }
.drawer-mail { font-size: 11px; color: var(--faint); margin-top: 2px; word-break: break-all; }
.drawer-label {
  font-size: 9px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.14em; color: var(--faint); padding: 6px 10px 6px;
}
.drawer-item {
  display: flex; align-items: center; gap: 12px; width: 100%; text-align: left;
  background: transparent; border: none; border-radius: 10px; cursor: pointer;
  font-family: 'Archivo', sans-serif; font-weight: 600; font-size: 14px; color: var(--text);
  padding: 13px 10px; min-height: 48px;
  -webkit-tap-highlight-color: transparent;
}
.drawer-item:hover { background: var(--surface); color: var(--orange); }
.drawer-item.nav svg { flex-shrink: 0; color: var(--muted); }
.drawer-item.nav:hover svg { color: var(--orange); }
.drawer-emoji { width: 19px; text-align: center; flex-shrink: 0; }
.drawer-rule { border: none; border-top: 1px solid var(--line); margin: 12px 6px; }
.drawer-item.danger {
  color: var(--red); flex-shrink: 0; margin: 0 10px;
  margin-bottom: calc(12px + env(safe-area-inset-bottom));
}
.drawer-item.danger:hover { background: rgba(255,90,90,0.10); color: var(--red); }
@media (prefers-reduced-motion: reduce) { .drawer { transition: none; } }

/* ---------- v8.4: odds, recap banner, week chip ---------- */
.odds-row {
  display: flex; justify-content: space-between; align-items: center;
  margin-top: 14px; padding: 12px 14px; border-radius: 8px;
  background: var(--surface); border: 1px solid var(--line);
}
.odds-num {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 34px; color: var(--cyan); font-variant-numeric: tabular-nums;
}
.feed-post.recap { border-color: var(--orange); padding: 0 0 12px; overflow: hidden; }
.feed-post.recap .fp-body, .feed-post.recap > .fp-meta { padding: 0 14px; }
.feed-post.recap .fp-body { margin-top: 10px; }
.recap-banner {
  display: flex; justify-content: space-between; align-items: center;
  background: var(--orange); color: var(--on-accent);
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; letter-spacing: 0.08em;
  font-size: 12px; padding: 8px 14px;
}
.week-chip {
  font-size: 10px; font-weight: 700; letter-spacing: 0.12em;
  color: var(--orange); border: 1px solid var(--orange);
  padding: 4px 10px; border-radius: 999px;
}

/* ---------- v9.8: draft float nav ---------- */
.draft-float-nav {
  display: none; position: fixed; top: 0; left: 0; right: 0; z-index: 25;
  background: var(--surface); border-bottom: 1px solid var(--line);
  padding: 8px 14px; align-items: center; gap: 10px;
}
@media (max-width: 860px) {
  .draft-float-nav { display: flex; }
  .draft-header { display: none; }
  .draft-topbar { top: 44px; }
}

/* ---------- v8.6: mobile draft UX ---------- */
.draft-mtabs { display: none; gap: 6px; margin-bottom: 12px; }
@media (max-width: 860px) {
  .draft-mtabs { display: flex; }
  .draft-mtabs .tab { flex: 1; text-align: center; }
  .draft-col { display: none; }
  .draft-col.mshow { display: block; }
  /* command bar: sticky and compact so the clock is always visible */
  .draft-topbar {
    position: sticky; top: 52px; z-index: 30;
    padding: 10px 12px; gap: 10px;
    box-shadow: 0 6px 16px rgba(0,0,0,0.35);
  }
  .dt-cell { min-width: 0; }
  .dt-upnext { display: none; }
  .dt-big { font-size: 24px; }
  .dt-team { font-size: 14px; }
  .clock { font-size: 28px; min-width: 54px; }
  .draft-topbar .btn { padding: 6px 10px; font-size: 10px; }
  .draft-header .display { font-size: 13px; }
}
@media (max-width: 560px) {
  .pool { max-height: 60vh; }
  .pool-row { padding: 11px 10px; gap: 8px; }
  .pool-row .pmeta { min-width: 0; }
  .pool-row .prank { display: none; }
  .pool-row .prank:last-of-type { display: inline; }
  .pool-row .btn-xs { padding: 8px 12px; font-size: 12px; }
  .pool-controls .input { min-width: 140px; }
  .bb-grid { min-width: 900px; }
}

.rename-btn {
  background: transparent; border: none; cursor: pointer;
  color: var(--faint); font-size: 13px; margin-left: 6px; padding: 2px 4px;
}
.rename-btn:hover { color: var(--orange); }
.fp-body { white-space: pre-wrap; }

/* ---------- v9.10: draft peek banner ---------- */
.draft-peek-banner {
  display: flex; justify-content: space-between; align-items: center;
  background: var(--orange); color: var(--on-accent);
  padding: 10px 16px; border-radius: 8px; margin-bottom: 14px;
  cursor: pointer; font-weight: 700; font-size: 13px; letter-spacing: 0.04em;
}
.draft-peek-banner:hover { filter: brightness(1.08); }

/* ================= v9.18: DRAFT ROOM ================= */
.draft-float-nav, .draft-header { display: none !important; }

/* --- topline --- */
.dr-topline {
  display: flex; justify-content: space-between; align-items: center;
  gap: 12px; flex-wrap: wrap; padding: 0 0 12px;
}
.dr-topline-l { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.dr-league {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.06em; font-size: 15px;
}
.dr-round { font-size: 12px; color: var(--muted); }
.dr-topline-r { display: flex; align-items: center; gap: 10px; }

/* --- command bar --- */
.dr-clockbar {
  display: grid; grid-template-columns: auto minmax(180px, 1fr) minmax(200px, 1.1fr) auto;
  gap: 20px; align-items: center;
  background: linear-gradient(90deg, rgba(248,94,50,0.16), var(--surface) 55%);
  border: 1px solid var(--line); border-left: 4px solid var(--orange);
  border-radius: 10px; padding: 14px 20px;
  position: sticky; top: 53px; z-index: 18;
  box-shadow: 0 8px 20px rgba(0,0,0,0.30);
}
.dr-clockbar.mine { border-left-color: var(--lime); }
.dr-clockbar.preview { grid-template-columns: 1fr; background: var(--surface); border-left-color: var(--lime); }
.dr-pick-tile {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: var(--orange); color: var(--on-accent);
  border-radius: 8px; padding: 8px 14px; min-width: 74px;
}
.dr-pick-tile span {
  font-size: 9px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; opacity: 0.85;
}
.dr-pick-tile b {
  font-family: 'Archivo Narrow', sans-serif; font-size: 28px; line-height: 1.05;
  font-variant-numeric: tabular-nums;
}
.dr-onclock { min-width: 0; }
.dr-onclock-label {
  font-size: 10px; font-weight: 700; letter-spacing: 0.16em;
  text-transform: uppercase; color: var(--orange);
}
.dr-onclock-team {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 26px; line-height: 1.1; margin: 2px 0;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.dr-onclock-sub { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
.dr-clockwrap { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dr-clock {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  font-size: 40px; line-height: 1; color: var(--cyan); font-variant-numeric: tabular-nums;
}
.dr-clock.warn { color: var(--red); }
.dr-clock.ai { color: var(--cyan); animation: pulse 1.2s ease-in-out infinite; }
.dr-clock-sub { font-size: 10px; color: var(--faint); text-transform: uppercase; letter-spacing: 0.08em; }
.dr-progress { height: 5px; border-radius: 0; background: var(--raise); overflow: hidden; }
.dr-progress > div { height: 100%; background: var(--cyan); transition: width 0.4s linear; }
.dr-progress > div.warn { background: var(--red); }
.dr-upnext { display: flex; flex-direction: column; gap: 2px; text-align: right; }
.dr-upnext-row { font-size: 11px; color: var(--muted); }
.dr-upnext-row.you { color: var(--orange); font-weight: 700; }

/* --- main grid --- */
.dr-main {
  display: grid; grid-template-columns: 1fr 340px; gap: 16px;
  align-items: start; margin-top: 16px;
}
.dr-poolcol { display: flex; flex-direction: column; min-width: 0; }
.dr-panel-head {
  display: flex; justify-content: space-between; align-items: baseline;
  gap: 10px; padding: 2px 0 10px;
}
.dr-panel-head h3 {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.1em; font-size: 14px;
}
.dr-panel-head span { font-size: 11px; color: var(--faint); }

/* --- filters --- */
.dr-filters { display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.dr-search { flex: 1; min-width: 200px; }
.dr-chips { display: flex; gap: 4px; flex-wrap: wrap; }
.dr-chips .chip { border-radius: 6px; padding: 9px 14px; }

/* --- player list --- */
.dr-list {
  border: 1px solid var(--line); border-radius: 10px; background: var(--surface);
  max-height: calc(100vh - 340px); min-height: 300px; overflow-y: auto;
}
.dr-row {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 14px; border-bottom: 1px solid var(--line);
}
.dr-row:last-child { border-bottom: none; }
.dr-row:hover { background: var(--card); }
.dr-rank {
  font-size: 11px; color: var(--faint); min-width: 18px; text-align: right;
  font-variant-numeric: tabular-nums;
}
.dr-pos {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 10px;
  letter-spacing: 0.08em; padding: 4px 7px; border-radius: 4px; min-width: 38px; text-align: center;
  border: 1px solid var(--line-strong); color: var(--muted);
}
.dr-pos.p-QB { color: var(--orange); border-color: var(--orange); }
.dr-pos.p-RB { color: var(--cyan); border-color: var(--cyan); }
.dr-pos.p-WR { color: var(--lime); border-color: var(--lime); }
.dr-pos.p-TE { color: var(--magenta); border-color: var(--magenta); }
.dr-pos.p-K { color: var(--yellow); border-color: var(--yellow); }
.dr-pos.p-DEF { color: var(--faint); border-color: var(--faint); }
.dr-nameblock { flex: 1; min-width: 0; }
.dr-name { font-weight: 700; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dr-hint {
  font-size: 10px; color: var(--faint); text-transform: uppercase;
  letter-spacing: 0.06em; margin-top: 2px;
}
.dr-hint .dr-team { color: var(--muted); font-weight: 700; }
.dr-hint .fills { color: var(--cyan); font-weight: 700; }
.dr-stat { display: flex; flex-direction: column; align-items: flex-end; min-width: 56px; }
.dr-stat b {
  font-family: 'Archivo Narrow', sans-serif; font-size: 17px; line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.dr-stat span { font-size: 8px; color: var(--faint); letter-spacing: 0.12em; }
.dr-stat-sm b { font-size: 14px; color: var(--muted); }
.dr-qbtn { min-width: 76px; }
.dr-qbtn.on { border-color: var(--lime); color: var(--lime); }
.dr-dbtn { min-width: 66px; }
.dr-status { font-size: 12px; color: var(--muted); margin-top: 10px; font-weight: 600; }

/* --- sidebar --- */
.dr-side {
  display: flex; flex-direction: column; gap: 12px;
  min-width: 0;
}
.dr-panel {
  background: var(--card); border: 1px solid var(--line);
  border-radius: 10px; padding: 14px 16px;
}
.dr-slot {
  display: flex; align-items: center; gap: 10px;
  padding: 7px 0; border-bottom: 1px solid var(--line); font-size: 13px;
}
.dr-slot:last-child { border-bottom: none; }
.dr-slot-tag {
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700; font-size: 10px;
  letter-spacing: 0.08em; min-width: 38px; color: var(--faint);
}
.dr-slot-tag.p-QB { color: var(--orange); }
.dr-slot-tag.p-RB { color: var(--cyan); }
.dr-slot-tag.p-WR { color: var(--lime); }
.dr-slot-tag.p-TE { color: var(--magenta); }
.dr-slot-tag.p-K { color: var(--yellow); }
.dr-slot-name { flex: 1; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dr-slot-name.open { color: var(--faint); font-weight: 400; font-style: italic; }
.dr-slot-team { font-size: 10px; color: var(--faint); }
.dr-qrow {
  display: flex; align-items: center; gap: 6px;
  padding: 6px 0; border-bottom: 1px solid var(--line); font-size: 12px;
}
.dr-qrow:last-child { border-bottom: none; }
.dr-qnum { color: var(--faint); min-width: 14px; }
.dr-qname { flex: 1; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dr-qmeta { font-size: 10px; color: var(--faint); }
.dr-cta {
  position: fixed; right: 20px; bottom: 20px; z-index: 30;
  width: 300px; max-width: calc(100vw - 40px);
  background: var(--glass-strong);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid var(--orange);
  border-radius: 10px; padding: 12px 14px;
  display: flex; flex-direction: column; gap: 8px;
  box-shadow: 0 10px 30px rgba(0,0,0,0.45);
}
.dr-cta-btn { width: 100%; font-size: 14px; padding: 14px 12px; }

/* --- board tray --- */
.draft-board-tray { margin-top: 18px; }
.draft-board-tray summary {
  cursor: pointer; list-style: none; display: inline-block;
  font-family: 'Archivo Narrow', sans-serif; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.08em; font-size: 13px;
  color: var(--muted); padding: 10px 16px;
  border: 1px solid var(--line-strong); border-radius: 8px; background: var(--surface);
}
.draft-board-tray summary::-webkit-details-marker { display: none; }
.draft-board-tray summary:hover { color: var(--orange); border-color: var(--orange); }

/* --- mobile --- */
@media (max-width: 860px) {
  .dr-clockbar {
    grid-template-columns: auto 1fr; gap: 12px; padding: 12px 14px; top: 53px;
  }
  .dr-upnext { grid-column: 1 / -1; text-align: left; flex-direction: row; gap: 12px; flex-wrap: wrap; }
  .dr-clockwrap { grid-column: 1 / -1; }
  .dr-clock { font-size: 32px; }
  .dr-onclock-team { font-size: 20px; }
  .dr-pick-tile { min-width: 60px; padding: 6px 10px; }
  .dr-pick-tile b { font-size: 22px; }
  .dr-main { grid-template-columns: 1fr; margin-top: 12px; }
  .draft-col { display: none; }
  .draft-col.mshow { display: flex; flex-direction: column; }
  .dr-cta { left: 12px; right: 12px; width: auto; bottom: calc(108px + env(safe-area-inset-bottom)); }
  .dr-list { max-height: calc(100vh - 420px); min-height: 240px; }
  .dr-stat-sm { display: none; }
  .dr-qbtn { min-width: 62px; font-size: 10px; padding: 7px 8px; }

}
@media (max-width: 560px) {
  .dr-row { gap: 8px; padding: 10px; }
  .dr-hint { font-size: 9px; }
  .dr-stat { min-width: 44px; }
  .dr-qbtn { display: none; }
}

/* ================= v9.36: mobile overflow pass ================= */
/* Long player and team names must never push a row off screen */
.lineup-row, .mu-row, .h2h-row, .dg-row, .pool-row, .swap-opt, .trade-row, .adv-row {
  min-width: 0;
}
.lname, .mu-team, .h2h-name, .dg-name, .pname, .swap-name, .adv-name,
.hero-team, .dr-name, .dr-slot-name, .fp-body, .tname {
  min-width: 0; overflow-wrap: anywhere;
}
.card, .side-card, .dr-panel { overflow-wrap: anywhere; }

@media (max-width: 700px) {
  .main { padding-left: 14px; padding-right: 14px; }
  .card { padding: 16px 14px; }
  .card h2 { font-size: 20px; }
  .login-hero h1 { font-size: clamp(44px, 15vw, 92px); }

  /* rows: tighter gaps, wrapping names, no clipped stats */
  .lineup-row { gap: 8px; padding: 10px; font-size: 13px; }
  .lineup-row .lslot { min-width: 38px; font-size: 11px; }
  .lname { white-space: normal; }
  .tp-col { min-width: 38px; font-size: 11px; }
  .tp-thead { gap: 8px; padding: 4px 10px 6px; font-size: 8px; }

  /* matchup hero: stack the win bar under the two teams */
  .hero-grid { grid-template-columns: 1fr 1fr; gap: 10px; }
  .hero-mid { grid-column: 1 / -1; order: 3; flex-direction: row; gap: 10px; min-width: 0; }
  .hero-score { font-size: 34px; }
  .hero-team { font-size: 14px; }
  .hero-proj { font-size: 10px; }

  /* head to head rows */
  .h2h-row { gap: 6px; padding: 8px; font-size: 12px; }
  .h2h-name { font-size: 12px; }
  .h2h-meta { font-size: 9px; }
  .h2h-pts { min-width: 38px; font-size: 12px; }
  .h2h-slot { min-width: 30px; font-size: 10px; }
  .h2h-thead { gap: 6px; padding: 4px 8px 6px; font-size: 8px; }

  /* scoreboard rows */
  .mu-row { gap: 6px; padding: 10px 8px; font-size: 12px; }
  .mu-score { font-size: 18px; min-width: 46px; }

  /* stat strips wrap instead of squeezing */
  .stat-strip { flex-wrap: wrap; }
  .stat-strip > div { flex: 1 1 40%; min-width: 40%; }
  .stat-strip b { font-size: 16px; }

  /* draft grades */
  .dg-row { gap: 8px; padding: 10px; }
  .dg-grade { font-size: 18px; min-width: 34px; }
  .dg-name { font-size: 13px; }

  /* free agents / pool rows */
  .pool-row { gap: 8px; padding: 10px; flex-wrap: wrap; }
  .pool-row .pname { flex: 1 1 100%; }
  .pool-row .pmeta, .pool-row .prank { font-size: 10px; min-width: 0; }

  /* tables scroll rather than clip */
  .board-scroll { -webkit-overflow-scrolling: touch; }
  .board { font-size: 10px; }
  .board th, .board td { padding: 5px 6px; }

  /* tabs and chips wrap cleanly */
  .tabs { gap: 4px; }
  .tab { padding: 8px 12px; font-size: 12px; }
  .chip { padding: 7px 11px; font-size: 10px; }

  /* feed */
  .feed-post { padding: 11px 12px; }
  .fp-head b { font-size: 12px; }
  .fp-body { font-size: 13px; }

  /* forms stack full width */
  .field { flex-direction: column; align-items: stretch; }
  .field .btn { width: 100%; }
  .input { min-width: 0; width: 100%; }
  .admin-actions .btn { flex: 1 1 100%; }
  .code-chip { font-size: 22px; letter-spacing: 0.18em; }

  /* countdown */
  .cd-cell { padding: 10px 4px; }
  .cd-num { font-size: clamp(26px, 9vw, 40px); }

  /* swap picker */
  .swap-opt { gap: 8px; padding: 10px 8px; font-size: 12px; }
  .swap-slot { min-width: 32px; }
}

@media (max-width: 420px) {
  .bn-item { font-size: 10px; letter-spacing: 0.01em; padding: 10px 1px 8px; min-height: 64px; }
  .hero-score { font-size: 28px; }
  .tp-col { min-width: 34px; }
  .dg-stat { min-width: 46px; }
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .bottom-nav, .header, .drawer, .setup-sheet, .dr-cta { background: var(--surface); }
}

@media (prefers-reduced-motion: reduce) { .btn, .tab, .chip, .bn-item { transition: none; } }
`

// ============================================================
// HELPERS
// ============================================================
// --- PWA / push helpers ---
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true

const detectPlatform = () => {
  const ua = navigator.userAgent || ''
  const iOS = /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (iOS) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'desktop'
}

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)))
}

// Fire a push notification. Silent-fails by design: a missed notification
// must never break the action that triggered it.
async function sendPush({ title, body, url, tag, user_id, league_id }) {
  try {
    await supabase.functions.invoke('send-push', {
      body: { title, body, url, tag, user_id, league_id },
    })
  } catch (e) {
    console.warn('push failed (non-blocking):', e?.message)
  }
}

// ESPN's public scoreboard gives us kickoff times, which Sleeper does not.
// Their abbreviations mostly match Sleeper's; these are the exceptions.
const ESPN_ALIAS = { WSH: 'WAS', JAX: 'JAX', LAR: 'LAR', LAC: 'LAC', LV: 'LV' }

// Returns { TEAM_ABBR: kickoffMillis } for one NFL week, plus game state.
async function fetchKickoffs(season, week) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard` +
    `?dates=${season}&seasontype=2&week=${week}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`ESPN returned ${res.status}`)
  const data = await res.json()
  const map = {}
  ;(data.events || []).forEach(ev => {
    const kickoff = new Date(ev.date).getTime()
    const comp = (ev.competitions || [])[0]
    const state = comp?.status?.type?.state // 'pre' | 'in' | 'post'
    ;(comp?.competitors || []).forEach(c => {
      const raw = c.team?.abbreviation
      const ab = ESPN_ALIAS[raw] || raw
      if (ab) map[ab] = { kickoff, state }
    })
  })
  return map
}

// Short game label for a player's team: "SUN 1:00", "IN PROGRESS", "FINAL"
function gameLabel(entry) {
  if (!entry) return 'BYE'
  if (entry.state === 'post') return 'FINAL'
  if (entry.state === 'in') return 'IN PROGRESS'
  return new Date(entry.kickoff).toLocaleString(undefined, {
    weekday: 'short', hour: 'numeric', minute: '2-digit',
  }).toUpperCase()
}

function makeJoinCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

// Next occurrence of a given weekday + time in Eastern, DST-safe.
// dow: 0=Sun … 6=Sat. Scans forward in 15-minute steps and asks Intl what
// the Eastern wall-clock reads, so EDT/EST is never hardcoded.
function nextEtSlot(dow, hour, minute, from = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  })
  const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  const step = 15 * 60000
  let t = Math.ceil((from.getTime() + 60000) / step) * step
  const limit = from.getTime() + 15 * 86400000
  for (; t < limit; t += step) {
    const d = new Date(t)
    const parts = fmt.formatToParts(d)
    const get = k => parts.find(p => p.type === k)?.value
    if (DOW[get('weekday')] === dow &&
        parseInt(get('hour'), 10) === hour &&
        parseInt(get('minute'), 10) === minute) return d
  }
  return null
}

// Thursday Night Football kickoff — the real weekly deadline
const nextThursday815pmET = (from) => nextEtSlot(4, 20, 15, from)

// Next Sunday at 1:00 PM Eastern, DST-safe (17:00 UTC during EDT, 18:00 during EST)
function nextSunday1pmET(from = new Date()) {
  const nyHourOf = d => parseInt(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hour: 'numeric', hour12: false,
  }).format(d), 10)
  const day = new Date(from)
  day.setUTCHours(0, 0, 0, 0)
  for (let i = 0; i < 15; i++) { // scan up to two weeks of days
    if (day.getUTCDay() === 0) {
      for (const h of [17, 18]) {
        const cand = new Date(day)
        cand.setUTCHours(h)
        if (cand > from && nyHourOf(cand) === 13) return cand
      }
    }
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return day
}

// Snake draft: which slot in draft_order picks at overall pick n (0-indexed)
function slotForPick(n, numTeams) {
  const round = Math.floor(n / numTeams)
  const idx = n % numTeams
  return round % 2 === 0 ? idx : numTeams - 1 - idx
}

function bestAvailable(players, draftedSet, teamPicks) {
  const counts = {}
  teamPicks.forEach(p => { counts[p.position] = (counts[p.position] || 0) + 1 })
  const picksLeft = TOTAL_ROUNDS - teamPicks.length
  const avail = players.filter(p =>
    !draftedSet.has(p.id) && (p.nfl_team != null || p.adp != null))
  const bestAt = pos =>
    avail.find(p => p.position === pos && p.adp != null) ||
    avail.find(p => p.position === pos)

  // Required starters still unfilled (1 QB, 2 RB, 2 WR, 1 TE, 1 K, 1 DEF)
  const reqGaps = []
  ;[['QB', 1], ['RB', 2], ['WR', 2], ['TE', 1], ['K', 1], ['DEF', 1]].forEach(([pos, n]) => {
    for (let i = counts[pos] || 0; i < n; i++) reqGaps.push(pos)
  })

  // URGENT: remaining picks barely cover required slots — fill them now
  if (reqGaps.length >= picksLeft && reqGaps.length > 0) {
    const order = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']
    for (const pos of order) {
      if (reqGaps.includes(pos)) {
        const pick = bestAt(pos)
        if (pick) return pick
      }
    }
  }

  // Otherwise: best available within positional caps (never 3 QBs before a K)
  const caps = { QB: 2, RB: 6, WR: 6, TE: 2, K: 1, DEF: 1 }
  const need = pos => (counts[pos] || 0) < (caps[pos] ?? 2)
  const ranked = avail.filter(p => p.adp != null)
  return ranked.find(p => need(p.position)) ||
    avail.find(p => need(p.position)) ||
    ranked[0] || avail[0]
}

function autoAssignSlots(teamPlayers) {
  // teamPlayers sorted by adp. Returns [{player_id, slot}]
  const byPos = pos => teamPlayers.filter(p => p.position === pos)
  const used = new Set()
  const out = []
  const take = (pool, slot) => {
    const p = pool.find(x => !used.has(x.id))
    if (p) { used.add(p.id); out.push({ player_id: p.id, slot }) }
  }
  take(byPos('QB'), 'QB')
  take(byPos('RB'), 'RB1'); take(byPos('RB'), 'RB2')
  take(byPos('WR'), 'WR1'); take(byPos('WR'), 'WR2')
  take(byPos('TE'), 'TE')
  take(teamPlayers.filter(p => ['RB', 'WR', 'TE'].includes(p.position)), 'FLEX')
  take(byPos('K'), 'K')
  take(byPos('DEF'), 'DEF')
  let bn = 0
  teamPlayers.forEach(p => {
    if (!used.has(p.id) && bn < BENCH_SLOTS.length) {
      used.add(p.id); out.push({ player_id: p.id, slot: BENCH_SLOTS[bn++] })
    }
  })
  return out
}

// Compute fantasy points for one player's stat line (half-PPR + DEF tiers)
function fantasyPoints(s, position) {
  if (!s) return 0
  let pts = 0
  pts += (s.pass_yd || 0) * SCORING.pass_yd
  pts += (s.pass_td || 0) * SCORING.pass_td
  pts += (s.pass_int || 0) * SCORING.pass_int
  pts += (s.rush_yd || 0) * SCORING.rush_yd
  pts += (s.rush_td || 0) * SCORING.rush_td
  pts += (s.rec || 0) * SCORING.rec
  pts += (s.rec_yd || 0) * SCORING.rec_yd
  pts += (s.rec_td || 0) * SCORING.rec_td
  pts += (s.fum_lost || 0) * SCORING.fum_lost
  pts += ((s.pass_2pt || 0) + (s.rush_2pt || 0) + (s.rec_2pt || 0)) * SCORING.two_pt
  // Kickers
  pts += ((s.fgm_0_19 || 0) + (s.fgm_20_29 || 0) + (s.fgm_30_39 || 0)) * SCORING.fg_0_39
  pts += (s.fgm_40_49 || 0) * SCORING.fg_40_49
  pts += (s.fgm_50p || 0) * SCORING.fg_50p
  pts += (s.xpm || 0) * SCORING.xp
  // Team defense
  if (position === 'DEF') {
    pts += (s.def_td || 0) * SCORING.def_td
    pts += (s.sack || 0) * SCORING.def_sack
    pts += (s.int || 0) * SCORING.def_int
    pts += (s.fum_rec || 0) * SCORING.def_fum_rec
    pts += (s.safe || 0) * SCORING.def_safety
    const pa = s.pts_allow
    if (typeof pa === 'number') {
      for (const [lo, hi, tier] of SCORING.def_pa_tiers) {
        if (pa >= lo && pa <= hi) { pts += tier; break }
      }
    }
  }
  return Math.round(pts * 100) / 100
}

// Round-robin schedule: every team plays every week, opponents rotate.
// N teams -> N-1 unique rounds; later weeks repeat from the start.
function roundRobin(teamIds, weeks) {
  const arr = [...teamIds]
  if (arr.length % 2 !== 0) arr.push(null)
  const n = arr.length
  const rounds = []
  for (let r = 0; r < n - 1; r++) {
    const pairs = []
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i]
      if (a != null && b != null) pairs.push([a, b])
    }
    rounds.push(pairs)
    arr.splice(1, 0, arr.pop())
  }
  const schedule = []
  for (let w = 1; w <= weeks; w++) {
    schedule.push({ week: w, pairs: rounds[(w - 1) % rounds.length] })
  }
  return schedule
}

// Normalize a Sleeper stats/projections response (object or array) into { id -> stats }
function normalizeSleeperStats(raw) {
  const pairs = Array.isArray(raw)
    ? raw.map(r => [String(r.player_id ?? r.player?.player_id ?? ''), r.stats ?? r])
    : Object.entries(raw).map(([pid, s]) => [String(pid), s])
  const map = {}
  pairs.forEach(([pid, s]) => { if (pid && s && typeof s === 'object') map[pid] = s })
  return map
}

// Human stat-line summary: "9 REC 141 YDS 2 TD"
function statLine(s, position) {
  if (!s) return null
  const parts = []
  if (s.pass_yd) parts.push(`${Math.round(s.pass_yd)} PASS YDS${s.pass_td ? ` ${s.pass_td} TD` : ''}${s.pass_int ? ` ${s.pass_int} INT` : ''}`)
  if (s.rush_yd) parts.push(`${Math.round(s.rush_yd)} RUSH YDS${s.rush_td ? ` ${s.rush_td} TD` : ''}`)
  if (s.rec) parts.push(`${s.rec} REC ${Math.round(s.rec_yd || 0)} YDS${s.rec_td ? ` ${s.rec_td} TD` : ''}`)
  if (position === 'K') {
    const fg = (s.fgm_0_19 || 0) + (s.fgm_20_29 || 0) + (s.fgm_30_39 || 0) + (s.fgm_40_49 || 0) + (s.fgm_50p || 0)
    if (fg || s.xpm) parts.push(`${fg} FG ${s.xpm || 0} XP`)
  }
  if (position === 'DEF') {
    parts.push(`${s.pts_allow != null ? s.pts_allow : '—'} PTS ALLOWED${s.sack ? ` · ${s.sack} SCK` : ''}`)
  }
  return parts.slice(0, 2).join(' · ') || null
}

// Injury tag from the seeded status field ('Questionable', 'Out', 'IR'…)
function injuryTag(p) {
  const st = (p?.status || '').toLowerCase()
  if (!st || st === 'active' || st === 'inactive') return null
  if (st.includes('questionable')) return 'Q'
  if (st.includes('doubtful')) return 'D'
  if (st === 'out' || st.includes('out')) return 'OUT'
  if (st.includes('ir')) return 'IR'
  return p.status.toUpperCase().slice(0, 4)
}

// Scale a stat line by fraction f (0..1) - used by simulated-live replay
function scaleStats(s, f) {
  if (!s || f >= 1) return s
  const out = {}
  Object.entries(s).forEach(([k, v]) => {
    out[k] = typeof v === 'number' ? v * f : v
  })
  return out
}

// Load every player row (paginated past the 1,000-row cap)
async function loadAllPlayers() {
  const all = []
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from('players').select('*')
      .order('adp', { ascending: true, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, from + 999)
    if (!data || data.length === 0) break
    all.push(...data)
    if (data.length < 1000) break
  }
  return all
}

// Auto-complete an entire draft (mock testing): fills every remaining pick
// with the same bestAvailable logic autopick uses, then activates the league.
async function runInstantDraft(league, teams) {
  let order = league.draft_order
  if (!order || order.length === 0) {
    order = teams.map(t => t.id)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const { error } = await supabase.from('leagues')
      .update({ draft_order: order }).eq('id', league.id)
    if (error) throw error
  }
  const players = await loadAllPlayers()
  const pById = Object.fromEntries(players.map(p => [p.id, p]))
  const { data: existing, error: exErr } = await supabase
    .from('draft_picks').select('*').eq('league_id', league.id)
  if (exErr) throw exErr
  const drafted = new Set((existing || []).map(p => p.player_id))
  const byTeam = {}
  ;(existing || []).forEach(p => {
    const pl = pById[p.player_id]
    if (pl) (byTeam[p.team_id] = byTeam[p.team_id] || []).push(pl)
  })
  const numTeams = order.length
  const total = TOTAL_ROUNDS * numTeams
  const rows = []
  for (let n = (existing || []).length; n < total; n++) {
    const teamId = order[slotForPick(n, numTeams)]
    const teamPicks = byTeam[teamId] = byTeam[teamId] || []
    const choice = bestAvailable(players, drafted, teamPicks)
    if (!choice) break
    drafted.add(choice.id)
    teamPicks.push(choice)
    rows.push({
      league_id: league.id, team_id: teamId, player_id: choice.id,
      round: Math.floor(n / numTeams) + 1, pick_number: n + 1,
    })
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from('draft_picks').insert(rows.slice(i, i + 200))
    if (error) throw error
  }
  const { error: upErr } = await supabase.from('leagues').update({
    current_pick: total, status: 'active', pick_deadline: null, paused: false,
  }).eq('id', league.id)
  if (upErr) throw upErr
  return rows.length
}

// ============================================================
// ERROR BOUNDARY — readable crash screen instead of a white void
// ============================================================
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (this.state.err) {
      return (
        <div style={{ fontFamily: 'Archivo, sans-serif', background: '#0E121A', color: '#E7E7E9',
          minHeight: '100vh', padding: '15vh 24px 0', textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>Something broke 🏈</h1>
          <p style={{ color: '#8B8586', maxWidth: 520, margin: '0 auto 8px', fontSize: 14 }}>
            Screenshot this and send it to the commissioner:
          </p>
          <pre style={{ color: '#FF5A5A', fontSize: 12, whiteSpace: 'pre-wrap', maxWidth: 640,
            margin: '0 auto 24px', textAlign: 'left', background: '#151A25', padding: 14, borderRadius: 8 }}>
            {String(this.state.err?.message || this.state.err)}
          </pre>
          <button onClick={() => window.location.reload()}
            style={{ background: '#F85E32', color: '#0E121A', border: 'none', borderRadius: 6,
              padding: '12px 24px', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
            Reload the app
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

// ============================================================
// APP
// ============================================================
export default function AppRoot() {
  return <ErrorBoundary><App /></ErrorBoundary>
}

function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [realTeam, setRealTeam] = useState(null)
  const [realLeague, setRealLeague] = useState(null)
  const [mockTeam, setMockTeam] = useState(null)
  const [mockLeague, setMockLeague] = useState(null)
  const [view, setView] = useState('home') // 'home' | 'mock'
  const [menuOpen, setMenuOpen] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [tradeCount, setTradeCount] = useState(0)
  useEffect(() => {
    const onTrades = e => setTradeCount(e.detail || 0)
    window.addEventListener('bolff-trades', onTrades)
    return () => window.removeEventListener('bolff-trades', onTrades)
  }, [])

  // The drawer lives above LeagueView in the tree, so nav requests travel by
  // a window event that LeagueView listens for. Keeps tab state where it is.
  const goTo = (key) => {
    window.dispatchEvent(new CustomEvent('bolff-nav', { detail: key }))
    setMenuOpen(false)
  }
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('bolff_theme') || 'dark' } catch { return 'dark' }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('bolff_theme', theme) } catch { /* ignore */ }
  }, [theme])
  const toggleTheme = () => setTheme(t => (t === 'dark' ? 'light' : 'dark'))

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(SW_PATH).catch(err =>
        console.warn('Service worker registration failed:', err))
    }
  }, [])

  useEffect(() => {
    const tag = document.createElement('style')
    tag.textContent = CSS
    document.head.appendChild(tag)
    return () => tag.remove()
  }, [])

  useEffect(() => {
    // Stash an invite code from the URL (?join=ABC123) — the Google OAuth
    // round-trip strips query params, so it must survive in localStorage.
    try {
      const code = new URLSearchParams(window.location.search).get('join')
      if (code && /^[A-Za-z0-9]{6}$/.test(code)) {
        localStorage.setItem('bolff_join', code.toUpperCase())
      }
    } catch { /* ignore */ }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const loadMyLeagues = useCallback(async () => {
    if (!session) return
    const { data: myTeams } = await supabase
      .from('teams')
      .select('*, leagues(*)')
      .eq('user_id', session.user.id)
    let real = null, mock = null
    ;(myTeams || []).forEach(t => {
      if (t.leagues?.is_mock) mock = t
      else real = t
    })
    setRealTeam(real); setRealLeague(real?.leagues || null)
    setMockTeam(mock); setMockLeague(mock?.leagues || null)
    if (!mock && view === 'mock') setView('home')
    // A mock draft mid-flight needs this (admin) client driving the bots —
    // route straight back into it after any refresh so it never silently stalls.
    if (mock?.leagues?.status === 'drafting') setView('mock')
  }, [session]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadMyLeagues() }, [loadMyLeagues])

  const handleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: APP_URL },
    })
  }
  const handleLogout = async () => {
    await supabase.auth.signOut()
    setRealTeam(null); setRealLeague(null); setMockTeam(null); setMockLeague(null)
  }

  if (loading) return <div className="app"><div className="main">Loading…</div></div>

  const isAdmin = session?.user?.email === ADMIN_EMAIL
  const navLeague = view === 'mock' ? mockLeague : realLeague

  return (
    <div className="app">
      {session && (
        <header className="header">
          <div className="logo-wrap">
            <span className="logo-badge"><img className="logo-img" src={LOGO_URL} alt="BOL Agency" /></span>
            <span className="display logo"><span>FANTASY</span> FOOTBALL</span>
          </div>
          <div className="user">
            <button className="hamburger ham-wrap" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              ☰{tradeCount > 0 && <span className="nav-badge ham-badge">{tradeCount}</span>}
            </button>
          </div>
        </header>
      )}

      {session && showSetup && (
        <SetupSheet session={session} onClose={() => setShowSetup(false)} />
      )}
      {session && menuOpen && <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} />}
      {session && (
        <aside className={`drawer ${menuOpen ? 'open' : ''}`} aria-hidden={!menuOpen}>
          <div className="drawer-bar">
            <span className="drawer-bar-title">Menu</span>
            <button className="drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">✕</button>
          </div>

          <div className="drawer-scroll">
            <div className="drawer-who">
              <div className="drawer-name">{session.user.user_metadata?.full_name || session.user.email}</div>
              <div className="drawer-mail">{session.user.email}</div>
            </div>

            {navLeague && (
              <>
                <p className="drawer-label">Go to</p>
                {[
                  ...(navLeague.status === 'drafting' || navLeague.status === 'locked'
                    ? [['draft', 'Draft room', 'draft']] : []),
                  ...(navLeague.status === 'active' ? [
                    ['home', 'League', 'league'],
                    ['team', 'My team', 'team'],
                    ['scores', 'Matchup', 'matchup'],
                    ['players', 'Free agents', 'players'],
                    ['trades', 'Trades', 'matchup'],
                    ['standings', 'Standings', 'league'],
                    ['feed', 'Feed', 'feed'],
                  ] : [['home', 'League', 'league'], ['feed', 'Feed', 'feed']]),
                ].map(([key, label, icon]) => (
                  <button key={key} className="drawer-item nav" onClick={() => goTo(key)}>
                    <NavIcon name={icon} size={19} />
                    <span>{label}</span>
                    {key === 'trades' && tradeCount > 0 && (
                      <span className="nav-badge" style={{ marginLeft: 'auto' }}>{tradeCount}</span>
                    )}
                  </button>
                ))}
                <hr className="drawer-rule" />
              </>
            )}

            <p className="drawer-label">Settings</p>
            <button className="drawer-item" onClick={() => { setMenuOpen(false); setShowSetup(true) }}>
              <span className="drawer-emoji">📲</span><span>Add to home screen &amp; alerts</span>
            </button>
            <button className="drawer-item" onClick={toggleTheme}>
              <span className="drawer-emoji">{theme === 'dark' ? '☀️' : '🌙'}</span>
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </button>
            {isAdmin && mockLeague && (
              <button className="drawer-item" onClick={() => { setView(view === 'mock' ? 'home' : 'mock'); setMenuOpen(false) }}>
                <span className="drawer-emoji">{view === 'mock' ? '←' : '🧪'}</span>
                <span>{view === 'mock' ? 'Back to real league' : 'Mock draft'}</span>
              </button>
            )}
          </div>

          <button className="drawer-item danger" onClick={() => { setMenuOpen(false); handleLogout() }}>
            Sign out
          </button>
        </aside>
      )}

      <div className="main">
        {!session && (
          <>
            <button className="btn btn-sm btn-ghost" onClick={toggleTheme}
              style={{ position: 'fixed', top: 14, right: 16, zIndex: 30 }}
              title="Toggle light/dark" aria-label="Toggle light/dark mode">
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            <LoginScreen onLogin={handleLogin} />
          </>
        )}

        {session && view === 'mock' && mockLeague && (
          <LeagueView
            key={mockLeague.id}
            session={session}
            leagueId={mockLeague.id}
            initialLeague={mockLeague}
            myTeamId={mockTeam?.id}
            isAdmin={isAdmin}
            isMock
            onExitMock={async () => { setView('home'); await loadMyLeagues() }}
            reloadTop={loadMyLeagues}
          />
        )}

        {session && view === 'home' && !realTeam && (
          <Lobby session={session} isAdmin={isAdmin} onDone={loadMyLeagues}
            mockLeague={mockLeague} onEnterMock={() => setView('mock')} />
        )}
        {session && view === 'home' && realTeam && realLeague && (
          <LeagueView
            key={realLeague.id}
            session={session}
            leagueId={realLeague.id}
            initialLeague={realLeague}
            myTeamId={realTeam.id}
            isAdmin={isAdmin}
            isMock={false}
            onEnterMock={() => setView('mock')}
            reloadTop={loadMyLeagues}
          />
        )}
      </div>

      <div className="footer">BOL Agency · {CURRENT_SEASON} Season · {BUILD}</div>
    </div>
  )
}

// ============================================================
// NAV ICONS
// ============================================================
const NavIcon = ({ name, size = 27 }) => {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }
  switch (name) {
    case 'league': return (
      <svg {...common}><path d="M6 3h12v5a6 6 0 0 1-12 0V3Z" /><path d="M6 5H3v2a3 3 0 0 0 3 3" />
        <path d="M18 5h3v2a3 3 0 0 1-3 3" /><path d="M12 14v4" /><path d="M8 21h8" /></svg>
    )
    case 'team': return (
      <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
    )
    case 'matchup': return (
      <svg {...common}><path d="M4 5v14" /><path d="M20 5v14" /><path d="M8 9l4 3-4 3" /><path d="M16 9l-4 3 4 3" /></svg>
    )
    case 'players': return (
      <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /><path d="M11 8v6" /><path d="M8 11h6" /></svg>
    )
    case 'feed': return (
      <svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" /></svg>
    )
    case 'draft': return (
      <svg {...common}><path d="M12 2v6" /><circle cx="12" cy="14" r="8" /><path d="m9 14 2 2 4-4" /></svg>
    )
    default: return null
  }
}

// ============================================================
// LOGIN
// ============================================================
function LoginScreen({ onLogin }) {
  return (
    <div className="login-hero">
      <span className="logo-badge login-logo"><img className="logo-img" src={LOGO_URL} alt="BOL Fantasy Football" /></span>
      <h1 className="display">BOL<br /><span className="accent">FANTASY</span><br />FOOTBALL</h1>
      <p>10 teams. Half-PPR scoring. One office champion. Sign in with Google to claim your spot.</p>
      <button className="btn btn-primary" onClick={onLogin}>Sign in with Google</button>
    </div>
  )
}

// ============================================================
// LOBBY
// ============================================================
function Lobby({ session, isAdmin, onDone, mockLeague, onEnterMock }) {
  const [joinCode, setJoinCode] = useState(() => {
    try { return localStorage.getItem('bolff_join') || '' } catch { return '' }
  })
  const [teamName, setTeamName] = useState('')
  const [leagueName, setLeagueName] = useState('BOL Fantasy Football')
  const [adminTeamName, setAdminTeamName] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState(null) // { league, members } when a valid code is typed

  useEffect(() => {
    const code = joinCode.trim().toUpperCase()
    if (code.length !== 6) { setInvite(null); return }
    let cancelled = false
    ;(async () => {
      const { data: lg } = await supabase.from('leagues').select('*')
        .eq('join_code', code).maybeSingle()
      if (cancelled || !lg) { if (!cancelled) setInvite(null); return }
      const { data: members } = await supabase.from('teams')
        .select('user_name, team_name, user_id').eq('league_id', lg.id)
        .order('created_at', { ascending: true })
      const commish = (members || []).find(m => m.user_id === lg.admin_id)
      if (!cancelled) setInvite({ league: lg, members: members || [], commish: commish?.user_name || null })
    })()
    return () => { cancelled = true }
  }, [joinCode])

  const displayName =
    session.user.user_metadata?.full_name?.split(' ')[0] || session.user.email

  const createLeague = async () => {
    if (!adminTeamName.trim()) { setMsg({ t: 'err', v: 'Name your team first.' }); return }
    setBusy(true); setMsg(null)
    const { data: lg, error } = await supabase
      .from('leagues')
      .insert({
        name: leagueName.trim() || 'BOL Fantasy Football',
        join_code: makeJoinCode(),
        admin_id: session.user.id,
        season: CURRENT_SEASON,
        status: 'setup',
      })
      .select().single()
    if (error) { setMsg({ t: 'err', v: error.message }); setBusy(false); return }
    const { error: tErr } = await supabase.from('teams').insert({
      league_id: lg.id, user_id: session.user.id,
      user_name: displayName, team_name: adminTeamName.trim(),
    })
    if (tErr) { setMsg({ t: 'err', v: tErr.message }); setBusy(false); return }
    setBusy(false); onDone()
  }

  const joinLeague = async () => {
    const code = joinCode.trim().toUpperCase()
    if (code.length !== 6) { setMsg({ t: 'err', v: 'Join codes are 6 characters.' }); return }
    if (!teamName.trim()) { setMsg({ t: 'err', v: 'Name your team first.' }); return }
    setBusy(true); setMsg(null)
    const { data: lg } = await supabase
      .from('leagues').select('*')
      .eq('join_code', code)
      .maybeSingle()
    if (!lg) { setMsg({ t: 'err', v: 'No league found with that code.' }); setBusy(false); return }
    if (lg.status !== 'setup') { setMsg({ t: 'err', v: 'This league is locked — joining is closed.' }); setBusy(false); return }
    const { count } = await supabase
      .from('teams').select('id', { count: 'exact', head: true })
      .eq('league_id', lg.id)
    if ((count || 0) >= MAX_TEAMS) { setMsg({ t: 'err', v: `League is full (${MAX_TEAMS} teams).` }); setBusy(false); return }
    const { error: tErr } = await supabase.from('teams').insert({
      league_id: lg.id, user_id: session.user.id,
      user_name: displayName, team_name: teamName.trim(),
    })
    if (tErr) {
      setMsg({ t: 'err', v: tErr.message.includes('duplicate') ? 'You already have a team in this league.' : tErr.message })
      setBusy(false); return
    }
    try { localStorage.removeItem('bolff_join') } catch { /* ignore */ }
    setBusy(false); onDone()
  }

  return (
    <>
      {mockLeague && (
        <div className="card mock-card">
          <h2>Mock league</h2>
          <p className="sub">You're in a practice league. It auto-opens when the draft starts, or enter now.</p>
          <button className="btn btn-mock btn-sm" onClick={onEnterMock}>Enter mock league</button>
        </div>
      )}
      <div className="card">
        <h2>Join the League</h2>
        <p className="sub">Got a join code from the commissioner? Enter it below.</p>
        <div className="field" style={{ marginBottom: 10 }}>
          <input className="input code" placeholder="JOIN CODE" maxLength={6}
            value={joinCode} onChange={e => setJoinCode(e.target.value)} />
        </div>

        {invite ? (
          <div className="invite-card">
            <p className="adv-label" style={{ margin: '4px 0 2px' }}>
              You have been invited{invite.league.is_mock && <span className="pill mock" style={{ marginLeft: 8 }}>mock · practice</span>}
            </p>
            <h2 style={{ fontSize: 28, marginBottom: 4 }}>{invite.league.name}</h2>
            <p className="sub" style={{ marginBottom: 12 }}>
              {invite.commish ? `${invite.commish} invited you to the ${invite.league.season || CURRENT_SEASON} season.` : `Join the ${invite.league.season || CURRENT_SEASON} season.`}
              {invite.league.draft_at && ` Draft night is ${new Date(invite.league.draft_at).toLocaleString(undefined,
                { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`}
            </p>
            <div className="stat-strip" style={{ marginTop: 4 }}>
              <div><span className="dt-label">Format</span><b style={{ fontSize: 13 }}>Snake · 16 RDS</b></div>
              <div><span className="dt-label">Scoring</span><b style={{ fontSize: 13 }}>Half-PPR</b></div>
              <div><span className="dt-label">Teams</span><b style={{ fontSize: 13 }}>{invite.members.length} of {MAX_TEAMS}</b></div>
              <div><span className="dt-label">Buy-in</span><b style={{ fontSize: 13 }}>Pride only</b></div>
            </div>
            {invite.members.length > 0 && (
              <>
                <p className="adv-label" style={{ marginTop: 14 }}>In the league</p>
                <div className="member-chips">
                  {invite.members.slice(0, 8).map((m, i) => <span key={i} className="member-chip">{m.user_name}</span>)}
                  {invite.members.length > 8 && <span className="member-chip">+{invite.members.length - 8} more</span>}
                </div>
              </>
            )}
            <div className="field" style={{ marginTop: 14 }}>
              <input className="input" placeholder="Name your team" maxLength={40}
                value={teamName} onChange={e => setTeamName(e.target.value)} />
              <button className="btn btn-primary" disabled={busy} onClick={joinLeague}>
                {invite.members.length >= MAX_TEAMS - 1 ? 'CLAIM THE LAST SPOT' : 'CLAIM YOUR SPOT'}
              </button>
            </div>
          </div>
        ) : joinCode.trim().length === 6 ? (
          <p className="msg err">No league found with that code — double-check it.</p>
        ) : null}
      </div>

      {isAdmin && (
        <div className="card admin-card">
          <h2>Commissioner: Create the League</h2>
          <p className="sub">Creates the league and generates a join code to share with the office.</p>
          <div className="field" style={{ marginBottom: 10 }}>
            <input className="input" placeholder="League name" maxLength={60}
              value={leagueName} onChange={e => setLeagueName(e.target.value)} />
          </div>
          <div className="field">
            <input className="input" placeholder="Your team name" maxLength={40}
              value={adminTeamName} onChange={e => setAdminTeamName(e.target.value)} />
            <button className="btn btn-turf" disabled={busy} onClick={createLeague}>Create league</button>
          </div>
        </div>
      )}

      {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}
    </>
  )
}

// ============================================================
// LEAGUE VIEW — loads live league + teams, routes to home or draft
// ============================================================
function LeagueView({ session, leagueId, initialLeague, myTeamId, isAdmin, isMock, onEnterMock, onExitMock, reloadTop }) {
  const [league, setLeague] = useState(initialLeague)
  const [teams, setTeams] = useState([])
  const [tab, setTab] = useState('home')
  const finalizedRef = useRef(false)
  const scheduledRef = useRef(false)

  // Self-healing roster finalizer: whenever the admin loads an ACTIVE league
  // whose week-1 rosters are missing, rebuild them from the draft picks.
  // (Lives here — not in DraftRoom — because DraftRoom unmounts the instant
  // the final pick flips the league to 'active'.)
  useEffect(() => {
    if (!league || league.status !== 'active' || teams.length === 0) return
    const amAdmin = isAdmin || league.admin_id === session.user.id || isCoAdmin(league, session.user.id)
    if (!amAdmin || finalizedRef.current) return
    ;(async () => {
      const { count } = await supabase
        .from('rosters').select('id', { count: 'exact', head: true })
        .eq('league_id', league.id).eq('week', 1)
      if ((count || 0) > 0) { finalizedRef.current = true; return }
      const { data: picks } = await supabase
        .from('draft_picks').select('*').eq('league_id', league.id)
      if (!picks || picks.length === 0) return
      finalizedRef.current = true
      // fetch drafted players (in chunks — .in() has practical size limits)
      const ids = [...new Set(picks.map(p => p.player_id))]
      const playersById = {}
      for (let i = 0; i < ids.length; i += 300) {
        const { data: ps } = await supabase
          .from('players').select('*').in('id', ids.slice(i, i + 300))
        ;(ps || []).forEach(p => { playersById[p.id] = p })
      }
      const rows = []
      teams.forEach(team => {
        const teamPlayers = picks
          .filter(p => p.team_id === team.id)
          .map(p => playersById[p.player_id])
          .filter(Boolean)
          .sort((a, b) => (a.adp ?? 1e9) - (b.adp ?? 1e9))
        autoAssignSlots(teamPlayers).forEach(({ player_id, slot }) => {
          rows.push({ league_id: league.id, team_id: team.id, player_id, slot, week: 1 })
        })
      })
      for (let i = 0; i < rows.length; i += 200) {
        await supabase.from('rosters').insert(rows.slice(i, i + 200))
      }

      // Auto-generate the season schedule so week 1 matchups exist without
      // the commissioner having to remember a button after draft night.
      // Only build the schedule once the FULL team list is loaded. Without this
      // the effect can fire mid-load and generate a schedule for a subset of
      // teams — which is how a league ends up with several partial schedules.
      const expectedTeams = (league.draft_order || []).length
      if (scheduledRef.current) return
      if (expectedTeams === 0 || teams.length !== expectedTeams) return
      scheduledRef.current = true
      const { count: muCount } = await supabase
        .from('matchups').select('id', { count: 'exact', head: true })
        .eq('league_id', league.id)
      if ((muCount || 0) === 0 && teams.length >= 2) {
        const schedule = roundRobin(teams.map(t => t.id), 13)
        const muRows = []
        schedule.forEach(({ week, pairs }) => {
          pairs.forEach(([home, away]) => {
            muRows.push({ league_id: league.id, week, home_team_id: home, away_team_id: away })
          })
        })
        for (let i = 0; i < muRows.length; i += 200) {
          await supabase.from('matchups').insert(muRows.slice(i, i + 200))
        }
      }
    })()
  }, [league?.status, league?.id, teams.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Trade processor: accepted trades are executed by the admin's client
  // (RLS only lets the admin write both teams' rosters). Runs on load and
  // whenever a trade row changes.
  const [tradeTick, setTradeTick] = useState(0)
  const [pendingTrades, setPendingTrades] = useState(0)
  useEffect(() => {
    let mounted = true
    ;(async () => {
      const tid = myTeamId || teams.find(t => t.user_id === session.user.id)?.id
      if (!tid) return
      const { count } = await supabase.from('trades')
        .select('id', { count: 'exact', head: true })
        .eq('league_id', leagueId).eq('to_team_id', tid).eq('status', 'pending')
      if (mounted) {
        setPendingTrades(count || 0)
        window.dispatchEvent(new CustomEvent('bolff-trades', { detail: count || 0 }))
      }
    })()
    return () => { mounted = false }
  }, [leagueId, myTeamId, teams, session.user.id, tradeTick])

  useEffect(() => {
    const channel = supabase
      .channel(`trades-${leagueId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'trades', filter: `league_id=eq.${leagueId}` },
        () => setTradeTick(t => t + 1))
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [leagueId])

  useEffect(() => {
    if (!league || league.status !== 'active') return
    const amAdmin = isAdmin || league.admin_id === session.user.id || isCoAdmin(league, session.user.id)
    if (!amAdmin) return
    ;(async () => {
      const { data: accepted } = await supabase
        .from('trades').select('*')
        .eq('league_id', league.id).eq('status', 'accepted')
      for (const tr of (accepted || [])) {
        try {
          const week = league.current_week || 1
          const give = tr.from_player_ids || []   // proposer sends these
          const get = tr.to_player_ids || []      // proposer receives these
          const involved = [...give, ...get]
          const { data: rows } = await supabase
            .from('rosters').select('*')
            .eq('league_id', league.id).eq('week', week)
            .in('player_id', involved)
          const fromRows = (rows || []).filter(r => r.team_id === tr.from_team_id && give.includes(r.player_id))
          const toRows = (rows || []).filter(r => r.team_id === tr.to_team_id && get.includes(r.player_id))
          if (fromRows.length !== give.length || toRows.length !== get.length) {
            await supabase.from('trades').update({ status: 'rejected' }).eq('id', tr.id)
            continue // rosters changed since acceptance — void the trade
          }
          const { data: ps } = await supabase.from('players').select('*').in('id', involved)
          const pById = Object.fromEntries((ps || []).map(p => [p.id, p]))
          const assign = (incomingIds, vacatedSlots) => {
            const slots = [...vacatedSlots]
            const out = []
            const remaining = [...incomingIds]
            // legal-first greedy, then force into whatever's left
            for (const slot of [...slots]) {
              const idx = remaining.findIndex(pid => slotAccepts(pById[pid]?.position, slot))
              if (idx >= 0) {
                out.push({ player_id: remaining.splice(idx, 1)[0], slot })
                slots.splice(slots.indexOf(slot), 1)
              }
            }
            remaining.forEach((pid, i) => out.push({ player_id: pid, slot: slots[i] }))
            return out
          }
          const fromSlots = fromRows.map(r => r.slot)
          const toSlots = toRows.map(r => r.slot)
          const ids = [...fromRows, ...toRows].map(r => r.id)
          await supabase.from('rosters').delete().in('id', ids)
          const inserts = [
            ...assign(get, fromSlots).map(a => ({
              league_id: league.id, team_id: tr.from_team_id, player_id: a.player_id, slot: a.slot, week,
            })),
            ...assign(give, toSlots).map(a => ({
              league_id: league.id, team_id: tr.to_team_id, player_id: a.player_id, slot: a.slot, week,
            })),
          ]
          const { error: insErr } = await supabase.from('rosters').insert(inserts)
          if (insErr) throw insErr
          await supabase.from('trades').update({ status: 'processed' }).eq('id', tr.id)
          const nameOf = pid => pById[pid]?.name || pid
          await supabase.from('transactions').insert({
            league_id: league.id, team_id: tr.from_team_id, type: 'trade',
            detail: {
              summary: `${teams.find(t => t.id === tr.from_team_id)?.team_name || '?'} traded ` +
                `${give.map(nameOf).join(', ')} to ` +
                `${teams.find(t => t.id === tr.to_team_id)?.team_name || '?'} for ${get.map(nameOf).join(', ')}`,
            },
          })
        } catch (e) { console.error('trade processing failed', e) }
      }
    })()
  }, [league?.status, league?.id, league?.current_week, tradeTick, teams]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let mounted = true
    const loadLeague = async () => {
      const { data } = await supabase.from('leagues').select('*').eq('id', leagueId).maybeSingle()
      if (mounted && data) setLeague(data)
    }
    const loadTeams = async () => {
      const { data } = await supabase
        .from('teams').select('*')
        .eq('league_id', leagueId)
        .order('created_at', { ascending: true })
      if (mounted) setTeams(data || [])
    }
    loadLeague(); loadTeams()
    const channel = supabase
      .channel(`league-${leagueId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'leagues', filter: `id=eq.${leagueId}` }, loadLeague)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'teams', filter: `league_id=eq.${leagueId}` }, loadTeams)
      .subscribe()
    return () => { mounted = false; supabase.removeChannel(channel) }
  }, [leagueId])

  // Nav requests from the drawer (which sits above this component in the tree)
  useEffect(() => {
    const onNav = e => { if (e.detail) setTab(e.detail) }
    window.addEventListener('bolff-nav', onNav)
    return () => window.removeEventListener('bolff-nav', onNav)
  }, [])

  // The draft room is just another tab value ('draft') so tab clicks always win.
  // NOTE: this hook must stay ABOVE the early return below — React requires the
  // same number of hooks on every render.
  useEffect(() => {
    if (league?.status === 'drafting') setTab('draft')
    else if (league?.status === 'locked') setTab('home')
  }, [league?.status])

  if (!league) return <p>Loading league…</p>

  // If myTeamId is null (e.g. non-admin just joined a mock and app state
  // hasn't refreshed yet), find their team from the live teams array.
  const resolvedTeamId = myTeamId ||
    teams.find(t => t.user_id === session.user.id)?.id || null

  const isLeagueAdmin = isAdmin || league.admin_id === session.user.id || isCoAdmin(league, session.user.id)
  const drafting = league.status === 'drafting'
  const active = league.status === 'active'
  const preDraft = league.status === 'setup' || league.status === 'locked'

  return (
    <>
      {isMock && (
        <div className="mock-banner">
          MOCK DRAFT MODE — practice league, only visible to the commissioner. Nothing here touches the real league.
        </div>
      )}

      {(active || preDraft) && (
        <div className="tabs top-tabs">
          <button className={`tab ${tab === 'home' ? 'on' : ''}`} onClick={() => setTab('home')}>League</button>
          <button className={`tab ${tab === 'team' ? 'on' : ''}`} onClick={() => setTab('team')}>
            Team{pendingTrades > 0 && <span className="nav-badge">{pendingTrades}</span>}
          </button>
          <button className={`tab ${tab === 'scores' ? 'on' : ''}`} onClick={() => setTab('scores')}>Matchup</button>
          <button className={`tab ${tab === 'players' ? 'on' : ''}`} onClick={() => setTab('players')}>Players</button>
          <button className={`tab ${tab === 'trades' ? 'on' : ''}`} onClick={() => setTab('trades')}>
            Trades{pendingTrades > 0 && <span className="nav-badge">{pendingTrades}</span>}
          </button>
          <button className={`tab ${tab === 'standings' ? 'on' : ''}`} onClick={() => setTab('standings')}>Standings</button>
          <button className={`tab ${tab === 'feed' ? 'on' : ''}`} onClick={() => setTab('feed')}>Feed</button>
          {(drafting || league.status === 'locked') && (
            <button className={`tab ${tab === 'draft' ? 'on' : ''}`}
              onClick={() => setTab('draft')}>
              🏈 Draft room
            </button>
          )}
        </div>
      )}

      {(active || preDraft || drafting) && (
        <nav className="bottom-nav">
          {(drafting || league.status === 'locked') ? (
            [['draft', 'Draft', 'draft'], ['home', 'League', 'league'], ['feed', 'Feed', 'feed']]
              .map(([key, label, icon]) => (
                <button key={key} className={`bn-item ${tab === key ? 'on' : ''}`} onClick={() => setTab(key)}>
                  <NavIcon name={icon} />
                  <span>{label}</span>
                </button>
              ))
          ) : [
            ['home', 'League', 'league'], ['team', 'Team', 'team'], ['scores', 'Matchup', 'matchup'],
            ['players', 'Players', 'players'], ['feed', 'Feed', 'feed'],
          ].map(([key, label, icon]) => (
            <button key={key} className={`bn-item ${tab === key ? 'on' : ''}`} onClick={() => setTab(key)}>
              <span className="bn-ico"><NavIcon name={icon} /></span>
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {(drafting || league.status === 'locked') && tab !== 'draft' && (
        <div className="draft-peek-banner" onClick={() => setTab('draft')}>
          <span>{drafting ? '🏈 DRAFT IN PROGRESS — tap to return' : '📋 DRAFT ROOM IS OPEN — tap to build your queue'}</span>
          {(() => {
            const onId = league.draft_order?.[
              (() => { const n = league.current_pick ?? 0; const nt = league.draft_order?.length || teams.length; const r = Math.floor(n/nt); return r%2===0 ? n%nt : nt-1-n%nt })()
            ]
            const t = teams.find(t => t.id === onId)
            return t ? <span className="dt-sub">On the clock: {t.team_name}</span> : null
          })()}
        </div>
      )}
      {(drafting || league.status === 'locked') && tab === 'draft' ? (
        <DraftRoom
          session={session}
          league={league}
          teams={teams}
          myTeamId={resolvedTeamId}
          isLeagueAdmin={isLeagueAdmin}
          isMock={isMock}
          previewMode={!drafting}
        />
      ) : active && tab === 'team' ? (
        <TeamPage2
          league={league}
          teams={teams}
          myTeamId={resolvedTeamId}
          isLeagueAdmin={isLeagueAdmin}
        />
      ) : active && tab === 'scores' ? (
        <Scoreboard
          league={league}
          teams={teams}
          myTeamId={resolvedTeamId}
          isLeagueAdmin={isLeagueAdmin}
        />
      ) : active && tab === 'players' ? (
        <FreeAgents
          league={league}
          teams={teams}
          myTeamId={resolvedTeamId}
          isLeagueAdmin={isLeagueAdmin}
        />
      ) : active && tab === 'trades' ? (
        <TradesPanel league={league} teams={teams} myTeamId={resolvedTeamId} />
      ) : active && tab === 'standings' ? (
        <Standings league={league} teams={teams} myTeamId={resolvedTeamId} isLeagueAdmin={isLeagueAdmin} />
      ) : (active || preDraft || drafting) && tab === 'feed' ? (
        <FeedScreen league={league} teams={teams} myTeamId={resolvedTeamId} session={session} />
      ) : (preDraft || drafting) && tab !== 'home' ? (
        <ComingSoon tab={tab} league={league} onHome={() => setTab('home')} />
      ) : (
        <LeagueHome
          league={league}
          teams={teams}
          myTeamId={resolvedTeamId}
          isLeagueAdmin={isLeagueAdmin}
          isMock={isMock}
          session={session}
          onEnterMock={onEnterMock}
          onExitMock={onExitMock}
          reloadTop={reloadTop}
          setTab={setTab}
          pendingTrades={pendingTrades}
        />
      )}
    </>
  )
}

// ============================================================
// LEAGUE HOME
// ============================================================
function LeagueHome({ league, teams, myTeamId, isLeagueAdmin, isMock, session, onEnterMock, onExitMock, reloadTop, setTab, pendingTrades = 0 }) {
  const [renaming, setRenaming] = useState(false)
  const [newName, setNewName] = useState('')
  const [renameBusy, setRenameBusy] = useState(false)

  const saveRename = async () => {
    const name = newName.trim()
    if (!name || renameBusy) return
    setRenameBusy(true)
    const { error } = await supabase.from('teams')
      .update({ team_name: name.slice(0, 40) }).eq('id', myTeamId)
    if (!error) setRenaming(false)
    else window.alert(`Rename failed: ${error.message}`)
    setRenameBusy(false)
  }

  return (
    <>
      {league.status === 'active' && (
        <ChampionBanner league={league} teams={teams} myTeamId={myTeamId}
          isLeagueAdmin={isLeagueAdmin} session={session} />
      )}
      {league.status === 'active' && (
        <PlayoffBracket league={league} teams={teams} myTeamId={myTeamId} />
      )}
      {league.status === 'active' && (
        <DashboardHero league={league} teams={teams} myTeamId={myTeamId} onFix={() => setTab && setTab('team')} onStandings={() => setTab && setTab('standings')} />
      )}
      {league.status === 'active' && (
        <WeekSchedule league={league} myTeamId={myTeamId} />
      )}
      {pendingTrades > 0 && (
        <div className="alert-banner" style={{ marginTop: 0, marginBottom: 16 }}>
          <span>
            <b>TRADE OFFER</b> — you have {pendingTrades} pending offer{pendingTrades > 1 ? 's' : ''} waiting on a response.
          </span>
          <button className="btn btn-xs btn-primary" onClick={() => setTab && setTab('trades')}>REVIEW</button>
        </div>
      )}
      {league.status === 'active' && (
        <DraftGrades league={league} teams={teams} myTeamId={myTeamId}
          isLeagueAdmin={isLeagueAdmin} session={session} />
      )}
      {(league.status === 'setup' || league.status === 'locked') && !isMock && (
        <>
          <DraftCountdown league={league} teams={teams} />
          {league.draft_order && (
            <DraftOrderCard league={league} teams={teams} myTeamId={myTeamId} />
          )}
        </>
      )}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 36 }}>{league.name}</h2>
            <span className={`pill ${isMock ? 'mock' : league.status}`}>{isMock ? `mock · ${league.status}` : league.status}</span>
          </div>
          {isLeagueAdmin && (
            <div style={{ textAlign: 'right' }}>
              <p className="sub" style={{ marginBottom: 6 }}>
                {isMock ? 'Test accounts join with:' : 'Share this code:'}
              </p>
              <div className="code-chip">{league.join_code}</div>
              <div>
                {!isMock && (
                <button className="btn btn-xs btn-ghost" style={{ marginTop: 6 }}
                  onClick={async () => {
                    const msg = `🏈 ${league.name} — claim your spot!\n` +
                      `${APP_URL}?join=${league.join_code}\n` +
                      `Sign in with Google and you're in.` +
                      (league.draft_at ? ` Draft night: ${new Date(league.draft_at).toLocaleString(undefined,
                        { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.` : '')
                    try {
                      await navigator.clipboard.writeText(msg)
                      window.alert('Invite copied — paste it in Slack.')
                    } catch { window.prompt('Copy this invite:', msg) }
                  }}>
                  Copy invite message
                </button>
                )}
              </div>
            </div>
          )}
        </div>
        <hr className="divider" />
        <p className="sub">{teams.length} of {MAX_TEAMS} teams in</p>
        <div className="teams-grid">
          {teams.map((t, i) => (
            <div key={t.id} className={`team-slot ${t.id === myTeamId ? 'mine' : ''}`}>
              <div className="num">TEAM {String(i + 1).padStart(2, '0')}{t.id === myTeamId ? ' · YOU' : ''}</div>
              {t.id === myTeamId && renaming ? (
                <div className="field" style={{ marginTop: 4 }}>
                  <input className="input" style={{ minWidth: 0, padding: '7px 10px', fontSize: 13 }}
                    maxLength={40} value={newName} autoFocus
                    onChange={e => setNewName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveRename(); if (e.key === 'Escape') setRenaming(false) }} />
                  <button className="btn btn-xs btn-primary" disabled={renameBusy} onClick={saveRename}>Save</button>
                  <button className="btn btn-xs btn-ghost" onClick={() => setRenaming(false)}>✕</button>
                </div>
              ) : (
                <div className="tname">
                  {t.team_name}
                  {t.id === myTeamId && (
                    <button className="rename-btn" title="Rename your team"
                      onClick={() => { setNewName(t.team_name); setRenaming(true) }}>✎</button>
                  )}
                </div>
              )}
              <div className="uname">{t.user_name}</div>
            </div>
          ))}
          {Array.from({ length: Math.max(0, MAX_TEAMS - teams.length) }).map((_, i) => (
            <div key={`e-${i}`} className="team-slot empty">Open slot</div>
          ))}
        </div>
        {league.status === 'active' && <TransactionsFeed league={league} />}
      </div>

      <RulesCard />

      {(league.status === 'setup' || league.status === 'locked') && !isMock && (
        <PreDraftCoach league={league} teams={teams} myTeamId={myTeamId} />
      )}

      {isLeagueAdmin && (
        <AdminPanel
          league={league}
          teams={teams}
          isMock={isMock}
          session={session}
          onEnterMock={onEnterMock}
          onExitMock={onExitMock}
          reloadTop={reloadTop}
          setTab={setTab}
        />
      )}
    </>
  )
}

// ============================================================
// ADMIN PANEL
// ============================================================
function AdminPanel({ league, teams, isMock, session, onEnterMock, onExitMock, reloadTop, setTab }) {
  const [seedMsg, setSeedMsg] = useState(null)
  const [seeding, setSeeding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [playerCount, setPlayerCount] = useState(null)
  const [mockMsg, setMockMsg] = useState(null)
  const [botCount, setBotCount] = useState('11')

  useEffect(() => {
    supabase.from('players').select('id', { count: 'exact', head: true })
      .then(({ count }) => setPlayerCount(count ?? 0))
  }, [seeding])

  const [draftAtInput, setDraftAtInput] = useState(() => {
    if (!league.draft_at) return ''
    const d = new Date(league.draft_at)
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  })
  const [calUrlInput, setCalUrlInput] = useState(league.calendar_event_url || '')
  const saveCalUrl = async () => {
    const url = calUrlInput.trim()
    if (url && !/^https:\/\//.test(url)) { window.alert('That needs to be a full https:// link.'); return }
    await supabase.from('leagues')
      .update({ calendar_event_url: url || null }).eq('id', league.id)
  }

  const saveDraftAt = async () => {
    if (!draftAtInput) return
    await supabase.from('leagues')
      .update({ draft_at: new Date(draftAtInput).toISOString() }).eq('id', league.id)
  }
  const clearDraftAt = async () => {
    await supabase.from('leagues').update({ draft_at: null }).eq('id', league.id)
    setDraftAtInput('')
  }

  const toggleLock = async () => {
    setBusy(true)
    const next = league.status === 'setup' ? 'locked' : 'setup'
    await supabase.from('leagues').update({ status: next }).eq('id', league.id)
    setBusy(false)
  }

  const randomizeOrder = async () => {
    setBusy(true)
    const ids = teams.map(t => t.id)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    await supabase.from('leagues').update({ draft_order: ids, current_pick: 0 }).eq('id', league.id)
    // Reveal: post the order to the league feed (real league only)
    if (!isMock) {
      const byId = Object.fromEntries(teams.map(t => [t.id, t]))
      const body = ids.map((id, i) =>
        `${i + 1}. ${byId[id]?.team_name || '?'} (${byId[id]?.user_name || '?'})`).join('\n')
      await supabase.from('feed_posts').insert({
        league_id: league.id, user_id: session.user.id,
        user_name: 'Commissioner', team_name: 'DRAFT ORDER REVEAL',
        body: `The draft order is set. Round 1 goes:\n${body}\n(Snake format — round 2 reverses.)`,
      })
    }
    setBusy(false)
  }

  const startDraft = async () => {
    setBusy(true)
    // Verify draft_order includes every current team — if anyone joined after
    // the last randomize (or no order was set at all), rebuild it now so
    // nobody is invisible to the pick engine.
    const teamIds = teams.map(t => t.id)
    const order = league.draft_order || []
    const allPresent = teamIds.length === order.length && teamIds.every(id => order.includes(id))
    let finalOrder = order
    if (!allPresent) {
      finalOrder = [...teamIds]
      for (let i = finalOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[finalOrder[i], finalOrder[j]] = [finalOrder[j], finalOrder[i]]
      }
      await supabase.from('leagues')
        .update({ draft_order: finalOrder }).eq('id', league.id)
    }
    const deadline = new Date(Date.now() + DRAFT_PICK_TIMER * 1000).toISOString()
    // Single atomic update so realtime never delivers 'drafting' with the old order
    await supabase.from('leagues').update({
      draft_order: finalOrder,
      status: 'drafting', current_pick: 0, paused: false, pick_deadline: deadline,
    }).eq('id', league.id)
    setBusy(false)
  }

  const seedPlayers = async () => {
    setSeeding(true)
    setSeedMsg({ t: 'ok', v: 'Fetching player database from Sleeper… (~2MB, may take a moment)' })
    try {
      const res = await fetch('https://api.sleeper.app/v1/players/nfl')
      if (!res.ok) throw new Error(`Sleeper API returned ${res.status}`)
      const all = await res.json()
      const rows = Object.values(all)
        .filter(p =>
          FANTASY_POSITIONS.includes(p.position) &&
          (p.position === 'DEF' ||
            (p.active === true &&
              (p.team != null ||
                (typeof p.search_rank === 'number' && p.search_rank < 9999999)))))
        .map(p => ({
          id: String(p.player_id),
          name: p.position === 'DEF'
            ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || String(p.player_id)
            : p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
          position: p.position,
          nfl_team: p.team || null,
          // DEF entries have no search_rank — give them a synthetic rank so
          // they sort (bottom of board) and are draftable by autopick/bots.
          adp: p.position === 'DEF'
            ? 7000
            : (typeof p.search_rank === 'number' && p.search_rank < 9999999 ? p.search_rank : null),
          status: p.injury_status || (p.active ? 'active' : 'inactive'),
        }))
      const CHUNK = 500
      for (let i = 0; i < rows.length; i += CHUNK) {
        const { error } = await supabase.from('players').upsert(rows.slice(i, i + CHUNK))
        if (error) throw error
        setSeedMsg({ t: 'ok', v: `Upserting… ${Math.min(i + CHUNK, rows.length)} / ${rows.length}` })
      }
      // Retire players who no longer pass Sleeper's draftable filter (cut,
      // retired, or de-ranked since the last seed) — otherwise they linger
      // with stale teams/ranks and stay draftable forever.
      setSeedMsg({ t: 'ok', v: 'Cleaning up cut and retired players…' })
      const freshIds = new Set(rows.map(r => r.id))
      let retired = 0
      for (let from = 0; ; from += 1000) {
        const { data: page, error: pgErr } = await supabase
          .from('players').select('*')
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (pgErr) throw pgErr
        if (!page || page.length === 0) break
        const stale = page
          .filter(p => !freshIds.has(String(p.id)) && (p.nfl_team != null || p.adp != null))
          .map(p => ({ ...p, nfl_team: null, adp: null, status: 'inactive' }))
        if (stale.length > 0) {
          const { error: stErr } = await supabase.from('players')
            .upsert(stale, { onConflict: 'id' })
          if (stErr) throw stErr
          retired += stale.length
        }
        if (page.length < 1000) break
      }
      setSeedMsg({ t: 'ok', v: `Done — ${rows.length} players seeded${retired > 0 ? `, ${retired} cut/retired players removed from the pool` : ''}.` })
    } catch (err) {
      setSeedMsg({ t: 'err', v: `Seed failed: ${err.message}` })
    }
    setSeeding(false)
  }

  // ---------- 2025 SEASON DATA ----------
  const import2025 = async () => {
    setSeeding(true)
    setSeedMsg({ t: 'ok', v: 'Fetching 2025 season stats from Sleeper…' })
    try {
      const res = await fetch('https://api.sleeper.app/v1/stats/nfl/regular/2025')
      if (!res.ok) throw new Error(`Sleeper API returned ${res.status}`)
      const raw = await res.json()

      // Normalize: endpoint may return an object keyed by player_id OR an array of stat rows
      const statPairs = Array.isArray(raw)
        ? raw.map(r => [String(r.player_id ?? r.player?.player_id ?? ''), r.stats ?? r])
        : Object.entries(raw).map(([pid, s]) => [String(pid), s])
      const ptsById = new Map()
      statPairs.forEach(([pid, s]) => {
        // Half-PPR to match league scoring (fall back to standard if absent)
        const pts = s?.pts_half_ppr ?? s?.pts_std
        if (pid && typeof pts === 'number' && pts !== 0) {
          const gp = typeof s?.gp === 'number' && s.gp > 0 ? s.gp : null
          ptsById.set(pid, {
            pts: Math.round(pts * 10) / 10,
            avg: gp ? Math.round((pts / gp) * 10) / 10 : null,
          })
        }
      })
      if (ptsById.size === 0) throw new Error('No usable 2025 stats found in the response.')

      // Postgres checks NOT NULL on the incoming row BEFORE resolving the conflict,
      // so partial-column upserts ({id, pts}) always fail on this table.
      // Instead: read full player rows page by page, merge the 2025 numbers on,
      // and upsert the complete rows.
      let updated = 0
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('players').select('*')
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (error) throw error
        if (!data || data.length === 0) break
        const merged = data
          .filter(p => ptsById.has(String(p.id)))
          .map(p => ({
            ...p,
            last_season_pts: ptsById.get(String(p.id)).pts,
            last_season_avg: ptsById.get(String(p.id)).avg,
          }))
        if (merged.length > 0) {
          const { error: upErr } = await supabase
            .from('players').upsert(merged, { onConflict: 'id' })
          if (upErr) throw upErr
          updated += merged.length
        }
        setSeedMsg({ t: 'ok', v: `Updating… ${updated} players so far` })
        if (data.length < 1000) break
      }
      setSeedMsg({ t: 'ok', v: `Done — 2025 season points imported for ${updated} players.` })
    } catch (err) {
      setSeedMsg({ t: 'err', v: `2025 import failed: ${err.message}` })
    }
    setSeeding(false)
  }

  // ---------- MOCK DRAFT ----------
  const createMock = async () => {
    setBusy(true); setMockMsg({ t: 'ok', v: 'Building mock league…' })
    try {
      const { data: lg, error } = await supabase.from('leagues').insert({
        name: 'MOCK DRAFT (practice)',
        join_code: makeJoinCode(),
        admin_id: session.user.id,
        season: CURRENT_SEASON,
        status: 'setup',
        is_mock: true,
      }).select().single()
      if (error) throw error
      const displayName = session.user.user_metadata?.full_name?.split(' ')[0] || 'Commish'
      const rows = [{
        league_id: lg.id, user_id: session.user.id,
        user_name: displayName, team_name: 'My Mock Team', is_ai_team: false,
      }]
      BOT_NAMES.slice(0, Math.min(11, Math.max(0, parseInt(botCount) || 0))).forEach((bn, i) => {
        rows.push({
          league_id: lg.id,
          user_id: crypto.randomUUID(),
          user_name: i === 0 ? 'Claude AI' : `Bot ${String(i + 2).padStart(2, '0')}`,
          team_name: i === 0 ? 'The Skynet Sharks' : bn,
          is_ai_team: i === 0, // first bot slot = AI team for testing
        })
      })
      const { error: tErr } = await supabase.from('teams').insert(rows)
      if (tErr) throw tErr
      const n = Math.min(11, Math.max(0, parseInt(botCount) || 0))
      setMockMsg({ t: 'ok', v: `Mock league ready — you + ${n} bots. ${n < 11 ? `Share the mock's join code with test accounts to fill the remaining human seats before starting.` : ''}` })
      await reloadTop()
      onEnterMock && onEnterMock()
    } catch (err) {
      setMockMsg({ t: 'err', v: `Mock setup failed: ${err.message}` })
    }
    setBusy(false)
  }

  const resetMock = async () => {
    if (!window.confirm('Delete the mock league and all its picks? The real league is untouched.')) return
    setBusy(true)
    try {
      // cascades remove teams/picks/rosters via FK on delete cascade
      const { error } = await supabase.from('leagues').delete().eq('id', league.id).eq('is_mock', true)
      if (error) throw error
      await reloadTop()
      onExitMock && onExitMock()
    } catch (err) {
      setMockMsg({ t: 'err', v: `Reset failed: ${err.message}` })
    }
    setBusy(false)
  }

  const orderNames = useMemo(() => {
    if (!league.draft_order) return null
    const byId = Object.fromEntries(teams.map(t => [t.id, t]))
    return league.draft_order.map(id => byId[id]?.team_name || '?')
  }, [league.draft_order, teams])

  // ---------- WEEK & LINEUP LOCK (active season) ----------
  const [weekMsg, setWeekMsg] = useState(null)

  // Optional override: freeze the WHOLE league at the week's first kickoff.
  // Normally unnecessary — players lock individually at their own game time.
  const setLockFirstKickoff = async () => {
    let at = null
    try {
      const map = await fetchKickoffs(league.season || CURRENT_SEASON, league.current_week || 1)
      const times = Object.values(map).map(e => e.kickoff).filter(Boolean)
      if (times.length) at = new Date(Math.min(...times))
    } catch { /* fall through */ }
    if (!at) {
      setWeekMsg({ t: 'err', v: "Couldn't load kickoff times — try the Sunday 1pm option instead." })
      return
    }
    await supabase.from('leagues').update({ lineup_lock_at: at.toISOString() }).eq('id', league.id)
    setWeekMsg({ t: 'ok', v: `All lineups now lock ${at.toLocaleString()} — the week's first kickoff.` })
    if (!isMock) {
      sendPush({
        league_id: league.id,
        title: '⏰ Lineups lock at first kickoff',
        body: `Week ${league.current_week || 1}: the commissioner has frozen all lineups at the first game.`,
        tag: 'lock',
      })
    }
  }

  const [announceText, setAnnounceText] = useState('')
  const announce = async () => {
    const text = announceText.trim()
    if (!text) return
    setBusy(true)
    try {
      const { data: u } = await supabase.auth.getUser()
      await supabase.from('feed_posts').insert({
        league_id: league.id, user_id: u?.user?.id,
        user_name: 'Commissioner', team_name: 'ANNOUNCEMENT',
        body: text.slice(0, 1000),
      })
      await sendPush({
        league_id: league.id,
        title: '📣 From the commissioner',
        body: text.slice(0, 160),
        tag: 'announce',
      })
      setAnnounceText('')
      setWeekMsg({ t: 'ok', v: 'Announcement posted to the feed and pushed to the league.' })
    } catch (e) {
      setWeekMsg({ t: 'err', v: `Announcement failed: ${e.message}` })
    }
    setBusy(false)
  }

  const remindMe = async () => {
    const { data } = await supabase.auth.getUser()
    await sendPush({
      user_id: data?.user?.id,
      title: '📋 Commissioner checklist',
      body: `Week ${league.current_week || 1}: refresh player data and set the AI team lineup before the first game kicks off.`,
      tag: 'commish',
    })
    setWeekMsg({ t: 'ok', v: 'Reminder sent to your devices.' })
  }

  const setLockNextSunday = async () => {
    const at = nextSunday1pmET()
    await supabase.from('leagues').update({ lineup_lock_at: at.toISOString() }).eq('id', league.id)
    setWeekMsg({ t: 'ok', v: `Lineups lock ${at.toLocaleString()} (your local time).` })
    if (!isMock) {
      sendPush({
        league_id: league.id,
        title: '⏰ Set your lineup',
        body: `Week ${league.current_week || 1} lineups lock Sunday at 1:00 PM ET.`,
        tag: 'lock',
      })
    }
  }
  const clearLock = async () => {
    await supabase.from('leagues').update({ lineup_lock_at: null }).eq('id', league.id)
    setWeekMsg({ t: 'ok', v: 'Lineup lock cleared — lineups are editable.' })
  }
  const advanceWeek = async () => {
    setBusy(true)
    try {
      const cur = league.current_week || 1
      const next = cur + 1
      // Copy this week's rosters forward (skip if already copied)
      const { count } = await supabase
        .from('rosters').select('id', { count: 'exact', head: true })
        .eq('league_id', league.id).eq('week', next)
      if ((count || 0) === 0) {
        const { data: prev, error } = await supabase
          .from('rosters').select('*')
          .eq('league_id', league.id).eq('week', cur)
        if (error) throw error
        const rows = (prev || []).map(r => ({
          league_id: r.league_id, team_id: r.team_id,
          player_id: r.player_id, slot: r.slot, week: next,
        }))
        for (let i = 0; i < rows.length; i += 200) {
          const { error: insErr } = await supabase.from('rosters').insert(rows.slice(i, i + 200))
          if (insErr) throw insErr
        }
      }
      // If we're on a mock (2025) stat source, advance it in lockstep so each
      // league week scores against a fresh 2025 week instead of repeating.
      const src = league.stats_source || 'live'
      let nextSource = src
      if (src.startsWith('2025:')) {
        const w = parseInt(src.split(':')[1], 10) || 1
        nextSource = `2025:${Math.min(18, w + 1)}`
      }
      await supabase.from('leagues')
        .update({ current_week: next, lineup_lock_at: null, stats_source: nextSource })
        .eq('id', league.id)
      if (!isMock) {
        sendPush({
          league_id: league.id,
          title: `🏈 Week ${next} is open`,
          body: 'Lineups are unlocked and the waiver wire is live. Check your matchup.',
          tag: 'week',
        })
      }
      setWeekMsg({
        t: 'ok',
        v: `Advanced to week ${next} — rosters carried over, lock cleared` +
          (nextSource !== src ? `, mock stats now 2025 week ${nextSource.split(':')[1]}.` : '.'),
      })
    } catch (err) {
      setWeekMsg({ t: 'err', v: `Advance failed: ${err.message}` })
    }
    setBusy(false)
  }

  const [scheduleMsg, setScheduleMsg] = useState(null)
  const [mockWeekInput, setMockWeekInput] = useState('5')

  const generateSchedule = async () => {
    setBusy(true)
    try {
      const { count } = await supabase
        .from('matchups').select('id', { count: 'exact', head: true })
        .eq('league_id', league.id)
      if ((count || 0) > 0) {
        setScheduleMsg({ t: 'err', v: `Schedule already exists (${count} matchups) — nothing generated.` })
      } else {
        const schedule = roundRobin(teams.map(t => t.id), 13)
        const rows = []
        schedule.forEach(({ week, pairs }) => {
          pairs.forEach(([home, away]) => {
            rows.push({ league_id: league.id, week, home_team_id: home, away_team_id: away })
          })
        })
        const { error } = await supabase.from('matchups').insert(rows)
        if (error) throw error
        setScheduleMsg({ t: 'ok', v: `Season schedule generated — ${rows.length} matchups across 13 weeks.` })
      }
    } catch (err) {
      setScheduleMsg({ t: 'err', v: `Schedule failed: ${err.message}` })
    }
    setBusy(false)
  }

  const setStatsSource = async (src) => {
    await supabase.from('leagues').update({ stats_source: src }).eq('id', league.id)
    setWeekMsg({ t: 'ok', v: src === 'live' ? 'Stats source: LIVE (current season).' : `Stats source: 2025 week ${src.split(':')[1]} (mock).` })
  }

  const setAiLineup = async () => {
              setBusy(true)
              try {
                const aiTeam = teams.find(t => t.is_ai_team)
                const week = league.current_week || 1
                const { data: ro } = await supabase.from('rosters').select('*')
                  .eq('league_id', league.id).eq('team_id', aiTeam.id).eq('week', week)
                const ids = (ro || []).map(r => r.player_id)
                const { data: ps } = await supabase.from('players').select('*').in('id', ids)
                const pById = Object.fromEntries((ps || []).map(p => [p.id, p]))
                // Fetch projections
                const projRes = await fetch(`https://api.sleeper.app/v1/projections/nfl/regular/${league.season || CURRENT_SEASON}/${week}`)
                const projRaw = projRes.ok ? normalizeSleeperStats(await projRes.json()) : {}
                const projPts = {}
                Object.entries(projRaw).forEach(([pid, s]) => {
                  const pts = s?.pts_half_ppr ?? s?.pts_std
                  if (typeof pts === 'number') projPts[pid] = Math.round(pts * 10) / 10
                })
                const rosterStr = (ro || []).map(r => {
                  const p = pById[r.player_id]
                  return `${r.slot}: ${p?.name || r.player_id} (${p?.position} ${p?.nfl_team || 'FA'}) PROJ:${projPts[r.player_id] ?? '?'}`
                }).join('\n')
                const context =
                  AI_GM_PERSONA + '\n\n' +
                  `You are the AI GM for "${aiTeam.team_name}" in a ${MAX_TEAMS}-team half-PPR league, week ${week}.

` +
                  `CURRENT ROSTER (slot: player, proj pts):
${rosterStr}

` +
                  `STARTING SLOTS: QB, RB1, RB2, WR1, WR2, TE, FLEX (RB/WR/TE only), K, DEF

` +
                  `Rules: each player can only start once, FLEX must be RB/WR/TE.
` +
                  `Respond ONLY with JSON, no markdown:
` +
                  `{"QB":"player_id","RB1":"player_id","RB2":"player_id","WR1":"player_id","WR2":"player_id","TE":"player_id","FLEX":"player_id","K":"player_id","DEF":"player_id","smack":"one short line of good-natured trash talk in your underdog voice"}`
                const { data, error } = await supabase.functions.invoke('draft-guru', {
                  body: { context, question: 'Set the optimal lineup for this week.' }
                })
                if (error) throw error
                const text = data?.text || ''
                const jsonMatch = text.match(/\{[^}]+\}/)
                if (!jsonMatch) throw new Error('Claude did not return valid JSON')
                const lineup = JSON.parse(jsonMatch[0])
                // Apply lineup: update slot for each player
                for (const [slot, pid] of Object.entries(lineup)) {
                  if (!ROSTER_SLOTS.includes(slot)) continue
                  const row = (ro || []).find(r => r.player_id === pid)
                  if (!row) continue
                  await supabase.from('rosters').update({ slot }).eq('id', row.id)
                  // Move displaced player to bench
                  const displaced = (ro || []).find(r => r.slot === slot && r.player_id !== pid)
                  if (displaced) {
                    const benchSlot = BENCH_SLOTS.find(bs => !(ro || []).some(r => r.slot === bs && r.player_id !== displaced.player_id))
                    if (benchSlot) await supabase.from('rosters').update({ slot: benchSlot }).eq('id', displaced.id)
                  }
                }
                await supabase.from('feed_posts').insert({
                  league_id: league.id, user_id: aiTeam.user_id,
                  user_name: aiTeam.team_name, team_name: 'AI LINEUP',
                  body: (lineup.smack ? lineup.smack + '\n\n' : '') + `Week ${week} lineup: ` +
                    Object.entries(lineup).filter(([s]) => ROSTER_SLOTS.includes(s))
                      .map(([s, pid]) => `${s} ${pById[pid]?.name || pid}`).join(' · '),
                })
                window.alert('AI lineup set and posted to the feed.')
              } catch (err) {
                window.alert(`AI lineup failed: ${err.message}`)
              }
              setBusy(false)
            }

  const canStart = league.draft_order && teams.length >= 2 &&
    (isMock || league.status === 'locked')

  return (
    <div className={`card ${isMock ? 'mock-card' : 'admin-card'}`}>
      <h2>{isMock ? 'Mock Draft Controls' : 'Commissioner Controls'}</h2>

      {!isMock && league.status === 'active' && (
        <CommishWeek
          league={league} teams={teams} busy={busy} setTab={setTab}
          onSetLock={setLockFirstKickoff} onSetLockSunday={setLockNextSunday}
          onClearLock={clearLock} onRemindMe={remindMe}
          onAdvance={advanceWeek} onAiLineup={setAiLineup} onReseed={seedPlayers}
        />
      )}

      {!isMock && (
        <p className="sub">
          {playerCount === null ? 'Checking player database…'
            : playerCount > 0 ? `Player database: ${playerCount} players loaded.`
            : 'Player database is empty — run the seed before drafting.'}
        </p>
      )}

      <div className="admin-actions">
        {!isMock && (
          <>
            <button className="btn" disabled={seeding} onClick={seedPlayers}>
              {seeding ? 'Seeding…' : playerCount > 0 ? 'Re-seed players (Sleeper)' : 'Seed players (Sleeper)'}
            </button>
            <button className="btn" disabled={seeding || playerCount === 0} onClick={import2025}>
              Import 2025 season points
            </button>
            <button className="btn" disabled={busy} onClick={toggleLock}>
              {league.status === 'setup' ? 'Lock league (close joins)' : 'Unlock league (reopen joins)'}
            </button>
            {(league.status === 'setup' || league.status === 'locked') && (
              <>
                <input
                  className="input" type="datetime-local"
                  style={{ maxWidth: 210, flex: 'none', padding: '8px 10px' }}
                  value={draftAtInput}
                  onChange={e => setDraftAtInput(e.target.value)}
                  aria-label="Draft date and time"
                />
                <button className="btn" disabled={busy || !draftAtInput} onClick={saveDraftAt}>
                  Set draft day
                </button>
                {league.draft_at && (
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={clearDraftAt}>Clear date</button>
                )}
                <input
                  className="input" type="url" placeholder="Google Calendar event link (optional)"
                  style={{ maxWidth: 280, flex: 'none', padding: '8px 10px' }}
                  value={calUrlInput}
                  onChange={e => setCalUrlInput(e.target.value)}
                  aria-label="Calendar event link"
                />
                <button className="btn" disabled={busy} onClick={saveCalUrl}>
                  {league.calendar_event_url ? 'Update event link' : 'Save event link'}
                </button>
              </>
            )}
          </>
        )}
        <button className="btn" disabled={busy} onClick={randomizeOrder}>
          {league.draft_order ? 'Re-randomize & reveal order' : 'Randomize & reveal draft order'}
        </button>
        <button className="btn btn-primary" disabled={busy || !canStart} onClick={startDraft}>
          Start draft ({teams.length}/{MAX_TEAMS} teams)
        </button>
        {isMock && league.status !== 'active' && (
          <button className="btn btn-mock" disabled={busy} onClick={async () => {
            setBusy(true)
            try {
              const n = await runInstantDraft(league, teams)
              setMockMsg({ t: 'ok', v: `⚡ Instant draft complete — ${n} picks made. Rosters are being written.` })
            } catch (err) {
              setMockMsg({ t: 'err', v: `Instant draft failed: ${err.message}` })
            }
            setBusy(false)
          }}>
            ⚡ Instant draft (skip to finished)
          </button>
        )}
        {isMock && (
          <button className="btn" disabled={busy} onClick={resetMock}>Reset mock (delete + start over)</button>
        )}
      </div>

      {(() => {
        const order = league.draft_order || []
        const ids = teams.map(t => t.id)
        const stale = order.length > 0 && (order.length !== ids.length || ids.some(id => !order.includes(id)))
        const missing = order.length === 0 && ids.length > 0
        return (stale || missing) ? (
          <p className="msg" style={{ color: 'var(--yellow)' }}>
            ⚠️ {missing
              ? 'Draft order not set — it will be auto-randomized when you start.'
              : `${ids.length - order.length > 0 ? `${ids.length - order.length} team${ids.length - order.length > 1 ? 's have' : ' has'} joined` : 'Teams have changed'} since the order was set — it will be auto-corrected when you start.`}
          </p>
        ) : null
      })()}
      {!isMock && league.status === 'setup' && (
        <p className="msg">Lock the league before starting the draft.</p>
      )}

      {orderNames && (
        <>
          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Draft order (round 1)</h3>
          <ol className="order-list" style={{ paddingLeft: 20 }}>
            {orderNames.map((n, i) => <li key={i}>{n}</li>)}
          </ol>
        </>
      )}

      {league.status === 'active' && (
        <>
          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Week & lineup lock</h3>
          <p className="sub">
            Lineups lock per player at their own kickoff — these buttons are only for
            freezing the entire league early (playoffs, disputes). Week {league.current_week || 1} ·{' '}
            {league.lineup_lock_at
              ? `lineups lock ${new Date(league.lineup_lock_at).toLocaleString()}`
              : 'no lineup lock set'}
          </p>
          <div className="admin-actions">
            <button className="btn" disabled={busy} onClick={setLockFirstKickoff}>
              Freeze all lineups at first kickoff
            </button>
            <button className="btn" disabled={busy} onClick={setLockNextSunday}>Freeze all at Sunday 1pm ET</button>
            <button className="btn" disabled={busy || !league.lineup_lock_at} onClick={clearLock}>Clear lock</button>
            <button className="btn btn-sm btn-ghost" disabled={busy} onClick={remindMe}>
              📲 Remind me on my phone
            </button>
          </div>

          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>League announcement</h3>
          <p className="sub">Posts to the feed and pushes a notification to everyone who has alerts on.</p>
          <div className="field">
            <input className="input" maxLength={300}
              placeholder="e.g. Set your lineups — Thursday game is Packers at Eagles"
              value={announceText} onChange={e => setAnnounceText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') announce() }} />
            <button className="btn btn-primary" disabled={busy || !announceText.trim()} onClick={announce}>
              📣 Send to league
            </button>
          </div>
          <div className="admin-actions" style={{ marginTop: 0 }}>
            <button className="btn btn-turf" disabled={busy} onClick={advanceWeek}>
              Advance to week {(league.current_week || 1) + 1}
            </button>
          </div>
          {weekMsg && <p className={`msg ${weekMsg.t}`}>{weekMsg.v}</p>}

          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Season schedule & stats source</h3>
          <p className="sub">
            Stats source: <b>{(league.stats_source || 'live') === 'live'
              ? `LIVE — ${league.season || CURRENT_SEASON} week ${league.current_week || 1}`
              : `MOCK — 2025 week ${(league.stats_source || '').split(':')[1]}`}</b>
          </p>
          <div className="admin-actions">
            <button className="btn" disabled={busy} onClick={generateSchedule}>Generate season schedule (13 wks)</button>
            <button className="btn" disabled={busy} onClick={() => setStatsSource('live')}>Use live stats</button>
            <input
              className="input" style={{ maxWidth: 80, flex: 'none', padding: '8px 10px' }}
              type="number" min="1" max="18" value={mockWeekInput}
              onChange={e => setMockWeekInput(e.target.value)}
              aria-label="2025 week number"
            />
            <button className="btn btn-mock" disabled={busy}
              onClick={() => setStatsSource(`2025:${Math.min(18, Math.max(1, parseInt(mockWeekInput) || 1))}`)}>
              Use 2025 week (mock)
            </button>
          </div>
          {scheduleMsg && <p className={`msg ${scheduleMsg.t}`}>{scheduleMsg.v}</p>}
        </>
      )}

      {seedMsg && <p className={`msg ${seedMsg.t}`}>{seedMsg.v}</p>}

      {!isMock && teams.some(t => t.is_ai_team) && league.status === 'active' && (
        <>
          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>AI Team — weekly lineup</h3>
          <p className="sub">
            Let Claude set the optimal starting lineup for the AI team each week.
            Run after projections update (Wednesday/Thursday).
          </p>
          <div className="admin-actions">
            <button className="btn btn-sm" disabled={busy} onClick={setAiLineup}>
              🤖 Set AI team lineup (week {league.current_week || 1})
            </button>
          </div>
        </>
      )}
      {!isMock && (
        <>
          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Co-commissioner</h3>
          <p className="sub">
            A co-commissioner has every power you have — start the draft, finalize weeks, process trades,
            override rosters. Appoint someone you trust (and who won't rig their own matchup).
          </p>
          {teams.filter(t => t.user_id !== league.admin_id).map(t => {
            const isCo = (league.co_admins || []).includes(t.user_id)
            return (
              <div key={t.id} className="lineup-row">
                <span className="lname">{t.team_name}
                  <span className="lmeta" style={{ display: 'block' }}>{t.user_name}{isCo ? ' · CO-COMMISSIONER' : ''}</span></span>
                <button className={`btn btn-xs ${isCo ? 'btn-ghost' : 'btn-turf'}`} disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    const cur = league.co_admins || []
                    const next = isCo ? cur.filter(x => x !== t.user_id) : [...cur, t.user_id]
                    const { error } = await supabase.from('leagues')
                      .update({ co_admins: next }).eq('id', league.id)
                    if (error) window.alert(`Failed: ${error.message}`)
                    setBusy(false)
                  }}>
                  {isCo ? 'Remove' : 'Make co-commish'}
                </button>
              </div>
            )
          })}
          {teams.filter(t => t.user_id !== league.admin_id).length === 0 && (
            <p className="sub">Appears once other managers have joined.</p>
          )}

          <hr className="divider" />
          <h3 className="display" style={{ fontSize: 20, marginBottom: 8, color: 'var(--mock)' }}>Mock Draft (practice)</h3>
          <p className="sub">
            Spin up a private practice league — you + 11 autopicking bots — to test the full draft
            end to end. Only you can see it. Reset and re-run as many times as you like.
          </p>
          <div className="admin-actions">
            {onEnterMock && !busy && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  Bots:
                  <input className="input" type="number" min="0" max="11"
                    style={{ maxWidth: 70, flex: 'none', padding: '8px 10px' }}
                    value={botCount} onChange={e => setBotCount(e.target.value)}
                    aria-label="Number of bot teams" />
                </label>
                <button className="btn btn-mock" onClick={createMock} disabled={busy}>
                  Start a mock draft
                </button>
              </>
            )}
          </div>
          {mockMsg && <p className={`msg ${mockMsg.t}`}>{mockMsg.v}</p>}
        </>
      )}
    </div>
  )
}

// ============================================================
// DRAFT ROOM
// ============================================================
function DraftRoom({ session, league, teams, myTeamId, isLeagueAdmin, isMock, previewMode }) {
  const [players, setPlayers] = useState([])
  const [picks, setPicks] = useState([])
  const [search, setSearch] = useState('')
  const [posFilter, setPosFilter] = useState('ALL')
  const [now, setNow] = useState(Date.now())
  const [busyPick, setBusyPick] = useState(false)
  const [queue, setQueue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`bolff_queue_${league.id}`) || '[]') } catch { return [] }
  })
  useEffect(() => {
    try { localStorage.setItem(`bolff_queue_${league.id}`, JSON.stringify(queue)) } catch { /* ignore */ }
  }, [queue, league.id])
  const [connected, setConnected] = useState(1)
  const [draftTab, setDraftTab] = useState('players') // mobile: 'players' | 'my'
  const [pickErr, setPickErr] = useState(null)
  const [fastBots, setFastBotsState] = useState(() => {
    try { return localStorage.getItem('bolff_fast_bots') === '1' } catch { return false }
  }) // mock-only: bots pick every 200ms; remembered across refreshes
  const setFastBots = (v) => {
    setFastBotsState(v)
    try { localStorage.setItem('bolff_fast_bots', v ? '1' : '0') } catch { /* ignore */ }
  }
  const firedForPick = useRef({ pick: -1, at: 0 }) // guards duplicate autopick/bot fires per pick number

  const numTeams = league.draft_order?.length || teams.length
  const totalPicks = TOTAL_ROUNDS * numTeams
  const currentPick = league.current_pick ?? 0
  const draftDone = currentPick >= totalPicks

  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])
  const onClockTeamId = !draftDone && league.draft_order
    ? league.draft_order[slotForPick(currentPick, numTeams)]
    : null
  const onClockTeam = onClockTeamId ? teamsById[onClockTeamId] : null
  const onClockIsMe = onClockTeamId === myTeamId
  const onClockIsBot = isMock && onClockTeam && (onClockTeam.user_name || '').startsWith('Bot ')
  const aiTeam = teams.find(t => t.is_ai_team)
  const onClockIsAI = !!aiTeam && onClockTeamId === aiTeam.id

  // ---- data loads ----
  useEffect(() => {
    let mounted = true
    ;(async () => {
      // Page through ALL players (Supabase caps responses at 1,000 rows)
      const all = []
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from('players').select('*')
          .order('adp', { ascending: true, nullsFirst: false })
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (!data || data.length === 0) break
        all.push(...data)
        if (data.length < 1000) break
      }
      if (mounted) setPlayers(all)
    })()
    return () => { mounted = false }
  }, [])

  const loadPicks = useCallback(async () => {
    const { data } = await supabase
      .from('draft_picks').select('*')
      .eq('league_id', league.id)
      .order('pick_number', { ascending: true })
    setPicks(data || [])
  }, [league.id])

  useEffect(() => {
    loadPicks()
    const channel = supabase
      .channel(`picks-${league.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'draft_picks', filter: `league_id=eq.${league.id}` },
        loadPicks)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [league.id, loadPicks])

  // ---- presence: who's in the draft room ----
  useEffect(() => {
    const channel = supabase.channel(`draft-presence-${league.id}`, {
      config: { presence: { key: session.user.id } },
    })
    channel
      .on('presence', { event: 'sync' }, () => {
        setConnected(Object.keys(channel.presenceState()).length || 1)
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') channel.track({ at: Date.now() })
      })
    return () => supabase.removeChannel(channel)
  }, [league.id, session.user.id])

  // ---- clock tick ----
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 400)
    return () => clearInterval(t)
  }, [])

  const deadlineMs = league.pick_deadline ? new Date(league.pick_deadline).getTime() : null
  const secondsLeft = deadlineMs && !league.paused
    ? Math.max(0, Math.ceil((deadlineMs - now) / 1000))
    : null

  const draftedSet = useMemo(() => new Set(picks.map(p => p.player_id)), [picks])
  const playersById = useMemo(() => Object.fromEntries(players.map(p => [p.id, p])), [players])

  // ---- make a pick (shared by manual, autopick, bots) ----
  const makePick = useCallback(async (teamId, playerId, pickNo) => {
    const round = Math.floor(pickNo / numTeams) + 1
    const { error } = await supabase.from('draft_picks').insert({
      league_id: league.id, team_id: teamId, player_id: playerId,
      round, pick_number: pickNo + 1, // 1-indexed for humans
    })
    if (error) {
      // Unique constraint = someone beat us; realtime will advance the pick — return false silently.
      // Any other error: return the message so the caller can show it.
      if (error.code === '23505') return false
      console.error('makePick error:', error)
      return error.message || 'Pick failed'
    }
    const nextPick = pickNo + 1
    const done = nextPick >= totalPicks
    const { error: lgErr } = await supabase.from('leagues').update({
      current_pick: nextPick,
      pick_deadline: done ? null : new Date(Date.now() + DRAFT_PICK_TIMER * 1000).toISOString(),
      ...(done ? { status: 'active' } : {}),
    }).eq('id', league.id)
    if (lgErr) {
      // RLS blocks non-admin from updating leagues — the admin's pick-driver
      // will advance the clock via the realtime loop within 3 seconds.
      // This is expected for non-admin pickers; not a real error.
      console.warn('League clock advance skipped (non-admin) — admin driver will catch up:', lgErr.message)
    }
    return true
  }, [league.id, numTeams, totalPicks])

  const manualPick = async (playerId) => {
    if (busyPick || draftDone) return
    const allowed = onClockIsMe || isLeagueAdmin
    if (!allowed) return
    setBusyPick(true)
    try {
      const result = await makePick(onClockTeamId, playerId, currentPick)
      if (result === false) {
        // Unique constraint — already picked, realtime will catch up
      } else if (typeof result === 'string') {
        setPickErr(result)
        setTimeout(() => setPickErr(null), 4000)
      }
    } catch (err) {
      console.error('manualPick error:', err)
    } finally {
      setBusyPick(false)
    }
  }

  const doAutoPick = useCallback(async () => {
    if (draftDone || !onClockTeamId) return
    const teamPicks = picks
      .filter(p => p.team_id === onClockTeamId)
      .map(p => playersById[p.player_id])
      .filter(Boolean)
    const choice = bestAvailable(players, draftedSet, teamPicks)
    if (choice) await makePick(onClockTeamId, choice.id, currentPick)
  }, [draftDone, onClockTeamId, picks, playersById, players, draftedSet, makePick, currentPick])

  const [aiThinking, setAiThinking] = useState(false)
  const [aiLastPick, setAiLastPick] = useState(null) // { name, reason }

  const doAIPick = useCallback(async () => {
    if (draftDone || !onClockTeamId || !aiTeam) return
    setAiThinking(true)
    try {
      // Build context for Claude
      const aiPicks = picks.filter(p => p.team_id === aiTeam.id).map(p => playersById[p.player_id]).filter(Boolean)
      const counts = {}
      aiPicks.forEach(p => { counts[p.position] = (counts[p.position] || 0) + 1 })
      const REQ = { QB: 1, RB: 2, WR: 2, TE: 1, K: 1, DEF: 1 }
      const needed = ['QB','RB','WR','TE','K','DEF'].filter(pos => (counts[pos] || 0) < REQ[pos])

      // Hard guard: when remaining picks only just cover the unfilled starter
      // slots, stop asking Claude and just fill them. Without this the AI will
      // happily take a 6th receiver and finish the draft with no defense.
      const aiPicksLeft = TOTAL_ROUNDS - aiPicks.length
      const gaps = []
      Object.entries(REQ).forEach(([pos, n]) => {
        for (let i = counts[pos] || 0; i < n; i++) gaps.push(pos)
      })
      if (gaps.length >= aiPicksLeft && gaps.length > 0) {
        const forced = bestAvailable(players, draftedSet, aiPicks)
        if (forced) {
          const line = `Roster math says ${forced.position}. Not glamorous. Necessary.`
          setAiLastPick({ name: forced.name, reason: line })
          await makePick(onClockTeamId, forced.id, currentPick)
          await supabase.from('feed_posts').insert({
            league_id: league.id, user_id: aiTeam.user_id,
            user_name: aiTeam.team_name, team_name: 'AI PICK',
            body: `Round ${round}, pick ${currentPick + 1}: Drafted ${forced.name} ` +
              `(${forced.position} · ${forced.nfl_team || 'FA'}). ${line}`,
          })
        }
        setAiThinking(false)
        return
      }
      const avail = players
        .filter(p => !draftedSet.has(p.id) && (p.nfl_team || p.adp))
        .slice(0, 30)
      const roster = aiPicks.map(p => `${p.position}: ${p.name} (${p.nfl_team || 'FA'})`).join('\n') || 'Empty'
      const pool = avail.map((p, i) =>
        `${i+1}. ID:${p.id} | ${p.name} | ${p.position} | ${p.nfl_team || 'FA'}${p.last_season_avg ? ` | ${p.last_season_avg} avg` : ''}`
      ).join('\n')
      const round = Math.floor(currentPick / (league.draft_order?.length || 10)) + 1
      const context =
        AI_GM_PERSONA + '\n\n' +
        `You are the AI general manager for "${aiTeam.team_name}" in a ${MAX_TEAMS}-team half-PPR fantasy football league.
` +
        `It is round ${round}, overall pick ${currentPick + 1}.

` +
        `YOUR ROSTER (${aiPicks.length} picks so far):
${roster}

` +
        `PICKS LEFT: ${aiPicksLeft}. POSITIONS STILL NEEDED (all must be filled before the draft ends): ${needed.join(', ') || 'none — draft depth'}

` +
        `TOP AVAILABLE PLAYERS:
${pool}

` +
        `Respond with ONLY this JSON on one line, no markdown, no explanation:
` +
        `{"player_id":"THE_SLEEPER_PLAYER_ID","reason":"one short line IN YOUR UNDERDOG VOICE — light trash talk welcome"}`
      const { data, error } = await supabase.functions.invoke('draft-guru', {
        body: { context, question: 'Make your draft pick now.' }
      })
      if (error) throw error
      const text = data?.text || ''
      // Extract player_id from JSON response
      const match = text.match(/"player_id"\s*:\s*"([^"]+)"/)
      const reason = text.match(/"reason"\s*:\s*"([^"]+)"/)
      let choice = match ? players.find(p => p.id === match[1] && !draftedSet.has(p.id)) : null
      // Fallback: bestAvailable if Claude returns unknown/drafted player
      if (!choice) {
        const teamPicks = picks.filter(p => p.team_id === onClockTeamId).map(p => playersById[p.player_id]).filter(Boolean)
        choice = bestAvailable(players, draftedSet, teamPicks)
      }
      if (choice) {
        setAiLastPick({ name: choice.name, reason: reason?.[1] || 'Best available for team needs.' })
        await makePick(onClockTeamId, choice.id, currentPick)
        // Post to feed
        await supabase.from('feed_posts').insert({
          league_id: league.id, user_id: aiTeam.user_id,
          user_name: aiTeam.team_name, team_name: 'AI PICK',
          body: `Round ${round}, pick ${currentPick+1}: Drafted ${choice.name} (${choice.position} · ${choice.nfl_team || 'FA'}). ${reason?.[1] || ''}`,
        })
      }
    } catch (err) {
      console.error('AI pick failed, falling back to bestAvailable:', err)
      const teamPicks = picks.filter(p => p.team_id === onClockTeamId).map(p => playersById[p.player_id]).filter(Boolean)
      const choice = bestAvailable(players, draftedSet, teamPicks)
      if (choice) await makePick(onClockTeamId, choice.id, currentPick)
    }
    setAiThinking(false)
  }, [draftDone, onClockTeamId, aiTeam, picks, playersById, players, draftedSet, makePick, currentPick, league])

  // ---- unified pick driver (bots + expired clock), driven by the ticking `now` ----
  // Fires when: a bot's short delay elapses (mock), or the 60s clock expires (any draft).
  // The "handled" flag is set only at the moment of firing, and retries every 3s,
  // so a cleaned-up render can never strand a pick at 0:00.
  useEffect(() => {
    if (draftDone || league.paused || !deadlineMs || !onClockTeamId) return
    if (players.length === 0 || busyPick) return
    const iDrive = isLeagueAdmin || onClockIsMe
    if (!iDrive) return
    const pickStartMs = deadlineMs - DRAFT_PICK_TIMER * 1000
    const botDelay = fastBots ? 200 : BOT_PICK_DELAY_MS
    const botDueMs = (isMock && onClockIsBot) || onClockIsAI
      ? pickStartMs + (onClockIsAI ? 2000 : botDelay)
      : Infinity
    const expired = now >= deadlineMs + 500
    if (!expired && now < botDueMs) return
    // fire at most once per pick per 3s window (retry if the pick didn't advance)
    const f = firedForPick.current
    if (f.pick === currentPick && now - f.at < 3000) return
    firedForPick.current = { pick: currentPick, at: now }
    if (onClockIsAI) doAIPick()
    else doAutoPick()
  }, [now, deadlineMs, draftDone, league.paused, onClockTeamId, players.length, busyPick,
      isLeagueAdmin, onClockIsMe, onClockIsBot, onClockIsAI, isMock, currentPick, doAutoPick, doAIPick, fastBots])

  // Admin-only: advance the clock if a non-admin pick landed (pick in DB but
  // current_pick not updated due to RLS). Fires whenever picks list changes.
  useEffect(() => {
    if (!isLeagueAdmin || draftDone || league.paused) return
    const expected = picks.length
    if (expected > currentPick) {
      // Picks ahead of current_pick — advance
      const nextPick = expected
      const done = nextPick >= totalPicks
      supabase.from('leagues').update({
        current_pick: nextPick,
        pick_deadline: done ? null : new Date(Date.now() + DRAFT_PICK_TIMER * 1000).toISOString(),
        ...(done ? { status: 'active' } : {}),
      }).eq('id', league.id)
    }
  }, [picks.length, currentPick, isLeagueAdmin, draftDone, league.paused, league.id, totalPicks])

  // ---- pause / resume (admin) ----
  const togglePause = async () => {
    if (league.paused) {
      await supabase.from('leagues').update({
        paused: false,
        pick_deadline: new Date(Date.now() + DRAFT_PICK_TIMER * 1000).toISOString(),
      }).eq('id', league.id)
    } else {
      await supabase.from('leagues').update({ paused: true, pick_deadline: null }).eq('id', league.id)
    }
  }

  // (Roster finalization moved to LeagueView — it must survive this
  //  component unmounting when the league flips to 'active'.)

  // ---- pool filtering ----
  const pool = useMemo(() => {
    const q = search.trim().toLowerCase()
    return players
      .filter(p => !draftedSet.has(p.id))
      // Sleeper's 'active' flag is unreliable for retirees — a real draftable
      // player has an NFL team and/or a draft rank. Ghosts have neither.
      .filter(p => p.nfl_team != null || p.adp != null)
      .filter(p => posFilter === 'ALL' || p.position === posFilter)
      .filter(p => !q || p.name.toLowerCase().includes(q))
      .slice(0, 120)
  }, [players, draftedSet, posFilter, search])

  const myPicks = useMemo(() =>
    picks.filter(p => p.team_id === myTeamId).map(p => playersById[p.player_id]).filter(Boolean),
    [picks, myTeamId, playersById])

  const round = Math.min(TOTAL_ROUNDS, Math.floor(currentPick / numTeams) + 1)
  const pickInRound = (currentPick % numTeams) + 1
  const canDraftNow = !previewMode && !draftDone && !league.paused && (onClockIsMe || isLeagueAdmin)

  const onClockNeeds = useMemo(() => {
    if (!onClockTeamId) return ''
    const counts = {}
    picks.filter(p => p.team_id === onClockTeamId).forEach(p => {
      const pos = playersById[p.player_id]?.position
      if (pos) counts[pos] = (counts[pos] || 0) + 1
    })
    const gaps = []
    ;[['QB', 1], ['RB', 2], ['WR', 2], ['TE', 1], ['K', 1], ['DEF', 1]].forEach(([pos, n]) => {
      if ((counts[pos] || 0) < n && !gaps.includes(pos)) gaps.push(pos)
    })
    return gaps.length ? `needs ${gaps.slice(0, 3).join(', ')}` : 'starters set'
  }, [onClockTeamId, picks, playersById])

  const displayQueue = queue.filter(id => !draftedSet.has(id) && playersById[id])
  const toggleQueue = (pid) => {
    setQueue(q => q.includes(pid) ? q.filter(x => x !== pid) : [...q, pid])
  }
  const moveQueue = (pid, dir) => {
    setQueue(q => {
      const i = q.indexOf(pid)
      const j = i + dir
      if (i < 0 || j < 0 || j >= q.length) return q
      const next = [...q]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  // Map my picks into starter slots so the roster panel shows real fill state
  const mySlotMap = useMemo(() => {
    const sorted = [...myPicks].sort((a, b) => (a.adp ?? 1e9) - (b.adp ?? 1e9))
    const assigned = autoAssignSlots(sorted)
    const byId = Object.fromEntries(myPicks.map(p => [p.id, p]))
    const map = {}
    assigned.forEach(({ player_id, slot }) => { map[slot] = byId[player_id] })
    return map
  }, [myPicks])

  const myOpenSlots = ROSTER_SLOTS.filter(s => !mySlotMap[s])
  const fillsHint = (p) => {
    const slot = myOpenSlots.find(s => slotAccepts(p.position, s))
    return slot ? `Fills your ${slot} hole` : null
  }
  const posLabel = (pos) => (pos === 'DEF' ? 'DST' : pos)
  const pct = secondsLeft != null ? Math.max(0, Math.min(100, (secondsLeft / DRAFT_PICK_TIMER) * 100)) : 0

  return (
    <div className="dr">
      {isMock && (
        <div className="mock-banner" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <span>MOCK DRAFT — you're {teamsById[myTeamId]?.team_name}.</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 700 }}>
            <input type="checkbox" checked={fastBots} onChange={e => setFastBots(e.target.checked)} />
            Fast-forward bots
          </label>
          {isLeagueAdmin && (
            <button className="btn btn-xs" disabled={busyPick} onClick={async () => {
              if (!window.confirm('Auto-complete every remaining pick and finish the draft?')) return
              setBusyPick(true)
              try { await runInstantDraft(league, teams) } catch (e) { console.error(e) }
              setBusyPick(false)
            }}>
              ⚡ Finish draft instantly
            </button>
          )}
        </div>
      )}

      {/* ---------- topline ---------- */}
      <div className="dr-topline">
        <div className="dr-topline-l">
          <span className="dr-league">{league.name}</span>
          <span className="dr-round">
            {league.season || CURRENT_SEASON} draft · {draftDone ? 'complete' : `round ${round} of ${TOTAL_ROUNDS}`}
          </span>
        </div>
        <div className="dr-topline-r">
          <span className="live-pill">
            {previewMode ? 'PRE-DRAFT' : draftDone ? 'COMPLETE' : 'LIVE'} · {connected} OF {numTeams} CONNECTED
          </span>
          {isLeagueAdmin && !draftDone && !previewMode && (
            <button className="btn btn-sm" onClick={togglePause}>
              {league.paused ? 'Resume' : 'Pause'}
            </button>
          )}
        </div>
      </div>

      {/* ---------- command bar ---------- */}
      {previewMode ? (
        <div className="dr-clockbar preview">
          <div className="dr-onclock">
            <span className="dr-onclock-label">Draft opens soon</span>
            <h2 className="dr-onclock-team">Build your queue</h2>
            <span className="dr-onclock-sub">
              Browse the pool and tap QUEUE to line up targets. Picks unlock when the commissioner starts the draft.
            </span>
          </div>
        </div>
      ) : (
        <div className={`dr-clockbar ${onClockIsMe ? 'mine' : ''}`}>
          <div className="dr-pick-tile">
            <span>Pick</span>
            <b>{draftDone ? '—' : `${round}.${String(pickInRound).padStart(2, '0')}`}</b>
          </div>
          <div className="dr-onclock">
            <span className="dr-onclock-label">
              {draftDone ? 'Draft complete' : onClockIsMe ? "You're on the clock" : onClockIsAI ? 'AI on the clock' : 'On the clock'}
            </span>
            <h2 className="dr-onclock-team">{draftDone ? 'Rosters finalizing…' : (onClockTeam?.team_name || '—')}</h2>
            {!draftDone && (
              <span className="dr-onclock-sub">
                {onClockTeam?.user_name} · {onClockNeeds}{league.paused ? ' · PAUSED' : ''}
              </span>
            )}
          </div>
          {!draftDone && (
            <div className="dr-clockwrap">
              <div className={`dr-clock ${secondsLeft != null && secondsLeft <= 10 && !onClockIsAI ? 'warn' : ''} ${onClockIsAI ? 'ai' : ''}`}>
                {onClockIsAI ? (aiThinking ? '🤖' : '🧠')
                  : league.paused ? '⏸'
                  : secondsLeft != null
                    ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
                    : '--'}
              </div>
              <span className="dr-clock-sub">
                {onClockIsAI ? (aiThinking ? 'Claude is thinking…' : 'Claude picks in a moment')
                  : `left of ${Math.floor(DRAFT_PICK_TIMER / 60)}:${String(DRAFT_PICK_TIMER % 60).padStart(2, '0')} · auto-pick if time expires`}
              </span>
              <div className="dr-progress">
                <div className={secondsLeft != null && secondsLeft <= 10 ? 'warn' : ''}
                  style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
          <div className="dr-upnext">
            <span className="dt-label">Up next</span>
            {!draftDone && Array.from({ length: 2 }).map((_, i) => {
              const n = currentPick + 1 + i
              if (n >= totalPicks) return null
              const tid = league.draft_order?.[slotForPick(n, numTeams)]
              const r = Math.floor(n / numTeams) + 1
              const pr = (n % numTeams) + 1
              return (
                <span key={n} className={`dr-upnext-row ${tid === myTeamId ? 'you' : ''}`}>
                  {r}.{String(pr).padStart(2, '0')} {teamsById[tid]?.team_name}{tid === myTeamId ? ' · YOU' : ''}
                </span>
              )
            })}
          </div>
        </div>
      )}

      {pickErr && (
        <div className="lock-banner" style={{ background: 'rgba(255,90,90,0.14)', borderColor: 'var(--red)', color: 'var(--red-soft)', margin: '10px 0' }}>
          ⚠️ {pickErr}
        </div>
      )}

      {/* ---------- mobile tabs ---------- */}
      <div className="draft-mtabs">
        <button className={`tab ${draftTab === 'players' ? 'on' : ''}`} onClick={() => setDraftTab('players')}>
          Players
        </button>
        <button className={`tab ${draftTab === 'my' ? 'on' : ''}`} onClick={() => setDraftTab('my')}>
          My team{displayQueue.length ? ` · ${displayQueue.length}` : ''}
        </button>
      </div>

      {/* ---------- main ---------- */}
      <div className="dr-main">
        <div className={`dr-poolcol draft-col ${draftTab === 'players' ? 'mshow' : ''}`}>
          <div className="dr-panel-head">
            <h3>Make your pick</h3>
            <span>{pool.length} shown · sorted by rank</span>
          </div>
          <div className="dr-filters">
            <input className="input dr-search" placeholder="Search players, teams, positions"
              value={search} onChange={e => setSearch(e.target.value)} />
            <div className="dr-chips">
              {['ALL', ...FANTASY_POSITIONS].map(pos => (
                <button key={pos} className={`chip ${posFilter === pos ? 'on' : ''}`}
                  onClick={() => setPosFilter(pos)}>{posLabel(pos)}</button>
              ))}
            </div>
          </div>
          <div className="dr-list">
            {pool.map((p, i) => {
              const hint = fillsHint(p)
              const queued = queue.includes(p.id)
              return (
                <div key={p.id} className="dr-row">
                  <span className="dr-rank">{i + 1}</span>
                  <span className={`dr-pos p-${p.position}`}>{posLabel(p.position)}</span>
                  <div className="dr-nameblock">
                    <div className="dr-name">{p.name}</div>
                    <div className="dr-hint">
                      <span className="dr-team">{p.nfl_team || 'FA'}</span>
                      {hint && <span className="fills"> · {hint}</span>}
                      {!hint && p.status && p.status !== 'active' && <span> · {p.status}</span>}
                    </div>
                  </div>
                  <div className="dr-stat">
                    <b>{p.last_season_pts != null ? p.last_season_pts : '—'}</b>
                    <span>2025 PTS</span>
                  </div>
                  <div className="dr-stat dr-stat-sm">
                    <b>{p.adp ?? '—'}</b>
                    <span>RANK</span>
                  </div>
                  <button className={`btn btn-xs dr-qbtn ${queued ? 'on' : ''}`}
                    onClick={() => toggleQueue(p.id)}>
                    {queued ? '✓ QUEUED' : 'QUEUE'}
                  </button>
                  <button className="btn btn-xs btn-primary dr-dbtn" disabled={!canDraftNow || busyPick}
                    onClick={() => manualPick(p.id)}>
                    {busyPick ? '…' : 'DRAFT'}
                  </button>
                </div>
              )
            })}
            {pool.length === 0 && <div className="dr-row"><span className="dr-nameblock">No players match.</span></div>}
          </div>
          {!draftDone && !previewMode && (
            <p className="dr-status">
              {onClockIsMe ? `Your turn — pick for ${onClockTeam?.team_name}.`
                : isLeagueAdmin ? `Commish: tapping DRAFT picks on behalf of ${onClockTeam?.team_name}.`
                : `Waiting for ${onClockTeam?.team_name} to pick…`}
              {league.paused ? ' · DRAFT PAUSED' : ''}
            </p>
          )}
        </div>

        <div className={`dr-side draft-col ${draftTab === 'my' ? 'mshow' : ''}`}>
          {/* roster */}
          <div className="dr-panel">
            <div className="dr-panel-head">
              <h3>Your roster</h3>
              <span>{myPicks.length} of {TOTAL_ROUNDS} filled</span>
            </div>
            {ROSTER_SLOTS.map(slot => {
              const p = mySlotMap[slot]
              return (
                <div key={slot} className="dr-slot">
                  <span className={`dr-slot-tag ${p ? `p-${p.position}` : ''}`}>{slot}</span>
                  <span className={`dr-slot-name ${p ? '' : 'open'}`}>{p ? p.name : 'Open'}</span>
                  {p && <span className="dr-slot-team">{posLabel(p.position)} · {p.nfl_team || 'FA'}</span>}
                </div>
              )
            })}
            {myPicks.length > ROSTER_SLOTS.filter(s => mySlotMap[s]).length && (
              <div className="dr-slot">
                <span className="dr-slot-tag">BN</span>
                <span className="dr-slot-name">
                  {myPicks.length - ROSTER_SLOTS.filter(s => mySlotMap[s]).length} on the bench
                </span>
              </div>
            )}
          </div>

          {/* queue */}
          <div className="dr-panel">
            <div className="dr-panel-head">
              <h3>My queue{displayQueue.length ? ` · ${displayQueue.length}` : ''}</h3>
              {displayQueue.length > 0 && (
                <button className="btn btn-xs btn-ghost" onClick={() => setQueue([])}>Clear</button>
              )}
            </div>
            {displayQueue.length === 0 && (
              <p className="sub" style={{ marginBottom: 0, fontSize: 12 }}>
                Tap QUEUE on any player to line up targets. Drafted players drop off automatically.
              </p>
            )}
            {displayQueue.map((pid, i) => {
              const p = playersById[pid]
              return (
                <div key={pid} className="dr-qrow">
                  <span className="dr-qnum">{i + 1}</span>
                  <span className="dr-qname">{p.name}</span>
                  <span className="dr-qmeta">{posLabel(p.position)} · {p.nfl_team || 'FA'}</span>
                  <button className="btn btn-xs btn-ghost" onClick={() => moveQueue(pid, -1)} title="Move up">↑</button>
                  <button className="btn btn-xs btn-ghost" onClick={() => moveQueue(pid, 1)} title="Move down">↓</button>
                  <button className="btn btn-xs btn-ghost" onClick={() => toggleQueue(pid)} title="Remove">✕</button>
                </div>
              )
            })}
          </div>

          {/* sticky draft CTA */}
          {displayQueue.length > 0 && !previewMode && (
            <div className="dr-cta">
              <span className="dt-label">Top of your queue</span>
              <button className="btn btn-primary dr-cta-btn"
                disabled={!canDraftNow || busyPick}
                onClick={() => manualPick(displayQueue[0])}>
                {busyPick ? 'PICKING…' : `DRAFT ${playersById[displayQueue[0]]?.name?.toUpperCase()}`}
              </button>
            </div>
          )}

          <DraftAdvisor
            myPicks={myPicks}
            players={players}
            draftedSet={draftedSet}
            picksRemaining={TOTAL_ROUNDS - myPicks.length}
          />

          {aiTeam && !aiLastPick && (
            <div className="side-card" style={{ borderColor: 'rgba(123,237,248,0.25)' }}>
              <h3>🤖 {aiTeam.team_name}</h3>
              <p className="sub" style={{ marginBottom: 0, fontSize: 12 }}>
                Claude is drafting in this league. Its pick and reasoning show up here each round.
              </p>
            </div>
          )}
          {aiTeam && aiLastPick && (
            <div className="side-card" style={{ borderColor: 'rgba(123,237,248,0.4)' }}>
              <h3>🤖 {aiTeam.team_name} just picked</h3>
              <div className="adv-row"><span className="adv-name">{aiLastPick.name}</span></div>
              <p className="sub" style={{ marginTop: 6, fontStyle: 'italic' }}>&ldquo;{aiLastPick.reason}&rdquo;</p>
            </div>
          )}

          <CoachCard buildContext={() => {
            const myByPos = {}
            myPicks.forEach(p => { myByPos[p.position] = [...(myByPos[p.position] || []), p.name] })
            const rosterStr = FANTASY_POSITIONS
              .map(pos => `${pos}: ${(myByPos[pos] || []).join(', ') || 'none'}`).join('\n')
            const avail = players.filter(p => !draftedSet.has(p.id) && p.adp != null).slice(0, 15)
            const availStr = avail.map(p =>
              `${p.name} (${p.position} ${p.nfl_team || 'FA'}, rank #${p.adp}` +
              `${p.last_season_avg != null ? `, 2025 avg ${p.last_season_avg}` : ''})`
            ).join('\n')
            const recent = [...picks].slice(-6).map(p =>
              `#${p.pick_number} ${teamsById[p.team_id]?.team_name}: ` +
              `${playersById[p.player_id]?.name || '?'} (${playersById[p.player_id]?.position || '?'})`
            ).join('\n')
            return `Round ${round} of ${TOTAL_ROUNDS}, overall pick ${currentPick + 1}/${totalPicks}. ` +
              `My picks remaining: ${TOTAL_ROUNDS - myPicks.length}.\n` +
              `${onClockIsMe ? 'I AM ON THE CLOCK RIGHT NOW.' : `On the clock: ${onClockTeam?.team_name || 'n/a'}`}\n\n` +
              `MY ROSTER SO FAR:\n${rosterStr}\n\n` +
              `TOP AVAILABLE PLAYERS (by rank):\n${availStr}\n\n` +
              `LAST FEW PICKS:\n${recent || 'none yet'}`
          }} />

          <div className="side-card">
            <h3>Recent picks</h3>
            <div className="feed">
              {[...picks].reverse().slice(0, 20).map(p => (
                <div key={p.id} className="feed-row">
                  <b>{Math.floor((p.pick_number - 1) / numTeams) + 1}.{String(((p.pick_number - 1) % numTeams) + 1).padStart(2, '0')}</b>
                  {' '}{teamsById[p.team_id]?.team_name}: {playersById[p.player_id]?.name || p.player_id}
                  <span style={{ opacity: 0.6 }}>
                    {' '}({posLabel(playersById[p.player_id]?.position)} · {playersById[p.player_id]?.nfl_team || 'FA'})
                  </span>
                </div>
              ))}
              {picks.length === 0 && <div className="feed-row">No picks yet.</div>}
            </div>
          </div>
        </div>
      </div>

      {/* ---------- draft board ---------- */}
      <div className="draft-board-tray">
        <details>
          <summary>📋 Draft board — all {TOTAL_ROUNDS} rounds, snake order</summary>
          <DraftBoardGrid
            league={league} teams={teams} picks={picks} playersById={playersById}
            numTeams={numTeams} currentPick={currentPick} secondsLeft={secondsLeft} draftDone={draftDone}
          />
        </details>
      </div>
    </div>
  )
}

// ============================================================
// DRAFT BOARD — full rounds × teams grid
// ============================================================
function DraftBoard({ league, teams, picks, playersById, numTeams }) {
  const [open, setOpen] = useState(true)
  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])
  const order = league.draft_order || teams.map(t => t.id)
  const picksByNumber = useMemo(
    () => Object.fromEntries(picks.map(p => [p.pick_number, p])),
    [picks]
  )

  return (
    <div className="card" style={{ marginTop: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ marginBottom: 0 }}>Draft board</h2>
        <button className="btn btn-sm btn-ghost" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show'}
        </button>
      </div>
      {open && (
        <div className="board-scroll">
          <table className="board">
            <thead>
              <tr>
                <th className="rnd">RD</th>
                {order.map(id => (
                  <th key={id}>{teamsById[id]?.team_name || '?'}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: TOTAL_ROUNDS }).map((_, r) => (
                <tr key={r}>
                  <td className="rnd">{r + 1}</td>
                  {order.map((teamId, col) => {
                    // snake: even rounds left→right, odd rounds right→left
                    const idxInRound = r % 2 === 0 ? col : numTeams - 1 - col
                    const overall = r * numTeams + idxInRound + 1 // 1-indexed pick_number
                    const pick = picksByNumber[overall]
                    const player = pick ? playersById[pick.player_id] : null
                    return (
                      <td key={teamId} className={player ? `filled pos-${player.position}` : ''}>
                        {player ? (
                          <>
                            <div className="bp-name">{player.name}</div>
                            <div className="bp-meta">{player.position} · {player.nfl_team || 'FA'} · #{overall}</div>
                          </>
                        ) : (
                          <span className="bp-empty">#{overall}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ============================================================
// TEAM PAGE — weekly lineup with tap-to-swap, lock, projections
// ============================================================
function TeamPage({ league, teams, myTeamId, isLeagueAdmin }) {
  const [roster, setRoster] = useState([])       // my roster rows for the current week
  const [playersById, setPlayersById] = useState({})
  const [proj, setProj] = useState({})           // player_id -> projected pts (half-PPR)
  const [selectedId, setSelectedId] = useState(null) // roster row id
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const week = league.current_week || 1
  const lockMs = league.lineup_lock_at ? new Date(league.lineup_lock_at).getTime() : null
  const locked = lockMs != null && Date.now() >= lockMs
  const canEdit = !locked || isLeagueAdmin
  const myTeam = teams.find(t => t.id === myTeamId)

  const loadRoster = useCallback(async () => {
    const { data } = await supabase
      .from('rosters').select('*')
      .eq('league_id', league.id).eq('team_id', myTeamId).eq('week', week)
    const rows = data || []
    setRoster(rows)
    const ids = rows.map(r => r.player_id)
    if (ids.length) {
      const { data: ps } = await supabase.from('players').select('*').in('id', ids)
      setPlayersById(Object.fromEntries((ps || []).map(p => [p.id, p])))
    }
  }, [league.id, myTeamId, week])

  useEffect(() => { loadRoster() }, [loadRoster])

  // If the roster is empty, the finalizer may still be writing — retry briefly.
  useEffect(() => {
    if (roster.length > 0) return
    let tries = 0
    const t = setInterval(() => {
      tries += 1
      if (tries > 6) { clearInterval(t); return }
      loadRoster()
    }, 2000)
    return () => clearInterval(t)
  }, [roster.length, loadRoster])

  // Projections for this week (fetched live from Sleeper, half-PPR)
  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const res = await fetch(`https://api.sleeper.app/v1/projections/nfl/regular/${league.season || CURRENT_SEASON}/${week}`)
        if (!res.ok) return
        const raw = await res.json()
        const pairs = Array.isArray(raw)
          ? raw.map(r => [String(r.player_id ?? r.player?.player_id ?? ''), r.stats ?? r])
          : Object.entries(raw).map(([pid, s]) => [String(pid), s])
        const map = {}
        pairs.forEach(([pid, s]) => {
          const pts = s?.pts_half_ppr ?? s?.pts_std
          if (pid && typeof pts === 'number') map[pid] = Math.round(pts * 10) / 10
        })
        if (mounted) setProj(map)
      } catch { /* projections are decorative — fail quietly */ }
    })()
    return () => { mounted = false }
  }, [league.season, week])

  const rowBySlot = useMemo(() => Object.fromEntries(roster.map(r => [r.slot, r])), [roster])

  const handleTap = async (target) => {
    // target: { row } for an occupied slot, or { emptySlot } for an open starter slot
    if (!canEdit || busy) return
    setMsg(null)

    // First tap: select a player
    if (!selectedId) {
      if (target.row) setSelectedId(target.row.id)
      return
    }
    const a = roster.find(r => r.id === selectedId)
    if (!a) { setSelectedId(null); return }

    // Tap self: deselect
    if (target.row && target.row.id === a.id) { setSelectedId(null); return }

    const pa = playersById[a.player_id]
    setBusy(true)
    try {
      if (target.emptySlot) {
        // Move into an open slot
        if (!slotAccepts(pa?.position, target.emptySlot)) {
          setMsg({ t: 'err', v: `${pa?.name || 'That player'} can't go in ${target.emptySlot}.` })
        } else {
          const { error } = await supabase.from('rosters')
            .update({ slot: target.emptySlot }).eq('id', a.id)
          if (error) throw error
          await loadRoster()
        }
      } else {
        // Swap two players
        const b = target.row
        const pb = playersById[b.player_id]
        if (!slotAccepts(pa?.position, b.slot) || !slotAccepts(pb?.position, a.slot)) {
          setMsg({ t: 'err', v: `That swap isn't position-legal (${pa?.position} ↔ ${pb?.position}).` })
        } else {
          // Delete both, reinsert with swapped slots (unique constraints prevent partial states)
          const core = r => ({ league_id: r.league_id, team_id: r.team_id, player_id: r.player_id, week: r.week })
          const { error: delErr } = await supabase.from('rosters').delete().in('id', [a.id, b.id])
          if (delErr) throw delErr
          const { error: insErr } = await supabase.from('rosters').insert([
            { ...core(a), slot: b.slot },
            { ...core(b), slot: a.slot },
          ])
          if (insErr) {
            // restore originals if the swap insert failed
            await supabase.from('rosters').insert([
              { ...core(a), slot: a.slot },
              { ...core(b), slot: b.slot },
            ])
            throw insErr
          }
          await loadRoster()
        }
      }
    } catch (err) {
      setMsg({ t: 'err', v: `Move failed: ${err.message}` })
      await loadRoster()
    }
    setSelectedId(null)
    setBusy(false)
  }

  const renderRow = (slot) => {
    const row = rowBySlot[slot]
    const p = row ? playersById[row.player_id] : null
    const isSel = row && row.id === selectedId
    return (
      <div
        key={slot}
        className={`lineup-row ${isSel ? 'sel' : ''} ${!row ? 'open' : ''} ${canEdit ? 'tappable' : ''}`}
        onClick={() => row ? handleTap({ row }) : handleTap({ emptySlot: slot })}
      >
        <span className="lslot">{slot}</span>
        {p ? (
          <>
            <span className="lname">{p.name}</span>
            <span className="lmeta">{p.position} · {p.nfl_team || 'FA'}</span>
            <span className="lproj">{proj[p.id] != null ? `${proj[p.id]} proj` : '—'}</span>
          </>
        ) : (
          <span className="lmeta">Empty — tap a player, then tap here</span>
        )}
      </div>
    )
  }

  const starterProj = ROSTER_SLOTS.reduce((sum, slot) => {
    const row = rowBySlot[slot]
    return sum + (row && proj[row.player_id] != null ? proj[row.player_id] : 0)
  }, 0)

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 32 }}>{myTeam?.team_name || 'My Team'}</h2>
            <span className="pill active">Week {week}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p className="sub" style={{ marginBottom: 2 }}>Projected starters total</p>
            <div className="display" style={{ fontSize: 34 }}>{Math.round(starterProj * 10) / 10}</div>
          </div>
        </div>

        {locked && (
          <div className="lock-banner">
            Lineups are locked for week {week}
            {isLeagueAdmin ? ' — commissioner override active, edits still allowed.' : '.'}
          </div>
        )}
        {roster.some(r => {
          const p = playersById[r.player_id]
          return p && !slotAccepts(p.position, r.slot)
        }) && (
          <div className="lock-banner" style={{ background: 'rgba(255,90,90,0.14)', borderColor: 'var(--red)', color: 'var(--red-soft)' }}>
            Illegal lineup — a player is in a slot their position doesn't allow
            (this can happen after a trade or add). Tap-swap to fix it before kickoff.
          </div>
        )}
        {!locked && lockMs && (
          <p className="sub" style={{ marginTop: 8 }}>
            Lineups lock {new Date(lockMs).toLocaleString()}.
          </p>
        )}

        <hr className="divider" />
        <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Starters</h3>
        {ROSTER_SLOTS.map(renderRow)}

        <h3 className="display" style={{ fontSize: 20, margin: '18px 0 8px' }}>Bench</h3>
        {BENCH_SLOTS.map(renderRow)}

        {canEdit && (
          <p className="sub" style={{ marginTop: 12 }}>
            Tap a player, then tap another player (or an empty slot) to swap. Position rules apply.
          </p>
        )}
        {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}
      </div>

    </>
  )
}

// ============================================================
// DRAFT ADVISOR — flags roster gaps and recommends picks
// ============================================================
function DraftAdvisor({ myPicks, players, draftedSet, picksRemaining }) {
  const counts = {}
  myPicks.forEach(p => { counts[p.position] = (counts[p.position] || 0) + 1 })

  // Required starters: 1 QB, 2 RB, 2 WR, 1 TE, 1 K, 1 DEF (+1 FLEX from RB/WR/TE)
  const REQ = { QB: 1, RB: 2, WR: 2, TE: 1, K: 1, DEF: 1 }
  const missing = []
  Object.entries(REQ).forEach(([pos, n]) => {
    const gap = n - (counts[pos] || 0)
    for (let i = 0; i < gap; i++) missing.push(pos)
  })
  const skillCount = (counts.RB || 0) + (counts.WR || 0) + (counts.TE || 0)
  const skillReqMet = (counts.RB || 0) >= 2 && (counts.WR || 0) >= 2 && (counts.TE || 0) >= 1
  if (skillReqMet && skillCount < 6) missing.push('FLEX')

  const urgent = missing.length >= picksRemaining && missing.length > 0
  const distinctNeeds = [...new Set(missing.map(m => m === 'FLEX' ? null : m).filter(Boolean))]

  // Best available: at needed positions first, otherwise overall
  const availAll = players.filter(p =>
    !draftedSet.has(p.id) && (p.nfl_team != null || p.adp != null))
  const avail = availAll.filter(p => p.adp != null)
  const suggestions = []
  distinctNeeds.slice(0, 3).forEach(pos => {
    const best = avail.find(p => p.position === pos) || availAll.find(p => p.position === pos)
    if (best) suggestions.push({ ...best, why: `fills ${pos}` })
  })
  if (suggestions.length < 3) {
    for (const p of avail) {
      if (suggestions.length >= 3) break
      if (!suggestions.some(s => s.id === p.id)) {
        suggestions.push({ ...p, why: 'best available' })
      }
    }
  }

  // Summarize needs like "RB ×2, TE, K"
  const needSummary = Object.entries(
    missing.reduce((acc, m) => ({ ...acc, [m]: (acc[m] || 0) + 1 }), {})
  ).map(([pos, n]) => n > 1 ? `${pos} ×${n}` : pos).join(', ')

  return (
    <div className="side-card advisor">
      <h3>Draft advisor</h3>
      {missing.length === 0 ? (
        <p className="adv-ok">✓ All starting slots covered — draft best available for depth.</p>
      ) : (
        <p className={`adv-need ${urgent ? 'urgent' : ''}`}>
          {urgent ? '⚠ MUST FILL: ' : 'Still needed: '}{needSummary}
          <span className="adv-sub"> · {picksRemaining} pick{picksRemaining === 1 ? '' : 's'} left</span>
        </p>
      )}
      {suggestions.length > 0 && (
        <>
          <p className="adv-label">Suggested picks</p>
          {suggestions.map(s => (
            <div key={s.id} className="adv-row">
              <span className="adv-name">{s.name}</span>
              <span className="adv-meta">{s.position} · {s.nfl_team || 'FA'}</span>
              <span className="adv-why">{s.why}</span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

// ============================================================
// COACH SUNDAY — Claude-powered draft guru (via Supabase Edge Function)
// ============================================================
function CoachCard({ buildContext }) {
  const [q, setQ] = useState('')
  const [resp, setResp] = useState(null)
  const [err, setErr] = useState(null)
  const [loading, setLoading] = useState(false)

  const ask = async () => {
    if (loading) return
    setLoading(true); setErr(null)
    try {
      const { data, error } = await supabase.functions.invoke('draft-guru', {
        body: { context: buildContext(), question: q },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      setResp(data?.text || 'Coach went quiet — try again.')
    } catch (e) {
      setErr(`Coach is off the air: ${e.message}`)
    }
    setLoading(false)
  }

  return (
    <div className="side-card coach">
      <h3>🏈 Coach Sunday</h3>
      <p className="sub" style={{ marginBottom: 8 }}>Your AI draft guru. He reads the board — ask him anything.</p>
      <div className="field" style={{ marginBottom: 8 }}>
        <input
          className="input" style={{ minWidth: 0, fontSize: 13, padding: '8px 10px' }}
          placeholder="Optional question… (or just ask for the call)"
          maxLength={300}
          value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') ask() }}
        />
      </div>
      <button className="btn btn-sm btn-turf" disabled={loading} onClick={ask}>
        {loading ? 'Coach is thinking…' : "What's the call, Coach?"}
      </button>
      {resp && <div className="coach-say">{resp}</div>}
      {err && <p className="msg err">{err}</p>}
    </div>
  )
}

// ============================================================
// SCOREBOARD — live matchup scoring (polls Sleeper every 60s)
// ============================================================
function Scoreboard({ league, teams, myTeamId, isLeagueAdmin }) {
  const week = league.current_week || 1
  const source = league.stats_source || 'live'
  const [rosters, setRosters] = useState([])
  const [playersById, setPlayersById] = useState({})
  const [stats, setStats] = useState({})
  const [matchups, setMatchups] = useState([])
  const [proj, setProj] = useState({})
  const [lastFetch, setLastFetch] = useState(null)
  const [sim, setSim] = useState(false)
  const [simF, setSimF] = useState(1)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const { statsYear, statsWeek } = useMemo(() => {
    if (source.startsWith('2025:')) {
      return { statsYear: 2025, statsWeek: parseInt(source.split(':')[1], 10) || 1 }
    }
    return { statsYear: league.season || CURRENT_SEASON, statsWeek: week }
  }, [source, week, league.season])

  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])

  // Load rosters (league-wide, this week) + player records + matchups
  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: ro } = await supabase
        .from('rosters').select('*')
        .eq('league_id', league.id).eq('week', week)
      if (!mounted) return
      setRosters(ro || [])
      const ids = [...new Set((ro || []).map(r => r.player_id))]
      const byId = {}
      for (let i = 0; i < ids.length; i += 300) {
        const { data: ps } = await supabase
          .from('players').select('*').in('id', ids.slice(i, i + 300))
        ;(ps || []).forEach(p => { byId[p.id] = p })
      }
      if (mounted) setPlayersById(byId)
      const { data: mu } = await supabase
        .from('matchups').select('*')
        .eq('league_id', league.id).eq('week', week)
      if (mounted) setMatchups(mu || [])
    })()
    return () => { mounted = false }
  }, [league.id, week])

  // Poll Sleeper stats every 60s while this tab is open
  useEffect(() => {
    let mounted = true
    const fetchStats = async () => {
      try {
        const res = await fetch(`https://api.sleeper.app/v1/stats/nfl/regular/${statsYear}/${statsWeek}`)
        if (!res.ok) return
        const raw = await res.json()
        if (mounted) { setStats(normalizeSleeperStats(raw)); setLastFetch(new Date()) }
      } catch { /* transient network issues — next poll retries */ }
    }
    const fetchProj = async () => {
      try {
        const res = await fetch(`https://api.sleeper.app/v1/projections/nfl/regular/${league.season || CURRENT_SEASON}/${week}`)
        if (!res.ok) return
        const map = {}
        Object.entries(normalizeSleeperStats(await res.json())).forEach(([pid, s]) => {
          const pts = s?.pts_half_ppr ?? s?.pts_std
          if (typeof pts === 'number') map[pid] = pts
        })
        if (mounted) setProj(map)
      } catch { /* fine */ }
    }
    fetchStats(); fetchProj()
    const t = setInterval(fetchStats, 60000)
    return () => { mounted = false; clearInterval(t) }
  }, [statsYear, statsWeek, league.season, week])

  // Simulated-live replay: reveal 0% -> 100% of the week's stats over ~3 min
  useEffect(() => {
    if (!sim) { setSimF(1); return }
    setSimF(0)
    const t = setInterval(() => {
      setSimF(f => {
        const next = Math.min(1, f + 0.028) // ~36 steps × 5s ≈ 3 min
        if (next >= 1) clearInterval(t)
        return next
      })
    }, 5000)
    return () => clearInterval(t)
  }, [sim])

  const starterRows = useMemo(
    () => rosters.filter(r => ROSTER_SLOTS.includes(r.slot)),
    [rosters]
  )

  const playerPts = useCallback((playerId) => {
    const p = playersById[playerId]
    return fantasyPoints(scaleStats(stats[playerId], simF), p?.position)
  }, [playersById, stats, simF])

  const teamScore = useCallback((teamId) => {
    const total = starterRows
      .filter(r => r.team_id === teamId)
      .reduce((sum, r) => sum + playerPts(r.player_id), 0)
    return Math.round(total * 100) / 100
  }, [starterRows, playerPts])

  const myMatchup = matchups.find(m => m.home_team_id === myTeamId || m.away_team_id === myTeamId)
  const [selectedId, setSelectedId] = useState(null)
  useEffect(() => { if (!selectedId && myMatchup) setSelectedId(myMatchup.id) }, [myMatchup, selectedId])
  const selected = matchups.find(m => m.id === selectedId) || myMatchup || matchups[0] || null
  const selIndex = selected ? matchups.findIndex(m => m.id === selected.id) : -1
  const stepMatchup = (dir) => {
    if (matchups.length < 2) return
    const i = (selIndex + dir + matchups.length) % matchups.length
    setSelectedId(matchups[i].id)
  }
  const touchX = useRef(null)

  const finalizeWeek = async () => {
    if (!window.confirm(`Finalize week ${week} scores? This writes results and marks matchups complete.`)) return
    setBusy(true)
    try {
      // 1. per-player scores for all starters
      const scoreRows = starterRows.map(r => ({
        league_id: league.id, team_id: r.team_id, player_id: r.player_id,
        week, fantasy_points: playerPts(r.player_id),
        stats: stats[r.player_id] || null,
      }))
      for (let i = 0; i < scoreRows.length; i += 200) {
        const { error } = await supabase.from('scores')
          .upsert(scoreRows.slice(i, i + 200), { onConflict: 'league_id,team_id,player_id,week' })
        if (error) throw error
      }
      // 2. matchup results
      for (const m of matchups) {
        const { error } = await supabase.from('matchups').update({
          home_score: teamScore(m.home_team_id),
          away_score: teamScore(m.away_team_id),
          completed: true,
        }).eq('id', m.id)
        if (error) throw error
      }
      const { data: mu } = await supabase
        .from('matchups').select('*')
        .eq('league_id', league.id).eq('week', week)
      setMatchups(mu || [])
      sendPush({
        league_id: league.id,
        title: `📊 Week ${week} is final`,
        body: 'Scores are locked in and the standings have moved.',
        tag: 'final',
      })
      setMsg({ t: 'ok', v: `Week ${week} finalized — standings updated.` })
    } catch (err) {
      setMsg({ t: 'err', v: `Finalize failed: ${err.message}` })
    }
    setBusy(false)
  }

  const renderMatchupRow = (m) => {
    const mine = m.home_team_id === myTeamId || m.away_team_id === myTeamId
    const hs = m.completed ? m.home_score : teamScore(m.home_team_id)
    const as = m.completed ? m.away_score : teamScore(m.away_team_id)
    return (
      <div key={m.id} className={`mu-row ${mine ? 'mine' : ''} ${m.id === selected?.id ? 'viewing' : ''}`}
        style={{ cursor: 'pointer' }} title="View head to head"
        onClick={() => setSelectedId(m.id)}>
        <span className={`mu-team ${hs > as ? 'lead' : ''}`}>{teamsById[m.home_team_id]?.team_name || '?'}</span>
        <span className="mu-score">{hs.toFixed(1)}</span>
        <span className="mu-vs">vs</span>
        <span className="mu-score">{as.toFixed(1)}</span>
        <span className={`mu-team away ${as > hs ? 'lead' : ''}`}>{teamsById[m.away_team_id]?.team_name || '?'}</span>
        {m.completed && <span className="mu-final">FINAL</span>}
      </div>
    )
  }

  const myStarters = starterRows.filter(r => r.team_id === myTeamId)

  return (
    <>
      {selected && (() => {
        const sideA = selected.home_team_id, sideB = selected.away_team_id
        const involvesMe = sideA === myTeamId || sideB === myTeamId
        const rowsOf = tid => starterRows.filter(r => r.team_id === tid)
        const bySlot = rows => Object.fromEntries(rows.map(r => [r.slot, r]))
        const aBy = bySlot(rowsOf(sideA)), bBy = bySlot(rowsOf(sideB))
        const aScore = selected.completed ? selected.home_score : teamScore(sideA)
        const bScore = selected.completed ? selected.away_score : teamScore(sideB)
        const projOf = tid => Math.round(rowsOf(tid).reduce((s, r) => s + (proj[r.player_id] || 0), 0) * 10) / 10
        const aProj = projOf(sideA), bProj = projOf(sideB)
        const ytp = tid => rowsOf(tid).filter(r => !stats[r.player_id]).length
        const d = (aScore + Math.max(aProj - aScore, 0)) - (bScore + Math.max(bProj - bScore, 0))
        const winPct = Math.min(99, Math.max(1, Math.round(100 / (1 + Math.pow(10, -d / 25)))))
        return (
          <div className={`card ${involvesMe ? 'hero-card' : ''}`}
            onTouchStart={e => { touchX.current = e.touches[0].clientX }}
            onTouchEnd={e => {
              if (touchX.current == null) return
              const dx = e.changedTouches[0].clientX - touchX.current
              touchX.current = null
              if (Math.abs(dx) > 50) stepMatchup(dx < 0 ? 1 : -1)
            }}>
            <div className="hero-top">
              <span className="adv-label" style={{ margin: 0 }}>
                Head to head{involvesMe ? ' · your game' : ''}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button className="btn btn-xs btn-ghost" onClick={() => stepMatchup(-1)} aria-label="Previous game">‹</button>
                <span className="dt-sub">Game {selIndex + 1} of {matchups.length} · swipe</span>
                <button className="btn btn-xs btn-ghost" onClick={() => stepMatchup(1)} aria-label="Next game">›</button>
              </div>
            </div>
            <div className="hero-grid">
              <div className="hero-side">
                <div className="hero-team">{teamsById[sideA]?.team_name}</div>
                <div className="hero-score">{aScore.toFixed(1)}</div>
                <div className="hero-proj">PROJ FINAL {aProj.toFixed(1)} · YET TO PLAY {ytp(sideA)}</div>
              </div>
              <div className="hero-mid">
                <span className="dt-label">Win prob</span>
                <div className="winbar"><div className="winbar-fill" style={{ width: `${winPct}%` }} /></div>
                <span className="hero-win">{winPct} / {100 - winPct}</span>
              </div>
              <div className="hero-side away">
                <div className="hero-team">{teamsById[sideB]?.team_name}</div>
                <div className="hero-score">{bScore.toFixed(1)}</div>
                <div className="hero-proj">PROJ FINAL {bProj.toFixed(1)} · YET TO PLAY {ytp(sideB)}</div>
              </div>
            </div>
            <div className="h2h-thead">
              <span style={{ flex: 1 }}>{(teamsById[sideA]?.user_name || '').toUpperCase()}</span>
              <span className="h2h-pts">PTS</span>
              <span className="h2h-slot">POS</span>
              <span className="h2h-pts">PTS</span>
              <span style={{ flex: 1, textAlign: 'right' }}>{(teamsById[sideB]?.user_name || '').toUpperCase()}</span>
            </div>
            {ROSTER_SLOTS.map(slot => {
              const a = aBy[slot], b = bBy[slot]
              const pa = a ? playersById[a.player_id] : null
              const pb = b ? playersById[b.player_id] : null
              const apts = a ? playerPts(a.player_id) : 0
              const bpts = b ? playerPts(b.player_id) : 0
              return (
                <div key={slot} className="h2h-row">
                  <span className="h2h-name">
                    {pa ? pa.name : '—'}
                    {pa && <span className="h2h-meta">{pa.nfl_team || 'FA'}{stats[a.player_id] ? '' : ' · yet to play'}{injuryTag(pa) ? ` · ${injuryTag(pa)}` : ''}</span>}
                  </span>
                  <span className={`h2h-pts ${apts > bpts ? 'lead' : ''}`}>{a && stats[a.player_id] ? apts.toFixed(1) : '—'}</span>
                  <span className="h2h-slot">{slot.replace(/[0-9]/g, '')}</span>
                  <span className={`h2h-pts ${bpts > apts ? 'lead' : ''}`}>{b && stats[b.player_id] ? bpts.toFixed(1) : '—'}</span>
                  <span className="h2h-name away">
                    {pb ? pb.name : '—'}
                    {pb && <span className="h2h-meta">{pb.nfl_team || 'FA'}{stats[b.player_id] ? '' : ' · yet to play'}{injuryTag(pb) ? ` · ${injuryTag(pb)}` : ''}</span>}
                  </span>
                </div>
              )
            })}
          </div>
        )
      })()}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 32 }}>Week {week} Scoreboard</h2>
            <span className={`pill ${source === 'live' ? 'active' : 'mock'}`}>
              {source === 'live' ? `live · ${statsYear}` : `mock · 2025 wk ${statsWeek}`}
            </span>
          </div>
          <div style={{ textAlign: 'right', fontSize: 12, opacity: 0.6 }}>
            {lastFetch
              ? `Stats updated ${lastFetch.toLocaleTimeString()} · ${Object.keys(stats).length} stat lines`
              : 'Fetching stats…'}
            <br />auto-refreshes every 60s
            {sim && simF < 1 && <><br /><b>SIMULATING: {Math.round(simF * 100)}% of game time</b></>}
          </div>
        </div>

        {Object.keys(stats).length === 0 && lastFetch && (
          <div className="lock-banner" style={{ background: 'rgba(220,43,220,0.14)', borderColor: 'var(--magenta)', color: 'var(--magenta-soft)' }}>
            No stats exist for {statsYear} week {statsWeek} — {statsYear >= CURRENT_SEASON
              ? 'that week hasn\u2019t been played yet. Set a 2025 mock week in Commissioner Controls to test with real data.'
              : 'check the week number.'}
          </div>
        )}

        {matchups.length === 0 ? (
          <>
            <hr className="divider" />
            <p className="sub">No matchups for week {week} yet — the commissioner needs to generate the season schedule (Commissioner Controls → Generate season schedule).</p>
          </>
        ) : (
          <>
            <hr className="divider" />
            {matchups.map(renderMatchupRow)}
          </>
        )}

        {isLeagueAdmin && matchups.length > 0 && (
          <div className="admin-actions" style={{ marginTop: 14 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
              <input type="checkbox" checked={sim} onChange={e => setSim(e.target.checked)} />
              Simulate live game (3-min replay)
            </label>
            <button className="btn btn-sm btn-primary" disabled={busy} onClick={finalizeWeek}>
              Finalize week {week}
            </button>
          </div>
        )}
        {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}
      </div>


    </>
  )
}

// ============================================================
// STANDINGS — computed from completed matchups
// ============================================================
function Standings({ league, teams, myTeamId, isLeagueAdmin }) {
  const [allMatchups, setAllMatchups] = useState([])
  const [playoffGames, setPlayoffGames] = useState([])
  const [subtab, setSubtab] = useState('overall') // overall | power | weeks | schedule
  const [viewWeek, setViewWeek] = useState(null)
  const [allGames, setAllGames] = useState([])
  const [poMsg, setPoMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    // Regular-season games drive records and the weeks browser...
    const { data } = await supabase.from('matchups').select('*')
      .eq('league_id', league.id).eq('is_playoff', false)
    setAllMatchups(data || [])
    // ...and all games (playoffs included) feed the week-by-week results view.
    const { data: everyGame } = await supabase.from('matchups').select('*')
      .eq('league_id', league.id)
    setAllGames(everyGame || [])
    const { data: po } = await supabase.from('matchups').select('*')
      .eq('league_id', league.id).eq('is_playoff', true)
      .order('week', { ascending: true })
    setPlayoffGames(po || [])
  }, [league.id])

  useEffect(() => { reload() }, [reload])

  const matchups = useMemo(() => allMatchups.filter(m => m.completed), [allMatchups])

  const rows = useMemo(() => {
    const rec = {}
    teams.forEach(t => { rec[t.id] = { team: t, w: 0, l: 0, t: 0, pf: 0, pa: 0, seq: [], scores: [] } })
    ;[...matchups].sort((a, b) => a.week - b.week).forEach(m => {
      const h = rec[m.home_team_id], a = rec[m.away_team_id]
      if (!h || !a) return
      h.pf += m.home_score; h.pa += m.away_score; h.scores.push(m.home_score)
      a.pf += m.away_score; a.pa += m.home_score; a.scores.push(m.away_score)
      if (m.home_score > m.away_score) { h.w++; a.l++; h.seq.push('W'); a.seq.push('L') }
      else if (m.away_score > m.home_score) { a.w++; h.l++; a.seq.push('W'); h.seq.push('L') }
      else { h.t++; a.t++; h.seq.push('T'); a.seq.push('T') }
    })
    const streak = seq => {
      if (!seq.length) return '—'
      const last = seq[seq.length - 1]
      let n = 0
      for (let i = seq.length - 1; i >= 0 && seq[i] === last; i--) n++
      return `${last}${n}`
    }
    return Object.values(rec)
      .map(r => ({ ...r, stk: streak(r.seq) }))
      .sort((x, y) => (y.w - x.w) || (y.pf - x.pf))
  }, [teams, matchups])

  // ---- Monte Carlo playoff odds: runs AFTER render in small chunks so the
  //      UI never blocks (10,000 sims was freezing the paint when computed
  //      synchronously during render) ----
  const [playoffOdds, setPlayoffOdds] = useState(null)
  useEffect(() => {
    if (matchups.length === 0 || !myTeamId || teams.length === 0) { setPlayoffOdds(null); return }
    let cancelled = false
    const ids = teams.map(t => t.id)
    const idx = Object.fromEntries(ids.map((id, i) => [id, i]))
    const n = ids.length
    let allScores = []
    rows.forEach(r => { allScores = allScores.concat(r.scores) })
    const lgMean = allScores.reduce((s, x) => s + x, 0) / Math.max(1, allScores.length)
    const lgStd = Math.sqrt(allScores.reduce((s, x) => s + (x - lgMean) ** 2, 0) / Math.max(1, allScores.length)) || 20
    const meanA = new Float64Array(n), stdA = new Float64Array(n)
    rows.forEach(r => {
      const i = idx[r.team.id]
      const cnt = r.scores.length
      const mean = cnt >= 2 ? r.pf / cnt : lgMean
      const std = cnt >= 3
        ? Math.sqrt(r.scores.reduce((s, x) => s + (x - mean) ** 2, 0) / cnt) || lgStd
        : lgStd
      meanA[i] = mean; stdA[i] = Math.max(8, std)
    })
    const remaining = allMatchups
      .filter(m => !m.completed)
      .map(m => [idx[m.home_team_id], idx[m.away_team_id]])
      .filter(p => p[0] != null && p[1] != null)
    if (remaining.length === 0) {
      const i = rows.findIndex(r => r.team.id === myTeamId)
      setPlayoffOdds(i >= 0 && i < 6 ? 100 : 0)
      return
    }
    const baseW = new Float64Array(n), basePF = new Float64Array(n)
    rows.forEach(r => { baseW[idx[r.team.id]] = r.w; basePF[idx[r.team.id]] = r.pf })
    const me = idx[myTeamId]
    const gauss = () => {
      let u = 0, v = 0
      while (u === 0) u = Math.random()
      while (v === 0) v = Math.random()
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
    }
    const SIMS = 10000, CHUNK = 500
    let done = 0, made = 0
    const order = Array.from({ length: n }, (_, i) => i)
    const runChunk = () => {
      if (cancelled) return
      for (let s = 0; s < CHUNK && done < SIMS; s++, done++) {
        const w = Float64Array.from(baseW), pf = Float64Array.from(basePF)
        for (const [h, a] of remaining) {
          const hs = meanA[h] + stdA[h] * gauss()
          const as2 = meanA[a] + stdA[a] * gauss()
          pf[h] += hs; pf[a] += as2
          if (hs >= as2) w[h]++; else w[a]++
        }
        for (let i = 0; i < n; i++) order[i] = i
        order.sort((x, y) => (w[y] - w[x]) || (pf[y] - pf[x]))
        if (order.indexOf(me) < 6) made++
      }
      if (done < SIMS) setTimeout(runChunk, 0)
      else if (!cancelled) setPlayoffOdds(Math.round((made / SIMS) * 1000) / 10)
    }
    setPlayoffOdds(null)
    const t = setTimeout(runChunk, 50)
    return () => { cancelled = true; clearTimeout(t) }
  }, [rows, allMatchups, teams, myTeamId, matchups.length])

  // ---- Power rankings: recent form + season strength ----
  const power = useMemo(() => {
    return rows.map(r => {
      const n = r.scores.length || 1
      const last3 = r.scores.slice(-3)
      const recent = last3.length ? last3.reduce((s, x) => s + x, 0) / last3.length : 0
      const season = r.pf / n
      const winPct = (r.w + 0.5 * r.t) / Math.max(1, r.w + r.l + r.t)
      return { ...r, score: Math.round((season * 0.4 + recent * 0.4 + winPct * 100 * 0.2) * 10) / 10 }
    }).sort((a, b) => b.score - a.score)
  }, [rows])

  // ---- My schedule ----
  const mySchedule = useMemo(() => {
    return [...allMatchups]
      .filter(m => m.home_team_id === myTeamId || m.away_team_id === myTeamId)
      .sort((a, b) => a.week - b.week)
      .map(m => {
        const home = m.home_team_id === myTeamId
        const oppId = home ? m.away_team_id : m.home_team_id
        const mine = home ? m.home_score : m.away_score
        const theirs = home ? m.away_score : m.home_score
        return {
          week: m.week,
          opp: teams.find(t => t.id === oppId)?.team_name || '?',
          done: m.completed,
          res: m.completed ? (mine > theirs ? 'W' : mine < theirs ? 'L' : 'T') : null,
          mine, theirs,
        }
      })
  }, [allMatchups, myTeamId, teams])

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h2 style={{ marginBottom: 0 }}>Standings</h2>
        <div className="tabs" style={{ margin: 0 }}>
          {['overall', 'power', 'weeks', 'schedule'].map(t => (
            <button key={t} className={`tab ${subtab === t ? 'on' : ''}`}
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => setSubtab(t)}>{t}</button>
          ))}
        </div>
      </div>

      {subtab === 'overall' && (
        <>
          <p className="adv-label" style={{ marginTop: 12 }}>Playoff seeds 1–6</p>
          <div className="board-scroll">
            <table className="board" style={{ minWidth: 560 }}>
              <thead>
                <tr><th>#</th><th>Team</th><th>W-L</th><th>PF</th><th>PA</th><th>STK</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <React.Fragment key={r.team.id}>
                    {i === 6 && (
                      <tr><td colSpan={6} style={{ padding: '8px', border: 'none' }}>
                        <span className="adv-label" style={{ margin: 0 }}>In the hunt</span>
                      </td></tr>
                    )}
                    <tr style={r.team.id === myTeamId ? { background: 'rgba(248,94,50,0.10)' } : undefined}>
                      <td className="rnd">{i + 1}</td>
                      <td className="filled"><span className="bp-name">{r.team.team_name}</span>
                        <div className="bp-meta">{(r.team.user_name || '').toUpperCase()}{r.team.id === myTeamId ? ' · YOUR TEAM' : ''}</div></td>
                      <td>{r.w}-{r.l}{r.t > 0 ? `-${r.t}` : ''}</td>
                      <td>{(Math.round(r.pf * 10) / 10).toFixed(1)}</td>
                      <td>{(Math.round(r.pa * 10) / 10).toFixed(1)}</td>
                      <td>{r.stk}</td>
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {matchups.length > 0 && (
            <div className="odds-row">
              <div>
                <span className="dt-label">Your playoff odds</span>
                <div className="dt-sub">Simulated 10,000 seasons</div>
              </div>
              <span className="odds-num">{playoffOdds != null ? `${playoffOdds}%` : '…'}</span>
            </div>
          )}
        </>
      )}

      {subtab === 'power' && (
        <>
          <p className="sub" style={{ marginTop: 12 }}>Recent form (40%) + season scoring (40%) + record (20%).</p>
          {power.map((r, i) => (
            <div key={r.team.id} className="lineup-row" style={r.team.id === myTeamId ? { borderColor: 'var(--orange)' } : undefined}>
              <span className="lslot">{i + 1}</span>
              <span className="lname">{r.team.team_name}
                <span className="lmeta" style={{ display: 'block' }}>{r.w}-{r.l} · {r.stk}</span></span>
              <span className="tp-col tp-pts">{r.score.toFixed(1)}</span>
            </div>
          ))}
          {power.every(p => p.scores.length === 0) && <p className="sub">Rankings appear after the first finalized week.</p>}
        </>
      )}

      {subtab === 'weeks' && (() => {
        const source = allGames.length ? allGames : allMatchups
        const weeksWithGames = [...new Set(source.map(m => m.week))].sort((a, b) => a - b)
        const done = source.filter(m => m.completed).map(m => m.week)
        const latest = done.length ? Math.max(...done) : (weeksWithGames[0] || 1)
        const wk = viewWeek || latest
        const games = source.filter(m => m.week === wk)
          .sort((a, b) => Math.max(b.home_score, b.away_score) - Math.max(a.home_score, a.away_score))
        const nameOf = id => teams.find(t => t.id === id)?.team_name || '?'
        const scores = games.flatMap(g => [g.home_score, g.away_score])
        const high = scores.length ? Math.max(...scores) : null
        const anyDone = games.some(g => g.completed)
        return (
          <>
            <p className="sub" style={{ marginTop: 12 }}>Every result, week by week.</p>
            <div className="pool-controls" style={{ marginBottom: 12 }}>
              {weeksWithGames.map(w => (
                <button key={w} className={`chip ${w === wk ? 'on' : ''}`} onClick={() => setViewWeek(w)}>
                  {source.some(m => m.week === w && m.is_playoff) ? `WK ${w} 🏆` : `WK ${w}`}
                </button>
              ))}
            </div>
            {!anyDone && (
              <p className="sub">Week {wk} hasn’t been finalized yet — scores appear once the commissioner closes the week.</p>
            )}
            {games.map(g => {
              const hs = g.home_score || 0, as = g.away_score || 0
              return (
                <div key={g.id} className={`mu-row ${g.home_team_id === myTeamId || g.away_team_id === myTeamId ? 'mine' : ''}`}>
                  <span className={`mu-team ${g.completed && hs > as ? 'lead' : ''}`}>{nameOf(g.home_team_id)}</span>
                  <span className="mu-score">{g.completed ? hs.toFixed(1) : '—'}</span>
                  <span className="mu-vs">vs</span>
                  <span className="mu-score">{g.completed ? as.toFixed(1) : '—'}</span>
                  <span className={`mu-team away ${g.completed && as > hs ? 'lead' : ''}`}>{nameOf(g.away_team_id)}</span>
                  {g.completed && high != null && Math.max(hs, as) === high && (
                    <span className="mu-final" style={{ background: 'var(--cyan)' }}>HIGH</span>
                  )}
                  {g.completed && <span className="mu-final">FINAL</span>}
                </div>
              )
            })}
            {anyDone && high != null && (
              <p className="sub" style={{ marginTop: 10 }}>
                Week {wk} high score: <b style={{ color: 'var(--cyan)' }}>{high.toFixed(1)}</b>
              </p>
            )}
          </>
        )
      })()}

      {subtab === 'schedule' && (
        <>
          <p className="sub" style={{ marginTop: 12 }}>Your season, week by week.</p>
          {mySchedule.length === 0 && <p className="sub">Schedule appears once the commissioner generates it.</p>}
          {mySchedule.map(g => (
            <div key={g.week} className="lineup-row">
              <span className="lslot">WK {g.week}</span>
              <span className="lname">vs {g.opp}</span>
              {g.done ? (
                <span className={`tp-col ${g.res === 'W' ? 'tp-pts' : ''}`} style={g.res === 'L' ? { color: 'var(--red)' } : undefined}>
                  {g.res} {g.mine.toFixed(1)}–{g.theirs.toFixed(1)}
                </span>
              ) : (
                <span className="tp-col">—</span>
              )}
            </div>
          ))}
        </>
      )}

      <hr className="divider" />
      <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Playoffs</h3>
      {playoffGames.length === 0 ? (
        <p className="sub">Bracket appears when the commissioner generates round 1 (top 6: seeds 1-2 get byes; 3v6 and 4v5 in week 14).</p>
      ) : (
        [...new Set(playoffGames.map(g => g.week))].map(wk => (
          <div key={wk}>
            <p className="adv-label">Week {wk}{wk === 14 ? ' · Round 1' : wk === 15 ? ' · Semifinals' : ' · Championship'}</p>
            {playoffGames.filter(g => g.week === wk).map(g => {
              const tById = Object.fromEntries(teams.map(t => [t.id, t]))
              return (
                <div key={g.id} className="mu-row">
                  <span className={`mu-team ${g.completed && g.home_score > g.away_score ? 'lead' : ''}`}>{tById[g.home_team_id]?.team_name}</span>
                  <span className="mu-score">{(g.home_score || 0).toFixed(1)}</span>
                  <span className="mu-vs">vs</span>
                  <span className="mu-score">{(g.away_score || 0).toFixed(1)}</span>
                  <span className={`mu-team away ${g.completed && g.away_score > g.home_score ? 'lead' : ''}`}>{tById[g.away_team_id]?.team_name}</span>
                  {g.completed && <span className="mu-final">FINAL</span>}
                </div>
              )
            })}
          </div>
        ))
      )}
      {isLeagueAdmin && (
        <div className="admin-actions" style={{ marginTop: 10 }}>
          <button className="btn btn-sm" disabled={busy} onClick={async () => {
            setBusy(true); setPoMsg(null)
            try {
              const seeds = rows.map(r => r.team.id)
              const completedPO = playoffGames.filter(g => g.completed)
              // A tied playoff game advances the better seed, not the home slot.
              const winnerOf = g => {
                if (g.home_score === g.away_score) {
                  return seeds.indexOf(g.home_team_id) <= seeds.indexOf(g.away_team_id)
                    ? g.home_team_id : g.away_team_id
                }
                return g.home_score > g.away_score ? g.home_team_id : g.away_team_id
              }
              let inserts = []
              if (playoffGames.length === 0) {
                inserts = [
                  { week: 14, home_team_id: seeds[2], away_team_id: seeds[5] },
                  { week: 14, home_team_id: seeds[3], away_team_id: seeds[4] },
                ]
              } else if (playoffGames.filter(g => g.week === 14).length === 2 &&
                         completedPO.filter(g => g.week === 14).length === 2 &&
                         playoffGames.filter(g => g.week === 15).length === 0) {
                const r1 = completedPO.filter(g => g.week === 14)
                const winners = r1.map(winnerOf)
                const seedIndex = id => seeds.indexOf(id)
                winners.sort((a, b) => seedIndex(a) - seedIndex(b))
                inserts = [
                  { week: 15, home_team_id: seeds[0], away_team_id: winners[1] },
                  { week: 15, home_team_id: seeds[1], away_team_id: winners[0] },
                ]
              } else if (completedPO.filter(g => g.week === 15).length === 2 &&
                         playoffGames.filter(g => g.week === 16).length === 0) {
                const semis = completedPO.filter(g => g.week === 15)
                inserts = [
                  { week: 16, home_team_id: winnerOf(semis[0]), away_team_id: winnerOf(semis[1]) },
                ]
              } else {
                setPoMsg({ t: 'err', v: 'Next round unlocks when the current playoff round is finalized.' })
              }
              if (inserts.length) {
                const { error } = await supabase.from('matchups').insert(
                  inserts.map(m => ({ ...m, league_id: league.id, is_playoff: true }))
                )
                if (error) throw error
                setPoMsg({ t: 'ok', v: 'Playoff round generated.' })
                await reload()
              }
            } catch (err) {
              setPoMsg({ t: 'err', v: `Bracket failed: ${err.message}` })
            }
            setBusy(false)
          }}>
            Generate next playoff round
          </button>
        </div>
      )}
      {poMsg && <p className={`msg ${poMsg.t}`}>{poMsg.v}</p>}
    </div>
  )
}

// ============================================================
// FREE AGENTS — add/drop players not on any roster
// ============================================================
function FreeAgents({ league, teams, myTeamId, isLeagueAdmin }) {
  const [players, setPlayers] = useState([])
  const [rostered, setRostered] = useState(new Set())
  const [myRoster, setMyRoster] = useState([])
  const [search, setSearch] = useState('')
  const [posFilter, setPosFilter] = useState('ALL')
  const [adding, setAdding] = useState(null) // player being added (opens drop picker)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const week = league.current_week || 1
  const lockMs = league.lineup_lock_at ? new Date(league.lineup_lock_at).getTime() : null
  const locked = lockMs != null && Date.now() >= lockMs
  const canMove = !locked || isLeagueAdmin

  const [faProj, setFaProj] = useState({})
  const [faKickoffs, setFaKickoffs] = useState(null)
  const [myPlayers, setMyPlayers] = useState({})
  useEffect(() => {
    let mounted = true
    fetchKickoffs(league.season || CURRENT_SEASON, week)
      .then(m => { if (mounted) setFaKickoffs(m) })
      .catch(() => {})
    return () => { mounted = false }
  }, [league.season, week])
  const reload = useCallback(async () => {
    const all = await loadAllPlayers()
    // A real free agent is on an NFL roster today. Players with no team are
    // retired, cut, or unsigned — they were showing up as draftable ghosts.
    setPlayers(all.filter(p =>
      (p.nfl_team != null || p.position === 'DEF') && p.status !== 'inactive'))
    try {
      const res = await fetch(`https://api.sleeper.app/v1/projections/nfl/regular/${league.season || CURRENT_SEASON}/${week}`)
      if (res.ok) {
        const map = {}
        Object.entries(normalizeSleeperStats(await res.json())).forEach(([pid, s]) => {
          const pts = s?.pts_half_ppr ?? s?.pts_std
          if (typeof pts === 'number') map[pid] = Math.round(pts * 10) / 10
        })
        setFaProj(map)
      }
    } catch { /* fine */ }
    const { data: ro } = await supabase
      .from('rosters').select('*')
      .eq('league_id', league.id).eq('week', week)
    setRostered(new Set((ro || []).map(r => r.player_id)))
    const mine = (ro || []).filter(r => r.team_id === myTeamId)
    setMyRoster(mine)
    // Fetch my players explicitly — a cut or inactive player won't be in the
    // free-agent pool, which used to leave the release list showing blank rows.
    const myIds = mine.map(r => r.player_id)
    if (myIds.length) {
      const { data: ps } = await supabase.from('players').select('*').in('id', myIds)
      setMyPlayers(Object.fromEntries((ps || []).map(p => [p.id, p])))
    }
  }, [league.id, week, myTeamId])

  useEffect(() => { reload() }, [reload])

  const playersById = useMemo(() => Object.fromEntries(players.map(p => [p.id, p])), [players])

  const pool = useMemo(() => {
    const q = search.trim().toLowerCase()
    return players
      .filter(p => !rostered.has(p.id))
      .filter(p => posFilter === 'ALL' || p.position === posFilter)
      .filter(p => !q || p.name.toLowerCase().includes(q))
      .slice(0, 100)
  }, [players, rostered, posFilter, search])

  const executeAddDrop = async (addPlayer, dropRow) => {
    setBusy(true); setMsg(null)
    try {
      const dropped = playersById[dropRow.player_id]
      // Can't drop someone mid-game, and can't add a player whose game began
      const koDrop = faKickoffs?.[dropped?.nfl_team]
      const koAdd = faKickoffs?.[addPlayer.nfl_team]
      if (koDrop && Date.now() >= koDrop.kickoff && ROSTER_SLOTS.includes(dropRow.slot)) {
        throw new Error(`${dropped?.name}'s game has already started — you can't drop a starter mid-game.`)
      }
      if (koAdd && Date.now() >= koAdd.kickoff) {
        throw new Error(`${addPlayer.name}'s game has already started — he isn't available until next week.`)
      }
      // vacate the dropped player's slot; incoming takes it if legal, else it
      // stays put and the lineup-legality banner on My Team flags it
      const slot = slotAccepts(addPlayer.position, dropRow.slot) ? dropRow.slot
        : (dropRow.slot.startsWith('BN') ? dropRow.slot : dropRow.slot)
      const { error: delErr } = await supabase.from('rosters').delete().eq('id', dropRow.id)
      if (delErr) throw delErr
      const { error: insErr } = await supabase.from('rosters').insert({
        league_id: league.id, team_id: myTeamId, player_id: addPlayer.id, slot, week,
      })
      if (insErr) {
        await supabase.from('rosters').insert({
          league_id: league.id, team_id: myTeamId, player_id: dropRow.player_id, slot: dropRow.slot, week,
        })
        throw insErr
      }
      await supabase.from('transactions').insert({
        league_id: league.id, team_id: myTeamId, type: 'add',
        detail: {
          summary: `${teams.find(t => t.id === myTeamId)?.team_name || 'Team'} added ` +
            `${addPlayer.name} (${addPlayer.position}), dropped ${dropped?.name || '?'} (${dropped?.position || '?'})`,
        },
      })
      setMsg({ t: 'ok', v: `Added ${addPlayer.name}, dropped ${dropped?.name}.` })
      setAdding(null)
      await reload()
    } catch (err) {
      setMsg({ t: 'err', v: `Move failed: ${err.message}` })
    }
    setBusy(false)
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ fontSize: 32 }}>Free agents</h2>
        <span className="pill active">Week {week}</span>
      </div>
      {!canMove && (
        <div className="lock-banner">Lineups are locked — adds and drops reopen when the week advances.</div>
      )}
      <p className="sub" style={{ marginTop: 8 }}>
        Rosters hold 16 — adding a player means dropping one. First come, first served.
      </p>

      <div className="pool-controls">
        <input className="input" style={{ minWidth: 220 }}
          placeholder={`Search ${players.filter(p => !rostered.has(p.id)).length} available players…`}
          value={search} onChange={e => setSearch(e.target.value)} />
        {['ALL', ...FANTASY_POSITIONS].map(pos => (
          <button key={pos} className={`chip ${posFilter === pos ? 'on' : ''}`}
            onClick={() => setPosFilter(pos)}>{pos}</button>
        ))}
      </div>

      <div className="pool">
        {pool.map(p => (
          <div key={p.id} className={`pool-row pos-${p.position}`}>
            <span className="pname">{p.name}</span>
            <span className="pmeta">{p.position} · {p.nfl_team || 'FA'}</span>
            <span className="prank" title="Kickoff">{faKickoffs ? gameLabel(faKickoffs[p.nfl_team]) : ''}</span>
            <span className="prank" title="This week's projection">{faProj[p.id] != null ? `${faProj[p.id]} proj` : '—'}</span>
            <span className="prank" title="2025 avg/game">{p.last_season_avg != null ? `${p.last_season_avg} avg` : '—'}</span>
            {(() => {
              const ko = faKickoffs?.[p.nfl_team]
              const started = ko && Date.now() >= ko.kickoff
              return (
                <button className="btn btn-xs btn-primary" disabled={!canMove || busy || started}
                  title={started ? 'His game has already started' : 'Add to your roster'}
                  onClick={() => setAdding(p)}>
                  {started ? 'LOCKED' : 'ADD'}
                </button>
              )
            })()}
          </div>
        ))}
        {pool.length === 0 && <div className="pool-row">No free agents match.</div>}
      </div>

      {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}

      {adding && (
        <>
          <div className="drawer-backdrop" onClick={() => setAdding(null)} />
          <div className="release-sheet">
            <div className="setup-head">
              <div style={{ minWidth: 0 }}>
                <span className="adv-label" style={{ margin: 0 }}>Adding</span>
                <h2 style={{ marginBottom: 0, fontSize: 22 }}>{adding.name}</h2>
                <p className="sub" style={{ marginBottom: 0, marginTop: 2 }}>
                  {adding.position} · {adding.nfl_team || 'FA'}
                  {faProj[adding.id] != null ? ` · ${faProj[adding.id]} proj` : ''}
                </p>
              </div>
              <button className="drawer-close" onClick={() => setAdding(null)} aria-label="Cancel">✕</button>
            </div>

            <p className="sub" style={{ marginBottom: 10 }}>
              Rosters hold {TOTAL_ROUNDS}. Choose who to release to make room.
            </p>

            <div className="release-list">
              {[...myRoster]
                .sort((a, b) => {
                  const ai = ROSTER_SLOTS.indexOf(a.slot), bi = ROSTER_SLOTS.indexOf(b.slot)
                  return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
                })
                .map(r => {
                  const p = myPlayers[r.player_id] || playersById[r.player_id]
                  const ko = faKickoffs?.[p?.nfl_team]
                  const started = ko && Date.now() >= ko.kickoff
                  const isStarter = ROSTER_SLOTS.includes(r.slot)
                  const blocked = started && isStarter
                  return (
                    <div key={r.id} className={`release-row ${blocked ? 'blocked' : ''}`}>
                      <span className="lslot">{r.slot}</span>
                      <span className="lname">
                        {p?.name || r.player_id}
                        <span className="lmeta" style={{ display: 'block' }}>
                          {p?.position || '?'} · {p?.nfl_team || 'FA'}
                          {faKickoffs ? ` · ${gameLabel(ko)}` : ''}
                        </span>
                      </span>
                      <span className="tp-col">{faProj[r.player_id] != null ? faProj[r.player_id].toFixed(1) : '—'}</span>
                      <button className={`btn btn-xs ${blocked ? '' : 'btn-primary'}`}
                        disabled={busy || blocked}
                        title={blocked ? 'His game has started — starters cannot be released mid-game' : 'Release and add'}
                        onClick={() => executeAddDrop(adding, r)}>
                        {blocked ? '🔒' : 'RELEASE'}
                      </button>
                    </div>
                  )
                })}
              {myRoster.length === 0 && (
                <p className="sub">Your roster is still loading — give it a second and try again.</p>
              )}
            </div>

            <button className="btn btn-ghost" style={{ width: '100%', marginTop: 12 }}
              onClick={() => setAdding(null)}>Cancel</button>
          </div>
        </>
      )}
    </div>
  )
}

// ============================================================
// TRADES — propose, accept, reject (executed by admin's client)
// ============================================================
function TradesPanel({ league, teams, myTeamId }) {
  const [trades, setTrades] = useState([])
  const [playersById, setPlayersById] = useState({})
  const [proposing, setProposing] = useState(false)
  const [targetTeamId, setTargetTeamId] = useState('')
  const [myRoster, setMyRoster] = useState([])
  const [theirRoster, setTheirRoster] = useState([])
  const [giveIds, setGiveIds] = useState([])
  const [getIds, setGetIds] = useState([])
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [coachTake, setCoachTake] = useState({}) // trade_id -> analysis text
  const [coachBusy, setCoachBusy] = useState(null)

  const week = league.current_week || 1
  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])

  const askCoachAboutTrade = async (tr) => {
    setCoachBusy(tr.id)
    const nameLine = pid => {
      const p = playersById[pid]
      return p ? `${p.name} (${p.position} ${p.nfl_team || 'FA'}${p.last_season_avg != null ? `, 2025 avg ${p.last_season_avg}` : ''})` : pid
    }
    const context =
      `TRADE ANALYSIS REQUEST — no live draft pick is happening.\n` +
      `Proposed trade in a ${MAX_TEAMS}-team half-PPR league, week ${week}:\n` +
      `${teamsById[tr.from_team_id]?.team_name} sends: ${(tr.from_player_ids || []).map(nameLine).join('; ')}\n` +
      `${teamsById[tr.to_team_id]?.team_name} sends: ${(tr.to_player_ids || []).map(nameLine).join('; ')}\n` +
      `The manager asking is ${teamsById[myTeamId]?.team_name}. Analyze who wins this trade and why, in 60-90 words.`
    try {
      const { data, error } = await supabase.functions.invoke('draft-guru', {
        body: { context, question: 'Who wins this trade, Coach?' },
      })
      if (error) throw error
      setCoachTake(prev => ({ ...prev, [tr.id]: data?.text || 'Coach went quiet.' }))
    } catch (e) {
      setCoachTake(prev => ({ ...prev, [tr.id]: `Coach is off the air: ${e.message}` }))
    }
    setCoachBusy(null)
  }

  const loadTrades = useCallback(async () => {
    const { data } = await supabase
      .from('trades').select('*')
      .eq('league_id', league.id)
      .in('status', ['pending', 'accepted'])
      .order('created_at', { ascending: false })
    const tr = (data || []).filter(t => t.from_team_id === myTeamId || t.to_team_id === myTeamId)
    setTrades(tr)
    const ids = [...new Set(tr.flatMap(t => [...(t.from_player_ids || []), ...(t.to_player_ids || [])]))]
    if (ids.length) {
      const { data: ps } = await supabase.from('players').select('*').in('id', ids)
      setPlayersById(prev => ({ ...prev, ...Object.fromEntries((ps || []).map(p => [p.id, p])) }))
    }
  }, [league.id, myTeamId])

  useEffect(() => {
    loadTrades()
    const channel = supabase
      .channel(`trades-panel-${league.id}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'trades', filter: `league_id=eq.${league.id}` },
        loadTrades)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [league.id, loadTrades])

  const openProposal = async () => {
    setProposing(true); setGiveIds([]); setGetIds([]); setTargetTeamId(''); setTheirRoster([])
    const { data: ro } = await supabase
      .from('rosters').select('*')
      .eq('league_id', league.id).eq('team_id', myTeamId).eq('week', week)
    setMyRoster(ro || [])
    const ids = (ro || []).map(r => r.player_id)
    if (ids.length) {
      const { data: ps } = await supabase.from('players').select('*').in('id', ids)
      setPlayersById(prev => ({ ...prev, ...Object.fromEntries((ps || []).map(p => [p.id, p])) }))
    }
  }

  const pickTarget = async (teamId) => {
    setTargetTeamId(teamId); setGetIds([])
    if (!teamId) { setTheirRoster([]); return }
    const { data: ro } = await supabase
      .from('rosters').select('*')
      .eq('league_id', league.id).eq('team_id', teamId).eq('week', week)
    setTheirRoster(ro || [])
    const ids = (ro || []).map(r => r.player_id)
    if (ids.length) {
      const { data: ps } = await supabase.from('players').select('*').in('id', ids)
      setPlayersById(prev => ({ ...prev, ...Object.fromEntries((ps || []).map(p => [p.id, p])) }))
    }
  }

  const toggle = (list, setList, pid) => {
    setList(list.includes(pid) ? list.filter(x => x !== pid) : [...list, pid].slice(0, 3))
  }

  const submitTrade = async () => {
    if (giveIds.length === 0 || giveIds.length !== getIds.length) {
      setMsg({ t: 'err', v: 'Trades must be even: 1-for-1, 2-for-2, or 3-for-3.' })
      return
    }
    setBusy(true); setMsg(null)
    const { error } = await supabase.from('trades').insert({
      league_id: league.id, from_team_id: myTeamId, to_team_id: targetTeamId,
      from_player_ids: giveIds, to_player_ids: getIds,
      note: note.trim() ? note.trim().slice(0, 300) : null,
    })
    if (error) setMsg({ t: 'err', v: error.message })
    else {
      setMsg({ t: 'ok', v: 'Trade proposed — waiting on the other manager.' })
      setProposing(false)
      // Surface it in the feed so the other manager actually sees it
      try {
        await supabase.from('feed_posts').insert({
          league_id: league.id,
          user_id: (await supabase.auth.getUser()).data.user.id,
          user_name: teamsById[myTeamId]?.team_name || 'A team',
          team_name: 'TRADE OFFER',
          body: `${teamsById[myTeamId]?.team_name} offered ${teamsById[targetTeamId]?.team_name} a trade: ` +
            `${giveIds.map(pid => playersById[pid]?.name || pid).join(', ')} for ` +
            `${getIds.map(pid => playersById[pid]?.name || pid).join(', ')}.` +
            (note.trim() ? `\n\n"${note.trim()}"` : ''),
        })
      } catch { /* feed post is a nicety, never block the trade */ }
      // Ping the other manager's devices
      const targetTeam = teams.find(t => t.id === targetTeamId)
      if (targetTeam?.user_id) {
        sendPush({
          user_id: targetTeam.user_id,
          title: '🔁 New trade offer',
          body: `${teamsById[myTeamId]?.team_name} wants ` +
            `${getIds.map(pid => playersById[pid]?.name || '').filter(Boolean).join(', ')} ` +
            `for ${giveIds.map(pid => playersById[pid]?.name || '').filter(Boolean).join(', ')}.`,
          tag: 'trade',
        })
      }
    }
    setBusy(false)
    loadTrades()
  }

  const respond = async (trade, status) => {
    setBusy(true)
    await supabase.from('trades').update({ status }).eq('id', trade.id)
    // Let the proposer know either way
    const other = teams.find(t => t.id === (trade.from_team_id === myTeamId ? trade.to_team_id : trade.from_team_id))
    if (other?.user_id && ['accepted', 'rejected'].includes(status)) {
      sendPush({
        user_id: other.user_id,
        title: status === 'accepted' ? '✅ Trade accepted' : '❌ Trade rejected',
        body: `${teamsById[myTeamId]?.team_name} ${status} your offer.`,
        tag: 'trade',
      })
    }
    setBusy(false)
    loadTrades()
  }

  const names = ids => (ids || []).map(pid => playersById[pid]?.name || pid).join(', ')

  const renderCheckList = (roster, selected, setSelected) => (
    <div style={{ maxHeight: 220, overflowY: 'auto' }}>
      {roster.map(r => {
        const p = playersById[r.player_id]
        const on = selected.includes(r.player_id)
        return (
          <div key={r.id} className={`lineup-row tappable ${on ? 'sel' : ''}`}
            onClick={() => toggle(selected, setSelected, r.player_id)}>
            <span className="lslot">{r.slot}</span>
            <span className="lname">{p?.name || r.player_id}</span>
            <span className="lmeta">{p?.position} · {p?.nfl_team || 'FA'}</span>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="card">
      <h2>Trades</h2>

      {trades.length === 0 && !proposing && <p className="sub">No pending trades.</p>}

      {trades.map(tr => {
        const incoming = tr.to_team_id === myTeamId && tr.status === 'pending'
        return (
          <div key={tr.id} className="trade-row">
            <div style={{ flex: 1 }}>
              <b>{teamsById[tr.from_team_id]?.team_name}</b> sends <b>{names(tr.from_player_ids)}</b>
              {' '}to <b>{teamsById[tr.to_team_id]?.team_name}</b> for <b>{names(tr.to_player_ids)}</b>
              {tr.note && <div className="fp-body" style={{ fontStyle: 'italic' }}>&ldquo;{tr.note}&rdquo;</div>}
              <div className="bp-meta">
                {tr.status === 'accepted' ? 'Accepted — commissioner processing…' : incoming ? 'Awaiting your response' : 'Awaiting their response'}
              </div>
              {coachTake[tr.id] && <div className="coach-say" style={{ marginTop: 8 }}>{coachTake[tr.id]}</div>}
              <button className="btn btn-xs btn-ghost" style={{ marginTop: 6 }}
                disabled={coachBusy === tr.id}
                onClick={() => askCoachAboutTrade(tr)}>
                {coachBusy === tr.id ? 'Coach is thinking…' : '🏈 Ask Coach to analyze'}
              </button>
            </div>
            {incoming && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-xs btn-turf" disabled={busy} onClick={() => respond(tr, 'accepted')}>Accept</button>
                <button className="btn btn-xs" disabled={busy} onClick={() => respond(tr, 'rejected')}>Reject</button>
              </div>
            )}
            {tr.from_team_id === myTeamId && tr.status === 'pending' && (
              <button className="btn btn-xs" disabled={busy} onClick={() => respond(tr, 'cancelled')}>Cancel</button>
            )}
          </div>
        )
      })}

      {!proposing ? (
        <div className="admin-actions">
          <button className="btn btn-sm" onClick={openProposal}>Propose a trade</button>
        </div>
      ) : (
        <>
          <hr className="divider" />
          <div className="field" style={{ marginBottom: 10 }}>
            <select className="input" value={targetTeamId} onChange={e => pickTarget(e.target.value)}>
              <option value="">Choose a team to trade with…</option>
              {teams.filter(t => t.id !== myTeamId).map(t => (
                <option key={t.id} value={t.id}>{t.team_name} ({t.user_name})</option>
              ))}
            </select>
          </div>
          {targetTeamId && (
            <div className="trade-grid">
              <div>
                <p className="adv-label">
                  You send · {giveIds.length} player{giveIds.length === 1 ? '' : 's'} ·{' '}
                  {(giveIds.reduce((s, pid) => s + (playersById[pid]?.last_season_avg || 0), 0)).toFixed(1)} PPG
                </p>
                {renderCheckList(myRoster, giveIds, setGiveIds)}
              </div>
              <div>
                <p className="adv-label">
                  You receive · {getIds.length} player{getIds.length === 1 ? '' : 's'} ·{' '}
                  {(getIds.reduce((s, pid) => s + (playersById[pid]?.last_season_avg || 0), 0)).toFixed(1)} PPG
                </p>
                {renderCheckList(theirRoster, getIds, setGetIds)}
              </div>
            </div>
          )}
          <div className="field" style={{ marginTop: 10 }}>
            <input className="input" placeholder="Add a note for them… (optional)" maxLength={300}
              value={note} onChange={e => setNote(e.target.value)} />
          </div>
          <div className="admin-actions" style={{ marginTop: 10 }}>
            <button className="btn btn-sm btn-primary" disabled={busy || !targetTeamId} onClick={submitTrade}>
              SEND PROPOSAL ({giveIds.length}-for-{getIds.length})
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setProposing(false)}>Cancel</button>
          </div>
        </>
      )}
      {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}
    </div>
  )
}

// ============================================================
// TRANSACTIONS FEED — recent league activity on the home page
// ============================================================
function TransactionsFeed({ league }) {
  const [txns, setTxns] = useState([])

  useEffect(() => {
    let mounted = true
    const load = async () => {
      const { data } = await supabase
        .from('transactions').select('*')
        .eq('league_id', league.id)
        .order('created_at', { ascending: false })
        .limit(12)
      if (mounted) setTxns(data || [])
    }
    load()
    const channel = supabase
      .channel(`txns-${league.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'transactions', filter: `league_id=eq.${league.id}` },
        load)
      .subscribe()
    return () => { mounted = false; supabase.removeChannel(channel) }
  }, [league.id])

  if (txns.length === 0) return null
  return (
    <>
      <hr className="divider" />
      <h3 className="display" style={{ fontSize: 20, marginBottom: 8 }}>Recent moves</h3>
      {txns.map(t => (
        <div key={t.id} className="txn-row">
          {t.detail?.summary || t.type}
          <span className="when"> · {new Date(t.created_at).toLocaleDateString()}</span>
        </div>
      ))}
    </>
  )
}

// ============================================================
// DRAFT BOARD GRID — kit-style card grid (teams × rounds)
// ============================================================
function DraftBoardGrid({ league, teams, picks, playersById, numTeams, currentPick, secondsLeft, draftDone }) {
  const [open, setOpen] = useState(true)
  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])
  const order = league.draft_order || teams.map(t => t.id)
  const picksByNumber = useMemo(
    () => Object.fromEntries(picks.map(p => [p.pick_number, p])), [picks])

  return (
    <div className="card" style={{ marginTop: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>Draft board</h2>
          <div className="bb-legend">
            <span><i className="sw pos-sw-RB" />RB</span>
            <span><i className="sw pos-sw-WR" />WR</span>
            <span><i className="sw pos-sw-QB" />QB</span>
            <span><i className="sw pos-sw-TE" />TE</span>
            <span><i className="sw pos-sw-K" />K</span>
            <span><i className="sw pos-sw-DEF" />DST</span>
          </div>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
      </div>
      {open && (
        <div className="board-scroll">
          <div className="bb-grid" style={{ gridTemplateColumns: `34px repeat(${order.length}, minmax(104px, 1fr))` }}>
            <div className="bb-head bb-rnd" />
            {order.map(id => (
              <div key={`h-${id}`} className="bb-head">{teamsById[id]?.team_name || '?'}</div>
            ))}
            {Array.from({ length: TOTAL_ROUNDS }).map((_, r) => (
              <FragmentRow key={r} r={r} order={order} numTeams={numTeams}
                picksByNumber={picksByNumber} playersById={playersById}
                currentPick={currentPick} secondsLeft={secondsLeft} draftDone={draftDone} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function FragmentRow({ r, order, numTeams, picksByNumber, playersById, currentPick, secondsLeft, draftDone }) {
  return (
    <>
      <div className="bb-rnd">{r + 1}</div>
      {order.map((teamId, col) => {
        const idxInRound = r % 2 === 0 ? col : numTeams - 1 - col
        const overallIdx = r * numTeams + idxInRound        // 0-indexed
        const overall = overallIdx + 1                       // 1-indexed pick_number
        const pick = picksByNumber[overall]
        const player = pick ? playersById[pick.player_id] : null
        const isLive = !draftDone && overallIdx === currentPick
        return (
          <div key={teamId}
            className={`bb-cell ${player ? `bb-filled pos-${player.position}` : ''} ${isLive ? 'bb-live' : ''}`}>
            {player ? (
              <>
                <div className="bb-name">{player.name}</div>
                <div className="bb-meta">{player.position} · {player.nfl_team || 'FA'} · {r + 1}.{String(idxInRound + 1).padStart(2, '0')}</div>
              </>
            ) : isLive ? (
              <>
                <div className="bb-name" style={{ color: 'var(--orange)' }}>PICKING</div>
                <div className="bb-meta">{secondsLeft != null ? `0:${String(secondsLeft).padStart(2, '0')}` : '—'}</div>
              </>
            ) : (
              <div className="bb-meta" style={{ opacity: 0.4 }}>{r + 1}.{String(idxInRound + 1).padStart(2, '0')}</div>
            )}
          </div>
        )
      })}
    </>
  )
}

// ============================================================
// DASHBOARD HERO — YOUR MATCHUP + stat strip + league scoreboard
// ============================================================
function DashboardHero({ league, teams, myTeamId, onFix, onStandings }) {
  const week = league.current_week || 1
  const source = league.stats_source || 'live'
  const [matchups, setMatchups] = useState([])
  const [allCompleted, setAllCompleted] = useState([])
  const [starters, setStarters] = useState([])
  const [bench, setBench] = useState([])
  const [playersById, setPlayersById] = useState({})
  const [stats, setStats] = useState({})
  const [proj, setProj] = useState({})

  const { statsYear, statsWeek } = useMemo(() => {
    if (source.startsWith('2025:')) return { statsYear: 2025, statsWeek: parseInt(source.split(':')[1], 10) || 1 }
    return { statsYear: league.season || CURRENT_SEASON, statsWeek: week }
  }, [source, week, league.season])

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: mu } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('week', week)
      // Playoff games must appear here too — filtering them out blanked the
      // whole hero card for everyone during weeks 14-16.
      if (mounted) setMatchups(mu || [])
      const { data: done } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('completed', true).eq('is_playoff', false)
      if (mounted) setAllCompleted(done || [])
      const { data: ro } = await supabase.from('rosters').select('*')
        .eq('league_id', league.id).eq('week', week)
      const rows = ro || []
      if (mounted) {
        setStarters(rows.filter(r => ROSTER_SLOTS.includes(r.slot)))
        setBench(rows.filter(r => r.team_id === myTeamId && !ROSTER_SLOTS.includes(r.slot)))
      }
      const ids = [...new Set(rows.map(r => r.player_id))]
      const byId = {}
      for (let i = 0; i < ids.length; i += 300) {
        const { data: ps } = await supabase.from('players').select('*').in('id', ids.slice(i, i + 300))
        ;(ps || []).forEach(p => { byId[p.id] = p })
      }
      if (mounted) setPlayersById(byId)
    })()
    return () => { mounted = false }
  }, [league.id, week, myTeamId])

  useEffect(() => {
    let mounted = true
    const run = async () => {
      try {
        const res = await fetch(`https://api.sleeper.app/v1/stats/nfl/regular/${statsYear}/${statsWeek}`)
        if (res.ok) { const raw = await res.json(); if (mounted) setStats(normalizeSleeperStats(raw)) }
      } catch { /* retry next poll */ }
      try {
        const res = await fetch(`https://api.sleeper.app/v1/projections/nfl/regular/${league.season || CURRENT_SEASON}/${week}`)
        if (res.ok) {
          const raw = await res.json()
          const map = {}
          Object.entries(normalizeSleeperStats(raw)).forEach(([pid, s]) => {
            const pts = s?.pts_half_ppr ?? s?.pts_std
            if (typeof pts === 'number') map[pid] = pts
          })
          if (mounted) setProj(map)
        }
      } catch { /* fine */ }
    }
    run()
    const t = setInterval(run, 60000)
    return () => { mounted = false; clearInterval(t) }
  }, [statsYear, statsWeek, week, league.season])

  const teamsById = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])
  const pts = useCallback(pid => fantasyPoints(stats[pid], playersById[pid]?.position), [stats, playersById])
  const teamScore = useCallback(tid =>
    Math.round(starters.filter(r => r.team_id === tid).reduce((s, r) => s + pts(r.player_id), 0) * 10) / 10,
    [starters, pts])
  const teamProj = useCallback(tid =>
    Math.round(starters.filter(r => r.team_id === tid).reduce((s, r) => s + (proj[r.player_id] || 0), 0) * 10) / 10,
    [starters, proj])

  // Records / rank / streak from completed games
  const records = useMemo(() => {
    const rec = {}
    teams.forEach(t => { rec[t.id] = { w: 0, l: 0, t: 0, pf: 0, pa: 0, seq: [] } })
    ;[...allCompleted].sort((a, b) => a.week - b.week).forEach(m => {
      const h = rec[m.home_team_id], a = rec[m.away_team_id]
      if (!h || !a) return
      h.pf += m.home_score; h.pa += m.away_score
      a.pf += m.away_score; a.pa += m.home_score
      if (m.home_score > m.away_score) { h.w++; a.l++; h.seq.push('W'); a.seq.push('L') }
      else if (m.away_score > m.home_score) { a.w++; h.l++; a.seq.push('W'); h.seq.push('L') }
      else { h.t++; a.t++; h.seq.push('T'); a.seq.push('T') }
    })
    return rec
  }, [teams, allCompleted])

  const streakOf = tid => {
    const seq = records[tid]?.seq || []
    if (!seq.length) return '—'
    const last = seq[seq.length - 1]
    let n = 0
    for (let i = seq.length - 1; i >= 0 && seq[i] === last; i--) n++
    return `${last}${n}`
  }
  const rankOf = tid => {
    const sorted = [...teams].sort((a, b) =>
      (records[b.id]?.w || 0) - (records[a.id]?.w || 0) ||
      (records[b.id]?.pf || 0) - (records[a.id]?.pf || 0))
    return sorted.findIndex(t => t.id === tid) + 1
  }
  const ord = n => n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`

  const my = matchups.find(m => m.home_team_id === myTeamId || m.away_team_id === myTeamId)
  // NOTE: all hooks must run every render — keep them above the early return.
  // Lineup alert: bench player projected meaningfully above a starter he could replace
  const alert = useMemo(() => {
    const myStarters = starters.filter(r => r.team_id === myTeamId)
    for (const b of bench) {
      const bp = playersById[b.player_id]
      if (!bp || proj[b.player_id] == null) continue
      for (const s of myStarters) {
        const sp = playersById[s.player_id]
        if (!slotAccepts(bp.position, s.slot)) continue
        const gap = (proj[b.player_id] || 0) - (proj[s.player_id] || 0)
        if (gap >= 3) {
          return `${bp.name} on your bench has ${Math.round(gap * 10) / 10} more projected than ${sp?.name || s.slot}.`
        }
      }
    }
    return null
  }, [bench, starters, playersById, proj, myTeamId])

  // No game this week: either a playoff bye, eliminated, or the schedule is
  // still being built. Say so rather than rendering nothing.
  if (!my) {
    const isPlayoffWeek = matchups.some(m => m.is_playoff)
    if (!isPlayoffWeek) return null
    const stillAlive = matchups.some(m =>
      m.home_team_id === myTeamId || m.away_team_id === myTeamId)
    return (
      <div className="card hero-card">
        <div className="hero-top">
          <span className="adv-label" style={{ margin: 0 }}>Playoffs</span>
          <span className="week-chip">WEEK {week}</span>
        </div>
        <h3 style={{ fontFamily: "'Archivo Narrow', sans-serif", fontSize: 24, margin: '6px 0 4px' }}>
          {stillAlive ? 'You have a bye this round' : "That's a wrap on your season"}
        </h3>
        <p className="sub" style={{ marginBottom: 0 }}>
          {stillAlive
            ? 'Top seeds sit out round one. You come in fresh at the semis next week — the bracket is up top.'
            : 'Thirteen weeks, a draft, and a lot of lineup decisions — thanks for playing in the first BOL Fantasy Football season. This league only works because ten people showed up every week, and yours was one of them. Stick around for the bracket and the trash talk. See you at next year\u2019s draft.'}
        </p>
      </div>
    )
  }
  const oppId = my.home_team_id === myTeamId ? my.away_team_id : my.home_team_id
  const myScore = my.completed ? (my.home_team_id === myTeamId ? my.home_score : my.away_score) : teamScore(myTeamId)
  const oppScore = my.completed ? (my.home_team_id === myTeamId ? my.away_score : my.home_score) : teamScore(oppId)
  const myProj = teamProj(myTeamId), oppProj = teamProj(oppId)
  const diff = (myScore + Math.max(myProj - myScore, 0)) - (oppScore + Math.max(oppProj - oppScore, 0))
  const winPct = Math.min(99, Math.max(1, Math.round(100 / (1 + Math.pow(10, -diff / 25)))))
  const myRec = records[myTeamId] || { w: 0, l: 0 }
  const oppRec = records[oppId] || { w: 0, l: 0 }



  return (
    <div className="card hero-card">
      <div className="hero-top">
        <span className="adv-label" style={{ margin: 0 }}>Your matchup</span>
        <span className="week-chip">
          {my.is_playoff ? 'PLAYOFFS · ' : ''}WEEK {week} · {my.completed ? 'FINAL' : 'LIVE'}
        </span>
      </div>
      <div className="hero-grid">
        <div className="hero-side">
          <div className="hero-team">{teamsById[myTeamId]?.team_name}</div>
          <div className="hero-mgr">{teamsById[myTeamId]?.user_name} · {myRec.w}-{myRec.l}</div>
          <div className="hero-score">{(myScore || 0).toFixed(1)}</div>
          <div className="hero-proj">PROJ {myProj.toFixed(1)}</div>
        </div>
        <div className="hero-mid">
          <span className="mu-vs">VS</span>
          <div className="winbar"><div className="winbar-fill" style={{ width: `${winPct}%` }} /></div>
          <span className="hero-win">{winPct}% WIN</span>
        </div>
        <div className="hero-side away">
          <div className="hero-team">{teamsById[oppId]?.team_name}</div>
          <div className="hero-mgr">{teamsById[oppId]?.user_name} · {oppRec.w}-{oppRec.l}</div>
          <div className="hero-score">{(oppScore || 0).toFixed(1)}</div>
          <div className="hero-proj">PROJ {oppProj.toFixed(1)}</div>
        </div>
      </div>

      {alert && (
        <div className="alert-banner">
          <span><b>LINEUP ALERT</b> — {alert}</span>
          <button className="btn btn-xs btn-primary" onClick={onFix}>FIX</button>
        </div>
      )}

      <div className="stat-strip">
        <div><span className="dt-label">Rank</span><b>{ord(rankOf(myTeamId))}</b></div>
        <div><span className="dt-label">Rec</span><b>{myRec.w}-{myRec.l}</b></div>
        <div><span className="dt-label">PF</span><b>{Math.round((myRec.pf || 0) * 10) / 10}</b></div>
        <div><span className="dt-label">Strk</span><b>{streakOf(myTeamId)}</b></div>
        {onStandings && (
          <div className="strip-link" onClick={onStandings} role="button" tabIndex={0}>
            <span className="dt-label">Standings</span><b>→</b>
          </div>
        )}
      </div>

      {matchups.length > 1 && (
        <>
          <div className="hero-top" style={{ marginTop: 16 }}>
            <span className="adv-label" style={{ margin: 0 }}>League scoreboard</span>
            <span className="dt-sub">All games</span>
          </div>
          {matchups.filter(m => m.id !== my.id).map(m => (
            <div key={m.id} className="mu-row">
              <span className={`mu-team ${teamScore(m.home_team_id) > teamScore(m.away_team_id) ? 'lead' : ''}`}>
                {teamsById[m.home_team_id]?.team_name}</span>
              <span className="mu-score">{(m.completed ? m.home_score : teamScore(m.home_team_id)).toFixed(1)}</span>
              <span className="mu-vs">vs</span>
              <span className="mu-score">{(m.completed ? m.away_score : teamScore(m.away_team_id)).toFixed(1)}</span>
              <span className={`mu-team away ${teamScore(m.away_team_id) > teamScore(m.home_team_id) ? 'lead' : ''}`}>
                {teamsById[m.away_team_id]?.team_name}</span>
              {m.completed && <span className="mu-final">FINAL</span>}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

// ============================================================
// TEAM PAGE V2 — kit layout: stat strip, STARTERS/BENCH/SEASON,
// POS · PLAYER · PROJ · AVG · PTS table with tap-to-swap
// ============================================================
function TeamPage2({ league, teams, myTeamId, isLeagueAdmin }) {
  const [roster, setRoster] = useState([])
  const [playersById, setPlayersById] = useState({})
  const [proj, setProj] = useState({})
  const [stats, setStats] = useState({})
  const [completed, setCompleted] = useState([])
  const [moves, setMoves] = useState(0)
  const [view, setView] = useState('starters') // starters | bench | season
  const [swapFor, setSwapFor] = useState(null) // slot key whose picker is open
  const [kickoffs, setKickoffs] = useState(null) // { TEAM: {kickoff, state} } | null
  const [koErr, setKoErr] = useState(false)
  const [nowMs, setNowMs] = useState(Date.now())
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const week = league.current_week || 1
  const source = league.stats_source || 'live'
  const lockMs = league.lineup_lock_at ? new Date(league.lineup_lock_at).getTime() : null
  const locked = lockMs != null && Date.now() >= lockMs
  const canEdit = !locked || isLeagueAdmin
  const myTeam = teams.find(t => t.id === myTeamId)

  const { statsYear, statsWeek } = useMemo(() => {
    if (source.startsWith('2025:')) return { statsYear: 2025, statsWeek: parseInt(source.split(':')[1], 10) || 1 }
    return { statsYear: league.season || CURRENT_SEASON, statsWeek: week }
  }, [source, week, league.season])

  const loadRoster = useCallback(async () => {
    const { data } = await supabase.from('rosters').select('*')
      .eq('league_id', league.id).eq('team_id', myTeamId).eq('week', week)
    const rows = data || []
    setRoster(rows)
    const ids = rows.map(r => r.player_id)
    if (ids.length) {
      const { data: ps } = await supabase.from('players').select('*').in('id', ids)
      setPlayersById(Object.fromEntries((ps || []).map(p => [p.id, p])))
    }
  }, [league.id, myTeamId, week])

  useEffect(() => { loadRoster() }, [loadRoster])
  useEffect(() => {
    if (roster.length > 0) return
    let tries = 0
    const t = setInterval(() => { tries += 1; if (tries > 6) { clearInterval(t); return } loadRoster() }, 2000)
    return () => clearInterval(t)
  }, [roster.length, loadRoster])

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: done } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('completed', true).eq('is_playoff', false)
      if (mounted) setCompleted(done || [])
      const { count } = await supabase.from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('league_id', league.id).eq('team_id', myTeamId)
      if (mounted) setMoves(count || 0)
    })()
    return () => { mounted = false }
  }, [league.id, myTeamId])

  useEffect(() => {
    let mounted = true
    const run = async () => {
      try {
        const res = await fetch(`https://api.sleeper.app/v1/projections/nfl/regular/${league.season || CURRENT_SEASON}/${week}`)
        if (res.ok) {
          const map = {}
          Object.entries(normalizeSleeperStats(await res.json())).forEach(([pid, s]) => {
            const pts = s?.pts_half_ppr ?? s?.pts_std
            if (typeof pts === 'number') map[pid] = Math.round(pts * 10) / 10
          })
          if (mounted) setProj(map)
        }
      } catch { /* fine */ }
      try {
        const res = await fetch(`https://api.sleeper.app/v1/stats/nfl/regular/${statsYear}/${statsWeek}`)
        if (res.ok && mounted) setStats(normalizeSleeperStats(await res.json()))
      } catch { /* retry next poll */ }
    }
    run()
    const t = setInterval(run, 60000)
    return () => { mounted = false; clearInterval(t) }
  }, [league.season, week, statsYear, statsWeek])

  // Kickoff times drive per-player locks: a player is locked once HIS game
  // starts, so Sunday and Monday starters stay editable after Thursday night.
  useEffect(() => {
    let mounted = true
    const run = async () => {
      try {
        const map = await fetchKickoffs(league.season || CURRENT_SEASON, week)
        if (mounted) { setKickoffs(map); setKoErr(false) }
      } catch (e) {
        console.warn('kickoff fetch failed:', e.message)
        if (mounted) setKoErr(true)
      }
    }
    run()
    const t = setInterval(run, 300000) // refresh every 5 min for game states
    return () => { mounted = false; clearInterval(t) }
  }, [league.season, week])

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])

  const rowBySlot = useMemo(() => Object.fromEntries(roster.map(r => [r.slot, r])), [roster])
  const livePts = pid => fantasyPoints(stats[pid], playersById[pid]?.position)

  // Is this specific player locked because his game has started?
  const playerLocked = useCallback((p) => {
    if (!p) return false
    if (locked) return true            // commissioner hard lock overrides everything
    if (!kickoffs) return false        // unknown schedule: stay permissive
    const entry = kickoffs[p.nfl_team]
    if (!entry) return false           // bye week or unknown team
    return nowMs >= entry.kickoff
  }, [kickoffs, nowMs, locked])

  const nextKickoff = useMemo(() => {
    if (!kickoffs) return null
    const upcoming = roster
      .map(r => kickoffs[playersById[r.player_id]?.nfl_team])
      .filter(e => e && e.kickoff > nowMs)
      .sort((a, b) => a.kickoff - b.kickoff)
    return upcoming[0] || null
  }, [kickoffs, roster, playersById, nowMs])

  // record / rank
  const rec = useMemo(() => {
    const out = { w: 0, l: 0, t: 0, pf: 0, pa: 0 }
    completed.forEach(m => {
      const home = m.home_team_id === myTeamId, away = m.away_team_id === myTeamId
      if (!home && !away) return
      const mine = home ? m.home_score : m.away_score
      const theirs = home ? m.away_score : m.home_score
      out.pf += mine; out.pa += theirs
      if (mine > theirs) out.w++; else if (theirs > mine) out.l++; else out.t++
    })
    return out
  }, [completed, myTeamId])
  const rank = useMemo(() => {
    const table = {}
    teams.forEach(t => { table[t.id] = { w: 0, pf: 0 } })
    completed.forEach(m => {
      if (table[m.home_team_id]) { table[m.home_team_id].pf += m.home_score; if (m.home_score > m.away_score) table[m.home_team_id].w++ }
      if (table[m.away_team_id]) { table[m.away_team_id].pf += m.away_score; if (m.away_score > m.home_score) table[m.away_team_id].w++ }
    })
    const sorted = [...teams].sort((a, b) => table[b.id].w - table[a.id].w || table[b.id].pf - table[a.id].pf)
    return sorted.findIndex(t => t.id === myTeamId) + 1
  }, [teams, completed, myTeamId])
  const ord = n => n === 1 ? '1ST' : n === 2 ? '2ND' : n === 3 ? '3RD' : `${n}TH`

  // Swap flow: tap a row to open a picker of legal replacements, tap one to swap.
  const doSwap = async (a, b) => {
    if (!canEdit || busy) return
    setBusy(true); setMsg(null)
    try {
      const core = r => ({ league_id: r.league_id, team_id: r.team_id, player_id: r.player_id, week: r.week })
      const { error: delErr } = await supabase.from('rosters').delete().in('id', [a.id, b.id])
      if (delErr) throw delErr
      const { error: insErr } = await supabase.from('rosters').insert([
        { ...core(a), slot: b.slot }, { ...core(b), slot: a.slot },
      ])
      if (insErr) {
        await supabase.from('rosters').insert([
          { ...core(a), slot: a.slot }, { ...core(b), slot: b.slot },
        ])
        throw insErr
      }
      await loadRoster()
    } catch (err) {
      setMsg({ t: 'err', v: `Move failed: ${err.message}` })
      await loadRoster()
    }
    setSwapFor(null)
    setBusy(false)
  }

  const moveToSlot = async (row, slot) => {
    if (!canEdit || busy) return
    setBusy(true); setMsg(null)
    try {
      const { error } = await supabase.from('rosters').update({ slot }).eq('id', row.id)
      if (error) throw error
      await loadRoster()
    } catch (err) {
      setMsg({ t: 'err', v: `Move failed: ${err.message}` })
      await loadRoster()
    }
    setSwapFor(null)
    setBusy(false)
  }

  // Who can legally take this row's place (and take on this row's slot)?
  const candidatesFor = (row) => {
    const p = playersById[row.player_id]
    if (!p) return []
    return roster
      .filter(r => {
        if (r.id === row.id) return false
        const rp = playersById[r.player_id]
        if (!rp) return false
        if (playerLocked(rp)) return false   // his game already kicked off
        return slotAccepts(rp.position, row.slot) && slotAccepts(p.position, r.slot)
      })
      .sort((a, b) => {
        // bench options first, then by projection
        const aBench = a.slot.startsWith('BN') ? 0 : 1
        const bBench = b.slot.startsWith('BN') ? 0 : 1
        if (aBench !== bBench) return aBench - bBench
        return (proj[b.player_id] || 0) - (proj[a.player_id] || 0)
      })
  }

  const candidatesForEmpty = (slot) =>
    roster.filter(r => {
      const rp = playersById[r.player_id]
      return rp && !playerLocked(rp) && slotAccepts(rp.position, slot)
    }).sort((a, b) => (proj[b.player_id] || 0) - (proj[a.player_id] || 0))

  const renderPicker = (row, slot) => {
    const list = row ? candidatesFor(row) : candidatesForEmpty(slot)
    return (
      <div className="swap-panel">
        <div className="swap-head">
          <span>{row ? `Replace ${playersById[row.player_id]?.name || row.slot} with…` : `Move a player into ${slot}…`}</span>
          <button className="btn btn-xs btn-ghost" onClick={() => setSwapFor(null)}>Cancel</button>
        </div>
        {list.length === 0 && (
          <p className="sub" style={{ marginBottom: 0, fontSize: 12 }}>
            No legal options — position rules don't allow a swap here.
          </p>
        )}
        {list.map(r => {
          const p = playersById[r.player_id]
          const better = row && (proj[r.player_id] || 0) > (proj[row.player_id] || 0)
          return (
            <div key={r.id} className="swap-opt" onClick={() => row ? doSwap(row, r) : moveToSlot(r, slot)}>
              <span className="swap-slot">{r.slot}</span>
              <span className="swap-name">
                {p?.name}
                {injuryTag(p) && <span className={`inj-tag ${['OUT','IR'].includes(injuryTag(p)) ? 'bad' : ''}`}>{injuryTag(p)}</span>}
                <span className="lmeta" style={{ display: 'block' }}>{p?.position} · {p?.nfl_team || 'FA'}</span>
              </span>
              <span className={`tp-col ${better ? 'tp-pts' : ''}`}>
                {proj[r.player_id] != null ? proj[r.player_id].toFixed(1) : '—'}
              </span>
              <span className="swap-go">SWAP</span>
            </div>
          )
        })}
      </div>
    )
  }

  const renderRow = (slot) => {
    const row = rowBySlot[slot]
    const p = row ? playersById[row.player_id] : null
    const isOpen = swapFor === slot
    const isLocked = playerLocked(p)
    const tappable = canEdit && !isLocked
    const entry = p && kickoffs ? kickoffs[p.nfl_team] : null
    return (
      <div key={slot}>
        <div
          className={`lineup-row ${p ? `pos-${p.position}` : ''} ${isOpen ? 'sel' : ''} ${!row ? 'open' : ''} ${tappable ? 'tappable' : ''} ${isLocked ? 'pl-locked' : ''}`}
          onClick={() => tappable && setSwapFor(isOpen ? null : slot)}>
          <span className="lslot">{slot}</span>
          {p ? (
            <>
              <span className="lname">
                {p.name}{injuryTag(p) && <span className={`inj-tag ${['OUT','IR'].includes(injuryTag(p)) ? 'bad' : ''}`}>{injuryTag(p)}</span>}
                <span className="lmeta" style={{ display: 'block' }}>
                  {p.position} · {p.nfl_team || 'FA'}
                  {kickoffs ? ` · ${gameLabel(entry)}` : ''}
                  {statLine(stats[p.id], p.position) ? ` · ${statLine(stats[p.id], p.position)}` : ''}
                  {injuryTag(p) === 'OUT' && !isLocked && ' · swap recommended'}
                </span>
              </span>
              <span className="tp-col">{proj[p.id] != null ? proj[p.id].toFixed(1) : '—'}</span>
              <span className="tp-col">{p.last_season_avg != null ? p.last_season_avg.toFixed(1) : '—'}</span>
              <span className="tp-col tp-pts">{stats[p.id] ? livePts(p.id).toFixed(1) : '—'}</span>
              {canEdit && (
                <span className="swap-cue">{isLocked ? '🔒' : isOpen ? '▴' : 'SWAP'}</span>
              )}
            </>
          ) : (
            <span className="lmeta">Empty — tap to fill this slot</span>
          )}
        </div>
        {isOpen && tappable && renderPicker(row, slot)}
      </div>
    )
  }

  const starterProj = ROSTER_SLOTS.reduce((s, slot) => {
    const row = rowBySlot[slot]
    return s + (row && proj[row.player_id] != null ? proj[row.player_id] : 0)
  }, 0)

  const myWeeks = useMemo(() => {
    return [...completed]
      .filter(m => m.home_team_id === myTeamId || m.away_team_id === myTeamId)
      .sort((a, b) => a.week - b.week)
      .map(m => {
        const home = m.home_team_id === myTeamId
        const mine = home ? m.home_score : m.away_score
        const theirs = home ? m.away_score : m.home_score
        const oppId = home ? m.away_team_id : m.home_team_id
        return { week: m.week, mine, theirs, opp: teams.find(t => t.id === oppId)?.team_name || '?', won: mine > theirs }
      })
  }, [completed, myTeamId, teams])

  const illegal = roster.some(r => {
    const p = playersById[r.player_id]
    return p && !slotAccepts(p.position, r.slot)
  })

  return (
    <>
      <div className="card">
        <div className="tp-header">
          <div>
            <span className="adv-label" style={{ margin: 0 }}>
              {(myTeam?.user_name || '').toUpperCase()} · {ord(rank)} OF {teams.length}
            </span>
            <h2 style={{ fontSize: 30, marginBottom: 0 }}>{myTeam?.team_name || 'My Team'}</h2>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="dt-label">Proj starters</span>
            <div className="hero-score" style={{ fontSize: 30 }}>{(Math.round(starterProj * 10) / 10).toFixed(1)}</div>
          </div>
        </div>

        <div className="stat-strip">
          <div><span className="dt-label">Record</span><b>{rec.w}-{rec.l}-{rec.t}</b></div>
          <div><span className="dt-label">PF</span><b>{(Math.round(rec.pf * 10) / 10).toFixed(1)}</b></div>
          <div><span className="dt-label">PA</span><b>{(Math.round(rec.pa * 10) / 10).toFixed(1)}</b></div>
          <div><span className="dt-label">Moves</span><b>{moves}</b></div>
        </div>

        {locked ? (
          <div className="lock-banner">
            The commissioner has locked all lineups for week {week}
            {isLeagueAdmin ? ' — override active, you can still edit.' : '.'}
          </div>
        ) : koErr ? (
          <div className="lock-banner">
            Couldn't load kickoff times — showing everything as editable. Double-check before games start.
          </div>
        ) : (
          <div className="window-banner">
            <b>Lineups are open.</b> Each player locks when his own game kicks off — so you can still
            change your Sunday and Monday starters after Thursday night.
            {nextKickoff && <> Next kickoff: <b>{gameLabel(nextKickoff)}</b>.</>}
          </div>
        )}
        {illegal && (
          <div className="lock-banner" style={{ background: 'rgba(255,90,90,0.14)', borderColor: 'var(--red)', color: 'var(--red-soft)' }}>
            Illegal lineup — a player is in a slot their position doesn't allow. Tap-swap to fix it before kickoff.
          </div>
        )}

        <div className="tabs" style={{ margin: '16px 0 10px' }}>
          {['starters', 'bench', 'season'].map(v => (
            <button key={v} className={`tab ${view === v ? 'on' : ''}`} onClick={() => setView(v)}>{v}</button>
          ))}
        </div>

        {view !== 'season' && (
          <div className="tp-thead">
            <span className="lslot">POS</span>
            <span style={{ flex: 1 }}>PLAYER</span>
            <span className="tp-col">PROJ</span>
            <span className="tp-col">AVG</span>
            <span className="tp-col">PTS</span>
          </div>
        )}
        {view === 'starters' && (
          <>
            {ROSTER_SLOTS.map(renderRow)}
            {(() => {
              const issues = roster.filter(r => {
                const p = playersById[r.player_id]
                return p && ROSTER_SLOTS.includes(r.slot) &&
                  (!slotAccepts(p.position, r.slot) || injuryTag(p) === 'OUT' || injuryTag(p) === 'IR')
              }).length
              const tot = key => ROSTER_SLOTS.reduce((s, slot) => {
                const row = rowBySlot[slot]
                if (!row) return s
                if (key === 'proj') return s + (proj[row.player_id] || 0)
                if (key === 'avg') return s + (playersById[row.player_id]?.last_season_avg || 0)
                return s + (stats[row.player_id] ? livePts(row.player_id) : 0)
              }, 0)
              return (
                <div className="lineup-row tot-row">
                  <span className="lslot">TOT</span>
                  <span className="lname">
                    9 starters{issues > 0 && <span className="inj-tag bad">{issues} LINEUP ISSUE{issues > 1 ? 'S' : ''}</span>}
                  </span>
                  <span className="tp-col">{tot('proj').toFixed(1)}</span>
                  <span className="tp-col">{tot('avg').toFixed(1)}</span>
                  <span className="tp-col tp-pts">{tot('pts').toFixed(1)}</span>
                </div>
              )
            })()}
          </>
        )}
        {view === 'bench' && BENCH_SLOTS.map(renderRow)}
        {view === 'season' && (
          myWeeks.length === 0 ? <p className="sub">Finalized weeks will appear here.</p> :
          myWeeks.map(w => (
            <div key={w.week} className="lineup-row">
              <span className="lslot">WK {w.week}</span>
              <span className="lname">{w.won ? 'W' : w.mine === w.theirs ? 'T' : 'L'} vs {w.opp}</span>
              <span className="tp-col tp-pts">{w.mine.toFixed(1)}</span>
              <span className="tp-col">{w.theirs.toFixed(1)}</span>
            </div>
          ))
        )}

        {canEdit && view !== 'season' && (
          <p className="sub" style={{ marginTop: 12 }}>
            Tap any player to see who can replace them, then tap the replacement. Players whose games
            have started show 🔒 and can't be moved or swapped in.
          </p>
        )}
        {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}
      </div>

      <TradesPanel league={league} teams={teams} myTeamId={myTeamId} />
    </>
  )
}

// ============================================================
// FEED — recaps of league moves + trash talk (kit's FEED screen)
// ============================================================
function FeedScreen({ league, teams, myTeamId, session }) {
  const isLeagueAdmin = league.admin_id === session.user.id || session.user.email === ADMIN_EMAIL || isCoAdmin(league, session.user.id)
  const [recapBusy, setRecapBusy] = useState(false)

  const generateRecap = async () => {
    setRecapBusy(true)
    try {
      const { data: done } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('completed', true).eq('is_playoff', false)
      if (!done || done.length === 0) throw new Error('No finalized weeks yet — finalize a week first.')
      const wk = Math.max(...done.map(m => m.week))
      const wkGames = done.filter(m => m.week === wk)
      const tName = id => teams.find(t => t.id === id)?.team_name || '?'
      // State the winner explicitly. Given only "A 88.8 — 86.6 B" the model
      // sometimes reported the loser as the winner, so leave nothing to infer.
      const results = wkGames.map(m => {
        const h = { name: tName(m.home_team_id), pts: m.home_score }
        const a = { name: tName(m.away_team_id), pts: m.away_score }
        if (h.pts === a.pts) return `TIE: ${h.name} ${h.pts.toFixed(1)}, ${a.name} ${a.pts.toFixed(1)}`
        const [w, l] = h.pts > a.pts ? [h, a] : [a, h]
        return `WINNER ${w.name} (${w.pts.toFixed(1)}) — LOSER ${l.name} (${l.pts.toFixed(1)}) ` +
          `— margin ${(w.pts - l.pts).toFixed(1)}`
      }).join('\n')
      const high = wkGames.reduce((best, m) => {
        const top = m.home_score >= m.away_score
          ? { team: tName(m.home_team_id), pts: m.home_score }
          : { team: tName(m.away_team_id), pts: m.away_score }
        return !best || top.pts > best.pts ? top : best
      }, null)
      const context =
        `WEEK RECAP REQUEST — no live draft pick is happening.\n` +
        `Week ${wk} final results in our ${MAX_TEAMS}-team half-PPR office league:\n${results}\n` +
        `Highest score: ${high?.team} with ${high?.pts.toFixed(1)}.\n` +
        `Write a punchy, funny 4-6 sentence recap of the week.\n` +
        `CRITICAL ACCURACY RULES — breaking these ruins the recap:\n` +
        `- Every line above already states the WINNER and the LOSER. Never swap them.\n` +
        `- Never say a team "beat", "edged" or "squeaked past" another unless it is listed as that game's WINNER.\n` +
        `- Use only the team names and scores given above. Invent nothing.`
      const { data, error } = await supabase.functions.invoke('draft-guru', {
        body: { context, question: `Give us the week ${wk} recap, Coach!` },
      })
      if (error) throw error
      if (!data?.text) throw new Error('Coach went quiet.')
      await supabase.from('feed_posts').insert({
        league_id: league.id, user_id: session.user.id,
        user_name: 'Coach Sunday', team_name: `WEEK ${wk} RECAP`,
        body: data.text.slice(0, 4000),
      })
      sendPush({
        league_id: league.id,
        title: `📰 Week ${wk} recap`,
        body: 'Coach Sunday just posted the weekly recap.',
        tag: 'recap',
      })
    } catch (e) {
      window.alert(`Recap failed: ${e.message}`)
    }
    setRecapBusy(false)
  }
  const [posts, setPosts] = useState([])
  const [txns, setTxns] = useState([])
  const [body, setBody] = useState('')
  const [filter, setFilter] = useState('all') // all | moves | chat
  const [busy, setBusy] = useState(false)

  const myTeam = teams.find(t => t.id === myTeamId)

  const load = useCallback(async () => {
    const { data: p } = await supabase.from('feed_posts').select('*')
      .eq('league_id', league.id)
      .order('created_at', { ascending: false }).limit(50)
    setPosts(p || [])
    const { data: t } = await supabase.from('transactions').select('*')
      .eq('league_id', league.id)
      .order('created_at', { ascending: false }).limit(50)
    setTxns(t || [])
  }, [league.id])

  useEffect(() => {
    load()
    const channel = supabase
      .channel(`feed-${league.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'feed_posts', filter: `league_id=eq.${league.id}` }, load)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'transactions', filter: `league_id=eq.${league.id}` }, load)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [league.id, load])

  const items = useMemo(() => {
    const chat = posts.map(p => ({ kind: 'chat', at: p.created_at, p }))
    const moves = txns.map(t => ({ kind: 'move', at: t.created_at, t }))
    const merged = [...chat, ...moves].sort((a, b) => new Date(b.at) - new Date(a.at))
    const isRecap = i => i.kind === 'chat' && (i.p.team_name || '').includes('RECAP')
    if (filter === 'moves') return merged.filter(i => i.kind === 'move')
    if (filter === 'recaps') return merged.filter(isRecap)
    if (filter === 'chat') return merged.filter(i => i.kind === 'chat' && !isRecap(i))
    return merged
  }, [posts, txns, filter])

  const post = async () => {
    const text = body.trim()
    if (!text || busy) return
    setBusy(true)
    const { error } = await supabase.from('feed_posts').insert({
      league_id: league.id,
      user_id: session.user.id,
      user_name: session.user.user_metadata?.full_name?.split(' ')[0] || session.user.email,
      team_name: myTeam?.team_name || null,
      body: text.slice(0, 500),
    })
    if (!error) setBody('')
    setBusy(false)
  }

  const ago = (iso) => {
    const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
    if (mins < 60) return `${mins}M`
    const hrs = Math.round(mins / 60)
    if (hrs < 24) return `${hrs}H`
    return `${Math.round(hrs / 24)}D`
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h2 style={{ marginBottom: 0 }}>League feed</h2>
        <div className="tabs" style={{ margin: 0 }}>
          {['all', 'recaps', 'moves', 'chat'].map(f => (
            <button key={f} className={`tab ${filter === f ? 'on' : ''}`}
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      </div>

      {isLeagueAdmin && (
        <div className="admin-actions" style={{ marginTop: 12 }}>
          <button className="btn btn-sm btn-mock" disabled={recapBusy} onClick={generateRecap}>
            {recapBusy ? 'Coach is writing…' : '🏈 Coach: write the week recap'}
          </button>
        </div>
      )}
      <div className="field" style={{ margin: '14px 0' }}>
        <input className="input" placeholder="Say something…" maxLength={500}
          value={body} onChange={e => setBody(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') post() }} />
        <button className="btn btn-primary btn-sm" disabled={busy || !body.trim()} onClick={post}>POST</button>
      </div>

      {items.length === 0 && <p className="sub">Nothing yet — start the trash talk.</p>}
      {items.map((item, i) => item.kind === 'chat' ? (
        (item.p.team_name || '').includes('RECAP') ? (
          <div key={`c-${item.p.id}`} className="feed-post recap">
            <div className="recap-banner">
              <span>{item.p.team_name}</span>
              <span className="fp-meta" style={{ color: 'inherit', opacity: 0.85 }}>{ago(item.p.created_at)} AGO</span>
            </div>
            <div className="fp-body">{item.p.body}</div>
            <div className="fp-meta" style={{ marginTop: 6 }}>🏈 COACH SUNDAY</div>
          </div>
        ) : (
        <div key={`c-${item.p.id}`} className="feed-post">
          <div className="fp-head">
            <b>{item.p.user_name}</b>
            <span className="fp-meta">{(item.p.team_name || '').toUpperCase()} · {ago(item.p.created_at)}</span>
          </div>
          <div className="fp-body">{item.p.body}</div>
        </div>
        )
      ) : (
        <div key={`m-${item.t.id}`} className="feed-post move">
          <div className="fp-head">
            <b>{item.t.type === 'trade' ? 'Trade processed' : 'Roster move'}</b>
            <span className="fp-meta">{ago(item.t.created_at)} AGO</span>
          </div>
          <div className="fp-body">{item.t.detail?.summary || item.t.type}</div>
        </div>
      ))}
    </div>
  )
}

// ============================================================
// DRAFT COUNTDOWN — pre-draft hero with live ticking clock
// ============================================================
function DraftCountdown({ league, teams }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const at = league.draft_at ? new Date(league.draft_at).getTime() : null
  const diff = at ? at - now : null
  const past = diff != null && diff <= 0
  const d = diff != null && !past ? Math.floor(diff / 86400000) : 0
  const h = diff != null && !past ? Math.floor((diff % 86400000) / 3600000) : 0
  const m = diff != null && !past ? Math.floor((diff % 3600000) / 60000) : 0
  const s = diff != null && !past ? Math.floor((diff % 60000) / 1000) : 0
  const pad = n => String(n).padStart(2, '0')

  return (
    <div className="card hero-card countdown-card">
      <div className="hero-top">
        <span className="adv-label" style={{ margin: 0 }}>Draft day</span>
        <span className="dt-sub">{teams.length} of {MAX_TEAMS} teams in</span>
      </div>
      {!at ? (
        <p className="cd-tbd">Date TBD — the commissioner will set it. Get your rankings ready.</p>
      ) : past ? (
        <p className="cd-live">IT'S DRAFT DAY. The commissioner will open the draft room shortly.</p>
      ) : (
        <>
          <div className="cd-grid">
            <div className="cd-cell"><span className="cd-num">{d}</span><span className="dt-label">Days</span></div>
            <div className="cd-cell"><span className="cd-num">{pad(h)}</span><span className="dt-label">Hrs</span></div>
            <div className="cd-cell"><span className="cd-num">{pad(m)}</span><span className="dt-label">Min</span></div>
            <div className="cd-cell"><span className="cd-num">{pad(s)}</span><span className="dt-label">Sec</span></div>
          </div>
          <p className="dt-sub" style={{ marginTop: 10 }}>
            {new Date(at).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            {' '}· Snake · {TOTAL_ROUNDS} rounds · {DRAFT_PICK_TIMER}s clock · Half-PPR
          </p>
          {league.calendar_event_url ? (
            <button className="btn btn-xs btn-primary" style={{ marginTop: 10 }}
              onClick={() => window.open(league.calendar_event_url, '_blank', 'noopener')}>
              📅 RSVP — join the draft event
            </button>
          ) : (
          <button className="btn btn-xs" style={{ marginTop: 10 }} onClick={() => {
            const fmt = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
            const start = new Date(at)
            const end = new Date(start.getTime() + 2 * 3600000)
            const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
              `&text=${encodeURIComponent(`${league.name || 'BOL Fantasy Football'} — Draft Night 🏈`)}` +
              `&dates=${fmt(start)}/${fmt(end)}` +
              `&details=${encodeURIComponent(`Snake draft, ${TOTAL_ROUNDS} rounds, ${DRAFT_PICK_TIMER}-second clock. Be there: ${APP_URL}`)}`
            window.open(url, '_blank', 'noopener')
          }}>
            📅 Add to Google Calendar
          </button>
          )}
        </>
      )}
    </div>
  )
}

// ============================================================
// COMING SOON — pre-draft placeholder for locked tabs
// ============================================================
function ComingSoon({ tab, league, onHome }) {
  const copy = {
    team: ['Your team', 'Your roster lives here once the draft is done — starters, bench, projections, and weekly lineup moves.'],
    scores: ['Matchups', 'Head-to-head scoreboards with live Sunday scoring appear here every week of the season.'],
    players: ['Free agents', 'The waiver wire opens after the draft — add and drop players all season long.'],
    standings: ['Standings', 'Records, points for and against, streaks, and the playoff picture — starting week 1.'],
  }
  const [title, body] = copy[tab] || ['Coming soon', 'This unlocks after the draft.']
  return (
    <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
      <h2>{title}</h2>
      <p className="sub" style={{ maxWidth: 420, margin: '0 auto 8px' }}>{body}</p>
      <p className="sub" style={{ marginBottom: 20 }}>
        <b style={{ color: 'var(--orange)' }}>Unlocks after the draft{league.draft_at ? ` — ${new Date(league.draft_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}` : ''}.</b>
      </p>
      <button className="btn btn-sm" onClick={onHome}>Back to league</button>
    </div>
  )
}

// ============================================================
// PRE-DRAFT COACH — talk strategy with Coach Sunday before draft day
// ============================================================
function PreDraftCoach({ league, teams, myTeamId }) {
  const [topPlayers, setTopPlayers] = useState([])

  useEffect(() => {
    let mounted = true
    supabase.from('players').select('name, position, nfl_team, adp, last_season_avg')
      .not('adp', 'is', null)
      .order('adp', { ascending: true })
      .limit(20)
      .then(({ data }) => { if (mounted) setTopPlayers(data || []) })
    return () => { mounted = false }
  }, [])

  const buildContext = () => {
    const at = league.draft_at ? new Date(league.draft_at) : null
    const days = at ? Math.max(0, Math.ceil((at.getTime() - Date.now()) / 86400000)) : null
    const myTeam = teams.find(t => t.id === myTeamId)
    const board = topPlayers.map((p, i) =>
      `${i + 1}. ${p.name} (${p.position} ${p.nfl_team || 'FA'}` +
      `${p.last_season_avg != null ? `, 2025 avg ${p.last_season_avg}` : ''})`
    ).join('\n')
    return `PRE-DRAFT MODE — no live pick is happening. This is draft-prep talk.\n` +
      `The league draft ${at ? `is ${days === 0 ? 'TODAY' : `in ${days} day${days === 1 ? '' : 's'}`} (${at.toLocaleDateString()})` : 'date is not set yet'}.\n` +
      `${teams.length} of ${MAX_TEAMS} teams have joined. The manager's team: ${myTeam?.team_name || 'unnamed'}.\n` +
      `Format: ${MAX_TEAMS}-team snake, ${TOTAL_ROUNDS} rounds, ${DRAFT_PICK_TIMER}-second clock, half-PPR.\n\n` +
      `TOP OF THE 2026 DRAFT BOARD (by rank, with 2025 avg points/game):\n${board}\n\n` +
      `The manager wants draft strategy, rankings talk, or hype for draft day. Keep it fun and grounded in the board above.`
  }

  return <CoachCard buildContext={buildContext} />
}

// ============================================================
// RULES CARD — read-only league settings reference
// ============================================================
function RulesCard() {
  const [open, setOpen] = useState(false)
  const rows = [
    ['Passing yards', '0.04 / yd'], ['Passing TD', '4.0'], ['Interception', '−2.0'],
    ['Rush / rec yards', '0.1 / yd'], ['Rush / rec TD', '6.0'], ['Reception', '0.5 (half-PPR)'],
    ['Fumble lost', '−2.0'], ['2-pt conversion', '2.0'],
    ['FG 0–39', '3.0'], ['FG 40–49', '4.0'], ['FG 50+', '5.0'], ['XP', '1.0'],
    ['DEF sack', '1.0'], ['DEF INT', '2.0'], ['DEF fumble rec', '2.0'], ['DEF TD', '6.0'], ['Safety', '2.0'],
    ['DEF 0 pts allowed', '+10'], ['DEF 1–6', '+7'], ['DEF 7–13', '+4'], ['DEF 14–20', '+1'],
    ['DEF 21–27', '0'], ['DEF 28–34', '−1'], ['DEF 35+', '−4'],
  ]
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ marginBottom: 0 }}>League rules</h2>
        <button className="btn btn-sm btn-ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
      </div>
      {open && (
        <>
          <p className="sub" style={{ marginTop: 10 }}>
            {MAX_TEAMS} teams · Snake draft, {TOTAL_ROUNDS} rounds, {DRAFT_PICK_TIMER}-second clock · Lineup: QB, RB×2, WR×2, TE, FLEX (RB/WR/TE), K, DEF + 7 bench ·
            Free agency: first come, first served · Trades: even swaps up to 3-for-3, executed on acceptance ·
            Playoffs: top 6, weeks 14–16, seeds 1–2 get byes · Tiebreaker: points for.
          </p>
          <div className="board-scroll">
            <table className="board" style={{ minWidth: 420 }}>
              <thead><tr><th>Stat</th><th>Points</th></tr></thead>
              <tbody>
                {rows.map(([k, v]) => (
                  <tr key={k}><td className="filled">{k}</td><td>{v}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

// ============================================================
// DRAFT ORDER CARD — revealed order in the waiting room
// ============================================================
function DraftOrderCard({ league, teams, myTeamId }) {
  const byId = useMemo(() => Object.fromEntries(teams.map(t => [t.id, t])), [teams])
  const order = league.draft_order || []
  const stale = order.length !== teams.length
  const myPick = order.indexOf(myTeamId) + 1

  return (
    <div className="card">
      <div className="hero-top">
        <span className="adv-label" style={{ margin: 0 }}>Draft order · revealed</span>
        {myPick > 0 && <span className="week-chip">YOU PICK {myPick}{myPick === 1 ? 'ST' : myPick === 2 ? 'ND' : myPick === 3 ? 'RD' : 'TH'}</span>}
      </div>
      {stale && (
        <div className="lock-banner" style={{ marginBottom: 10 }}>
          Teams have joined since this order was set — the commissioner will re-randomize before the draft.
        </div>
      )}
      {order.map((id, i) => (
        <div key={id} className="lineup-row" style={id === myTeamId ? { borderColor: 'var(--orange)', background: 'rgba(248,94,50,0.08)' } : undefined}>
          <span className="lslot">{i + 1}</span>
          <span className="lname">{byId[id]?.team_name || '?'}
            <span className="lmeta" style={{ display: 'block' }}>{byId[id]?.user_name || ''}</span></span>
          {i === 0 && <span className="inj-tag" style={{ color: 'var(--lime)' }}>FIRST PICK</span>}
          {i === order.length - 1 && <span className="inj-tag">BACK-TO-BACK TURN</span>}
        </div>
      ))}
      <p className="sub" style={{ marginTop: 8 }}>Snake format — round 2 runs in reverse, so pick 12 gets back-to-back selections.</p>
    </div>
  )
}

// ============================================================
// DRAFT GRADES — computed from starter strength, draft value, and balance
// ============================================================
function DraftGrades({ league, teams, myTeamId, isLeagueAdmin, session }) {
  const [picks, setPicks] = useState([])
  const [playersById, setPlayersById] = useState({})
  const [open, setOpen] = useState(true)
  const [coachBusy, setCoachBusy] = useState(false)
  const [coachMsg, setCoachMsg] = useState(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: pk } = await supabase.from('draft_picks').select('*')
        .eq('league_id', league.id).order('pick_number', { ascending: true })
      if (!mounted) return
      setPicks(pk || [])
      const ids = [...new Set((pk || []).map(p => p.player_id))]
      const byId = {}
      for (let i = 0; i < ids.length; i += 300) {
        const { data: ps } = await supabase.from('players').select('*').in('id', ids.slice(i, i + 300))
        ;(ps || []).forEach(p => { byId[p.id] = p })
      }
      if (mounted) setPlayersById(byId)
    })()
    return () => { mounted = false }
  }, [league.id])

  const grades = useMemo(() => {
    if (picks.length === 0 || Object.keys(playersById).length === 0) return []
    const rows = teams.map(t => {
      const myPicks = picks.filter(p => p.team_id === t.id)
      const players = myPicks.map(p => playersById[p.player_id]).filter(Boolean)
      const sorted = [...players].sort((a, b) => (a.adp ?? 1e9) - (b.adp ?? 1e9))
      const slots = autoAssignSlots(sorted)
      const byId = Object.fromEntries(players.map(p => [p.id, p]))
      // starter strength = 2025 points/game of the 9 starters
      const starterPPG = slots
        .filter(s => ROSTER_SLOTS.includes(s.slot))
        .reduce((sum, s) => sum + (byId[s.player_id]?.last_season_avg || 0), 0)
      // value = drafted later than their rank is good
      // Value = drafted LATER than the player's rank (he fell to you).
      // K and DEF are excluded: their ranks are artificial, so every late
      // kicker would register as a massive "steal".
      let valueSum = 0, valued = 0, bestSteal = null
      myPicks.forEach(p => {
        const pl = playersById[p.player_id]
        if (!pl || pl.adp == null || pl.adp >= 7000) return
        if (pl.position === 'K' || pl.position === 'DEF') return
        const diff = p.pick_number - pl.adp   // positive = he fell to you
        valueSum += diff; valued++
        if (!bestSteal || diff > bestSteal.diff) {
          bestSteal = { name: pl.name, pos: pl.position, diff, pick: p.pick_number, rank: pl.adp }
        }
      })
      const avgValue = valued ? valueSum / valued : 0
      // balance = every starting slot filled
      const filled = ROSTER_SLOTS.filter(sl => slots.some(s => s.slot === sl)).length
      return { team: t, starterPPG, avgValue, filled, bestSteal, count: players.length }
    })
    // normalize into a 0-100 score
    const ppgs = rows.map(r => r.starterPPG)
    const vals = rows.map(r => r.avgValue)
    const norm = (v, arr) => {
      const lo = Math.min(...arr), hi = Math.max(...arr)
      return hi === lo ? 0.5 : (v - lo) / (hi - lo)
    }
    return rows.map(r => {
      const score = Math.round(
        norm(r.starterPPG, ppgs) * 62 +
        norm(r.avgValue, vals) * 26 +
        (r.filled / ROSTER_SLOTS.length) * 12
      )
      const grade =
        score >= 88 ? 'A+' : score >= 78 ? 'A' : score >= 68 ? 'A−' :
        score >= 58 ? 'B+' : score >= 48 ? 'B' : score >= 38 ? 'B−' :
        score >= 28 ? 'C+' : score >= 18 ? 'C' : 'C−'
      return { ...r, score, grade }
    }).sort((a, b) => b.score - a.score)
  }, [picks, playersById, teams])

  const askCoach = async () => {
    setCoachBusy(true); setCoachMsg(null)
    try {
      const summary = grades.map((g, i) => {
        const roster = picks.filter(p => p.team_id === g.team.id)
          .map(p => playersById[p.player_id])
          .filter(Boolean)
          .slice(0, 8)
          .map(p => `${p.name} (${p.position})`).join(', ')
        return `${i + 1}. ${g.team.team_name} [${g.grade}] — ${roster}`
      }).join('\n')
      const context =
        `WEEK ZERO DRAFT RECAP — the draft just finished in our ${MAX_TEAMS}-team half-PPR office league.\n\n` +
        `Teams ranked by our draft-grade model, with their top picks:\n${summary}\n\n` +
        `Write a fun 5-8 sentence draft recap. Call out the best draft, the most questionable one, ` +
        `and one specific pick you loved or hated. Use real team and player names from above.`
      const { data, error } = await supabase.functions.invoke('draft-guru', {
        body: { context, question: 'Grade our draft, Coach!' },
      })
      if (error) throw error
      await supabase.from('feed_posts').insert({
        league_id: league.id, user_id: session.user.id,
        user_name: 'Coach Sunday', team_name: 'DRAFT RECAP',
        body: (data?.text || '').slice(0, 4000),
      })
      sendPush({
        league_id: league.id,
        title: '🏈 Coach graded the draft',
        body: 'The draft recap is up in the feed. Brace yourself.',
        tag: 'recap',
      })
      setCoachMsg({ t: 'ok', v: 'Coach posted the draft recap to the Feed.' })
    } catch (e) {
      setCoachMsg({ t: 'err', v: `Coach is off the air: ${e.message}` })
    }
    setCoachBusy(false)
  }

  if (grades.length === 0) return null

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>Draft grades</h2>
          <p className="sub" style={{ marginBottom: 0 }}>
            Starter strength (2025 PPG) + value vs. draft position + roster balance.
          </p>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
      </div>

      {open && (
        <>
          <div style={{ marginTop: 14 }}>
            {grades.map((g, i) => (
              <div key={g.team.id} className="dg-row"
                style={g.team.id === myTeamId ? { borderColor: 'var(--orange)', background: 'rgba(248,94,50,0.08)' } : undefined}>
                <span className="dg-rank">{i + 1}</span>
                <span className={`dg-grade g-${g.grade.replace(/[^A-C]/g, '')}`}>{g.grade}</span>
                <div className="dg-name">
                  {g.team.team_name}{g.team.id === myTeamId ? ' · YOU' : ''}
                  <span className="lmeta" style={{ display: 'block' }}>
                    {g.bestSteal && g.bestSteal.diff > 0
                      ? `Best value: ${g.bestSteal.name} (${g.bestSteal.pos}) — ranked ${g.bestSteal.rank}, taken ${g.bestSteal.pick}`
                      : `${g.count} players drafted · no bargains`}
                  </span>
                </div>
                <div className="dg-stat">
                  <b>{g.starterPPG.toFixed(1)}</b>
                  <span>STARTER PPG</span>
                </div>
                <div className="dg-stat">
                  <b>{g.score}</b>
                  <span>SCORE</span>
                </div>
              </div>
            ))}
          </div>
          {isLeagueAdmin && (
            <div className="admin-actions" style={{ marginTop: 12 }}>
              <button className="btn btn-sm btn-turf" disabled={coachBusy} onClick={askCoach}>
                {coachBusy ? 'Coach is writing…' : '🏈 Coach: recap the draft'}
              </button>
            </div>
          )}
          {coachMsg && <p className={`msg ${coachMsg.t}`}>{coachMsg.v}</p>}
        </>
      )}
    </div>
  )
}

// ============================================================
// SETUP SHEET — add to home screen + enable notifications
// ============================================================
function SetupSheet({ session, onClose }) {
  const platform = detectPlatform()
  const installed = isStandalone()
  const [perm, setPerm] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window
  // iOS only allows web push once the app is installed to the home screen
  const iosBlocked = platform === 'ios' && !installed

  const enablePush = async () => {
    setBusy(true); setMsg(null)
    try {
      if (!pushSupported) throw new Error('This browser does not support notifications.')
      if (VAPID_PUBLIC_KEY.startsWith('REPLACE')) {
        throw new Error('Notifications are not configured yet — the commissioner needs to add the VAPID key.')
      }
      const permission = await Notification.requestPermission()
      setPerm(permission)
      if (permission !== 'granted') throw new Error('Notifications were blocked. Enable them in your browser settings.')

      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        })
      }
      const json = sub.toJSON()
      const { data: team } = await supabase.from('teams')
        .select('league_id').eq('user_id', session.user.id).limit(1).maybeSingle()
      const { error } = await supabase.from('push_subscriptions').upsert({
        user_id: session.user.id,
        league_id: team?.league_id || null,
        endpoint: json.endpoint,
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
        user_agent: navigator.userAgent.slice(0, 200),
      }, { onConflict: 'endpoint' })
      if (error) throw error
      setMsg({ t: 'ok', v: "You're subscribed. Trade offers and lineup reminders will come through." })
    } catch (e) {
      setMsg({ t: 'err', v: e.message })
    }
    setBusy(false)
  }

  const steps = {
    ios: [
      'Open this page in Safari (not Chrome).',
      'Tap the Share button — the square with an arrow at the bottom.',
      'Scroll and tap "Add to Home Screen".',
      'Tap Add. Open the app from your home screen from now on.',
    ],
    android: [
      'Tap the ⋮ menu in Chrome.',
      'Tap "Install app" or "Add to Home screen".',
      'Confirm. The app will open in its own window.',
    ],
    desktop: [
      'Click the install icon in your browser address bar (a monitor or ⊕ symbol).',
      'Or use the browser menu → "Install BOL Fantasy Football".',
    ],
  }[platform]

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="setup-sheet">
        <div className="setup-head">
          <h2 style={{ marginBottom: 0 }}>Get the app</h2>
          <button className="hamburger" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="setup-block">
          <div className="setup-step-head">
            <span className={`setup-num ${installed ? 'done' : ''}`}>{installed ? '✓' : '1'}</span>
            <b>Add to your home screen</b>
          </div>
          {installed ? (
            <p className="sub" style={{ marginBottom: 0 }}>
              Installed — you're running the standalone app. Nice.
            </p>
          ) : (
            <ol className="setup-list">
              {steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          )}
        </div>

        <div className="setup-block">
          <div className="setup-step-head">
            <span className={`setup-num ${perm === 'granted' ? 'done' : ''}`}>{perm === 'granted' ? '✓' : '2'}</span>
            <b>Turn on notifications</b>
          </div>
          <p className="sub">
            Trade offers, lineup lock reminders, and when your matchup goes final.
          </p>
          {iosBlocked && (
            <div className="lock-banner" style={{ marginBottom: 10 }}>
              On iPhone, notifications only work after you add the app to your home screen — finish step 1 first,
              then open the app from your home screen and come back here.
            </div>
          )}
          {perm === 'denied' && (
            <div className="lock-banner" style={{ background: 'rgba(255,90,90,0.14)', borderColor: 'var(--red)', color: 'var(--red-soft)', marginBottom: 10 }}>
              Notifications are blocked for this site. Re-enable them in your browser settings, then try again.
            </div>
          )}
          <button className="btn btn-primary" style={{ width: '100%' }}
            disabled={busy || iosBlocked || perm === 'granted' || !pushSupported}
            onClick={enablePush}>
            {perm === 'granted' ? '✓ Notifications on'
              : busy ? 'Enabling…'
              : !pushSupported ? 'Not supported on this browser'
              : 'Enable notifications'}
          </button>
          {perm === 'granted' && (
            <button className="btn btn-sm" style={{ width: '100%', marginTop: 8 }}
              disabled={busy}
              onClick={async () => {
                setBusy(true); setMsg(null)
                try {
                  const { data, error } = await supabase.functions.invoke('send-push', {
                    body: {
                      title: '🏈 BOL Fantasy Football',
                      body: 'Notifications are working. See you Sunday.',
                      tag: 'test',
                    },
                  })
                  if (error) throw error
                  setMsg(data?.sent > 0
                    ? { t: 'ok', v: `Test sent to ${data.sent} device${data.sent > 1 ? 's' : ''}.` }
                    : { t: 'err', v: 'No devices found for your account yet.' })
                } catch (e) {
                  setMsg({ t: 'err', v: `Test failed: ${e.message}` })
                }
                setBusy(false)
              }}>
              Send a test notification
            </button>
          )}
          {msg && <p className={`msg ${msg.t}`}>{msg.v}</p>}
        </div>

        <button className="btn btn-ghost" style={{ width: '100%' }} onClick={onClose}>Done</button>
      </div>
    </>
  )
}

// ============================================================
// COMMISH WEEK — the plain-English weekly checklist
// ============================================================
function CommishWeek({ league, teams, busy, setTab, onSetLock, onSetLockSunday, onClearLock, onRemindMe, onAdvance, onAiLineup, onReseed }) {
  const week = league.current_week || 1
  const [state, setState] = useState({ loading: true })

  const load = useCallback(async () => {
    // Include playoff games — filtering them out made the checklist report
    // "no games scheduled" for the entire postseason.
    const { data: mu } = await supabase.from('matchups').select('completed, is_playoff')
      .eq('league_id', league.id).eq('week', week)
    const games = mu || []
    const finalized = games.length > 0 && games.every(g => g.completed)
    const isPlayoffWeek = games.some(g => g.is_playoff)
    const { data: posts } = await supabase.from('feed_posts').select('team_name, created_at')
      .eq('league_id', league.id).order('created_at', { ascending: false }).limit(40)
    const recap = (posts || []).some(p => (p.team_name || '') === `WEEK ${week} RECAP`)
    const aiLineup = (posts || []).some(p => (p.team_name || '') === 'AI LINEUP' &&
      new Date(p.created_at).getTime() > Date.now() - 5 * 86400000)
    setState({ loading: false, games: games.length, finalized, recap, aiLineup, isPlayoffWeek })
  }, [league.id, week])

  useEffect(() => { load() }, [load])

  // Where are we in the NFL week, in Eastern time?
  const etParts = useMemo(() => {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23',
    })
    const p = fmt.formatToParts(new Date())
    const get = k => p.find(x => x.type === k)?.value
    const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
    return { dow: DOW[get('weekday')], hour: parseInt(get('hour'), 10), label: get('weekday') }
  }, [])

  const lockMs = league.lineup_lock_at ? new Date(league.lineup_lock_at).getTime() : null
  const lockSet = lockMs != null
  const locked = lockMs != null && Date.now() >= lockMs

  // The week's real first kickoff — never assume Thursday. Some weeks open
  // Wednesday, some Friday or Saturday, and the season opener moves around.
  const [firstKick, setFirstKick] = useState(null)
  useEffect(() => {
    let mounted = true
    fetchKickoffs(league.season || CURRENT_SEASON, week)
      .then(map => {
        const times = Object.values(map).map(e => e.kickoff).filter(Boolean)
        if (mounted && times.length) setFirstKick(Math.min(...times))
      })
      .catch(() => {})
    return () => { mounted = false }
  }, [league.season, week])
  const hrsToFirst = firstKick ? (firstKick - Date.now()) / 3600000 : null
  const hasAI = teams.some(t => t.is_ai_team)
  const aiName = teams.find(t => t.is_ai_team)?.team_name || 'AI team'
  const statsSrc = league.stats_source || 'live'
  const liveStats = statsSrc === 'live'

  if (state.loading) return null

  const fmtEt = d => d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })

  // Tue/Wed = wrap up + prep. Thu = deadline day. Fri-Mon = games.
  // Phase comes from the schedule, not the calendar day
  const phase = hrsToFirst == null ? 'prep'
    : hrsToFirst > 24 ? 'prep'
    : hrsToFirst > 0 ? 'deadline'
    : 'games'

  const steps = []

  if (!liveStats) {
    steps.push({
      key: 'stats', status: 'urgent', when: 'Right now',
      title: 'Switch stats back to live',
      body: `Scoring is still reading 2025 week ${statsSrc.split(':')[1]} from testing. Every score will be wrong until this is live.`,
      hint: 'Use the "Use live stats" button below.',
    })
  }

  steps.push({
    key: 'finalize',
    status: state.finalized ? 'done' : state.games === 0 ? 'blocked' : (phase === 'prep' ? 'todo' : 'late'),
    when: 'Tuesday',
    title: `Finalize week ${week} scores`,
    body: state.games === 0 ? 'No games scheduled this week.'
      : state.finalized ? 'Scores locked in, standings updated.'
      : 'Monday Night Football is done — write the final scores and move the standings.',
    action: state.games > 0 && !state.finalized
      ? { label: 'Go to Matchup tab →', fn: () => setTab && setTab('scores') } : null,
  })

  steps.push({
    key: 'recap', status: state.recap ? 'done' : 'optional', when: 'Tuesday',
    title: 'Post the week recap',
    body: state.recap ? 'Coach has posted this week’s recap.'
      : 'Let Coach Sunday write up the week. Best right after finalizing, while people still care.',
    action: !state.recap && state.finalized
      ? { label: 'Go to Feed →', fn: () => setTab && setTab('feed') } : null,
  })

  if (state.isPlayoffWeek) {
    steps.push({
      key: 'bracket',
      status: state.finalized ? 'todo' : 'blocked',
      when: 'After the round finalizes',
      title: 'Generate the next playoff round',
      body: state.finalized
        ? 'Round is final — build the next matchups from the winners.'
        : `Finalize week ${week} first, then the next round unlocks.`,
      action: state.finalized
        ? { label: 'Go to Standings →', fn: () => setTab && setTab('standings') } : null,
    })
  }

  steps.push({
    key: 'advance', status: state.finalized ? 'todo' : 'blocked', when: 'Tuesday',
    title: `Advance to week ${week + 1}`,
    body: state.finalized
      ? 'Carries rosters forward, reopens lineups and free agency, clears the lock.'
      : `Finalize week ${week} first.`,
    action: state.finalized ? { label: `Advance to week ${week + 1}`, fn: onAdvance } : null,
  })

  steps.push({
    key: 'reseed', status: 'optional',
    when: firstKick ? `Before ${fmtEt(new Date(firstKick))}` : 'Before first kickoff',
    title: 'Refresh player data',
    body: 'Pulls current injury tags and clears anyone who got cut. Do it before you set lineups.',
    action: { label: 'Refresh players', fn: onReseed },
  })

  if (hasAI) {
    steps.push({
      key: 'ai',
      status: state.aiLineup ? 'done'
        : (hrsToFirst != null && hrsToFirst < 6 ? 'urgent' : 'todo'),
      when: firstKick ? `Before ${fmtEt(new Date(firstKick))}` : 'Before first kickoff',
      title: `Set the ${aiName} lineup`,
      body: state.aiLineup
        ? 'Claude has set a lineup for this week.'
        : firstKick
          ? `Claude picks the AI team's starters from this week's projections. First kickoff is ${fmtEt(new Date(firstKick))} — after that, those players are locked.`
          : 'Claude picks the AI team’s starters from this week’s projections. Do it before the first game.',
      action: !state.aiLineup ? { label: '🤖 Set AI lineup', fn: onAiLineup } : null,
    })
  }

  // Lineups now lock per player at their own kickoff, so there is normally
  // nothing to do here. The league-wide lock stays available as an override.
  steps.push({
    key: 'lock',
    status: lockSet ? 'urgent' : 'done',
    when: 'Automatic',
    title: lockSet ? 'A league-wide lock is active' : 'Lineup locks are automatic',
    body: lockSet
      ? `Every roster is frozen until you clear this or advance the week (set for ${fmtEt(new Date(lockMs))}). Managers can't adjust their Sunday or Monday starters. Only keep this for special cases.`
      : 'Each player locks the moment his own game kicks off — Thursday players at Thursday kickoff, Sunday players at theirs, and so on. Nothing for you to set.',
    action: lockSet ? { label: 'Clear the league-wide lock', fn: onClearLock } : null,
  })

  const order = { urgent: 0, late: 1, todo: 2, optional: 3, done: 4, blocked: 5 }
  steps.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9))

  const icon = s => s === 'done' ? '✓' : (s === 'urgent' || s === 'late') ? '!' :
    s === 'blocked' ? '·' : s === 'optional' ? '○' : '→'
  const todo = steps.filter(s => ['todo', 'urgent', 'late'].includes(s.status)).length

  return (
    <div className="cw">
      <div className="cw-head">
        <div>
          <span className="adv-label" style={{ margin: 0 }}>
            {etParts.label} · {phase === 'prep' ? 'prep time' : phase === 'deadline' ? 'kickoff soon' : 'games underway'}
          </span>
          <h3 className="cw-title">Week {week} · {todo === 0 ? 'all set' : `${todo} to do`}</h3>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {onRemindMe && (
            <button className="btn btn-xs btn-ghost" disabled={busy} onClick={onRemindMe}>📲 Remind me</button>
          )}
          <button className="btn btn-xs btn-ghost" onClick={load}>Refresh</button>
        </div>
      </div>

      <div className="cw-cadence">
        <span><b>After the last game</b> — finalize · recap · advance the week</span>
        <span><b>Before first kickoff</b>{firstKick ? ` (${fmtEt(new Date(firstKick))})` : ''} — refresh players · set the AI lineup</span>
        <span><b>Game days</b> — nothing to do; players lock at their own kickoff</span>
      </div>

      {steps.map(s => (
        <div key={s.key} className={`cw-step ${s.status}`}>
          <span className="cw-ico">{icon(s.status)}</span>
          <div className="cw-body">
            <div className="cw-titlerow">
              <b>{s.title}</b>
              <span className="cw-when">{s.when}</span>
            </div>
            <p>{s.body}</p>
            {s.hint && <p className="cw-hint">{s.hint}</p>}
            {s.action && (
              <button className={`btn btn-sm ${s.action.ghost ? 'btn-ghost' : 'btn-primary'} cw-btn`}
                disabled={busy} onClick={s.action.fn}>
                {s.action.label}
              </button>
            )}
            {s.alt && (
              <button className="btn btn-sm btn-ghost cw-btn" disabled={busy} onClick={s.alt.fn}>
                {s.alt.label}
              </button>
            )}
          </div>
        </div>
      ))}

      <p className="cw-foot">
        Managers can edit lineups all week; each player locks automatically at his own kickoff.
        Your only hard deadline is the AI team's lineup before the week's first game
        {firstKick ? ` (${fmtEt(new Date(firstKick))})` : ''}. Scores update live on their own.
      </p>
    </div>
  )
}

// ============================================================
// WEEK SCHEDULE — countdown to kickoff + the week's slate
// ============================================================
function WeekSchedule({ league, myTeamId }) {
  const week = league.current_week || 1
  const season = league.season || CURRENT_SEASON
  const [games, setGames] = useState(null)
  const [err, setErr] = useState(false)
  const [myTeamsSet, setMyTeamsSet] = useState(new Set())
  const [now, setNow] = useState(Date.now())
  const [open, setOpen] = useState(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // Full slate with both teams per game (fetchKickoffs flattens by team,
  // so we parse the payload again here to keep games intact).
  useEffect(() => {
    let mounted = true
    const run = async () => {
      try {
        const res = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard` +
          `?dates=${season}&seasontype=2&week=${week}`)
        if (!res.ok) throw new Error(String(res.status))
        const data = await res.json()
        const list = (data.events || []).map(ev => {
          const comp = (ev.competitions || [])[0]
          const teams = (comp?.competitors || []).map(c => ({
            abbr: ESPN_ALIAS[c.team?.abbreviation] || c.team?.abbreviation,
            name: c.team?.shortDisplayName || c.team?.abbreviation,
            score: c.score != null ? Number(c.score) : null,
            home: c.homeAway === 'home',
          }))
          return {
            id: ev.id,
            kickoff: new Date(ev.date).getTime(),
            state: comp?.status?.type?.state,
            detail: comp?.status?.type?.shortDetail,
            teams,
          }
        }).sort((a, b) => a.kickoff - b.kickoff)
        if (mounted) { setGames(list); setErr(false) }
      } catch {
        if (mounted) setErr(true)
      }
    }
    run()
    const t = setInterval(run, 120000)
    return () => { mounted = false; clearInterval(t) }
  }, [season, week])

  // Which NFL teams do I have players on?
  useEffect(() => {
    let mounted = true
    ;(async () => {
      if (!myTeamId) return
      const { data: ro } = await supabase.from('rosters').select('player_id')
        .eq('league_id', league.id).eq('team_id', myTeamId).eq('week', week)
      const ids = (ro || []).map(r => r.player_id)
      if (ids.length === 0) return
      const { data: ps } = await supabase.from('players').select('nfl_team').in('id', ids)
      if (mounted) setMyTeamsSet(new Set((ps || []).map(p => p.nfl_team).filter(Boolean)))
    })()
    return () => { mounted = false }
  }, [league.id, myTeamId, week])

  if (err || !games || games.length === 0) return null

  const next = games.find(g => g.kickoff > now)
  const diff = next ? next.kickoff - now : 0
  const d = Math.floor(diff / 86400000)
  const h = Math.floor((diff % 86400000) / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  const s = Math.floor((diff % 60000) / 1000)
  const pad = n => String(n).padStart(2, '0')

  // Group by day in Eastern time
  const dayKey = ms => new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'long', month: 'short', day: 'numeric',
  }).format(new Date(ms))
  const byDay = games.reduce((acc, g) => {
    const k = dayKey(g.kickoff)
    ;(acc[k] = acc[k] || []).push(g)
    return acc
  }, {})

  const timeOf = ms => new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit',
  }).format(new Date(ms))

  const myCount = g => g.teams.filter(t => myTeamsSet.has(t.abbr)).length

  return (
    <div className="card ws-card">
      <div className="hero-top">
        <div>
          <span className="adv-label" style={{ margin: 0 }}>NFL week {week}</span>
          <h3 className="ws-title">
            {next ? 'Kickoff countdown' : 'Week in progress'}
          </h3>
        </div>
        <button className="btn btn-xs btn-ghost" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show'}
        </button>
      </div>

      {next && (
        <>
          <div className="ws-count">
            {d > 0 && <div className="ws-cell"><b>{d}</b><span>DAYS</span></div>}
            <div className="ws-cell"><b>{pad(h)}</b><span>HRS</span></div>
            <div className="ws-cell"><b>{pad(m)}</b><span>MIN</span></div>
            <div className="ws-cell"><b>{pad(s)}</b><span>SEC</span></div>
          </div>
          <p className="dt-sub" style={{ marginTop: 8 }}>
            {next.teams.map(t => t.name).join(' vs ')} · {timeOf(next.kickoff)} ET
            {myCount(next) > 0 && <b style={{ color: 'var(--orange)' }}> · you have players in this game</b>}
          </p>
        </>
      )}

      {open && (
        <div className="ws-slate">
          {Object.entries(byDay).map(([day, list]) => (
            <div key={day}>
              <p className="adv-label" style={{ marginTop: 14 }}>{day}</p>
              {list.map(g => {
                const mine = myCount(g)
                return (
                  <div key={g.id} className={`ws-game ${mine > 0 ? 'mine' : ''} ${g.state === 'in' ? 'live' : ''}`}>
                    <span className="ws-time">
                      {g.state === 'post' ? 'FINAL' : g.state === 'in' ? 'LIVE' : timeOf(g.kickoff)}
                    </span>
                    <span className="ws-teams">
                      {g.teams.map((t, i) => (
                        <span key={t.abbr} className={myTeamsSet.has(t.abbr) ? 'ws-has' : ''}>
                          {t.abbr}{g.state !== 'pre' && t.score != null ? ` ${t.score}` : ''}
                          {i === 0 ? ' @ ' : ''}
                        </span>
                      ))}
                    </span>
                    {mine > 0 && <span className="ws-badge">{mine} of yours</span>}
                  </div>
                )
              })}
            </div>
          ))}
          <p className="cw-foot">
            Each of your players locks when his game kicks off. Games with your players are highlighted.
          </p>
        </div>
      )}
    </div>
  )
}

// ============================================================
// PLAYOFF BRACKET — real bracket view (rounds, byes, advancement)
// Renders nothing until playoff games exist.
// ============================================================
function PlayoffBracket({ league, teams, myTeamId }) {
  const [games, setGames] = useState(null)
  const [seedRows, setSeedRows] = useState([])

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: po } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('is_playoff', true)
        .order('week', { ascending: true })
      if (mounted) setGames(po || [])

      // Seeds come from the finalized regular season, same rule as Standings:
      // wins, then points-for.
      const { data: reg } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('is_playoff', false).eq('completed', true)
      const rec = {}
      teams.forEach(t => { rec[t.id] = { team: t, w: 0, l: 0, t: 0, pf: 0 } })
      ;(reg || []).forEach(m => {
        const h = rec[m.home_team_id], a = rec[m.away_team_id]
        if (!h || !a) return
        h.pf += m.home_score; a.pf += m.away_score
        if (m.home_score > m.away_score) { h.w++; a.l++ }
        else if (m.away_score > m.home_score) { a.w++; h.l++ }
        else { h.t++; a.t++ }
      })
      const sorted = Object.values(rec).sort((x, y) => (y.w - x.w) || (y.pf - x.pf))
      if (mounted) setSeedRows(sorted)
    })()
    return () => { mounted = false }
  }, [league.id, teams])

  if (!games || games.length === 0) return null

  const byId = Object.fromEntries(teams.map(t => [t.id, t]))
  const seedOf = id => seedRows.findIndex(r => r.team.id === id) + 1
  const r1 = games.filter(g => g.week === 14)
  const semis = games.filter(g => g.week === 15)
  const final = games.filter(g => g.week === 16)

  // Seeds 1 and 2 sit out round one
  const byeIds = seedRows.slice(0, 2).map(r => r.team.id)
  const r1TeamIds = new Set(r1.flatMap(g => [g.home_team_id, g.away_team_id]))
  const byes = byeIds.filter(id => !r1TeamIds.has(id))

  const winnerOf = g => {
    if (!g.completed) return null
    if (g.home_score === g.away_score) {
      return seedOf(g.home_team_id) <= seedOf(g.away_team_id) ? g.home_team_id : g.away_team_id
    }
    return g.home_score > g.away_score ? g.home_team_id : g.away_team_id
  }

  const Slot = ({ teamId, score, isWinner, done, placeholder }) => {
    if (!teamId) {
      return (
        <div className="pb-slot pb-tbd">
          <span className="pb-seed">—</span>
          <span className="pb-team">{placeholder || 'TBD'}</span>
        </div>
      )
    }
    const t = byId[teamId]
    return (
      <div className={`pb-slot ${isWinner ? 'won' : ''} ${done && !isWinner ? 'lost' : ''} ${teamId === myTeamId ? 'mine' : ''}`}>
        <span className="pb-seed">{seedOf(teamId) || '–'}</span>
        <span className="pb-team">{t?.team_name || '?'}</span>
        <span className="pb-score">{done ? (score ?? 0).toFixed(1) : '—'}</span>
      </div>
    )
  }

  const Game = ({ g, label }) => {
    if (!g) return null
    const w = winnerOf(g)
    return (
      <div className="pb-game">
        {label && <span className="pb-label">{label}</span>}
        <Slot teamId={g.home_team_id} score={g.home_score} isWinner={w === g.home_team_id} done={g.completed} />
        <Slot teamId={g.away_team_id} score={g.away_score} isWinner={w === g.away_team_id} done={g.completed} />
      </div>
    )
  }

  // Placeholder semis so byes and the path forward are visible before week 15 exists
  const ghostSemis = semis.length === 0 && byes.length === 2

  return (
    <div className="card pb-card">
      <div className="hero-top">
        <div>
          <span className="adv-label" style={{ margin: 0 }}>{league.name}</span>
          <h2 className="pb-title">Playoff bracket</h2>
        </div>
        <span className="week-chip">WEEK {league.current_week || 14}</span>
      </div>

      <div className="pb-grid">
        <div className="pb-round">
          <p className="pb-round-head">Round 1 · Week 14</p>
          {r1.map(g => <Game key={g.id} g={g} />)}
          {byes.length > 0 && (
            <div className="pb-byes">
              <span className="pb-label">Byes · straight to the semis</span>
              {byes.map(id => (
                <div key={id} className={`pb-slot bye ${id === myTeamId ? 'mine' : ''}`}>
                  <span className="pb-seed">{seedOf(id)}</span>
                  <span className="pb-team">{byId[id]?.team_name || '?'}</span>
                  <span className="pb-score">BYE</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pb-round">
          <p className="pb-round-head">Semifinals · Week 15</p>
          {semis.length > 0
            ? semis.map(g => <Game key={g.id} g={g} />)
            : ghostSemis && byes.map((id, i) => (
                <div key={id} className="pb-game ghost">
                  <div className={`pb-slot ${id === myTeamId ? 'mine' : ''}`}>
                    <span className="pb-seed">{seedOf(id)}</span>
                    <span className="pb-team">{byId[id]?.team_name || '?'}</span>
                    <span className="pb-score">—</span>
                  </div>
                  <div className="pb-slot pb-tbd">
                    <span className="pb-seed">—</span>
                    <span className="pb-team">Winner of round 1</span>
                  </div>
                </div>
              ))}
          {semis.length === 0 && !ghostSemis && (
            <p className="pb-note">Set once round 1 is final.</p>
          )}
        </div>

        <div className="pb-round">
          <p className="pb-round-head">Championship · Week 16</p>
          {final.length > 0
            ? final.map(g => <Game key={g.id} g={g} />)
            : (
              <div className="pb-game ghost">
                <div className="pb-slot pb-tbd"><span className="pb-seed">—</span><span className="pb-team">Semifinal winner</span></div>
                <div className="pb-slot pb-tbd"><span className="pb-seed">—</span><span className="pb-team">Semifinal winner</span></div>
              </div>
            )}
          {final.length > 0 && final[0].completed && (
            <p className="pb-champ">
              🏆 {byId[winnerOf(final[0])]?.team_name} wins it all
            </p>
          )}
        </div>
      </div>

      <p className="pb-foot">
        Six teams in. Top two seeds had a bye. Three rounds — win three straight from round 1, or two from a bye.
      </p>
    </div>
  )
}
// ============================================================
// CHAMPION BANNER — season send-off. Renders only once the
// week 16 championship game is finalized.
// ============================================================
function ChampionBanner({ league, teams, myTeamId, isLeagueAdmin, session }) {
  const [po, setPo] = useState(null)
  const [reg, setReg] = useState([])
  const [coachBusy, setCoachBusy] = useState(false)
  const [coachMsg, setCoachMsg] = useState(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const { data: p } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('is_playoff', true)
      if (mounted) setPo(p || [])
      const { data: r } = await supabase.from('matchups').select('*')
        .eq('league_id', league.id).eq('is_playoff', false).eq('completed', true)
      if (mounted) setReg(r || [])
    })()
    return () => { mounted = false }
  }, [league.id])

  // Confetti pieces are generated once so they don't reshuffle on every render
  const confetti = useMemo(() => {
    const colors = ['var(--orange)', 'var(--cyan)', 'var(--lime)', 'var(--magenta)', 'var(--yellow)']
    return Array.from({ length: 44 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 5,
      dur: 4.5 + Math.random() * 4,
      size: 6 + Math.random() * 7,
      color: colors[i % colors.length],
      drift: (Math.random() - 0.5) * 90,
      spin: 360 + Math.random() * 720,
    }))
  }, [])

  const title = useMemo(() => {
    if (!po) return null
    const finals = po.filter(g => g.week === 16 && g.completed)
    return finals[0] || null
  }, [po])

  const records = useMemo(() => {
    const rec = {}
    teams.forEach(t => { rec[t.id] = { team: t, w: 0, l: 0, t: 0, pf: 0 } })
    reg.forEach(m => {
      const h = rec[m.home_team_id], a = rec[m.away_team_id]
      if (!h || !a) return
      h.pf += m.home_score; a.pf += m.away_score
      if (m.home_score > m.away_score) { h.w++; a.l++ }
      else if (m.away_score > m.home_score) { a.w++; h.l++ }
      else { h.t++; a.t++ }
    })
    return rec
  }, [teams, reg])

  const seedOrder = useMemo(() =>
    Object.values(records).sort((x, y) => (y.w - x.w) || (y.pf - x.pf)).map(r => r.team.id),
  [records])

  if (!title) return null

  const byId = Object.fromEntries(teams.map(t => [t.id, t]))
  const homeWon = title.home_score >= title.away_score
  const champId = homeWon ? title.home_team_id : title.away_team_id
  const runnerId = homeWon ? title.away_team_id : title.home_team_id
  const champScore = homeWon ? title.home_score : title.away_score
  const runnerScore = homeWon ? title.away_score : title.home_score
  const champ = byId[champId]
  const rec = records[champId] || { w: 0, l: 0, t: 0, pf: 0 }
  const seed = seedOrder.indexOf(champId) + 1
  const isMe = champId === myTeamId

  // Every playoff game the champion played, in order
  const run = (po || [])
    .filter(g => g.completed && (g.home_team_id === champId || g.away_team_id === champId))
    .sort((a, b) => a.week - b.week)
    .map(g => {
      const home = g.home_team_id === champId
      return {
        week: g.week,
        round: g.week === 14 ? 'Round 1' : g.week === 15 ? 'Semifinal' : 'Championship',
        oppId: home ? g.away_team_id : g.home_team_id,
        mine: home ? g.home_score : g.away_score,
        theirs: home ? g.away_score : g.home_score,
      }
    })

  const crownIt = async () => {
    setCoachBusy(true); setCoachMsg(null)
    try {
      const nameOf = id => byId[id]?.team_name || '?'
      const runStr = run.map(r =>
        `${r.round}: beat ${nameOf(r.oppId)} ${r.mine.toFixed(1)}-${r.theirs.toFixed(1)}`).join('\n')
      const final = Object.values(records)
        .sort((x, y) => (y.w - x.w) || (y.pf - x.pf))
        .map((r, i) => `${i + 1}. ${r.team.team_name} (${r.w}-${r.l}, ${r.pf.toFixed(1)} PF)`).join('\n')
      const context =
        `SEASON FINALE — the ${league.season || CURRENT_SEASON} season of our ${MAX_TEAMS}-team ` +
        `half-PPR office league is over.\n\n` +
        `CHAMPION: ${nameOf(champId)} (${rec.w}-${rec.l}, ${seed} seed)\n` +
        `RUNNER-UP: ${nameOf(runnerId)}\n` +
        `Title game: ${nameOf(champId)} ${champScore.toFixed(1)} — ${runnerScore.toFixed(1)} ${nameOf(runnerId)}\n\n` +
        `CHAMPION'S PLAYOFF RUN:\n${runStr}\n\n` +
        `FINAL REGULAR SEASON STANDINGS:\n${final}\n\n` +
        `Write a 6-9 sentence season send-off. Crown the champion properly, give the runner-up ` +
        `their due, and call out one or two other teams by name from the standings above. ` +
        `Use only the real names and scores given here — invent nothing.`
      const { data, error } = await supabase.functions.invoke('draft-guru', {
        body: { context, question: 'Crown the champion, Coach. Close out the season.' },
      })
      if (error) throw error
      await supabase.from('feed_posts').insert({
        league_id: league.id, user_id: session.user.id,
        user_name: 'Coach Sunday', team_name: 'SEASON FINALE',
        body: (data?.text || '').slice(0, 4000),
      })
      sendPush({
        league_id: league.id,
        title: `🏆 ${nameOf(champId)} wins it all`,
        body: 'Coach just closed out the season in the feed.',
        tag: 'finale',
      })
      setCoachMsg({ t: 'ok', v: 'Coach posted the season finale to the feed.' })
    } catch (e) {
      setCoachMsg({ t: 'err', v: `Coach is off the air: ${e.message}` })
    }
    setCoachBusy(false)
  }

  return (
    <div className="champ-card">
      <div className="champ-confetti" aria-hidden="true">
        {confetti.map(c => (
          <i key={c.id} style={{
            left: `${c.left}%`,
            width: c.size, height: c.size * 1.6,
            background: c.color,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.dur}s`,
            '--drift': `${c.drift}px`,
            '--spin': `${c.spin}deg`,
          }} />
        ))}
      </div>

      <div className="champ-inner">
        <span className="champ-kicker">{league.season || CURRENT_SEASON} · {league.name}</span>
        <div className="champ-trophy">🏆</div>
        <span className="champ-label">League champion</span>
        <h1 className="champ-name">{champ?.team_name || 'Champion'}</h1>
        <p className="champ-mgr">
          {champ?.user_name}{isMe ? ' · that\u2019s you' : ''}
        </p>

        <p className="champ-final">
          Beat <b>{byId[runnerId]?.team_name}</b> in the final,{' '}
          <b>{champScore.toFixed(1)}</b>–{runnerScore.toFixed(1)}
        </p>

        <div className="champ-stats">
          <div><b>{rec.w}-{rec.l}{rec.t ? `-${rec.t}` : ''}</b><span>REGULAR SEASON</span></div>
          <div><b>{seed > 0 ? `#${seed}` : '—'}</b><span>SEED</span></div>
          <div><b>{rec.pf.toFixed(0)}</b><span>POINTS FOR</span></div>
          <div><b>{run.length}-0</b><span>PLAYOFFS</span></div>
        </div>

        {run.length > 0 && (
          <div className="champ-run">
            <span className="champ-run-head">Road to the title</span>
            {run.map(r => (
              <div key={r.week} className="champ-run-row">
                <span className="champ-run-round">{r.round}</span>
                <span className="champ-run-opp">def. {byId[r.oppId]?.team_name || '?'}</span>
                <span className="champ-run-score">{r.mine.toFixed(1)}–{r.theirs.toFixed(1)}</span>
              </div>
            ))}
          </div>
        )}

        {isLeagueAdmin && (
          <div className="admin-actions" style={{ justifyContent: 'center', marginTop: 18 }}>
            <button className="btn btn-sm btn-turf" disabled={coachBusy} onClick={crownIt}>
              {coachBusy ? 'Coach is writing…' : '🏈 Coach: close out the season'}
            </button>
          </div>
        )}
        {coachMsg && <p className={`msg ${coachMsg.t}`} style={{ textAlign: 'center' }}>{coachMsg.v}</p>}
      </div>
    </div>
  )
}
