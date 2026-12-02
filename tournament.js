// Страница турнира: таблица, туры, участники. Админ может всё редактировать.

const TID = Number(new URLSearchParams(location.search).get("id"));
const root = document.getElementById("content");

let T = null; // турнир
let players = []; // tournament_players
let games = []; // games
let profilesList = []; // для админа: зарегистрированные пользователи
let tab = "standings";
let viewRound = null;

const RESULT_TEXT = { "1-0": "1-0", "0-1": "0-1", "1/2-1/2": "½-½" };

const maxRound = () => games.reduce((m, g) => Math.max(m, g.round), 0);
const playerById = (id) => players.find((p) => p.id === id);

function playerLink(p) {
  if (!p) return "?";
  return p.profile_id ? `<a href="profile.html?id=${p.profile_id}">${esc(p.name)}</a>` : esc(p.name);
}

// ---------- Загрузка ----------
async function loadAll() {
  const t = await db.from("tournaments").select("*").eq("id", TID).single();
  if (t.error || !t.data) {
    root.innerHTML = `<div class="window">Турнир не найден.</div>`;
    return false;
  }
  T = t.data;
  const [p, g] = await Promise.all([
    db.from("tournament_players").select("*").eq("tournament_id", TID).order("id"),
    db.from("games").select("*").eq("tournament_id", TID).order("round").order("board"),
  ]);
  players = p.data || [];
  games = g.data || [];
  if (isAdmin() && !profilesList.length) {
    const pr = await db.from("profiles").select("id, username, full_name, rating").order("username");
    profilesList = pr.data || [];
  }
  return true;
}

async function refresh() {
  if (await loadAll()) render();
}

// Выполнить запрос и показать ошибку, если она есть
async function run(promise) {
  const { error } = await promise;
  if (error) {
    alert("Ошибка: " + error.message);
    return false;
  }
  return true;
}

// ---------- Отрисовка ----------
function render() {
  document.title = T.name;
  const tabs = [["standings", "Таблица"], ["rounds", "Туры"], ["players", "Участники"]];
  let view = "";
  if (tab === "standings") view = standingsView();
  else if (tab === "rounds") view = roundsView();
  else view = playersView();

  root.innerHTML =
    `<div class="window">${headView()}</div>` +
    `<div class="tabs">${tabs.map(([k, v]) => `<button class="tab ${k === tab ? "active" : ""}" data-act="tab" data-v="${k}">${v}</button>`).join("")}</div>` +
    `<div class="window">${view}</div>`;
}

function headView() {
  let h = `<h2>${esc(T.name)}</h2>
    <div class="meta">${formatDate(T.start_date)} · ${STATUS[T.status]} · Туров: ${T.rounds_total} · Участников: ${players.length}</div>`;
  if (isAdmin()) {
    h += `<details class="admin-box"><summary>Настройки турнира (админ)</summary>
      <label>Название<input id="t-name" value="${esc(T.name)}"></label>
      <label>Дата<input id="t-date" type="date" value="${esc(T.start_date || "")}"></label>
      <label>Количество туров<input id="t-rounds" type="number" min="1" value="${T.rounds_total}"></label>
      <label>Статус<select id="t-status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === T.status ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <div class="row"><button data-act="save-t">Сохранить</button><button class="danger" data-act="del-t">Удалить турнир</button></div>
    </details>`;
  }
  return h;
}

// --- Таблица ---
function standingsView() {
  if (!players.length) return "<p>Участников пока нет.</p>";
  const rows = sortStandings(computeStandings(players, games));
  const rank = {};
  rows.forEach((r, i) => (rank[r.player.id] = i + 1));
  const mr = maxRound();

  let h = `<div class="scroll"><table class="grid"><tr><th>№</th><th class="name">Игрок</th><th>Рейт.</th>`;
  for (let r = 1; r <= mr; r++) h += `<th>${r}</th>`;
  h += `<th>Очки</th><th>Бух.</th><th>КБ</th><th>Поб.</th></tr>`;

  rows.forEach((r, i) => {
    const p = r.player;
    h += `<tr><td>${i + 1}</td><td class="name">${playerLink(p)}</td><td>${p.rating ?? ""}</td>`;
    for (let k = 1; k <= mr; k++) h += `<td>${roundCell(p.id, k, rank)}</td>`;
    h += `<td><b>${fmtPts(r.points)}</b></td><td>${fmtPts(r.buchholz)}</td><td>${fmtPts(r.sb)}</td><td>${r.wins}</td></tr>`;
  });
  return h + `</table></div>`;
}

