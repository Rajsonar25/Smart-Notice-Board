import os
import shutil
import subprocess
import time
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv

try:
    import RPi.GPIO as GPIO  # type: ignore
except Exception:
    GPIO = None

ENV_LOCAL_PATH = os.path.join(os.path.dirname(__file__), ".env.local")
load_dotenv(dotenv_path=ENV_LOCAL_PATH)

DEVICE_ID = os.getenv("DEVICE_ID", "pi-node-01")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:3000")
POLL_INTERVAL_SECONDS = float(os.getenv("POLL_INTERVAL_SECONDS", "1"))
HEARTBEAT_INTERVAL_SECONDS = float(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "10"))
REQUEST_TIMEOUT_SECONDS = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "5"))
DETECTION_THRESHOLD = float(os.getenv("DETECTION_THRESHOLD", "1"))
DEBOUNCE_COUNT = int(os.getenv("DEBOUNCE_COUNT", "2"))
COOLDOWN_SECONDS = float(os.getenv("COOLDOWN_SECONDS", "20"))
MOTION_SENSOR_ENABLED = os.getenv("MOTION_SENSOR_ENABLED", "true").lower() == "true"
MOTION_SENSOR_MODE = os.getenv("MOTION_SENSOR_MODE", os.getenv("SENSOR_MODE", "mock")).lower()
MOTION_MOCK_VALUE = float(os.getenv("MOTION_MOCK_VALUE", "0"))
MOTION_SENSOR_PIN = int(os.getenv("MOTION_SENSOR_PIN", "27"))
MOTION_DETECTION_THRESHOLD = float(os.getenv("MOTION_DETECTION_THRESHOLD", "1"))
MOTION_IDLE_SECONDS = float(os.getenv("MOTION_IDLE_SECONDS", "30"))
ALERT_STATUS_POLL_SECONDS = float(os.getenv("ALERT_STATUS_POLL_SECONDS", "5"))
SCREEN_POWER_ENABLED = os.getenv("SCREEN_POWER_ENABLED", "true").lower() == "true"
SCREEN_ON_COMMAND = os.getenv("SCREEN_ON_COMMAND", "").strip()
SCREEN_OFF_COMMAND = os.getenv("SCREEN_OFF_COMMAND", "").strip()

SENSOR_MODE = os.getenv("SENSOR_MODE", "mock").lower()
MOCK_SENSOR_VALUE = float(os.getenv("MOCK_SENSOR_VALUE", "0"))
SENSOR_PIN = int(os.getenv("SENSOR_PIN", "17"))
BUZZER_PIN = int(os.getenv("BUZZER_PIN", "23"))
BUZZER_ENABLED = os.getenv("BUZZER_ENABLED", "false").lower() == "true"
IOT_DEVICE_KEY = os.getenv("IOT_DEVICE_KEY", "")


def gpio_module_available() -> bool:
    return GPIO is not None


def fire_gpio_enabled() -> bool:
    return gpio_module_available() and SENSOR_MODE == "gpio"


def motion_gpio_enabled() -> bool:
    return gpio_module_available() and MOTION_SENSOR_ENABLED and MOTION_SENSOR_MODE == "gpio"


def setup_gpio() -> None:
    if not (fire_gpio_enabled() or motion_gpio_enabled()):
        return

    GPIO.setmode(GPIO.BCM)
    if fire_gpio_enabled():
        GPIO.setup(SENSOR_PIN, GPIO.IN)
        GPIO.setup(BUZZER_PIN, GPIO.OUT)
        GPIO.output(BUZZER_PIN, GPIO.LOW)
    if motion_gpio_enabled():
        GPIO.setup(MOTION_SENSOR_PIN, GPIO.IN)


def cleanup_gpio() -> None:
    if not gpio_module_available():
        return
    GPIO.cleanup()


def read_fire_sensor_value() -> float:
    if fire_gpio_enabled():
        return float(GPIO.input(SENSOR_PIN))

    return MOCK_SENSOR_VALUE


