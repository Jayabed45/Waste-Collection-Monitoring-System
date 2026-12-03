# Full application database reset

This reset recreates the app schema while retaining Supabase Auth accounts and their existing admin/resident/collector roles.

## Reset sequence

Run these files in the Supabase SQL Editor, one at a time, in this order:

1. `drop_app_schema_keep_accounts.sql` — drops app tables, views, functions, policies, helper schema, and enum types. It saves profile fields and roles in a locked temporary backup table. It does not drop `auth.users` or extensions.
2. `schema.sql` — creates the base app schema and triggers.
3. `phase2_auth.sql`.
4. `service_area_details.sql`.
5. `residence_recommendations_and_routes.sql`.
6. `make_area_id_optional.sql`.
7. `relax_residence_trigger.sql`.
8. `phase3_alignment.sql`.
9. `collector_tracking.sql`.
10. `migrations/20261129000100_residence_dispatch.sql`.
11. `migrations/20261129000200_auto_areas_and_pinned_residences.sql`.
12. `admin_residence_pin_lookup.sql`.
13. `pickup_service_area.sql`.
14. `allow_residence_delete.sql`.
15. `dashboard_active_routes.sql`.
16. Apply the remaining files in `migrations/` in filename order, beginning with `20261130000100_scope_collector_logs_to_assignment_route.sql` and continuing through the latest migration, including `20261203000700_role_based_push_notifications.sql`, `20261203000800_collectors_read_assigned_route_stops.sql`, `20261203000900_admin_route_creator.sql`, `20261203001000_account_access_rpc.sql`, `20261203001100_admin_created_barangays.sql`, `20261203001200_disable_incident_reports.sql`, and `20261203001300_notification_emails.sql`.
17. `restore_profiles_after_fresh_schema.sql` — restores the saved profile names, contact fields, roles, statuses, and timestamps, then removes the temporary backup.

Do not run `reset_all_data.sql` during this flow; it removes `auth.users` and is a different operation. Do not leave the profile backup table in place after setup. If a step fails, stop and fix that step before continuing; do not rerun the destructive drop script unless the existing backup has first been restored or deliberately removed.

## Tables and fields used by the application

The application tables in `schema.sql` support current app features and database policies, triggers, and notification flow.

| Table | App-used fields |
| --- | --- |
| `profiles` | `id`, `full_name`, `phone_number`, `avatar_url`, `role`, `status`, `created_at`, `updated_at` |
| `areas` | `id`, `name`, `city`, `province`, `locality`, `description`, `boundary`, `center_latitude`, `center_longitude`, `created_by`, `is_active`, `created_at` |
| `residences` | `id`, `resident_id`, `area_id`, `address`, `region`, `city`, `barangay`, `latitude`, `longitude`, generated `location`, `created_at`, `updated_at` |
| `trucks` | `id`, `truck_number`, `plate_number`, `capacity_kg`, `status`, `created_at`, `updated_at` |
| `routes` | `id`, `area_id`, `route_name`, `route_path`, `barangays`, `is_active`, `created_at` |
| `schedules` | `id`, `route_id`, `collection_date`, `start_time`, `end_time`, `status`, `created_by`, `created_at`, `waste_type` (internal legacy field) |
| `assignments` | `id`, `collector_id`, `truck_id`, `schedule_id`, `assigned_by`, `assigned_at` |
| `collection_trips` | `id`, `assignment_id`, `collector_id`, `truck_id`, `started_at`, `ended_at`, `status` |
| `truck_locations` | `truck_id`, `trip_id`, `latitude`, `longitude`, generated `location`, `speed`, `heading`, `accuracy`, `updated_at` |
| `collection_logs` | `id`, `trip_id`, `residence_id`, `residence_address`, `status`, `remarks`, `collected_at` |
| `push_tokens` | `id`, `user_id`, `expo_push_token`, `platform`, `is_active`, `created_at`, `updated_at` |
| `notifications` | `id`, `user_id`, `schedule_id`, `trip_id`, `assignment_id`, `title`, `message`, `type`, `delivery_status`, `email_delivery_status`, `email_sent_at`, `email_error`, `is_read`, `sent_at`, `created_at` |
| `announcements` | `id`, `title`, `content`, `created_by`, `published_at`, `is_published`, `created_at` |

`admin_users` is a view, not a table. `auth.users` is managed by Supabase and is intentionally preserved. `schedules.waste_type` is hidden from the UI but remains in the current schema and schedule insert code; remove it only with a coordinated schema, type, service, and migration change.

## What this reset keeps and removes

- Kept: Supabase Auth identities in `auth.users` and their `profiles` identity/contact fields, roles, and account statuses.
- Removed: all operational records in the application tables, including areas, residences, routes, schedules, assignments, trips, GPS samples, collection logs, notifications, announcements, and push tokens. Incident-report data in a legacy `public.reports` table is preserved but inaccessible after migration `20261203001200_disable_incident_reports.sql`.
- Recreated: the application schema objects from the setup scripts and migrations above.

This reset is irreversible for operational records. Save a database backup first if any existing collection or report history must remain. Run the drop script only in the intended project, and do not run it against production if the operational data is still needed.
