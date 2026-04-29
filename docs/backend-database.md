# Backend Data Model (Viva Notes)

This project uses Supabase (Postgres). The schema is defined by SQL migrations under admin-web/supabase/migrations.

## Main tables (observed from code usage)

### profiles
- id
- role (admin, teacher)
- display_name

### notices
- id
- title
- content
- notice_type (text, image)
- image_url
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
