'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import DashboardHeader from '../components/dashboard-header';
import { normalizeEventData, type EventData, type EventRecord } from '../lib/event-data';

const CACHE_KEY = 'nks_event_cache_v1';
const LAST_FETCH_KEY = 'nks_event_last_fetch_v1';

const subscribeToCache = (onStoreChange: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', onStoreChange);
  return () => window.removeEventListener('storage', onStoreChange);
};

const getCachedSnapshot = () => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(CACHE_KEY);
  } catch {
    return null;
  }
};

const writeCachedData = (payload: unknown) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    window.localStorage.setItem(LAST_FETCH_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
};

const parseAllianceTeams = (allianceValue: string | undefined) => {
  if (!allianceValue) return [];
  return String(allianceValue)
    .split(/[\n,;|]/)
    .map((team) => team.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
};

const normalizeFieldKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, '');

const formatMatchFieldValue = (value: unknown) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value) ?? '—';
  return String(value);
};

const getAllianceTeams = (sourceFields: EventRecord, side: 'Red' | 'Blue') => {
  const allianceField = Object.entries(sourceFields).find(([key]) => {
    const normalizedKey = normalizeFieldKey(key);
    return normalizedKey === normalizeFieldKey(`${side}Alliance`)
      || normalizedKey === normalizeFieldKey(`${side}Teams`);
  });

  if (allianceField) {
    const value = allianceField[1];
    const teams = Array.isArray(value)
      ? value.map(formatMatchFieldValue).filter((team) => team !== '—')
      : value === null || value === undefined || value === ''
        ? []
        : parseAllianceTeams(formatMatchFieldValue(value));
    if (teams.length) return teams;
  }

  const teamSlotPattern = new RegExp(`^${side}_\\d+$`, 'i');
  return Object.entries(sourceFields)
    .filter(([key, value]) => teamSlotPattern.test(key) && value !== null && value !== undefined && value !== '')
    .map(([, value]) => formatMatchFieldValue(value));
};

type ScoreBreakdownRow = {
  key: string;
  label: string;
  title: string;
  red: string;
  blue: string;
};

const getScoreBreakdownRows = (sourceFields: EventRecord): ScoreBreakdownRow[] => {
  const rows = new Map<string, ScoreBreakdownRow>();

  for (const [key, value] of Object.entries(sourceFields)) {
    const match = key.match(/^(Red|Blue)[ _-]+(.+?)[ _-]+Score$/i);
    if (!match || normalizeFieldKey(match[2]) === 'total' || value === null || value === undefined || value === '') continue;

    const title = match[2].replace(/[_-]+/g, ' ').trim();
    const rowKey = normalizeFieldKey(title);
    const row = rows.get(rowKey) ?? {
      key: rowKey,
      label: title.toUpperCase(),
      title,
      red: '—',
      blue: '—',
    };

    if (match[1].toLowerCase() === 'red') row.red = formatMatchFieldValue(value);
    else row.blue = formatMatchFieldValue(value);
    rows.set(rowKey, row);
  }

  return Array.from(rows.values());
};

