<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Project rules

- Canonical business data lives in `bodega_registros`, with append-only `bodega_versiones` and idempotent `bodega_operaciones`. Inventory/prices use scope `tienda`; financial records and contacts use the authenticated user ID. Start functions require JWT + admin and use a server-only RPC transaction to update records, versions, the public `productos`/`ajustes_tienda` projections and the `backups` reminder projection together. Why: prevent lost updates, partial sales and duplicate payments on retries.
- Browser persistence is account-scoped: one durable entry per pending operation plus a confirmed cache. Never restore a whole older snapshot over current business data. Preserve the original `pamara-ayn-v1` and archived cloud backups for explicit import. Keep form-opening revisions for absolute edits; resolve conflicts explicitly. Why: protect unsynced data, multi-tab work and corrections from another device.
- Sales keep agreed line prices, quantities, customer ID and linked debt; correcting payments preserves and voids the original. Restore versions through the domain reducer, retaining later payments and inventory consistency. New financial writes must never bypass `registro.ts` or the authenticated server function. Why: preserve traceable history and separate customers with the same name.
- Purchases and cost references are private to the account. Purchases may add stock once or document an arrival already entered. Corrections apply only the quantity difference; annulment preserves the record. Sale lines keep their confirmed unit cost (`null`/absent means unknown); changing a reference never reprices past sales. Summaries use Chilean business dates, separate sales from collections, and exclude unknown-cost lines from margin estimates. Why: avoid duplicate inventory and misleading historical margins.
- Cash movements (`caja:<id>`) are private, versioned entries/outflows; customer receipts are derived once from active debt payments, never copied into cash records. Missing payment methods stay unknown. Purchase records do not imply supplier payment; net movement excludes opening balances. `gestion: 2` gates cash/method writes on compatible backends. Why: preserve history and avoid overstating cash or double-counting collections.
- Vault access = Google sign-in + `admin` row in `user_roles`, checked in `AdminGate`; signup grants admin only to verified Google emails in the privileged `admin_access_emails` allowlist. Why: the first arbitrary visitor must never become admin, and approved testers can later coexist with the owner.
- Push notifications: FCM via connector gateway in `src/routes/api/public/jobs/recordatorios.ts` (daily managed HTTP schedule 13:00 UTC), tokens in `push_tokens`, client registration in `src/lib/push.ts` + `public/firebase-messaging-sw.js`. Why: avisos must arrive with the app closed.
- AI uses direct Groq calls only inside server functions in `src/lib/ai.functions.ts`; response schemas are validated before previewing a record. Why: keep provider credentials private and prevent malformed data from reaching registration.
- Voice captures native recognition alongside recorded audio; `vozNativa.ts` returns available transcripts with a short native-ready grace period, and Groq interpretation reconciles them as alternate versions, never additive inventory. Why: retain native speech when Whisper is slow without late duplicate registrations.
- Public storefront is only `/`; every other route is the private Vault wrapped in AppShell + AdminGate in `__root.tsx`, and the installed app starts at `/bodega` (admin pages live under `/bodega/*`; old paths redirect). Why: clients and the owner must never share screens.
- Sale prices come from `precioVenta()` in `src/lib/store.ts` (product price or general price ± fixed amounts by estado stock/remate/encargo, stored in `State.precios`). Why: one rule shared by Boutique, Bodega and encargos.
- Parallel hosting may set `PAMARA_BACKEND_ORIGIN` to the existing Lovable publication. Its SSR catalog calls the existing `catalogoPublico` RPC and validates the public projection; other server-function RPCs forward only after Start's CSRF check, with admin checks on the backend. Keep this variable unset on Lovable, publish matching commits on both hosts, and keep secrets/cron on the original backend. Why: share the current Cloud backend without exporting privileged keys or duplicating reminders.
