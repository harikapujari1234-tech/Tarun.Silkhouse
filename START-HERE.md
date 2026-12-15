# Tarun Silks storefront

Open the separate TarunSilks-Preview.html in Chrome or Edge for a local demonstration. The downloadable preview uses sample products, prices and a promotional code. It does not store newsletter addresses, sign users in, place orders or take payments. The store build uses the actual catalogue, approved reviews, shipping settings and admin banner. It has no TARUN26 discount.

## Run the application

Use Node.js 22.12 or later and a MySQL or MariaDB database. From this folder in Windows PowerShell run the following commands.

```powershell
npm install
Copy-Item .env.example .env
```

Create the .env file only on a fresh installation. Keep existing settings and uploads when updating. Set DATABASE_URL to a local test database, PUBLIC_URL to http://localhost:3000 and NODE_ENV to development for local testing. First start can create tables and seed sample data in an empty database. Use a separate database for testing. Never put secrets in the client or commit your .env.

```powershell
npm run typecheck
npm run build
npm start
```

Open http://localhost:3000. The Node entry point is dist/server.js. For Hostinger keep the current database, upload directory and environment settings. Back them up before deploying. The archive includes a compiled dist directory and editable source. See README.md for the existing Firebase, Razorpay and email configuration.

## Edit the storefront

- Admin → Homepage controls the banner, newest products heading, occasion photos, and newsletter. The four sections have a fixed order. Other classic homepage records remain in the database.
- For the first banner, use a landscape image around 924 by 534 pixels, or edit the short headline and button. Use a store path such as /shop for the destination.
- Assign office, everyday, festive, party or wedding to product occasions. Casual and Daily share everyday. The sale page selects active products priced below MRP. New Arrivals shows the newest eight active products.
- Admin → Settings controls the logo, shipping threshold, contact details and social profiles. The footer uses email until a real WhatsApp number is configured. The like button remembers a preference on this device. Social sharing uses the deployed site address.
- The newsletter endpoint stores subscriber addresses. Sending campaigns requires a separate mailing service. Cancellation information links to FAQ. Review all sample policies, terms, business details and product claims before launch.
- Replace the two reference screenshots in client/public/boutique with licensed production artwork before publishing. They are used as CSS sprites and contain the original screenshot outside the visible areas. For separate artwork, update the background positions in client/src/pages/boutique.css and the image references in Boutique.tsx.
- Rebuild the standalone demonstration after a client build by running node preview.mjs from client. Preview data is separate from the production database.

## Checks

TypeScript and the production build passed. Chromium tests covered the desktop and mobile homepage, carousel, product details, bag, subtotal, newsletter preview and occasion filtering. Production UI checks used simulated API responses. Verify database connectivity, account login, admin uploads, subscriber storage and payments in staging before going live.
