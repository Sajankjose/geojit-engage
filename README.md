# Eventora — v0.1 local interaction prototype

Independent event experience platform. Working name only; trademark/domain checks pending.

## Run
Serve this folder with `python -m http.server 8000` and open http://localhost:8000. For GitHub Pages, open Settings > Pages > Deploy from a branch > main / root. The static frontend has no build step. Never enter real participant information in demo mode.

## Try the flow
1. Create an event draft, select archetype, audience, experience level, venue, timezone and activities.
2. Events > Publish > Open participant hub. Register with fictional data. Download the calendar file (demo duration one hour).
3. Check in, go live via Events, and use Presenter console to activate a poll or financial reflection. Return to participant hub to respond.
4. Submit a question, an explicit assistance request, and feedback. Review the support, leads and analytics workspaces.
5. Settings resets browser demo data.

## Boundaries
LocalStorage only; sessionStorage identifies the demo participant; tabs on the same browser origin update via storage events. No cross-device sync, real authentication, tenant isolation, public event URLs, QR code generation, real message sending, CRM, or Supabase connection. Role workspaces are navigation previews, not authorization. Quiz is a placeholder confidence poll and financial reflection is a one-question example, not a validated FFT. No actual calendar provider integration beyond ICS export. No production use.

## Supabase next steps
The schema in supabase/schema.sql is a starter migration, not a connected database. RLS is enabled and deliberately denies client access by default. Before live use implement Supabase Auth, organization onboarding, event-level role assignments, secure participant registration/check-in endpoints, tenant-scoped RLS, consistency checks across relationships, audit logs, retention/deletion, aggregate-only presenter views, Realtime subscriptions, and tests for cross-tenant access. Use publishable key only in frontend; service role and messaging provider secrets must remain server-side (Edge Functions). Add event-specific duration, localization, configurable forms/activities, approved templates, private event access, consent evidence and idempotent outbox delivery. Use provider adapters for MoEngage, email, CRM and calendar.

## Product scope roadmap
Multi-tenant SaaS with platform operator, organization admin, organizer, support team, presenter, lead manager, participant and optional host. Configurable essential / interactive / immersive experience. Industry packs for financial wellness, conferences, training, product familiarization, community events and thematic workshops. Before/during/after event orchestration, configurable communications, consented lead routing and objective-specific analytics.
