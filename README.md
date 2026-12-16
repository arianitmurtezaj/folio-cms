# FolioCMS

A personal portfolio built with Svelte and Express. Add projects manually or import details from a public GitHub repository. Save drafts, publish projects and drag them into the order you want. Visitors see updates without refreshing the page.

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

SQLite stores projects and login sessions. Restarting the server keeps active sessions intact. GitHub is only used during import.

## Tests

Run `npm test` from the project root. The tests use a temporary database.
