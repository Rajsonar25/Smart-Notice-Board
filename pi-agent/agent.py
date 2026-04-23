import os
import subprocess
import time
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv

try:
    import RPi.GPIO as GPIO  # type: ignore
except Exception:
    GPIO = None

try:
    import adafruit_dht  # type: ignore
    import board  # type: ignore
except Exception:
    adafruit_dht = None
    board = None

ENV_LOCAL_PATH = os.path.join(os.path.dirname(__file__), ".env.local")
load_dotenv(dotenv_path=ENV_LOCAL_PATH)

DEVICE_ID = os.getenv("DEVICE_ID", "pi-node-01")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:3000")
IOT_DEVICE_KEY = os.getenv("IOT_DEVICE_KEY", "")
REQUEST_TIMEOUT_SECONDS = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "5"))
POLL_INTERVAL_SECONDS = float(os.getenv("POLL_INTERVAL_SECONDS", "1"))
HEARTBEAT_INTERVAL_SECONDS = float(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "8"))
DEBOUNCE_COUNT = int(os.getenv("DEBOUNCE_COUNT", "2"))

RUN_MODE = os.getenv("RUN_MODE", "gpio").strip().lower()

SMOKE_ENABLED = os.getenv("SMOKE_ENABLED", "true").lower() == "true"
SMOKE_PIN = int(os.getenv("SMOKE_PIN", "17"))
SMOKE_ACTIVE_STATE = int(os.getenv("SMOKE_ACTIVE_STATE", "1"))
SMOKE_MOCK = os.getenv("SMOKE_MOCK", "false").lower() == "true"

DHT_ENABLED = os.getenv("DHT_ENABLED", "true").lower() == "true"
DHT_TYPE = os.getenv("DHT_TYPE", "DHT11").strip().upper()
DHT_PIN = int(os.getenv("DHT_PIN", "4"))
FIRE_TEMP_THRESHOLD_C = float(os.getenv("FIRE_TEMP_THRESHOLD_C", "50"))
DHT_READ_INTERVAL_SECONDS = float(os.getenv("DHT_READ_INTERVAL_SECONDS", "2"))
DHT_MOCK_TEMP_C = float(os.getenv("DHT_MOCK_TEMP_C", "30"))

BUZZER_ENABLED = os.getenv("BUZZER_ENABLED", "true").lower() == "true"
BUZZER_PIN = int(os.getenv("BUZZER_PIN", "23"))
BUZZER_ACTIVE_STATE = int(os.getenv("BUZZER_ACTIVE_STATE", "1"))

ULTRASONIC_ENABLED = os.getenv("ULTRASONIC_ENABLED", "true").lower() == "true"
ULTRASONIC_TRIGGER_PIN = int(os.getenv("ULTRASONIC_TRIGGER_PIN", "5"))
ULTRASONIC_ECHO_PIN = int(os.getenv("ULTRASONIC_ECHO_PIN", "6"))
ULTRASONIC_PRESENCE_DISTANCE_CM = float(os.getenv("ULTRASONIC_PRESENCE_DISTANCE_CM", "120"))
ULTRASONIC_READ_INTERVAL_SECONDS = float(os.getenv("ULTRASONIC_READ_INTERVAL_SECONDS", "0.3"))
ULTRASONIC_TIMEOUT_SECONDS = float(os.getenv("ULTRASONIC_TIMEOUT_SECONDS", "0.03"))
ULTRASONIC_MOCK_DISTANCE_CM = float(os.getenv("ULTRASONIC_MOCK_DISTANCE_CM", "200"))

SCREEN_ENABLED = os.getenv("SCREEN_ENABLED", "true").lower() == "true"
SCREEN_OFF_DELAY_SECONDS = float(os.getenv("SCREEN_OFF_DELAY_SECONDS", "30"))
SCREEN_ON_COMMAND = os.getenv("SCREEN_ON_COMMAND", "vcgencmd display_power 1")
SCREEN_OFF_COMMAND = os.getenv("SCREEN_OFF_COMMAND", "vcgencmd display_power 0")


DHT_SENSOR = None
LAST_DHT_READ_AT = 0.0
LAST_DHT_TEMP_HUM: tuple[float | None, float | None] = (None, None)
LAST_ULTRASONIC_READ_AT = 0.0
LAST_ULTRASONIC_DISTANCE_CM: float | None = None


def gpio_available() -> bool:
    return GPIO is not None


