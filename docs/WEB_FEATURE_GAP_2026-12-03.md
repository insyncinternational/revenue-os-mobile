# Web features missing from the mobile app (3 December 2026)

The mobile app's last real change was on 5 November 2026 (commit ecb9f51). Since then the web app and the backend
gained a lot. This page compares the two, screen by screen, and says what the phone should get.

The phone stays the **daily app**: today's work, replies, calls, meetings, deals, approvals. Setup and admin stay on
the web. So each gap is sorted into:

- **Must**: daily work that people now do on the web and will look for on the phone.
- **Should**: useful on the phone, not urgent.
- **Later**: nice to have, or needs more work first.
- **Web only**: leave it on the web.

Endpoints are the backend routes the web already uses, so most items need no backend work.

## Where it stands (built 3 December 2026, not yet released)

Everything in section 1, every Must and every Should below is built in the app, plus four Later items (retry a
failed Reply Agent draft, Ask Lea, Lea's plans, approvals showing the lead). Checked: type check, lint, 256 unit
tests, and on the Android emulator against the local backend (live database).

Seen working on the emulator: Inbound queue (mark handled, then put back), Team follow-up report, contact source
filter, notifications This workspace / All workspaces, AI agents, Ask Lea with reply cards, conversation assistant
(suggested reply, Take over, Hand back), contact status / owner / brief / review / compose, agency "Our workspace",
"Choose their clients", "Agency staff", client sign-up link Share / Delete, billing notice, "Can't open this contact".

Not seen with real data, covered by unit tests only:
- Google / Outlook events in the calendar (no calendar is connected on the test workspaces).
- The Calls tab and call screen (the test workspace has no calls).
- Customer portal booking fixes (signing in as a customer needs the emailed link).
- Agency Lea answers: the QA agency is past due and has no OpenAI key of its own, so the server refuses (by design).
  Its message, "Lea isn't set up on this server yet", is misleading for that case: a backend wording fix.
- Retry a failed Reply Agent draft (retrying would send a real message).

Still open: the client login link (`login_url`) isn't used when sharing a client's login (3, small fixes); Lea's
daily brief (`GET /lea/brief`); the other Later items.

On the web: a push no longer shows a second pop-up when the app is open on screen, and a reminder alarm only uses a
system pop-up when the tab is in the background.

### Second check (4 December 2026)

A second full read of the work above, plus a trace of every notification from the server to the web and the phone.

Fixed:
- Notifications: a deal given to someone now tells them; an AI action waiting for approval tells the approvers; an
  AI-booked meeting and its "agree a time" task tell the host; a second customer reply or social message notifies
  again even if the first was read; new leads and campaign updates now push to the phone by default.
- Read in one place, read everywhere: reading a notification on the web clears it on the phone (list, badge and the
  phone's notification shade, also after time in the background), and the other way round.
- Phone: tapping a push marks it read; a task push opens that task (it said "isn't loaded"); a call push opens the
  call; the AI's suggested reply no longer re-runs on every inbox update; Lea no longer gets error lines or
  over-long answers back as history; agency "give credits" from Lea refreshes balances and includes AI tokens;
  changing a contact's owner keeps their other owners; past meetings needing an outcome use the web's window
  (2 hours to 90 days); the assign screen shows an error instead of loading forever; a pending card payment can't be
  charged twice; the Reply Agent switch follows permissions.
- Server: anyone who can confirm a plan Lea proposed can also dismiss it; the double-booking check now also covers
  AI bookings, moving and reopening meetings, and the web's Google / Teams booking.

Seen on the Android emulator against the local backend: a task push arrives, opens the task and is marked read;
reading it elsewhere clears it from the phone with the app open, in the background, or closed.

---

## 1. Things that already go wrong on the phone because the web changed

| What | Effect on the phone | Status |
| --- | --- | --- |
| Slotwise meetings can't be moved or cancelled from GrowthReach any more | Phone offered Reschedule / Cancel, then failed | **Fixed today** (buttons hidden, note shown) |
| Overdue count on the web counts past meetings with no outcome | Phone said "nothing overdue" while the web showed several | **Fixed today** (Tasks shows them as "Needs outcome") |
| Customer portal: a customer with an upcoming meeting can't book a second one (`already_booked`) | Phone still shows **Book**, which then fails; should open **Reschedule** | **Built** (offers to move the booking they have to the new time) |
| Customer portal: a slot taken by someone else (`slot_taken`) | Error shows, but the slot list isn't refreshed, so the same slot is still offered | **Built** (choice cleared, times reloaded) |
| "See everyone's leads" permission | A member with only their own leads gets "not found" opening someone else's lead from a notification | **Built** ("Can't open this contact: deleted, or someone else's") |
| Revenue won now includes paid invoices | Phone shows the same number (it reads the server), but its label still says deals only | No change needed (the phone shows the server's own label, "Revenue won") |
| New AI approval types (calls, campaign steps, goal plans) | Phone shows only the title, cut at 80 characters, no lead name | **Built** (lead name or email under each action) |
| Campaign results now include AI call outcomes | Phone ignores the new fields | **Built** (placed · answered · interested · meetings on each campaign card) |
| "AI SDR" was renamed "Reply Agent" on the web | Phone still says AI SDR (en.ts around lines 827 and 861) | **Built** |
| Contacts created on the phone | Saved with source "manual" and the creator as owner; the web now asks for source and owner | No change needed (the web's Add contact sends neither either; the server defaults them) |
| Notification links `/ai-agents/approvals` and `/leads?lead=N` | First isn't mapped; second opens the contact list, not the contact | **Built**, plus `/inbound`, `/campaigns/:id`, website chats, `/crm?deal_id=`, `/calls?call_id=` |

---

## 2. Business workspace (the client's own CRM)

### Must

1. **AI call results.** The web shows every AI call with its summary, recording, transcript and action items. The
   phone shows none of it, even on the contact.
   - `GET /api/calls/history`, `GET /api/calls/:id/analysis`
   - Phone: a "Calls" section on the contact, and a call detail screen (summary first, recording player, transcript
     folded).
2. **Enquiry details on the contact.** Where the lead came from: source, practice area, campaign and ad set, and the
   AI's qualification. Sales people read this before calling.
   - `GET /api/leads/:id` (fields `lead_source`, `practice_area`, `source_campaign`, `source_ad_set`,
     `enrichment.qualification`)
   - Phone: an "Enquiry" block under the contact header.
3. **"Remind me" on tasks and deals.** The web sends `reminder_at`; the phone never does, so phone-made tasks never
   remind anyone.
   - `POST /api/crm/tasks` and `PUT /api/crm/tasks/:id` with `reminder_at`
   - Phone: a reminder picker in the task form and on the deal's next step.

### Should

4. **Lead status** with the new values (Nurture, Not qualified, Referral).
   `PUT /api/leads/:id` (custom field "Lead status").
5. **Change the owner** of a lead. `PUT /api/leads/:id` with `owner_id`.
6. **Inbound queue and channel filter** (new enquiries waiting for a first touch).
   `GET /api/engage/inbound`, `GET /api/leads?channel=`.
7. **Take over from the AI** in a conversation, and **suggested reply** (copilot).
   `POST /api/inbox/unified/:id/takeover`, `GET /api/inbox/unified/:id/copilot`.
8. **Send email or WhatsApp from the workspace's own accounts**, not only the phone's apps.
   `GET /api/crm/messaging/channels`, `POST /api/crm/messaging/send`.
9. **Pre-call brief** before dialling. `GET /api/calls/leads/:id/brief`.
10. **Team report** for owners and managers (calls, replies, meetings per person).
    `GET /api/team-monitor/report`.
11. **Google / Outlook events in the calendar**, next to CRM meetings.
    `GET /api/integrations/calendar/events`.

### Later

12. Move a deal to another pipeline.
13. Approvals polish: lead name (`lead_hint`), group by type, retry a failed action.
14. AI call queue (`GET /api/calls/line-queue`).
15. Reports and call analytics.
16. Ask Lea chat (see section 4).
17. Quotes and estimates.
18. Meta Ads results.

### Web only

Incoming-call pop-up (needs the browser softphone), integration setup screens, admin and research tools.

---

## 3. Agency portal

All 40 agency calls the phone already makes still work.

### Must

1. **The agency's own workspace.** Agencies now have their own CRM, inbox and meetings, not only their clients'. The
   phone can't open it.
   - `GET /api/agencies/:id/home-workspace`, `POST /api/agencies/:id/home-workspace`
   - Permission `use_agency_workspace` is missing from `AgencyScopeKey` in the phone's types.
   - Phone: "My workspace" at the top of the agency home, opening the normal business tabs.

### Should

2. **Ask Lea for the agency.** `POST /api/agencies/:id/lea/chat`.
3. **Client sign-up links:** send the email again, delete a link.
   `POST /api/agencies/:id/client-invites/:inviteId/send`, `DELETE /api/agencies/:id/client-invites/:inviteId`.
4. **Who looks after which client:** assign clients to a team member, or staff to a client.
   `PUT /api/agencies/:id/team/:userId/clients`, `PUT /api/agencies/:id/clients/:clientId/staff`.

### Later

5. Staff permissions editor (`/api/agency-scopes`).
6. Client usage log (`GET /api/agencies/:id/clients/:clientId/tool-usage`).
7. Share AI tokens with a client.
8. Add or remove a member of a client workspace.
9. Remove a portal customer.
10. Turn client calling on or off (`PATCH /api/agencies/:id/clients/:clientId/calling`).
11. SaaS overview numbers.

### Web only

Landing page builder, domains, Meta apps, agency settings and integrations, onboarding, white-label, API and SSO.

### Small fixes noticed

- The billing notice checks the admin flag, not the `manage_billing` permission, so a staff member allowed to manage
  billing doesn't see it.
- `billing_status: "setup_required"` and `setup.card_required` aren't in the phone's types (shown as unknown).
- `login_url` from the server isn't used when sharing a client's login.

---

## 4. AI agents and Lea

### Must

1. **Take over a conversation** (pause the AI for that one contact). Same as 2.7, listed here because it's the first
   thing people ask for when the AI replies wrongly.

### Should

2. **Suggested reply** (copilot) in the conversation.
3. **Turn an agent on or off.** `POST /api/ai-agents/:id/pause`, `POST /api/ai-agents/:id/resume`,
   `PUT /api/ai-sdr/settings` (`is_enabled`).
4. **Lea follow-up plans:** see the plan Lea made for a goal, confirm it or stop it.
   `GET /api/lea/plans/:baseId`, `POST /api/lea/plans/:baseId/:planId/confirm`, `POST .../:planId/stop`.
5. **Ask Lea** chat and the daily brief: `POST /api/lea/chat/:baseId`, `GET /api/lea/brief/:baseId`.
6. Approvals show which lead each action is for (`lead_hint`).

### Later

7. Agent activity log.

---

## 5. Customer portal (people who book with a business)

The portal on the phone matches the web, apart from the two booking problems in section 1.

### Later

- Choose which kinds of notices to get (needs backend work first).
- Counts and documents on the portal home.

---

## 6. Lite modules

### Should

- **Ask for a review** after a job: `POST /api/reviews/requests`.

### Later

- Links and QR codes (needs a new package for QR, so weigh it first).
- Contracts, surveys.

### Web only

Newsletters, funnels.

There's no KPI module in Revenue OS (it exists only in LeadsReach).

---

## Suggested order

1. The open items in section 1 (small, and they're wrong today).
2. Musts: AI call results, enquiry details, reminders, agency's own workspace, take over from the AI.
3. Shoulds, starting with lead status and owner, then inbound queue, then sending from workspace accounts.
4. Later items only when someone asks for them.

Every item needs a new mobile build or update, and a test on a real phone, before it goes out.
