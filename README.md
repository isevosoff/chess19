# Шахматный сайт (аналог chess-results для своих)

Чистый HTML + JS, база и вход через Supabase. Хостинг: GitHub Pages.

## 1. Supabase (бесплатно)
1. Зарегистрируйтесь на supabase.com, создайте проект.
2. SQL Editor -> New query -> вставьте содержимое `schema.sql` -> Run.
3. Authentication -> Sign In / Providers (или Settings): **выключите "Allow new users to sign up"** и **"Confirm email"**. Так регистрироваться сам никто не сможет, только по вашему приглашению (это и есть белый список).
4. Project Settings -> API: скопируйте Project URL и anon public key в `config.js`.

## 2. Создание аккаунтов
Authentication -> Users -> Add user -> Create new user:
- Email: `логин@players.example.com` (домен такой же, как LOGIN_DOMAIN в config.js)
- Password: пароль для игрока
- Отметьте "Auto Confirm User".

Игрок входит на сайте по логину (часть до @) и паролю. Профиль создаётся автоматически.

## 3. Первый админ
Создайте себе аккаунт как выше, затем в SQL Editor:
```sql
update profiles set role = 'admin' where username = 'ваш_логин';
```

## 4. Картинки
Положите рядом с `index.html`: `logo.png` (логотип в шапке) и `mail.png` (картинка на странице регистрации). Текст инструкции правится в `registration.html`, почта в `config.js`.

## 5. Загрузка на GitHub Pages (Termux)
```
pkg install git unzip
unzip site.zip -d site && cd site
git init && git add . && git commit -m "site"
git branch -M main
git remote add origin https://github.com/ЛОГИН/РЕПО.git
git push -u origin main
```
Затем в репозитории: Settings -> Pages -> Branch: main -> Save.

## Что умеет
- Главная: список турниров (идут / предстоят / завершены), название = ссылка.
- Вход по логину и паролю, профиль (участник правит свой, остальные видят).
- Турнир: таблица (очки, Бухгольц, КБ, победы), туры, участники.
- Админ: создаёт турниры, добавляет участников (из зарегистрированных или по имени), заполняет пары вручную или швейцарской жеребьёвкой, вносит результаты, свободный тур (bye).