def require_gpio() -> None:
    if RUN_MODE != "gpio":
        return
    if not gpio_available():
        raise RuntimeError("GPIO mode enabled but RPi.GPIO is unavailable")


def setup_gpio() -> None:
    if RUN_MODE != "gpio":
        return

    require_gpio()
    try:
        GPIO.setwarnings(False)
        GPIO.setmode(GPIO.BCM)
        if SMOKE_ENABLED:
            GPIO.setup(SMOKE_PIN, GPIO.IN, pull_up_down=GPIO.PUD_DOWN)
        if BUZZER_ENABLED:
            GPIO.setup(BUZZER_PIN, GPIO.OUT, initial=GPIO.LOW)
        if ULTRASONIC_ENABLED:
            GPIO.setup(ULTRASONIC_TRIGGER_PIN, GPIO.OUT, initial=GPIO.LOW)
            GPIO.setup(ULTRASONIC_ECHO_PIN, GPIO.IN, pull_up_down=GPIO.PUD_DOWN)
    except RuntimeError as exc:
        raise RuntimeError(
            "GPIO initialization failed. On Raspberry Pi 5 use apt package python3-rpi-lgpio; "
            f"original error: {exc}"
        ) from exc


def cleanup_gpio() -> None:
    if gpio_available() and RUN_MODE == "gpio":
        GPIO.cleanup()


def get_board_pin(bcm_pin: int):
    if board is None:
        return None
    return getattr(board, f"D{bcm_pin}", None)


def setup_dht() -> None:
    global DHT_SENSOR

    if not DHT_ENABLED:
        return
    if RUN_MODE == "mock":
        return
    if DHT_TYPE not in {"DHT11", "DHT22"}:
        print(f"Unsupported DHT_TYPE={DHT_TYPE}; disabling DHT")
        return

    if adafruit_dht is None or board is None:
        print("DHT libraries unavailable; disabling DHT")
        return

    pin_obj = get_board_pin(DHT_PIN)
    if pin_obj is None:
        print(f"BCM DHT pin {DHT_PIN} is unavailable in board mapping; disabling DHT")
        return

    try:
        if DHT_TYPE == "DHT22":
            DHT_SENSOR = adafruit_dht.DHT22(pin_obj, use_pulseio=False)
        else:
            DHT_SENSOR = adafruit_dht.DHT11(pin_obj, use_pulseio=False)
    except Exception as exc:
        print(f"Failed to initialize DHT: {exc}")
        DHT_SENSOR = None


def cleanup_dht() -> None:
    global DHT_SENSOR
    if DHT_SENSOR is None:
        return
    try:
        DHT_SENSOR.exit()
    except Exception:
        pass
    DHT_SENSOR = None


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def read_smoke_detected() -> bool:
    if not SMOKE_ENABLED:
        return False
    if RUN_MODE == "mock":
        return SMOKE_MOCK
    require_gpio()
    return int(GPIO.input(SMOKE_PIN)) == SMOKE_ACTIVE_STATE


def read_dht() -> tuple[float | None, float | None]:
    global LAST_DHT_READ_AT
    global LAST_DHT_TEMP_HUM

    if not DHT_ENABLED:
        return (None, None)

    if RUN_MODE == "mock":
        return (DHT_MOCK_TEMP_C, None)

    if DHT_SENSOR is None:
        return LAST_DHT_TEMP_HUM

    now = time.time()
    if now - LAST_DHT_READ_AT < DHT_READ_INTERVAL_SECONDS:
        return LAST_DHT_TEMP_HUM

    try:
        temp = DHT_SENSOR.temperature
        humidity = DHT_SENSOR.humidity
        LAST_DHT_TEMP_HUM = (
            float(temp) if temp is not None else None,
            float(humidity) if humidity is not None else None,
        )
    except RuntimeError:
        pass
    except Exception as exc:
        print(f"DHT read error: {exc}")

    LAST_DHT_READ_AT = now
    return LAST_DHT_TEMP_HUM


def is_fire_detected(temp_c: float | None) -> bool:
    if temp_c is None:
        return False
    return temp_c >= FIRE_TEMP_THRESHOLD_C


def set_buzzer(on: bool) -> None:
    if not BUZZER_ENABLED:
        return
    if RUN_MODE != "gpio":
        return
    require_gpio()
    high = GPIO.HIGH if BUZZER_ACTIVE_STATE == 1 else GPIO.LOW
    low = GPIO.LOW if BUZZER_ACTIVE_STATE == 1 else GPIO.HIGH
    GPIO.output(BUZZER_PIN, high if on else low)


