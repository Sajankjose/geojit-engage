# Geojit Engage

A browser-based v0.2 prototype for Geojit's investor awareness and client engagement events. Three pilot templates cover a simple investor awareness programme, corporate financial wellness and product and service familiarisation.

## Run locally

Serve the repository root with `python -m http.server 8000` and visit `http://localhost:8000`. The application uses native JavaScript modules and local assets. No install, build, credentials or backend provisioning is required. Use fictional details for all previews.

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
- The existing Supabase SQL is an unconnected starter schema. Production milestones include authenticated participant access, server-enforced event and branch permissions, secure invitation links, cross-device realtime, approved integrations, consent retention and content sign-off.
- This prototype uses a separate storage namespace from Eventora. Earlier Eventora demo records remain in their original namespace.

## Event print collaterals

In **Event organiser → Events → Manage → Manage print collaterals**, choose a backdrop banner (6 × 4 ft landscape), one-page invitation (A4), leaflet (A5) or standee (2 × 6 ft). Marketing can also open this workspace. Each template uses the Geojit logo, event title, learning objective, date and venue. The organiser can override the headline or message and see the artwork change immediately.

Use **Save collateral** to retain the copy, print quantity and production status for that event and format. Use **Print / Save PDF** to export the current preview at its specified page size. Quantity is for tracking the print order. The PDF contains one design page. Review the physical page size when sending the file to the printer.

## Event budget

In **Event organiser → Event budget**, select an assigned event, set its INR budget and record planned and actual costs. Each expense includes a category, description and optional vendor and invoice reference. A blank actual remains pending. Marketing admin can inspect each event’s ledger, including after publication. The final approval records the budget totals at the time of publication.
