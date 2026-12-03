# Revampfy Inventory

Revampfy is a white-label inventory application built with React, Vite, Express and Supabase. It uses INR and Asia/Kolkata dates.

## Run locally

Use Node.js 22 or later.

```powershell
npm ci
npm run create-local-users
npm run dev
```

Open [Revampfy sign in](http://127.0.0.1:5173/login) with either local account. The default credentials are `admin@revampfy.test` / `Admin123` and `manager@revampfy.test` / `Manager123`. The account command preserves existing accounts. After sign-in, select your name in the sidebar to edit your display name or change your password. The API listens on port 4000.

Without Supabase credentials, Revampfy runs on loopback. A new workspace starts with the four starter categories and empty inventory, customers, and invoices. Local account hashes live in `data/local-users.json`. Sessions expire after eight hours or when the server restarts. Inventory and branding changes save to `data/revampfy.json`. The first save carries over data from an existing local inventory file. Local mode keeps outbound email disabled.

## Connect Supabase and email

1. Create a Supabase project and run [supabase/migrations/001_inventory.sql](supabase/migrations/001_inventory.sql) in its SQL Editor.
2. Copy `.env.example` to `.env`. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `ADMIN_EMAIL`. Keep the secret key on the Node server.
3. In Supabase Authentication, create and confirm the initial admin account using the address in `ADMIN_EMAIL`. Disable open signups for a staff-only workspace. To create a manager, sign in as a super admin and go to **Users → Manager portal → Add role**, then enter an email address and an initial password. Leave the password blank to assign the manager role to an existing confirmed account. To grant an existing confirmed account super admin access, use **Users → Super admin → Add role**. Both roles use the same sign-in page. Managers can carry out stock and finance operations. Super admins can also manage staff access and branding.
4. For invoice delivery, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and a provider-verified `SMTP_FROM`. Set `SMTP_SECURE=true` for implicit TLS, usually on port 465. The default uses STARTTLS, usually on port 587. Set `BUSINESS_NAME` for the PDF and email sender label.
5. Restart the server and sign in. Connected mode starts with four categories and an empty inventory. Local demo records remain in the local data file.

For a production build, run `npm run build`, set `NODE_ENV=production` and run `npm start`. Express serves both the built frontend and API. If deploying behind a reverse proxy, terminate HTTPS there and set the listening `HOST` and `PORT` as needed.

## Deploy to Vercel

1. Create a Supabase project, run [the inventory migration](supabase/migrations/001_inventory.sql) in its SQL Editor, then create a confirmed email/password user in **Authentication → Users**. Use that user's email as `ADMIN_EMAIL`.
2. Link this folder to a Vercel project from PowerShell.

   ```powershell
   Set-Location D:\inventory
   npx vercel login
   npx vercel link
   ```

3. In Vercel, open **Project → Settings → Environment Variables** and add the four values below to **Production**. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

   | Variable | Value |
   |---|---|
   | `SUPABASE_URL` | Supabase project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | The Supabase publishable key |
   | `SUPABASE_SECRET_KEY` | The Supabase server-side secret key. Save as a Secret in Vercel. |
   | `ADMIN_EMAIL` | The confirmed Supabase user's email |

4. Deploy from the same folder. [Vercel CLI deployment guide](https://vercel.com/docs/projects/deploy-from-cli)

   ```powershell
   npx vercel deploy --prod
   ```

5. Open `/login` on the returned URL and sign in as the initial admin. Create manager logins under **Users → Manager portal → Add role** in Revampfy.

The checked-in Vercel configuration builds Vite into `dist` and sends `/api/*` to the Express function. Use the project folder as the root directory and Vite as the framework preset. The hosted workspace uses Supabase data and accounts. A new Supabase workspace starts empty, with starter categories. Local records and users require a separate migration.

For invoice email, add the optional `SMTP_*` variables from `.env.example` in Vercel and redeploy. Use your provider's authenticated SMTP port, usually 587 or 465. [Vercel SMTP support](https://vercel.com/kb/guide/serverless-functions-and-smtp)

## White-label setup

Sign in with an admin account and open **Branding**. Set the brand and workspace names, logo, accent color, invoice business name and address, and support email. Logo uploads accept PNG, JPG or JPEG files up to 300 KB. Logos are fitted proportionally in the workspace and on invoices. The accent applies to the shared sign-in, workspace and every invoice template. PDF downloads use the current branding, including when a prior invoice is downloaded again.

The app uses one workspace per deployment. Give each independent customer its own deployment and Supabase project, and point its domain to that deployment's HTTPS reverse proxy.

## How the records connect

- **Assets and Categories** track stock, purchase cost, sale price, discount and margin. Recording a purchase adds units and updates the weighted average cost.
- **Invoices** snapshot the customer and line-item prices and costs. Creating an invoice deducts stock and records sales movements as one operation. Modern, Classic, Minimal and GST Tax Invoice templates include live previews and downloadable PDFs.
- **Invoice Collections** opens each invoice for email delivery and records partial or full payments with dates and methods. Email history records submission to the SMTP provider.
- **Reports** show invoiced sales, cost of goods, gross profit, purchase spend and cash receipts. The sales detail can be filtered by date and exported to CSV.

Under **Invoices → New Invoice**, choose Invoice, Estimate, Quote, Bill, Receipt, or Purchase Order. Invoices and customer bills post sales and update stock. Estimates, quotes and purchase orders can be issued as PDFs without changing stock or balances. For purchase orders, select a supplier from the contact list and enter the agreed unit cost. Receipts are issued against recorded invoice or bill payments in Invoice Collections.

Add or edit a **Customer address** in Users. New documents copy the contact's address into their PDF, and the GST form pre-fills the billing address when selecting the customer.

Modern, Classic and Minimal invoices accept a custom invoice number and a tax rate. Leave the number blank on a new invoice for automatic numbering. Tax is calculated on the discounted subtotal and included in the amount due. Each template can use the workspace branding or an invoice-specific logo and accent color.

Use the logo-size slider in the preview to set the logo to 25–100% of its fitted size. Modern, Classic and Minimal invoices start with the workspace billing details, which can be edited under **Bill From**. The preview and PDF show Bill From before Bill To and show Balance Due if a payment has been recorded. Record payments in **Invoice Collections**.

The Supabase migration creates one versioned workspace row. The Node API checks the staff role and applies version-checked writes so simultaneous invoices and purchases cannot silently overwrite one another.

To replace a manager’s password, select **Users → Manager portal → Edit role → Reset password** for that manager. Enter and confirm the new password. The manager signs in with the same email and the new password.

To revoke staff access, use **Delete** beside the account in its role list. Assign a new role to the existing sign-in account to restore access.

Documents created by a manager are visible to both roles. Documents created by a super admin and older documents without a recorded creator are visible to super admins only. Linked collections, reports, search, and document downloads use the same visibility.

Super admins have separate tabs for private products, categories, and customer contacts. New invoices made or imported by super admins use that private stock and those private contacts. The shared inventory keeps existing records, and existing invoices continue to use their original inventory. Private and shared inventories have separate invoice number sequences.

Super admins can open **Activity logs** from the sidebar. The log starts when this feature is installed and records portal account activity, record changes, imports, report exports, and document downloads and email activity.

Admins and managers can edit or delete assets, categories, customer contacts, invoices, and payments. A category with active assets requires a replacement category. Invoice changes adjust stock, and deleting an invoice returns its items to stock. Delete any linked payments first. Each save immediately persists to Supabase when connected, or to the local workspace file in local mode. Open workspaces refresh when focused and while visible.

## GST Tax Invoice

Choose **GST Tax Invoice** in the invoice form. Enter supplier, buyer, place of supply, HSN/SAC, units and GST rates. Add shipping, dispatch, invoice references, bank details or information from an existing e-Way Bill as applicable. The attached example supplied field names only and its sample values are absent from the application.

The template treats asset prices as GST-exclusive and applies item discounts before calculating the selected GST components. Invoice balances use the amount payable. Sales and gross-profit reports use taxable revenue, with GST charged shown separately. Transport fields record your entered details. Official e-Way Bill issuance takes place in the government system.