// Ячейка результата игрока в туре: номер соперника, цвет, результат (напр. 5Б1)
function roundCell(pid, r, rank) {
  const g = games.find((x) => x.round === r && (x.white_id === pid || x.black_id === pid));
  if (!g) return "—";
  if (g.black_id === null) return "bye";
  const white = g.white_id === pid;
  const opp = white ? g.black_id : g.white_id;
  const sc = gameScore(g, pid);
  const s = sc === null ? "…" : sc === 0.5 ? "½" : String(sc);
  return `${rank[opp]}${white ? "Б" : "Ч"}${s}`;
}

// --- Туры ---
function roundsView() {
  const mr = maxRound();
  const admin = isAdmin();
  const rounds = [];
  for (let i = 1; i <= mr; i++) rounds.push(i);
  if (admin && mr < T.rounds_total) rounds.push(mr + 1);
  if (!rounds.length) return "<p>Туры ещё не созданы.</p>";

  let r = viewRound ?? (mr || 1);
  if (!rounds.includes(r)) r = rounds[rounds.length - 1];

  let h = `<div class="tabs">${rounds
    .map((i) => `<button class="tab ${i === r ? "active" : ""}" data-act="round" data-v="${i}">${i <= mr ? "Тур " + i : "+ Тур " + i}</button>`)
    .join("")}</div>`;

  const rg = games.filter((g) => g.round === r).sort((a, b) => a.board - b.board);

  if (rg.length) {
    h += `<div class="scroll"><table class="grid"><tr><th>Ст.</th><th class="name">Белые</th><th>Результат</th><th class="name">Чёрные</th>${admin ? "<th></th>" : ""}</tr>`;
    rg.forEach((g) => {
      let res;
      if (g.black_id === null) res = "bye";
      else if (admin) {
        res = `<select data-act="result" data-id="${g.id}">
          <option value="">—</option>
          ${Object.entries(RESULT_TEXT).map(([k, v]) => `<option value="${k}" ${g.result === k ? "selected" : ""}>${v}</option>`).join("")}
        </select>`;
      } else res = g.result ? RESULT_TEXT[g.result] : "…";
      h += `<tr><td>${g.board}</td><td class="name">${playerLink(playerById(g.white_id))}</td><td>${res}</td>
        <td class="name">${g.black_id === null ? "—" : playerLink(playerById(g.black_id))}</td>
        ${admin ? `<td><button class="small danger" data-act="del-board" data-id="${g.id}">×</button></td>` : ""}</tr>`;
    });
    h += `</table></div>`;
  } else {
    h += `<p>В этом туре пока нет партий.</p>`;
  }

  if (admin) {
    h += `<div class="admin-box"><b>Управление туром ${r}</b>`;
    if (!rg.length) {
      h += `<div class="row"><button data-act="swiss" data-v="${r}">Швейцарская жеребьёвка</button></div>
        <div class="meta">Или добавьте пары вручную ниже. Перед жеребьёвкой нужно внести все результаты предыдущего тура.</div>`;
    }
    if (r <= mr + 1) {
      const used = new Set();
      rg.forEach((g) => { used.add(g.white_id); if (g.black_id) used.add(g.black_id); });
      const free = players.filter((p) => !used.has(p.id));
      const opts = free.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
      if (free.length) {
        h += `<div class="row">
          <select id="nb-white">${opts}</select>
          <span>против</span>
          <select id="nb-black">${opts}<option value="bye">— свободный тур (bye) —</option></select>
          <button data-act="add-board" data-v="${r}">Добавить пару</button>
        </div>`;
      }
    }
    if (r === mr && mr > 0) {
      h += `<div class="row"><button class="danger" data-act="del-round" data-v="${r}">Удалить тур ${r}</button></div>`;
    }
    h += `</div>`;
  }
  return h;
}

// --- Участники ---
function playersView() {
  const admin = isAdmin();
  let h = "";
  if (!players.length) h += "<p>Участников пока нет.</p>";
  else {
    const sorted = [...players].sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.name.localeCompare(b.name));
    h += `<table class="grid"><tr><th>№</th><th class="name">Игрок</th><th>Рейтинг</th>${admin ? "<th></th>" : ""}</tr>`;
    sorted.forEach((p, i) => {
      h += `<tr><td>${i + 1}</td><td class="name">${playerLink(p)}</td><td>${p.rating ?? ""}</td>
        ${admin ? `<td><button class="small danger" data-act="del-player" data-id="${p.id}">×</button></td>` : ""}</tr>`;
    });
    h += `</table>`;
  }

  if (admin) {
    const avail = profilesList.filter((pr) => !players.some((p) => p.profile_id === pr.id));
    h += `<div class="admin-box"><b>Добавить участника</b>
      <div class="row">
        <select id="add-prof"><option value="">— из зарегистрированных —</option>
          ${avail.map((pr) => `<option value="${pr.id}">${esc(pr.full_name || pr.username)} (${esc(pr.username)})</option>`).join("")}
        </select>
        <button data-act="add-prof">Добавить</button>
      </div>
      <div class="row">
        <input id="add-name" placeholder="Имя и фамилия">
        <input id="add-rating" type="number" min="0" placeholder="Рейтинг">
        <button data-act="add-name">Добавить по имени</button>
      </div></div>`;
  }
  return h;
}

