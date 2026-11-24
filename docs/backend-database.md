# Backend Data Model (Viva Notes)

This project uses Supabase (Postgres). The schema is defined by SQL migrations under admin-web/supabase/migrations.

## Main tables (observed from code usage)

### profiles
- id
- role (admin, teacher)
- display_name

Dashboard login requires `role = admin`. The `teacher` role remains supported by role-protected API operations where allowed.

### admin_approval_requests
- id
- user_id (unique reference to auth.users)
- email
- display_name
- status (pending, approved, rejected)
- reviewed_by
- reviewed_at
- created_at

This table is created by migration `007_admin_approval_requests.sql`. It is managed server-side with the Supabase service role. The service role has explicit grants and a matching RLS policy.

### notices
- id
- title
- content
- attachments (JSON metadata for uploaded files)
- notice_type and image_url (legacy image compatibility fields)
- start_at
- end_at
- target_years
- target_board_ids
- priority
- sender_name
- is_active
- created_by
- created_at
- updated_at

Notice files are stored in the public Supabase Storage bucket `notice-attachments`. New notice forms support up to 10 image/document attachments per notice, with a 10 MB per-file limit. `notice_type` and `image_url` remain for older notices and hardware display compatibility.

### alerts
- id
- alert_type (fire, manual)
- message
- is_active
- created_by (for manual)
- source_device_id (for fire)
- resolved_at
- resolved_by
- created_at

### boards
- board_id
- name
- location
- status (online/offline)
- last_seen
- last_ip
- metadata
- updated_at

### iot_device_status
- device_id
- last_sensor_value
- last_seen_at
- last_fire_at
- last_payload
- updated_at

### fire_logs
- device_id
- sensor_value
- status
- raw_payload
- detected_at

### notifications
- type
- severity
- board_id
- message
- payload
- delivered_channels
- created_at

## Viva short answers

- Why store raw_payload? For debugging and future analytics.
- Why target_board_ids and target_years? One notice system serves multiple classrooms.
- Why store approval requests? Teachers can request access without opening Supabase, while the superadmin retains approval control.
