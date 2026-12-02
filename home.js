// Главная страница: список турниров

(async function () {
  await initPage();
  const box = document.getElementById("tournament-list");

  const { data, error } = await db.from("tournaments").select("*").order("start_date", { ascending: false });
  if (error) {
    box.textContent = "Ошибка загрузки: " + error.message;
    return;
  }

  // Сначала идущие, потом предстоящие, потом завершённые (внутри — по дате, новые выше)
  const order = { ongoing: 0, upcoming: 1, finished: 2 };
  data.sort((a, b) => order[a.status] - order[b.status]);

  if (!data.length) {
    box.textContent = "Турниров пока нет.";
  } else {
    box.innerHTML =
      `<table><tr><th>Название</th><th>Дата</th><th>Статус</th></tr>` +
      data
        .map(
          (t) => `<tr>
            <td><a href="tournament.html?id=${t.id}">${esc(t.name)}</a></td>
            <td>${formatDate(t.start_date)}</td>
            <td><span class="badge ${t.status}">${STATUS[t.status]}</span></td>
          </tr>`
        )
        .join("") +
      `</table>`;
  }

  if (isAdmin()) {
    const actions = document.getElementById("admin-actions");
    actions.innerHTML = `<button id="btn-new">+ Создать турнир</button>`;
    document.getElementById("btn-new").addEventListener("click", openCreate);
  }
})();

function openCreate() {
  const m = showModal(`
    <h3>Новый турнир</h3>
    <form>
      <label>Название<input name="name" required></label>
      <label>Дата начала<input name="date" type="date"></label>
      <label>Количество туров<input name="rounds" type="number" min="1" value="5" required></label>
      <div class="error"></div>
      <button type="submit">Создать</button>
    </form>`);
  m.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const { data, error } = await db
      .from("tournaments")
      .insert({ name: f.name.value.trim(), start_date: f.date.value || null, rounds_total: Number(f.rounds.value) })
      .select()
      .single();
    if (error) {
      m.querySelector(".error").textContent = error.message;
      return;
    }
    location.href = "tournament.html?id=" + data.id;
  });
}
