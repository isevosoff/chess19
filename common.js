// Общий код для всех страниц: подключение к базе, вход/выход, шапка, модальные окна

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
let currentUser = null; // строка из таблицы profiles или null

const STATUS = { upcoming: "Предстоит", ongoing: "Идёт", finished: "Завершён" };

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function formatDate(d) {
  if (!d) return "—";
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}`;
}

function isAdmin() {
  return !!currentUser && currentUser.role === "admin";
}

async function loadCurrentUser() {
  const { data } = await db.auth.getSession();
  if (!data.session) {
    currentUser = null;
    return null;
  }
  const res = await db.from("profiles").select("*").eq("id", data.session.user.id).single();
  currentUser = res.data || null;
  return currentUser;
}

// ---------- Модальные окна ----------
function closeModal() {
  const o = document.getElementById("overlay");
  if (o) o.remove();
}

function showModal(html) {
  closeModal();
  const o = document.createElement("div");
  o.className = "overlay";
  o.id = "overlay";
  o.innerHTML = `<div class="modal"><button class="close" id="modal-close">×</button>${html}</div>`;
  o.addEventListener("click", (e) => {
    if (e.target === o || e.target.id === "modal-close") closeModal();
  });
  document.body.appendChild(o);
  return o.querySelector(".modal");
}

// ---------- Вход ----------
function openLogin() {
  const m = showModal(`
    <h3>Вход</h3>
    <form id="login-form">
      <label>Логин<input name="login" autocomplete="username" required></label>
      <label>Пароль<input name="password" type="password" autocomplete="current-password" required></label>
      <div class="error" id="login-error"></div>
      <button type="submit">Войти</button>
    </form>`);
  m.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const err = m.querySelector("#login-error");
    err.textContent = "";
    const email = f.login.value.trim().toLowerCase() + "@" + LOGIN_DOMAIN;
    const { error } = await db.auth.signInWithPassword({ email, password: f.password.value });
    if (error) {
      err.textContent = "Неверный логин или пароль";
      return;
    }
    location.reload();
  });
}

async function logout() {
  await db.auth.signOut();
  location.href = "index.html";
}

// ---------- Шапка ----------
function renderHeader() {
  const userPart = currentUser
    ? `<a href="profile.html" id="btn-profile">${esc(currentUser.username)}</a><a href="#" id="btn-logout">выход</a>`
    : `<a href="#" id="btn-login">вход</a><a href="registration.html">регистрация</a>`;

  document.getElementById("header").innerHTML = `
    <div class="bar">
      <a class="logo" href="index.html"><img src="logo.png" alt="" onerror="this.outerHTML='<span>♞ Шахматы</span>'"></a>
      <nav>
        <a href="index.html#tournaments" id="btn-tournaments">турниры</a>
        ${userPart}
        <a href="#" id="btn-stockfish">stockfish</a>
      </nav>
    </div>`;

  const on = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", (e) => { e.preventDefault(); fn(); });
  };
  on("btn-login", openLogin);
  on("btn-logout", logout);
  on("btn-stockfish", () => showModal("<h3>Скоро!</h3>"));

  // На главной кнопка "турниры" просто прокручивает экран к окну с турнирами
  const t = document.getElementById("btn-tournaments");
  const section = document.getElementById("tournaments");
  if (t && section) {
    t.addEventListener("click", (e) => {
      e.preventDefault();
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

async function initPage() {
  await loadCurrentUser();
  renderHeader();
}