// ---------- Действия ----------
const actions = {
  tab(b) { tab = b.dataset.v; render(); },
  round(b) { viewRound = Number(b.dataset.v); render(); },

  async "save-t"() {
    const ok = await run(db.from("tournaments").update({
      name: document.getElementById("t-name").value.trim(),
      start_date: document.getElementById("t-date").value || null,
      rounds_total: Number(document.getElementById("t-rounds").value),
      status: document.getElementById("t-status").value,
    }).eq("id", TID));
    if (ok) refresh();
  },

  async "del-t"() {
    if (!confirm("Удалить турнир со всеми партиями? Это нельзя отменить.")) return;
    if (await run(db.from("tournaments").delete().eq("id", TID))) location.href = "index.html";
  },

  async "add-prof"() {
    const id = document.getElementById("add-prof").value;
    const pr = profilesList.find((x) => x.id === id);
    if (!pr) return;
    const ok = await run(db.from("tournament_players").insert({
      tournament_id: TID, profile_id: pr.id, name: pr.full_name || pr.username, rating: pr.rating,
    }));
    if (ok) refresh();
  },

  async "add-name"() {
    const name = document.getElementById("add-name").value.trim();
    const rating = document.getElementById("add-rating").value;
    if (!name) return;
    const ok = await run(db.from("tournament_players").insert({
      tournament_id: TID, name, rating: rating === "" ? null : Number(rating),
    }));
    if (ok) refresh();
  },

  async "del-player"(b) {
    const id = Number(b.dataset.id);
    if (games.some((g) => g.white_id === id || g.black_id === id)) {
      alert("Нельзя удалить игрока, у которого уже есть партии. Сначала удалите его пары в турах.");
      return;
    }
    if (!confirm("Убрать участника из турнира?")) return;
    if (await run(db.from("tournament_players").delete().eq("id", id))) refresh();
  },

  async swiss(b) {
    const r = Number(b.dataset.v);
    const mr = maxRound();
    if (r !== mr + 1) { alert("Жеребьёвку можно делать только для следующего нового тура."); return; }
    if (games.some((g) => g.round === mr && g.black_id !== null && !g.result)) {
      alert(`Сначала внесите все результаты тура ${mr}.`);
      return;
    }
    const res = swissPairings(players, games);
    if (res.error) { alert(res.error); return; }
    const rows = res.pairs.map((pr, i) => ({
      tournament_id: TID, round: r, board: i + 1, white_id: pr.white_id, black_id: pr.black_id, result: null,
    }));
    if (res.bye) rows.push({ tournament_id: TID, round: r, board: rows.length + 1, white_id: res.bye, black_id: null, result: "1-0" });
    if (await run(db.from("games").insert(rows))) { viewRound = r; refresh(); }
  },

  async "add-board"(b) {
    const r = Number(b.dataset.v);
    const white = Number(document.getElementById("nb-white").value);
    const blackVal = document.getElementById("nb-black").value;
    const black = blackVal === "bye" ? null : Number(blackVal);
    if (black === white) { alert("Выберите разных игроков."); return; }
    const board = games.filter((g) => g.round === r).length + 1;
    const ok = await run(db.from("games").insert({
      tournament_id: TID, round: r, board, white_id: white, black_id: black, result: black === null ? "1-0" : null,
    }));
    if (ok) { viewRound = r; refresh(); }
  },

  async "del-board"(b) {
    if (await run(db.from("games").delete().eq("id", Number(b.dataset.id)))) refresh();
  },

  async "del-round"(b) {
    const r = Number(b.dataset.v);
    if (!confirm(`Удалить тур ${r} со всеми партиями?`)) return;
    if (await run(db.from("games").delete().eq("tournament_id", TID).eq("round", r))) { viewRound = null; refresh(); }
  },
};

root.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.tagName === "SELECT") return;
  const fn = actions[b.dataset.act];
  if (fn) fn(b);
});

root.addEventListener("change", async (e) => {
  if (e.target.dataset.act !== "result") return;
  const ok = await run(db.from("games").update({ result: e.target.value || null }).eq("id", Number(e.target.dataset.id)));
  if (ok) refresh();
});

// ---------- Старт ----------
(async function () {
  await initPage();
  if (!TID) { root.innerHTML = `<div class="window">Турнир не указан.</div>`; return; }
  await refresh();
})();
