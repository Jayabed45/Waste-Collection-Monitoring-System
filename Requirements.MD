# Requirements and implementation status

This document tracks the five project objectives against the current application code and the connected Supabase/Expo deployment. A feature marked **Implemented in code** is present in the repository; it is not considered operational in the connected system until its deployment and acceptance checks are complete.

## Objective status

| # | Specific objective | Status | Implementation in this repository | Remaining work / acceptance criteria |
|---|---|---|---|---|
| **1** | Develop an admin module to create waste-collection schedules and assign routes to garbage collectors. | **Completed in code** | Admin schedule, route, and assignment screens and their Supabase service operations are implemented. | Confirm an admin can create and edit a schedule, assign its route, collector, and truck, and see the assignment in the collector account. |
| **2** | Develop a mobile application for garbage collectors with GPS integration that displays assigned routes and collection locations on a map. | **Completed in code** | Collector assignment and active-collection screens show assigned stops and route maps; background tracking is implemented for native builds. | On a supported Android/iOS development build, verify the collector sees the assigned route and pickup locations and can grant the location permissions required for tracking. |
| **3** | Implement GPS tracking that updates the collector's location in the system during waste-collection operations. | **Migrations applied; live verification pending** | The collector app publishes GPS samples; the admin and resident interfaces consume current trip locations. The database migrations replace an earlier truck location and use database-generated timestamps. | Start an active trip and verify successive fresh samples appear to an admin/resident, then verify updates stop when the trip ends. Confirm the reported `Inactive trip or invalid sample timestamp` error no longer occurs. |
| **4** | Notify residents about the distance of the garbage truck and provide its approximate arrival time. | **Database migration applied; deployment and verification pending** | Resident home and tracking screens show distance and an estimated arrival for an active truck serving the resident's area. A database trigger queues one proximity notice per resident and trip within 2 km; the app supports in-app updates and Expo push delivery. | Deploy the `deliver-proximity-notices` Edge Function, configure valid Expo/APNs/FCM push credentials, and install a new native development build. With a resident token registered, verify distance/ETA updates and an approaching-truck notice appears in-app and on the device. |
| **5** | Generate administrator reports showing completed collection trips, missed collections, and collector activity. | **Implemented in code; verification pending** | Admin Reports lists recent completed trips with route, collector, truck, and collected/missed/skipped totals, including completed trips with no submitted stop logs. Submitted stop logs and resident reports are also displayed. The current screen loads up to 30 recent trips and 50 recent stop logs. | Verify using a completed trip with submitted stop outcomes and one with no stop logs. Confirm missed/skipped outcomes and collector/route details appear. If administrators need to review older records beyond the current recent-record limits, add report date filters or pagination. |

## Deployment and validation checklist

For an existing Supabase project:

1. **Applied:** `supabase/migrations/20261130000200_allow_truck_location_replacement.sql`.
2. **Applied:** `supabase/migrations/20261130000300_use_database_clock_for_gps_samples.sql`.
3. **Applied:** `supabase/migrations/20261130000600_proximity_notifications.sql`.
4. **Pending:** Deploy `supabase/functions/deliver-proximity-notices` and configure Expo push credentials for the EAS project.
5. **Pending:** Install a new Android or iOS development build and verify active-trip GPS, resident proximity notifications, and admin collection reports end to end.

`supabase/schema.sql` is only for creating a **new, empty database**. Do not run it against the existing project after applying migrations; it creates database types and tables that already exist. The `user_role already exists` error is consistent with running this fresh-install script against an initialized database. It does not mean tables should be deleted. Continue using migrations for changes to the existing project.

## Verification performed in the repository

- `npx tsc --noEmit` - passed.
- `npx eslint src --fix=false --cache=false` - passed with no warnings.

Repository checks do not deploy the Edge Function, provision push credentials, or verify behavior on a physical device. Objective 3 still needs live GPS verification; objective 4 needs Edge Function deployment, push setup, and device verification; objective 5 still needs its connected-project acceptance check.
