// Упрощённая швейцарская жеребьёвка (по мотивам голландской системы FIDE):
//  - игроки сортируются по очкам, затем по рейтингу
//  - внутри группы с одинаковыми очками верхняя половина играет с нижней (1-5, 2-6, ...)
//  - повторных встреч не бывает (если это возможно)
//  - при нечётном числе игроков свободный тур получает нижний игрок, у которого его ещё не было
//  - цвета балансируются, чтобы белых и чёрных было поровну
//
// Возвращает { pairs: [{white_id, black_id}], bye: id | null } или { error }

function swissPairings(players, games) {
  if (players.length < 2) return { error: "Нужно минимум 2 участника" };

  const st = computeStandings(players, games);
  const info = {};
  players.forEach((p) => {
    info[p.id] = { id: p.id, rating: p.rating || 0, points: st[p.id].points, opp: new Set(), diff: 0, bye: false, last: null };
  });

  [...games]
    .sort((a, b) => a.round - b.round)
    .forEach((g) => {
      const w = info[g.white_id];
      if (!w) return;
      if (g.black_id === null) {
        w.bye = true;
        return;
      }
      const b = info[g.black_id];
      if (!b) return;
      w.opp.add(b.id);
      b.opp.add(w.id);
      w.diff++;
      b.diff--;
      w.last = "W";
      b.last = "B";
    });

  let list = Object.values(info).sort((a, b) => b.points - a.points || b.rating - a.rating);

  // Свободный тур
  let byePlayer = null;
  if (list.length % 2 === 1) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].bye) { byePlayer = list[i]; break; }
    }
    if (!byePlayer) byePlayer = list[list.length - 1];
    list = list.filter((x) => x !== byePlayer);
  }

  // Позиция внутри группы с одинаковыми очками
  const counts = {};
  list.forEach((x) => { counts[x.points] = (counts[x.points] || 0) + 1; });
  const seen = {};
  list.forEach((x) => {
    x.pos = seen[x.points] || 0;
    seen[x.points] = x.pos + 1;
    x.size = counts[x.points];
  });

  let steps = 0;
  function match(rest, strict) {
    if (!rest.length) return [];
    if (++steps > 200000) return null;
    const first = rest[0];
    const target = first.pos + Math.ceil(first.size / 2);
    const cands = rest.slice(1).filter((c) => !(strict && first.opp.has(c.id)));
    cands.sort(
      (a, b) =>
        Math.abs(a.points - first.points) - Math.abs(b.points - first.points) ||
        (a.points === first.points ? Math.abs(a.pos - target) - Math.abs(b.pos - target) : a.pos - b.pos)
    );
    for (const c of cands) {
      const sub = match(rest.filter((x) => x !== first && x !== c), strict);
      if (sub) return [[first, c], ...sub];
    }
    return null;
  }

  let pairs = match(list, true);
  if (!pairs) {
    steps = 0;
    pairs = match(list, false); // если без повторов не получилось
  }
  if (!pairs) return { error: "Не удалось составить пары" };

  const result = pairs.map(([a, b], i) => {
    const [w, bl] = assignColors(a, b, i);
    return { white_id: w.id, black_id: bl.id };
  });
  return { pairs: result, bye: byePlayer ? byePlayer.id : null };
}

// a — игрок выше в списке. Возвращает [белый, чёрный]
function assignColors(a, b, i) {
  if (a.diff !== b.diff) return a.diff < b.diff ? [a, b] : [b, a];
  if (a.last !== b.last) {
    if (a.last === "W") return [b, a];
    if (b.last === "W") return [a, b];
  }
  return i % 2 === 0 ? [a, b] : [b, a];
}
