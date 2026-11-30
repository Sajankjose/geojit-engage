# Geojit Engage

A browser-based v0.2 prototype for Geojit's investor awareness and client engagement events. Three pilot templates cover a simple investor awareness programme, corporate financial wellness and product and service familiarisation.

## Supabase staff workspace

The home page and `?staff` open staff sign-in. Use `?demo` for the fictional walkthrough. The live workspace uses Supabase Auth and its Data API. Staff can sign in with an email and password or request an email verification code. In Authentication → Users, create each demo user with a unique password and auto-confirm its fictional email. Assign the same email a staff role in the app database. No service-role key is used by the app.

1. In a new dedicated Supabase project, run `supabase/schema.sql` once, followed by `supabase/migrations/20261130_staff_access.sql`. If the starter schema is already installed, apply only the migration. Keep the private schema outside the exposed Data API schemas.
2. Enable the email provider and email signups. In **Authentication → Email Templates**, include `{{ .Token }}` in **Confirm signup** and **Magic Link** emails. Configure your staff email delivery provider. A verified address must also have an active staff assignment to see operational records.
3. Set the project URL and browser publishable key in `config.js`. Deploy the static files over HTTPS. The app keeps its session in the current tab.
4. In the SQL editor, bootstrap an organisation, its branches and its first platform admin. Replace the example values first.

```sql
with org as (
  insert into public.organizations(name) values ('Geojit') returning id
), office as (
  insert into public.engage_branches(org_id,name,region)
  select id,'Perumbavoor','Ernakulam' from org
)
insert into public.engage_staff(org_id,email,role)
select id,'your-admin@example.com','admin' from org;
```

5. The admin signs in, grants staff access by work email, and shares the staff link. The first verified sign-in binds the assignment to the employee’s Supabase user ID. To update or deactivate an account, save its email, role, scope and access status again. Admins can assign and remove event staff per event.
6. A branch coordinator submits a request. Regional review precedes Compliance review and Head Office publication. Assigned event staff record consented walk-ins and attendance. A branch coordinator can assign a consented follow-up to an RM after the RM’s first sign-in. Regional managers see participation totals for their region. Marketing sees organisation-wide totals, manages template names and records campaign plans. Campaign plans do not send messages.

Existing database events with no branch assignment are visible to their organisation’s Marketing team. Assign the correct branch in the database to include them in branch and regional workflows. Browser demo records stay local.

## Run locally

Serve the repository root with `python -m http.server 8000` and visit `http://localhost:8000/?demo`. The application uses native JavaScript modules and local assets. No install, build, credentials or backend provisioning is required. Use fictional details for all previews.

## Stakeholder walkthrough

1. Open **Marketing admin → Overview** and choose a pilot template. Set the learning objective, schedule, capacity, access, team and ordered activities. A simple IAP can run with no live tools.
2. Save the draft, select **Manage**, preview the invitation and submit it for review. The **Compliance reviewer** forwards it to Marketing admin or returns it with a reason. **Marketing admin → Review queue** shows the event and expense ledger. **Approve and publish** records the final decision and opens registration. Either reviewer can return the event to its organiser for revision.
3. Open **Participant link and QR**. Keep the invitation in a second tab on the same browser. Register, download the calendar and check in. The attendance desk also supports assisted walk-ins. Use the assignment selector to preview a different branch.
4. From **Events**, start the session. Switch to **Presenter** to launch an activity. The participant tab updates automatically. The presenter can moderate questions before they appear in **Projector**.
5. In corporate wellness, complete the six-question reflection. Answers are processed in the participant tab. The takeaway stays in session storage. The shared workspace stores a completion marker. In P&S familiarisation, exploring a service gives a takeaway and creates no assistance request.
6. Submit feedback or separately request help. The participant chooses a branch and agrees to contact. The branch assigns the request to the demo executive. Review outcomes in **Analytics** and simulated triggers in **Communications**.
7. Reschedule a published event to revise its calendar and log notifications. Cancel an event to close registration and suppress pending reminders. Completed events can move to follow-up and archive.

## Design

The UI uses the Geojit logo from the refined Fundamental Research email templates and the semantic palette, radii, focus states and Radio Canada Big typeface used in the Geojit Wealth Story design-system implementation. The font is bundled locally under its accompanying SIL Open Font License. The local QR encoder uses Kazuhiko Arase's QRCode implementation distributed with qrcode-terminal.

## Prototype boundaries

- The eight role previews and assignment selectors demonstrate intended views. They provide no authenticated access control. Anyone with access to the browser profile can inspect or alter the demo data.
- Events, fictional registrations, consent records, aggregate activity data and simulated deliveries use local storage. Participant identity and private takeaways use session storage. Sample invitation URLs resolve in fresh browsers. Newly created events and live changes are shared only between tabs in the same browser profile and origin.
- D365 and MoEngage are simulated. No messages are sent. The English interface records English or Malayalam as the session language. Sample copy, the service catalog and the educational reflection require content review before a pilot.
- The local demo and authenticated staff workspace are separate. Budgets, print collaterals, participant self-service, presenter tools and simulated deliveries currently use the demo only. Real staff records are never copied to browser demo storage.
- This prototype uses a separate storage namespace from Eventora. Earlier Eventora demo records remain in their original namespace.

## Event print collaterals

In **Event organiser → Events → Manage → Manage print collaterals**, choose a backdrop banner (6 × 4 ft landscape), one-page invitation (A4), leaflet (A5) or standee (2 × 6 ft). Marketing can also open this workspace. Each template uses the Geojit logo, event title, learning objective, date and venue. The organiser can override the headline or message and see the artwork change immediately.

Use **Save collateral** to retain the copy, print quantity and production status for that event and format. Use **Print / Save PDF** to export the current preview at its specified page size. Quantity is for tracking the print order. The PDF contains one design page. Review the physical page size when sending the file to the printer.

## Event budget

In **Event organiser → Event budget**, select an assigned event, set its INR budget and record planned and actual costs. Each expense includes a category, description and optional vendor and invoice reference. A blank actual remains pending. Marketing admin can inspect each event’s ledger, including after publication. The final approval records the budget totals at the time of publication.

## Platform admin workspace

After the staff access migration, apply `supabase/migrations/20261130_admin_workspace.sql` once in the project SQL Editor. This adds organisation-scoped admin access to events, budgets, artwork, reports, campaigns, attendance and consented follow-ups. Admin-created events enter regional review and require compliance review before final publication. The interactive presenter, projector, participant and host walkthroughs under Demo tools use browser-local fictional records. Campaign planning records intended communications only.

### Live event delivery

Apply `supabase/migrations/20261130_live_sessions.sql` after the admin workspace migration. Under **Engagement → Live sessions**, select a published event to obtain its participant link, QR code and projector link. Marketing and assigned event staff can use the session console from their event list. Participants register with event consent and retain their ticket in the current browser tab. Share the participant invitation for attendee access and the separate aggregate display link with hosts. Start the session to launch activities. The financial fitness reflection keeps individual answers in the browser. The projector displays approved questions and suppresses small response groups.

Attendance, feedback and consented follow-ups use the same event registrations. Admins route a follow-up to an active RM who has signed in. Session history records staff controls. Registration adds confirmation and reminder entries to the communication outbox. Delivery through email, SMS, WhatsApp, MoEngage or D365 requires a separately configured provider or integration worker.
