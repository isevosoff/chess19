// Подсчёт очков и тайбреков.
// players: строки tournament_players, games: строки games.

// Очки игрока pid в партии g (null, если результата ещё нет)
function gameScore(g, pid) {
  if (!g.result) return null;
  if (g.black_id === null) return 1; // свободный тур
  if (g.result === "1/2-1/2") return 0.5;
  const isWhite = g.white_id === pid;
  return (g.result === "1-0") === isWhite ? 1 : 0;
}

function computeStandings(players, games) {
  const st = {};
  players.forEach((p) => {
    st[p.id] = { player: p, points: 0, wins: 0, played: 0, buchholz: 0, sb: 0, opps: [] };
  });

  games.forEach((g) => {
    if (!g.result) return;
    const w = st[g.white_id];
    if (!w) return;
    if (g.black_id === null) {
      w.points += 1;
      w.wins += 1;
      return;
    }
    const b = st[g.black_id];
    if (!b) return;
    const sw = gameScore(g, g.white_id);
    const sb = gameScore(g, g.black_id);
    w.points += sw;
    b.points += sb;
    w.played++;
    b.played++;
    if (sw === 1) w.wins++;
    if (sb === 1) b.wins++;
    w.opps.push({ id: b.player.id, score: sw });
    b.opps.push({ id: w.player.id, score: sb });
  });

  // Бухгольц = сумма очков соперников, КБ (Зонненборн-Бергер) = сумма очков побеждённых + половина ничьих
  Object.values(st).forEach((s) => {
    s.opps.forEach((o) => {
      const oppPoints = st[o.id].points;
      s.buchholz += oppPoints;
      s.sb += o.score * oppPoints;
    });
  });
  return st;
}

function sortStandings(st) {
  return Object.values(st).sort(
    (a, b) =>
      b.points - a.points ||
      b.buchholz - a.buchholz ||
      b.sb - a.sb ||
      b.wins - a.wins ||
      (b.player.rating || 0) - (a.player.rating || 0) ||
      a.player.name.localeCompare(b.player.name)
  );
}

// 1.5 -> "1½", 0.5 -> "½"
function fmtPts(n) {
  const i = Math.floor(n);
  return n % 1 ? (i ? i : "") + "½" : String(i);
}