def read_motion_sensor_value() -> float:
    if not MOTION_SENSOR_ENABLED:
        return 0.0
    if motion_gpio_enabled():
        return float(GPIO.input(MOTION_SENSOR_PIN))
    return MOTION_MOCK_VALUE


def trigger_buzzer_pattern() -> None:
    if not fire_gpio_enabled() or not BUZZER_ENABLED:
        return

    # Short burst alarm pattern for local alerting on confirmed fire detection.
    for _ in range(3):
        GPIO.output(BUZZER_PIN, GPIO.HIGH)
        time.sleep(0.2)
        GPIO.output(BUZZER_PIN, GPIO.LOW)
        time.sleep(0.15)


def post_json(path: str, payload: dict) -> None:
    headers = {}
    if IOT_DEVICE_KEY:
        headers["x-device-key"] = IOT_DEVICE_KEY

    requests.post(
        f"{BACKEND_URL}{path}",
        json=payload,
        timeout=REQUEST_TIMEOUT_SECONDS,
        headers=headers,
    )


def get_screen_command_candidates(power_on: bool) -> list[str]:
    if power_on and SCREEN_ON_COMMAND:
        return [SCREEN_ON_COMMAND]
    if not power_on and SCREEN_OFF_COMMAND:
        return [SCREEN_OFF_COMMAND]

    tvservice = shutil.which("tvservice")
    vcgencmd = shutil.which("vcgencmd")
    xset = shutil.which("xset")

    commands: list[str] = []
    if power_on:
        if tvservice:
            commands.append(f'"{tvservice}" -p')
        if vcgencmd:
            commands.append(f'"{vcgencmd}" display_power 1')
        if xset:
            commands.append(f'"{xset}" dpms force on')
    else:
        if tvservice:
            commands.append(f'"{tvservice}" -o')
        if vcgencmd:
            commands.append(f'"{vcgencmd}" display_power 0')
        if xset:
            commands.append(f'"{xset}" dpms force off')

    return commands


def set_screen_power(power_on: bool, reason: str) -> bool:
    if not SCREEN_POWER_ENABLED:
        return False

    commands = get_screen_command_candidates(power_on)
    if not commands:
        print(
            f"No screen power command available for state={'on' if power_on else 'off'}; skipping ({reason})"
        )
        return False

    for command in commands:
        try:
            completed = subprocess.run(
                command,
                shell=True,
                check=False,
                capture_output=True,
                text=True,
                timeout=15,
            )
        except Exception as exc:
            print(f"Screen power command error ({command}): {exc}")
            continue

        if completed.returncode == 0:
            print(f"Screen {'ON' if power_on else 'OFF'} ({reason})")
            return True

        stderr = (completed.stderr or "").strip()
        stdout = (completed.stdout or "").strip()
        detail = stderr or stdout or f"exit={completed.returncode}"
        print(f"Screen power command failed ({command}): {detail}")

    return False