export default function MatchDetailPage() {
  const params = useParams<{ matchId: string }>();
  const cachedSnapshot = useSyncExternalStore(subscribeToCache, getCachedSnapshot, () => null);
  const cachedData = useMemo(() => {
    if (!cachedSnapshot) return null;
    try {
      return normalizeEventData(JSON.parse(cachedSnapshot) as unknown);
    } catch {
      return null;
    }
  }, [cachedSnapshot]);
  const [fetchedData, setFetchedData] = useState<EventData | null>(null);
  const [loadedMatchId, setLoadedMatchId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<{ matchId: string; message: string } | null>(null);
  const clientApiKey = process.env.NEXT_PUBLIC_CLIENT_API_KEY;
  const data = fetchedData ?? cachedData;
  const matchId = decodeURIComponent(String(params?.matchId ?? ''));
  const loading = loadedMatchId !== matchId;
  const errorMsg = requestError?.matchId === matchId ? requestError.message : null;

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const res = await fetch('/api/status', {
          headers: { 'x-client-key': clientApiKey || '' },
        });
        if (!res.ok) {
          if (res.status === 401) throw new Error('401 Unauthorized: 金鑰不正確');
          throw new Error(`HTTP error! status: ${res.status}`);
        }
        const payload: unknown = await res.json();
        const nextData = normalizeEventData(payload);
        if (!active) return;
        setFetchedData(nextData);
        setRequestError(null);
        writeCachedData(payload);
      } catch (err) {
        if (active) {
          console.error('Failed to fetch match detail data:', err);
          setRequestError({
            matchId,
            message: err instanceof Error ? err.message : '無法載入比賽詳細資訊。',
          });
        }
      } finally {
        if (active) setLoadedMatchId(matchId);
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, [clientApiKey, matchId]);

  const selectedMatchIndex = useMemo(() => {
    if (!data?.matches.length) return null;
    const index = data.matches.findIndex((match) => match.Match_Number.trim().toUpperCase() === matchId.trim().toUpperCase());
    return index < 0 ? null : index;
  }, [data, matchId]);
  const selectedMatch = selectedMatchIndex === null ? null : data?.matches[selectedMatchIndex] ?? null;
  const sourceFields = selectedMatchIndex === null ? {} : data?.matchSources[selectedMatchIndex] ?? {};
  const sourceEntries = Object.entries(sourceFields);
  const sourceFieldNames = new Set(sourceEntries
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key]) => normalizeFieldKey(key)));
  const hasSourceField = (...keys: string[]) => keys.some((key) => sourceFieldNames.has(normalizeFieldKey(key)));
  const hasScoreboard = hasSourceField('Red_Total_Score', 'Red_Score', 'Red Score', 'red_score')
    && hasSourceField('Blue_Total_Score', 'Blue_Score', 'Blue Score', 'blue_score');
  const redTeams = getAllianceTeams(sourceFields, 'Red');
  const blueTeams = getAllianceTeams(sourceFields, 'Blue');
  const scoreRows = getScoreBreakdownRows(sourceFields);
  const resultFields = sourceEntries.filter(([key, value]) => (
    value !== null && value !== undefined && value !== ''
    && (normalizeFieldKey(key) === 'winner' || normalizeFieldKey(key).endsWith('rp'))
  ));
  let scoreboardResult = 'FINAL SCORE';
  if (selectedMatch && hasSourceField('Winner')) {
    scoreboardResult = selectedMatch.Winner === 'Tie'
      ? 'TIE GAME'
      : `${selectedMatch.Winner.toUpperCase()} WINS`;
  }

  if (loading && !selectedMatch) {
    return (
      <main className="dashboard-state">
        <div className="state-card"><span className="loading-mark" aria-hidden="true" /><p>正在載入比賽資訊...</p></div>
      </main>
    );
  }

  if (errorMsg && !selectedMatch) {
    return (
      <main className="dashboard-state">
        <div className="state-card state-error">
          <span className="state-kicker">資料載入異常</span>
          <h1>無法載入比賽資訊</h1>
          <p>{errorMsg}</p>
          <Link className="state-return" href="/">返回賽事總覽</Link>
        </div>
      </main>
    );
  }

  if (!selectedMatch) {
    return (
      <main className="dashboard-state">
        <div className="state-card state-error">
          <span className="state-kicker">MATCH NOT FOUND</span>
          <h1>找不到這場比賽</h1>
          <p>請確認賽程編號，或返回賽事總覽重新選擇。</p>
          <Link className="state-return" href="/">返回賽事總覽</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard-shell subpage-shell">
      <DashboardHeader active="match" />
      <div className="subpage-content match-page-content">
        <div className="match-page-heading">
          <div>
            <p className="panel-eyebrow">MATCH DETAILS · 賽事詳情</p>
            <h1>{selectedMatch.Match_Number}</h1>
          </div>
          <Link className="back-link" href="/">← 返回賽事總覽</Link>
        </div>

        {hasScoreboard && (
          <section className={`match-scoreboard${hasSourceField('Winner') ? ` winner-${selectedMatch.Winner.toLowerCase()}` : ''}`} aria-label="比賽總分">
            <div className="scoreboard-team scoreboard-red">
              <span>RED ALLIANCE</span>
              <strong>{selectedMatch.Red_Total_Score}</strong>
            </div>
            <div className="scoreboard-center">
              <span className="scoreboard-result">{scoreboardResult}</span>
              <span className="scoreboard-divider">VS</span>
            </div>
            <div className="scoreboard-team scoreboard-blue">
              <span>BLUE ALLIANCE</span>
              <strong>{selectedMatch.Blue_Total_Score}</strong>
            </div>
          </section>
        )}

        {(redTeams.length > 0 || blueTeams.length > 0) && (
          <section className="match-alliance-grid" aria-label="參賽聯盟">
            {[
              { side: 'Red', label: '紅方聯盟', teams: redTeams, cardClass: 'alliance-red' },
              { side: 'Blue', label: '藍方聯盟', teams: blueTeams, cardClass: 'alliance-blue' },
            ].map((alliance) => (
              <article className={`alliance-card ${alliance.cardClass}`} key={alliance.side}>
                <div className="alliance-heading"><span className="alliance-dot" /><div><p>{alliance.side.toUpperCase()} ALLIANCE</p><h2>{alliance.label}</h2></div></div>
                <div className="alliance-teams">
                  {alliance.teams.length
                    ? alliance.teams.map((team, index) => /^\d+$/.test(team)
                      ? <Link className="team-chip team-chip-link" href={`/team/${encodeURIComponent(team)}`} key={`${alliance.side}-${team}-${index}`}>{team}<span aria-hidden="true">↗</span></Link>
                      : <span className="team-chip" key={`${alliance.side}-${team}-${index}`}>{team}</span>)
                    : <span className="team-empty">尚無隊伍資料</span>}
                </div>
              </article>
            ))}
          </section>
        )}

        {scoreRows.length > 0 && (
          <section className="match-breakdown-section">
            <div className="section-intro">
              <div><p className="panel-eyebrow">SCORE BREAKDOWN</p><h2>分項得分</h2></div>
              <span>RED — BLUE</span>
            </div>
            <div className="score-breakdown-grid">
              {scoreRows.map((score) => (
                <article className="score-breakdown-card" key={score.key}>
                  <span>{score.label}</span>
                  <h3>{score.title}</h3>
                  <div className="score-pair"><strong className="score-red">{score.red}</strong><i>—</i><strong className="score-blue">{score.blue}</strong></div>
                </article>
              ))}
            </div>
          </section>
        )}

        {resultFields.length > 0 && (
          <section className="dashboard-panel match-result-panel">
            <div className="panel-heading"><div><p className="panel-eyebrow">MATCH RESULT</p><h2>比賽結果欄位</h2></div></div>
            <div className="match-result-grid">
              {resultFields.map(([key, value]) => (
                <div className="result-stat" key={key}><span>{key}</span><strong>{formatMatchFieldValue(value)}</strong></div>
              ))}
            </div>
          </section>
        )}

        <section className="dashboard-panel match-source-data-panel">
          <div className="panel-heading">
            <div><p className="panel-eyebrow">SOURCE FIELDS</p><h2>完整比賽資料</h2></div>
            <span className="panel-count">{sourceEntries.length} 個欄位</span>
          </div>
          <dl className="match-source-data-grid">
            {sourceEntries.map(([key, value]) => (
              <div className="match-source-data-field" key={key}>
                <dt>{key}</dt>
                <dd>{formatMatchFieldValue(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="subpage-return"><Link href="/">← 返回賽事總覽</Link><span>賽事數據即時同步</span></div>
      </div>
      <footer className="dashboard-footer"><span>NKS EVENT CONTROL</span><span>2027 · 南科模擬賽</span></footer>
    </main>
  );
}
