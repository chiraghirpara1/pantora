# Pantora — Women's pants store (React + Node + SQLite)

Customers can browse, add to cart and place orders. Orders are saved in the database and can be confirmed on WhatsApp.
The admin panel is at `/admin` — there is no link to it anywhere on the site, and every admin action needs a login (JWT) on the server.

## 1. Setup (one time)
Install Node.js 18+ then:
```
cd server
npm install
copy .env.example .env      (Mac/Linux: cp .env.example .env)
```
Open `server/.env`: set a long random `JWT_SECRET`, and your own `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
The admin account is created automatically on first start.

```
cd ../client
npm install
```

## 2. Run while developing (two terminals)
```
cd server && npm run dev      # API on http://localhost:5000
cd client && npm run dev      # Website on http://localhost:5173
```
Open http://localhost:5173/admin to log in and add products and photos.

## 3. Your logo and name
- Put your logo file in `client/public/` (e.g. `logo.png`) and set `LOGO = '/logo.png'` in `client/src/config.js`.
- Change `BRAND`, `TAGLINE` and your `WHATSAPP` number in the same file.

## 4. Go live (one server)
```
cd client && npm run build
cd ../server && npm start     # serves the website + API on one port
```
Host the whole folder on a VPS/Render/Railway (Node hosting with a persistent disk, because the database `store.db` and the `uploads` folder live on disk). Use HTTPS and take regular backups of `server/store.db` and `server/uploads`.

## Security notes
- Never share `.env`. Use a strong admin password.
- Order totals are recalculated on the server from database prices.
- Uploads: admin only, JPG/PNG/WEBP, max 5 MB.
