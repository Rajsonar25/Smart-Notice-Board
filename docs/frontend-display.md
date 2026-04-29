# Frontend: Display Pages (Viva Notes)

## Purpose

Display pages are meant for classroom TVs or hallway screens. They show:
- Normal notices (by year and board)
- Emergency screens during alerts

## Entry points

- Default display: /display
- Board-specific display: /display/<boardId>

## How display selects a board

Priority order:
1) Query string ?board=<id>
2) Path parameter /display/<boardId>
3) Default board ID: main-board

## Display modes

1) Normal mode
- Shows notices
- Filters by student year (2, 3, 4)
- Highlights higher priority or deadline notices
- Auto-scrolls the notice list

2) Fire alert mode
- Full-screen red emergency view
- Shows alert message and time

3) Manual emergency mode
- Full-screen amber emergency view
- Shows alert message and time

## Backend communication

- Polls /api/alerts/active every 1 second.
- Sends /api/boards/register on load.
- Sends /api/boards/heartbeat every 5 seconds.

## Auto-scroll logic

- Scrolls notice list slowly.
- Pauses auto-scroll on manual interaction.

## Viva short answers

- Why register and heartbeat? To track which screens are online.
- Why year filter? Different boards can show different year notices.
