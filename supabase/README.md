# Waste collection database

For a complete app-schema reset that preserves Supabase Auth accounts and their profile roles, follow [DATABASE_RESET.md](DATABASE_RESET.md). This is destructive to operational data; do not run it if trips or collection history must be retained.

## Phase 1

The foundation stores identity, service areas, operations, latest GPS samples, and communications in Supabase PostgreSQL. The app uses its existing publishable key. Database constraints and row policies enforce authorization independently of mobile navigation.

### Relationships

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : identifies
    PROFILES ||--o| RESIDENCES : registers
    AREAS ||--o{ RESIDENCES : contains
    AREAS ||--o{ ROUTES : serves
    ROUTES ||--o{ SCHEDULES : follows
    SCHEDULES ||--o{ ASSIGNMENTS : allocates
    PROFILES ||--o{ ASSIGNMENTS : collects
    TRUCKS ||--o{ ASSIGNMENTS : uses
    ASSIGNMENTS ||--o| COLLECTION_TRIPS : starts
    TRUCKS ||--o| TRUCK_LOCATIONS : reports
    COLLECTION_TRIPS ||--o| TRUCK_LOCATIONS : tracks
    COLLECTION_TRIPS ||--o{ COLLECTION_LOGS : records
    RESIDENCES ||--o{ COLLECTION_LOGS : receives
    PROFILES ||--o{ PUSH_TOKENS : registers
    PROFILES ||--o{ NOTIFICATIONS : receives
    COLLECTION_TRIPS o|--o{ NOTIFICATIONS : triggers
    PROFILES ||--o{ REPORTS : submits
    PROFILES ||--o{ ANNOUNCEMENTS : publishes
```

### Set up using the Supabase Dashboard

1. Open a fresh development project, then open **SQL Editor**.
2. Paste the full contents of [schema.sql](schema.sql) into one query and run it once.
3. Open **Table Editor** to inspect the 14 application tables. Admins, residents and collectors use the role column of the profiles table. The admin_users view supports the existing login.
4. To verify permissions, run [tests/foundation.sql](tests/foundation.sql) in another SQL Editor query on the development project. Its test records roll back.

For an existing database whose `residences` table predates location labels, apply [migrations/20261203000300_add_residence_location_labels.sql](migrations/20261203000300_add_residence_location_labels.sql). It adds missing `city`, `province`, and `locality` columns to `areas`, adds `region`, `city`, and `barangay` to `residences`, grants authenticated residents the registration columns (while RLS still limits rows), backfills residence labels from each area where possible, and reloads the PostgREST schema cache. Fresh databases get these columns and grants from `schema.sql`.

Apply [migrations/20261203000400_allow_residence_registration_without_area_boundary.sql](migrations/20261203000400_allow_residence_registration_without_area_boundary.sql) to existing projects where residents must be able to save pickup pins before a service-area polygon exists or when its boundary is inaccurate. The database still requires a valid resident profile and valid coordinate ranges; area boundary coverage is not required for registration.

For development databases where registered areas are not synchronized, route columns or computed functions are missing, or admin truck/assignment screens cannot load their tables, apply [migrations/20261203000500_repair_admin_area_truck_assignment_access.sql](migrations/20261203000500_repair_admin_area_truck_assignment_access.sql). It restores area and route fields/functions plus admin-only RLS grants/policies for areas, routes, trucks, and assignments.

To allow residents to remove registered locations while preserving collection history, apply [migrations/20261203000600_allow_resident_location_delete.sql](migrations/20261203000600_allow_resident_location_delete.sql) to an existing project. Auto-populated areas follow edited registrations; areas without current pinned residences are hidden from the current area list while their historical rows remain for existing schedules and collection records. Admins can review collected, missed, and skipped stop outcomes in **Collections** and trip summaries in **Reports**.

Incident and resident waste reports have been removed. Apply [migrations/20261203001200_disable_incident_reports.sql](migrations/20261203001200_disable_incident_reports.sql) to an existing database to remove report-related data from the household map RPC and revoke access to legacy report rows without deleting them. Fresh installs created from `schema.sql` do not create the incident-report table.

Notification emails are dispatched by the same authenticated Edge Functions that handle push delivery. Apply [migrations/20261203001300_notification_emails.sql](migrations/20261203001300_notification_emails.sql) and deploy `deliver-user-notifications`, `deliver-resident-notifications`, `deliver-proximity-notices`, and `manage-users`. Configure `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and optionally `MAIL_FROM_NAME` as Supabase Edge Function secrets. Each notice tracks email delivery independently from push delivery; existing notification rows are not re-emailed by the migration.

On an existing database, run [dashboard_active_routes.sql](dashboard_active_routes.sql) to make the dashboard count only active routes in active areas with a current registered pickup point.

The schema is a fresh-install script. If earlier setup scripts already succeeded in a project, leave that database in place. Removing SQL files from the repository does not undo changes already applied there.## Collector route maps and live tracking

Apply `collector_tracking.sql` after `phase3_alignment.sql` on the target database. It enables Realtime for truck locations and installs the itinerary query under existing row-level security.

For existing databases, also run migrations `20261130000200_allow_truck_location_replacement.sql` and `20261130000300_use_database_clock_for_gps_samples.sql` in timestamp order. They let a new trip replace the truck's previous location row and make the database assign monotonic GPS timestamps, preventing stale device clocks from rejecting updates.

Stops are the registered residences in the assigned service area. A saved route path orders them by position along the line. Routes without geometry connect stops in address order.

Install a fresh Android or iOS development build. Start a trip, choose **Enable background GPS**, and grant background location access. Lock the device and verify that the truck update time advances on a second signed-in device while the collector moves. Pause or complete the trip and verify updates stop. After resuming, enable background GPS again if needed.

## Resident proximity notifications

For an existing database, apply `migrations/20261130000600_proximity_notifications.sql` after the GPS migrations. It allows residents to register Expo push tokens, queues one approaching-truck notice per resident and active trip within 2 km, and enables notification Realtime updates. Fresh databases get the same trigger and token policies from `schema.sql`.

## Account emails and collector accounts

The `manage-users` Edge Function sends account emails through Gmail SMTP over TLS. Enable 2-Step Verification on the sender's Google account, create a Google App Password, then add `GMAIL_USER` (the sender's Gmail address), `GMAIL_APP_PASSWORD` (the App Password), and optionally `MAIL_FROM_NAME` to Supabase **Edge Function Secrets**. Keep these secrets out of the app's `.env`, source code, and EAS variables. Deploy from the repository root with `npx supabase functions deploy manage-users --project-ref <your-project-ref>`. Gmail may enforce sending limits on the account.

From **Manage Collectors > Add**, an active admin enters the collector's name and email, and may set a login password; leaving it blank makes the server generate a random temporary password. The function validates the admin session, creates an email-confirmed Auth account, sets its profile to `collector` and `active`, and writes an in-app `account` notification containing the email and temporary password. It also emails the collector those sign-in details. The admin sees the credentials once after creation. If email delivery fails, the account and in-app notification remain; the admin sees a delivery error and can share the credentials manually.

When an admin approves a pending account in **Residents > Pending Approvals**, the function activates the selected role and emails the account holder that it is approved and ready to sign in. The email does not contain a password. An email delivery failure does not undo approval and is shown to the admin.

For an existing database, apply `migrations/20261203000100_grant_service_role_collector_provisioning.sql` before using this function. Fresh databases receive the grants from `schema.sql`.

## Resident collection notices

Apply `migrations/20261203000200_resident_schedule_trip_notifications.sql` to an existing database, then deploy `supabase/functions/deliver-resident-notifications` with `supabase functions deploy deliver-resident-notifications`. Residents with an active account and a registered residence on the route receive one in-app notice and a push notification when an admin creates the schedule. They receive one more of each when the assigned collector starts the trip. Push delivery requires the resident to have granted notification permission and registered an Expo push token, and the Android/iOS app build must have valid FCM/APNs credentials configured. The in-app notification remains available even if push delivery fails.

Deploy the Edge Function from the repository root with `supabase functions deploy deliver-proximity-notices`. Supabase supplies the project URL and keys to the function. Configure the Expo push access token as the `EXPO_ACCESS_TOKEN` function secret when the Expo project requires authenticated push requests. Install a new iOS or Android development build, sign in as a resident, grant notification permission, then start an assigned collector trip and verify an approaching notice appears in the resident notification list and push notification tray. Push delivery requires valid Expo/APNs/FCM credentials; web clients receive in-app Realtime notices but do not register an Expo native push token.

## Service area boundaries

Run `service_area_details.sql` in the project's Supabase SQL Editor before deploying the updated admin form. Existing areas retain their boundaries. In **Barangays & Service Areas**, open an area, enter its city or municipality, and review the saved outline. For an old placeholder boundary, find the barangay on the map and choose **Redraw boundary** before saving.

## Multi-area schedules and notifications

For existing databases, apply `migrations/20261203000700_role_based_push_notifications.sql`, `migrations/20261203000800_collectors_read_assigned_route_stops.sql`, `migrations/20261203000900_admin_route_creator.sql`, and `migrations/20261203001000_account_access_rpc.sql` in order. These align multi-area route access and notices, add route creator attribution, and install the administrator-only account approval function used by **Residents > Pending Approvals**. Deploy `supabase/functions/deliver-user-notifications` with `supabase functions deploy deliver-user-notifications` for collector and admin push delivery. New databases receive the matching schema and the approval function from `phase2_auth.sql`.

Apply `migrations/20261203001100_admin_created_barangays.sql` to existing databases to let administrators create service areas directly. The migration adds optional representative pin coordinates and `created_by` attribution; it does not alter resident-created areas. In **Manage > Barangays**, choose **+ Add Barangay**, select the region, city, and barangay, then double-tap the map to place its pin. The saved area appears as **Added by Admin** and residents can select it when registering pickup locations. The pin is a representative point; it does not define an official coverage boundary.
