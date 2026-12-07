# KB Shop POS

React/Vite POS application for Hostinger Node.js hosting and MySQL. Authentication and POS data are handled by the Express/MySQL application; the runtime does not use Firebase.

## Hostinger deployment

Use a Hostinger Business/Cloud Node.js web app or a VPS (Node.js 22 recommended). PHP-only hosting cannot run this Express API.

1. Use the existing Hostinger database `u857660968_anz_website`. In phpMyAdmin, select it and import [`database/schema.sql`](database/schema.sql). This adds only `kb_*` tables and leaves the existing ERP tables intact.
2. Deploy this repository as a Node.js web app with Node.js 22. If Hostinger's Express preset does not show a build command, select **Other** so you can set Build command to `npm run build`, Output directory to `dist`, and Entry file to `server.js`. The server serves the frontend from `dist` or Hostinger's published `public_html` directory. Keep the project root as `./`.
3. Set `DB_HOST`, `DB_PORT`, `DB_NAME=u857660968_anz_website`, `DB_USER`, and `DB_PASS` in Hostinger environment variables, using the database's current values.
4. Set `SESSION_SECRET` to a long random secret, `SUPER_ADMIN_EMAIL` to the admin login email, and `SUPER_ADMIN_PASSWORD` to a strong password. The app creates or refreshes this super-admin account at startup. Keep these values private. `ERP_JWT_SECRET`, `ERP_ADMIN_USER`, and `ERP_ADMIN_PASSWORD` are accepted as fallback names.
5. Open `/api/health` and confirm it returns `{"ok":true}`. Sign in with the super-admin credentials and approve signup requests from the Super Admin panel.

The store owner sign-in is available at the site root. Super Admin signs in separately at `/admin`; the regular sign-in endpoint refuses Super Admin accounts. The English-only AnZ-Soft Control Center includes POS usage totals, signup approvals, business and plan management, owner account activation/suspension, a CRM, commercial documents, and a software-sales dashboard. New CRM and document records use `kb_admin_customers` and `kb_admin_documents`; these are separate, namespaced tables and do not alter the other applications' tables. The application creates them at startup, and their definitions are also included in `database/schema.sql` for manual import.

In **Documents**, create invoices, quotations, or money receipts. Link an invoice to a POS shop to include it in **Software sales**. A linked money receipt updates the invoice's paid amount and balance. The document register's **Print / Save PDF** button opens an A4 print layout; choose **Save as PDF** in the browser's print dialog to download a PDF. Add customers and follow-up notes in **CRM**. The Control Center document header and footer show AnZ Hi-Tech Solutions, GEC, Chittagong, and the company website.

For local development, install Node.js 22, import the schema into a local MySQL database, copy `.env.example` to `.env`, set the credentials and admin values, then run `npm install`, `npm run build`, and `npm start`.

## Android Bluetooth receipt printing

The Android POS app can send the 80mm thermal receipt directly to a paired Rongta RP328 over Bluetooth Classic (SPP). This feature requires the Android app; the hosted site opened in Chrome cannot open an SPP connection. Pair the RP328 in Android Bluetooth settings once, open the receipt's **Print → Direct Bluetooth** option, and select the printer the first time. The app remembers its address for later receipts. Bengali receipt text is rendered as a bitmap before it is sent as ESC/POS raster data.

To build the Android app, use Android Studio with JDK 21 and Android SDK 36. In PowerShell, set `CAPACITOR_SERVER_URL` to the deployed POS URL so the Android WebView opens the hosted app and its same-origin POS API, then sync and open the project:

```powershell
$env:CAPACITOR_SERVER_URL = "https://your-pos-domain.example"
npm run android:sync
npm run android:open
```

Build and install the APK from Android Studio. Keep Bluetooth enabled; Android will request Bluetooth permissions on first use. The browser print and A4 options remain available separately.

## Signup approval and demo access

Signup asks for contact name, email, mobile, business name/type, address, district, and a confirmed password. Requests are stored as pending; they cannot sign in until the super admin approves them. Passwords are stored as bcrypt hashes. The super-admin login is provisioned from environment variables; no external auth account or console setup is involved.

Demo login: `demo@kbshop.example` / `Demo@12345`. Run the frontend with `npm run dev` and open the Vite URL to use a browser-local sample workspace without Hostinger environment variables, an API server, or MySQL. Demo changes stay in that browser's local storage. This demo credential is only for preview; it is not a server account.

Field SRs can sign in from the **SR Mobile Login** tab using their registered mobile number. The number must match exactly one active SR across the database. The server gives the session access only to SR Orders, customer due for that SR's assigned route, and retailer accounts on that route. Product costs, supplier records, and owner-only modules stay unavailable to SR sessions. Phone-only login does not verify possession of the phone; add SMS OTP before using this method for sensitive commercial deployments.

Existing Firebase accounts and Firestore data are not imported. Users must submit a new signup request and wait for super-admin approval.
