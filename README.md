# FolioCMS

A personal portfolio built with Svelte and Express. Add and display your projects, for visitors to browse and look at.

## Run

With Node.js 24 and npm installed, run these commands from the project root.

```sh
npm --prefix backend ci
npm --prefix frontend ci
npm run setup
npm run build
npm start
```

Open the [portfolio](http://localhost:5054/) or [sign in as admin](http://localhost:5054/login).

On first setup, the app creates an admin account in SQLite. You’ll find `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. Keep this file private.