def read_ultrasonic_distance_cm() -> float | None:
    global LAST_ULTRASONIC_READ_AT
    global LAST_ULTRASONIC_DISTANCE_CM

    if not ULTRASONIC_ENABLED:
        return None

    if RUN_MODE == "mock":
        return ULTRASONIC_MOCK_DISTANCE_CM

    require_gpio()

    now = time.time()
    if now - LAST_ULTRASONIC_READ_AT < ULTRASONIC_READ_INTERVAL_SECONDS:
        return LAST_ULTRASONIC_DISTANCE_CM

    timeout_at = now + ULTRASONIC_TIMEOUT_SECONDS

    GPIO.output(ULTRASONIC_TRIGGER_PIN, GPIO.LOW)
    time.sleep(0.0002)
    GPIO.output(ULTRASONIC_TRIGGER_PIN, GPIO.HIGH)
    time.sleep(0.00001)
    GPIO.output(ULTRASONIC_TRIGGER_PIN, GPIO.LOW)

    pulse_start = time.time()
    while GPIO.input(ULTRASONIC_ECHO_PIN) == 0:
        pulse_start = time.time()
        if pulse_start >= timeout_at:
            LAST_ULTRASONIC_READ_AT = time.time()
            LAST_ULTRASONIC_DISTANCE_CM = None
            return None

    pulse_end = time.time()
    timeout_at = pulse_end + ULTRASONIC_TIMEOUT_SECONDS
    while GPIO.input(ULTRASONIC_ECHO_PIN) == 1:
        pulse_end = time.time()
        if pulse_end >= timeout_at:
            LAST_ULTRASONIC_READ_AT = time.time()
            LAST_ULTRASONIC_DISTANCE_CM = None
            return None

    pulse_duration = pulse_end - pulse_start
    distance_cm = pulse_duration * 17150.0
    LAST_ULTRASONIC_DISTANCE_CM = round(distance_cm, 2)
    LAST_ULTRASONIC_READ_AT = time.time()
    return LAST_ULTRASONIC_DISTANCE_CM


def is_presence_detected(distance_cm: float | None) -> bool:
    if distance_cm is None:
        return False
    return distance_cm <= ULTRASONIC_PRESENCE_DISTANCE_CM


def run_screen_command(command: str, label: str) -> bool:
    try:
        subprocess.run(command, shell=True, check=True, timeout=5)
        print(f"Screen {label} command executed")
        return True
    except Exception as exc:
        print(f"Screen {label} command failed: {exc}")
        return False


def set_screen_power(should_be_on: bool, current_state: bool) -> bool:
    if not SCREEN_ENABLED:
        return current_state
    if should_be_on == current_state:
        return current_state

    cmd = SCREEN_ON_COMMAND if should_be_on else SCREEN_OFF_COMMAND
    label = "ON" if should_be_on else "OFF"
    if run_screen_command(cmd, label):
        return should_be_on
    return current_state


def post_json(path: str, payload: dict) -> None:
    headers = {}
    if IOT_DEVICE_KEY:
        headers["x-device-key"] = IOT_DEVICE_KEY

    response = requests.post(
        f"{BACKEND_URL}{path}",
        json=payload,
        timeout=REQUEST_TIMEOUT_SECONDS,
        headers=headers,
    )
    if response.status_code >= 400:
        detail = (response.text or "").strip()
        raise requests.HTTPError(
            f"POST {path} failed status={response.status_code} body={detail}",
            response=response,
        )


def post_heartbeat(emergency_type: str | None, temp_c: float | None, humidity: float | None, smoke: bool) -> None:
    sensor_value = 1 if emergency_type else 0
    payload = {
        "deviceId": DEVICE_ID,
        "sensorValue": sensor_value,
        "timestamp": now_iso(),
        "rawPayload": {
            "emergencyType": emergency_type,
            "temperatureC": temp_c,
            "humidity": humidity,
            "smokeDetected": smoke,
            "fireDetected": emergency_type == "fire",
        },
    }
    try:
        post_json("/api/iot/heartbeat", payload)
    except requests.RequestException as exc:
        print(f"Heartbeat error: {exc}")