def fetch_active_alert_mode() -> str | None:
    try:
        response = requests.get(
            f"{BACKEND_URL}/api/alerts/active",
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
        mode = str(payload.get("mode") or "normal").lower()
        return mode
    except requests.RequestException as exc:
        print(f"Alert status error: {exc}")
        return None


def post_heartbeat(sensor_value: float) -> None:
    payload = {
        "deviceId": DEVICE_ID,
        "sensorValue": sensor_value,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    try:
        post_json("/api/iot/heartbeat", payload)
    except requests.RequestException as exc:
        print(f"Heartbeat error: {exc}")


def post_fire_event(sensor_value: float, consecutive_hits: int) -> None:
    payload = {
        "deviceId": DEVICE_ID,
        "sensorValue": sensor_value,
        "rawPayload": {
            "consecutiveHits": consecutive_hits,
            "threshold": DETECTION_THRESHOLD,
            "sensorMode": SENSOR_MODE,
            "at": datetime.now(timezone.utc).isoformat(),
        },
    }

    try:
        post_json("/api/iot/fire-event", payload)
        print("Fire event posted successfully")
    except requests.RequestException as exc:
        print(f"Fire-event error: {exc}")


def main() -> None:
    print("Smart Notice Board Pi agent started")
    print(f"Device: {DEVICE_ID}")
    print(f"Backend: {BACKEND_URL}")
    print(f"Sensor mode: {SENSOR_MODE}")
    print(f"Threshold: {DETECTION_THRESHOLD}")
    print(f"Debounce count: {DEBOUNCE_COUNT}")
    print(f"Cooldown seconds: {COOLDOWN_SECONDS}")
    print(f"Motion enabled: {MOTION_SENSOR_ENABLED}")
    print(f"Motion mode: {MOTION_SENSOR_MODE}")
    print(f"Motion idle seconds: {MOTION_IDLE_SECONDS}")
    print(f"Screen power enabled: {SCREEN_POWER_ENABLED}")

    setup_gpio()

    consecutive_hits = 0
    last_heartbeat_at = 0.0
    last_fire_event_at = 0.0
    last_alert_status_at = 0.0
    last_motion_at = time.time()
    alert_force_on = False
    screen_is_on: bool | None = None
    last_motion_detected = False

    try:
        while True:
            now = time.time()
            sensor_value = read_fire_sensor_value()
            detected = sensor_value >= DETECTION_THRESHOLD
            motion_value = read_motion_sensor_value()
            motion_detected = motion_value >= MOTION_DETECTION_THRESHOLD if MOTION_SENSOR_ENABLED else False

            if motion_detected:
                last_motion_at = now

            if motion_detected != last_motion_detected:
                state = "detected" if motion_detected else "idle"
                print(f"[{datetime.now().isoformat()}] motion={state} value={motion_value}")
                last_motion_detected = motion_detected

            if (now - last_alert_status_at) >= ALERT_STATUS_POLL_SECONDS:
                active_mode = fetch_active_alert_mode()
                if active_mode is not None:
                    alert_force_on = active_mode in {"fire", "manual"}
                last_alert_status_at = now

            desired_screen_on = True
            screen_reason = "motion disabled"
            if MOTION_SENSOR_ENABLED:
                idle_seconds = now - last_motion_at
                desired_screen_on = idle_seconds < MOTION_IDLE_SECONDS or motion_detected
                screen_reason = "motion detected" if motion_detected else f"idle {idle_seconds:.1f}s"

            if alert_force_on:
                desired_screen_on = True
                screen_reason = "active alert override"

            if screen_is_on is None or screen_is_on != desired_screen_on:
                if set_screen_power(desired_screen_on, screen_reason):
                    screen_is_on = desired_screen_on
                elif screen_is_on is None:
                    screen_is_on = desired_screen_on

            if detected:
                consecutive_hits += 1
            else:
                consecutive_hits = 0

            cooldown_elapsed = (now - last_fire_event_at) >= COOLDOWN_SECONDS
            if consecutive_hits >= DEBOUNCE_COUNT and cooldown_elapsed:
                print(
                    f"[{datetime.now().isoformat()}] CONFIRMED FIRE DETECTION sensor={sensor_value} hits={consecutive_hits}"
                )
                trigger_buzzer_pattern()
                post_fire_event(sensor_value, consecutive_hits)
                last_fire_event_at = now
                consecutive_hits = 0

            if (now - last_heartbeat_at) >= HEARTBEAT_INTERVAL_SECONDS:
                post_heartbeat(sensor_value)
                last_heartbeat_at = now

            print(
                f"[{datetime.now().isoformat()}] sensor={sensor_value} detected={detected} hits={consecutive_hits} motion={motion_value} motion_detected={motion_detected} screen_on={screen_is_on} alert_override={alert_force_on}"
            )
            time.sleep(POLL_INTERVAL_SECONDS)
    finally:
        cleanup_gpio()


if __name__ == "__main__":
    main()
