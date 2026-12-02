// Страница профиля: profile.html (свой) или profile.html?id=... (чужой)

(async function () {
  await initPage();
  const root = document.getElementById("content");
  const id = new URLSearchParams(location.search).get("id") || (currentUser && currentUser.id);

  if (!id) {
    root.innerHTML = `<div class="window">Войдите, чтобы увидеть свой профиль.</div>`;
    return;
  }

  const { data: p, error } = await db.from("profiles").select("*").eq("id", id).single();
  if (error || !p) {
    root.innerHTML = `<div class="window">Профиль не найден.</div>`;
    return;
  }

  const own = currentUser && currentUser.id === p.id;
  document.title = p.full_name || p.username;

  let html = `<div class="window"><h2>${esc(p.full_name || p.username)}</h2>
    <div class="meta">Логин: ${esc(p.username)}${p.role === "admin" ? " · администратор" : ""}</div>`;

  if (own) {
    html += `<form id="profile-form">
      <label>Имя и фамилия<input name="full_name" value="${esc(p.full_name)}"></label>
      <label>Рейтинг<input name="rating" type="number" min="0" value="${p.rating ?? ""}"></label>
      <label>Город<input name="city" value="${esc(p.city)}"></label>
      <label>О себе<textarea name="about" rows="4">${esc(p.about)}</textarea></label>
      <div class="error" id="save-msg"></div>
      <button type="submit">Сохранить</button>
    </form>`;
  } else {
    html += `<p>Рейтинг: ${p.rating ?? "—"}</p>
      <p>Город: ${esc(p.city) || "—"}</p>
      <p>${esc(p.about) || ""}</p>`;
  }
  html += `</div><div class="window"><h3>Турниры</h3><div id="my-tournaments">Загрузка...</div></div>`;
  root.innerHTML = html;

  if (own) {
    document.getElementById("profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const msg = document.getElementById("save-msg");
      const { error: err } = await db
        .from("profiles")
        .update({
          full_name: f.full_name.value.trim(),
          rating: f.rating.value === "" ? null : Number(f.rating.value),
          city: f.city.value.trim(),
          about: f.about.value.trim(),
        })
        .eq("id", p.id);
      msg.style.color = err ? "#b3261e" : "#2e8b57";
      msg.textContent = err ? err.message : "Сохранено";
    });
  }

  const { data: list } = await db
    .from("tournament_players")
    .select("tournament_id, tournaments(name, start_date, status)")
    .eq("profile_id", p.id);
  const box = document.getElementById("my-tournaments");
  box.innerHTML = list && list.length
    ? list
        .map((r) => `<div><a href="tournament.html?id=${r.tournament_id}">${esc(r.tournaments.name)}</a> · ${formatDate(r.tournaments.start_date)} · ${STATUS[r.tournaments.status]}</div>`)
        .join("")
    : "Пока нет турниров.";
})();