def post_emergency_event(emergency_type: str, temp_c: float | None, humidity: float | None, smoke: bool) -> None:
    label = "FIRE EMERGENCY" if emergency_type == "fire" else "SMOKE EMERGENCY"
    payload = {
        "deviceId": DEVICE_ID,
        "sensorValue": 1,
        "rawPayload": {
            "emergencyType": emergency_type,
            "emergencyLabel": label,
            "temperatureC": temp_c,
            "humidity": humidity,
            "smokeDetected": smoke,
            "fireDetected": emergency_type == "fire",
            "at": now_iso(),
        },
    }
    try:
        post_json("/api/iot/fire-event", payload)
        print(f"Emergency posted: {label}")
    except requests.RequestException as exc:
        print(f"Emergency event error: {exc}")


def choose_emergency_type(temp_c: float | None, smoke_detected: bool) -> str | None:
    if is_fire_detected(temp_c):
        return "fire"
    if smoke_detected:
        return "smoke"
    return None


def main() -> None:
    print("Basic Smart Notice Board Pi agent started")
    print(f"Device: {DEVICE_ID}")
    print(f"Backend: {BACKEND_URL}")
    print(f"Run mode: {RUN_MODE}")
    print(f"Smoke: enabled={SMOKE_ENABLED} pin={SMOKE_PIN}")
    print(f"DHT: enabled={DHT_ENABLED} type={DHT_TYPE} pin={DHT_PIN} fire_temp_threshold={FIRE_TEMP_THRESHOLD_C}")
    print(f"Buzzer: enabled={BUZZER_ENABLED} pin={BUZZER_PIN}")
    print("Buzzer note: for a 5V 2-pin buzzer, use a transistor driver; do not power directly from GPIO")
    print(
        "Ultrasonic: "
        f"enabled={ULTRASONIC_ENABLED} trigger_pin={ULTRASONIC_TRIGGER_PIN} echo_pin={ULTRASONIC_ECHO_PIN} "
        f"presence_distance_cm={ULTRASONIC_PRESENCE_DISTANCE_CM}"
    )
    print(f"Screen control: enabled={SCREEN_ENABLED} off_delay_seconds={SCREEN_OFF_DELAY_SECONDS}")

    setup_gpio()
    setup_dht()

    active_emergency: str | None = None
    candidate_emergency: str | None = None
    candidate_count = 0
    last_heartbeat_at = 0.0
    last_presence_at = time.time()
    screen_is_on = True

    try:
        while True:
            smoke_detected = read_smoke_detected()
            temp_c, humidity = read_dht()
            distance_cm = read_ultrasonic_distance_cm()
            presence_detected = is_presence_detected(distance_cm)
            current_emergency = choose_emergency_type(temp_c, smoke_detected)

            if current_emergency == candidate_emergency:
                candidate_count += 1
            else:
                candidate_emergency = current_emergency
                candidate_count = 1

            confirmed_emergency = active_emergency
            if candidate_count >= DEBOUNCE_COUNT:
                confirmed_emergency = candidate_emergency

            if confirmed_emergency != active_emergency:
                active_emergency = confirmed_emergency
                if active_emergency:
                    set_buzzer(True)
                    post_emergency_event(active_emergency, temp_c, humidity, smoke_detected)
                else:
                    set_buzzer(False)
                    post_heartbeat(None, temp_c, humidity, smoke_detected)
                    print("Emergency cleared; display will return to normal")

            set_buzzer(active_emergency is not None)

            now = time.time()
            if presence_detected:
                last_presence_at = now

            keep_screen_on = presence_detected or active_emergency is not None
            if not keep_screen_on and (now - last_presence_at) < SCREEN_OFF_DELAY_SECONDS:
                keep_screen_on = True

            screen_is_on = set_screen_power(keep_screen_on, screen_is_on)
            if now - last_heartbeat_at >= HEARTBEAT_INTERVAL_SECONDS:
                post_heartbeat(active_emergency, temp_c, humidity, smoke_detected)
                last_heartbeat_at = now

            print(
                f"[{datetime.now().isoformat()}] temp_c={temp_c} humidity={humidity} "
                f"smoke={smoke_detected} distance_cm={distance_cm} presence={presence_detected} "
                f"screen_on={screen_is_on} emergency={active_emergency}"
            )
            time.sleep(POLL_INTERVAL_SECONDS)
    finally:
        set_buzzer(False)
        cleanup_dht()
        cleanup_gpio()


if __name__ == "__main__":
    main()
