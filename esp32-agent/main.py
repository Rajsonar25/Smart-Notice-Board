"""MicroPython firmware for the ESP32 Smart Notice Board agent."""

# pyright: reportMissingImports=false, reportMissingModuleSource=false

try:
    import ujson as json
except ImportError:
    import json

import network
import socket
import time

from machine import ADC, Pin, time_pulse_us

try:
    import ussl as ssl
except ImportError:
    try:
        import ssl
    except ImportError:
        ssl = None

try:
    import dht
except ImportError:
    dht = None


DEVICE_ID = "esp32-node-01"
# Use the deployed backend URL for production devices
BACKEND_URL = "https://smart-notice-board-kohl.vercel.app"
# Default device key used by deployed backend (override before flashing if needed)
IOT_DEVICE_KEY = "smartnoticeboardkey"

WIFI_SSID = ""
WIFI_PASSWORD = ""
WIFI_CONNECT_TIMEOUT_SECONDS = 20
REQUEST_TIMEOUT_SECONDS = 5

POLL_INTERVAL_SECONDS = 1
HEARTBEAT_INTERVAL_SECONDS = 1
DEBOUNCE_COUNT = 2

SMOKE_ENABLED = True
SMOKE_INPUT_TYPE = "analog"  # analog, digital, mock
SMOKE_PIN = 34
SMOKE_ACTIVE_STATE = 1
SMOKE_ANALOG_THRESHOLD = 1800
SMOKE_MOCK = False

DHT_ENABLED = True
DHT_TYPE = "DHT11"  # DHT11 or DHT22
DHT_PIN = 4
FIRE_TEMP_THRESHOLD_C = 36
DHT_READ_INTERVAL_SECONDS = 2
DHT_MOCK_TEMP_C = 30

BUZZER_ENABLED = True
BUZZER_PIN = 23
BUZZER_ACTIVE_STATE = 1

ULTRASONIC_ENABLED = True
ULTRASONIC_TRIGGER_PIN = 5
ULTRASONIC_ECHO_PIN = 18
ULTRASONIC_PRESENCE_DISTANCE_CM = 120
ULTRASONIC_TIMEOUT_US = 30000
ULTRASONIC_READ_INTERVAL_SECONDS = 0.3
ULTRASONIC_MOCK_DISTANCE_CM = 200

SCREEN_ENABLED = True
SCREEN_OFF_DELAY_SECONDS = 30
SCREEN_RELAY_PIN = -1
SCREEN_RELAY_ACTIVE_STATE = 1

BOARD_TYPE = "esp32"
FIRMWARE_NAME = "smart-notice-board-esp32"


wifi = None
smoke_input = None
smoke_adc = None
buzzer = None
screen_relay = None
ultrasonic_trigger = None
ultrasonic_echo = None
_dht_sensor = None
_last_dht_read_at = 0
_last_dht_temp_hum = (None, None)
_last_ultrasonic_read_at = 0
_last_ultrasonic_distance_cm = None


def now_iso():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def warn_if_backend_is_localhost():
    if BACKEND_URL.startswith("http://localhost") or BACKEND_URL.startswith("https://localhost"):
        print("Warning: BACKEND_URL uses localhost. The ESP32 must use your laptop IP or a deployed URL.")
    if BACKEND_URL.startswith("http://127.0.0.1") or BACKEND_URL.startswith("https://127.0.0.1"):
        print("Warning: BACKEND_URL uses 127.0.0.1. The ESP32 cannot reach its own loopback address.")


def connect_wifi():
    global wifi

    if not WIFI_SSID:
        raise RuntimeError("WIFI_SSID is empty")

    wlan = network.WLAN(network.STA_IF)
    wlan.active(True)
    if not wlan.isconnected():
        print("Connecting to Wi-Fi...")
        wlan.connect(WIFI_SSID, WIFI_PASSWORD)
        start_ms = time.ticks_ms()
        timeout_ms = int(WIFI_CONNECT_TIMEOUT_SECONDS * 1000)
        while not wlan.isconnected():
            if time.ticks_diff(time.ticks_ms(), start_ms) >= timeout_ms:
                raise RuntimeError("Wi-Fi connection timed out")
            time.sleep_ms(250)

    wifi = wlan
    print("Wi-Fi connected", wlan.ifconfig())
    return wlan


def setup_hardware():
    global smoke_input
    global smoke_adc
    global buzzer
    global screen_relay
    global ultrasonic_trigger
    global ultrasonic_echo

    if SMOKE_ENABLED:
        smoke_input = Pin(SMOKE_PIN, Pin.IN)
        if SMOKE_INPUT_TYPE == "analog":
            smoke_adc = ADC(Pin(SMOKE_PIN))
            if hasattr(smoke_adc, "atten"):
                smoke_adc.atten(ADC.ATTN_11DB)
            if hasattr(smoke_adc, "width"):
                smoke_adc.width(ADC.WIDTH_12BIT)

    if BUZZER_ENABLED:
        buzzer = Pin(BUZZER_PIN, Pin.OUT)
        set_output(buzzer, False, BUZZER_ACTIVE_STATE)

    if SCREEN_ENABLED and SCREEN_RELAY_PIN >= 0:
        screen_relay = Pin(SCREEN_RELAY_PIN, Pin.OUT)
        set_output(screen_relay, False, SCREEN_RELAY_ACTIVE_STATE)

    if ULTRASONIC_ENABLED:
        ultrasonic_trigger = Pin(ULTRASONIC_TRIGGER_PIN, Pin.OUT)
        ultrasonic_echo = Pin(ULTRASONIC_ECHO_PIN, Pin.IN)
        ultrasonic_trigger.off()


def setup_dht_sensor():
    global _dht_sensor

    if not DHT_ENABLED or dht is None:
        return

    if DHT_TYPE == "DHT22":
        _dht_sensor = dht.DHT22(Pin(DHT_PIN))
    else:
        _dht_sensor = dht.DHT11(Pin(DHT_PIN))


def set_output(pin_obj, on, active_state):
    if pin_obj is None:
        return
    if active_state == 1:
        pin_obj.value(1 if on else 0)
    else:
        pin_obj.value(0 if on else 1)


def read_smoke_raw():
    if not SMOKE_ENABLED:
        return None

    if SMOKE_INPUT_TYPE == "mock":
        return 1 if SMOKE_MOCK else 0

    if SMOKE_INPUT_TYPE == "analog" and smoke_adc is not None:
        return smoke_adc.read()

    if smoke_input is None:
        return None

    return smoke_input.value()


def smoke_detected_from_raw(smoke_raw):
    if smoke_raw is None:
        return False

    if SMOKE_INPUT_TYPE == "analog":
        return smoke_raw >= SMOKE_ANALOG_THRESHOLD

    return smoke_raw == SMOKE_ACTIVE_STATE


def read_dht():
    global _last_dht_read_at
    global _last_dht_temp_hum

    if not DHT_ENABLED:
        return (None, None)

    if DHT_TYPE not in ("DHT11", "DHT22"):
        return (None, None)

    if dht is None:
        return (None, None)

    now_ms = time.ticks_ms()
    interval_ms = int(DHT_READ_INTERVAL_SECONDS * 1000)
    if time.ticks_diff(now_ms, _last_dht_read_at) < interval_ms:
        return _last_dht_temp_hum

    if _dht_sensor is None:
        return _last_dht_temp_hum

    try:
        _dht_sensor.measure()
        temperature_c = _dht_sensor.temperature()
        humidity = _dht_sensor.humidity()
        _last_dht_temp_hum = (
            float(temperature_c) if temperature_c is not None else None,
            float(humidity) if humidity is not None else None,
        )
    except Exception as exc:
        print("DHT read error:", exc)

    _last_dht_read_at = now_ms
    return _last_dht_temp_hum


def read_ultrasonic_distance_cm():
    global _last_ultrasonic_read_at
    global _last_ultrasonic_distance_cm

    if not ULTRASONIC_ENABLED:
        return None

    if ULTRASONIC_MOCK_DISTANCE_CM is not None and ULTRASONIC_MOCK_DISTANCE_CM < 0:
        return None

    now_ms = time.ticks_ms()
    interval_ms = int(ULTRASONIC_READ_INTERVAL_SECONDS * 1000)
    if time.ticks_diff(now_ms, _last_ultrasonic_read_at) < interval_ms:
        return _last_ultrasonic_distance_cm

    if ultrasonic_trigger is None or ultrasonic_echo is None:
        return _last_ultrasonic_distance_cm

    ultrasonic_trigger.off()
    time.sleep_us(2)
    ultrasonic_trigger.on()
    time.sleep_us(10)
    ultrasonic_trigger.off()

    try:
        pulse_us = time_pulse_us(ultrasonic_echo, 1, ULTRASONIC_TIMEOUT_US)
    except Exception as exc:
        print("Ultrasonic read error:", exc)
        _last_ultrasonic_distance_cm = None
        _last_ultrasonic_read_at = now_ms
        return None

    _last_ultrasonic_read_at = now_ms
    if pulse_us < 0:
        _last_ultrasonic_distance_cm = None
        return None

    _last_ultrasonic_distance_cm = round((pulse_us * 0.0343) / 2.0, 2)
    return _last_ultrasonic_distance_cm


def is_presence_detected(distance_cm):
    if distance_cm is None:
        return False
    return distance_cm <= ULTRASONIC_PRESENCE_DISTANCE_CM


def is_fire_detected(temp_c):
    if temp_c is None:
        return False
    return temp_c >= FIRE_TEMP_THRESHOLD_C


def choose_emergency_type(temp_c, smoke_detected):
    if is_fire_detected(temp_c):
        return "fire"
    if smoke_detected:
        return "smoke"
    return None


def parse_url(url):
    is_https = False
    clean = url.strip()
    if clean.startswith("https://"):
        is_https = True
        clean = clean[8:]
    elif clean.startswith("http://"):
        clean = clean[7:]

    if "/" in clean:
        host_part, path_part = clean.split("/", 1)
        path = "/" + path_part
    else:
        host_part = clean
        path = "/"

    if ":" in host_part:
        host, port_text = host_part.rsplit(":", 1)
        port = int(port_text)
    else:
        host = host_part
        port = 443 if is_https else 80

    return is_https, host, port, path


def normalize_base_url(base_url):
    if base_url.endswith("/"):
        return base_url[:-1]
    return base_url


def post_json(path, payload):
    base_url = normalize_base_url(BACKEND_URL)
    is_https, host, port, _ = parse_url(base_url)
    url = base_url + path
    _, _, _, request_path = parse_url(url)

    body = json.dumps(payload).encode()
    header_lines = [
        "POST %s HTTP/1.1" % request_path,
        "Host: %s" % host,
        "User-Agent: %s" % FIRMWARE_NAME,
        "Content-Type: application/json",
        "Content-Length: %d" % len(body),
        "Connection: close",
    ]
    if IOT_DEVICE_KEY:
        header_lines.append("x-device-key: %s" % IOT_DEVICE_KEY)

    request = ("\r\n".join(header_lines) + "\r\n\r\n").encode() + body

    addr = socket.getaddrinfo(host, port)[0][-1]
    sock = socket.socket()
    sock.settimeout(REQUEST_TIMEOUT_SECONDS)

    try:
        sock.connect(addr)
        if is_https:
            if ssl is None:
                raise RuntimeError("HTTPS backend requested but SSL support is unavailable")
            try:
                sock = ssl.wrap_socket(sock, server_hostname=host)
            except TypeError:
                sock = ssl.wrap_socket(sock)

        sock.sendall(request)
        response = sock.recv(128)
        if response:
            parts = response.split()
            if len(parts) >= 2:
                status = int(parts[1])
                if status >= 400:
                    raise RuntimeError("POST %s failed with status %d" % (path, status))
    finally:
        try:
            sock.close()
        except Exception:
            pass


def post_heartbeat(emergency_type, temp_c, humidity, smoke_detected, smoke_raw, distance_cm, presence_detected, screen_on):
    payload = {
        "deviceId": DEVICE_ID,
        "sensorValue": 1 if emergency_type else 0,
        "timestamp": now_iso(),
        "rawPayload": {
            "boardType": BOARD_TYPE,
            "emergencyType": emergency_type,
            "temperatureC": temp_c,
            "humidity": humidity,
            "smokeRaw": smoke_raw,
            "smokeThreshold": SMOKE_ANALOG_THRESHOLD,
            "smokeDetected": smoke_detected,
            "fireDetected": emergency_type == "fire",
            "ultrasonicDistanceCm": distance_cm,
            "presenceDetected": presence_detected,
            "screenOn": screen_on,
            "firmware": FIRMWARE_NAME,
        },
    }

    try:
        post_json("/api/iot/heartbeat", payload)
    except Exception as exc:
        print("Heartbeat error:", exc)


def post_emergency_event(emergency_type, temp_c, humidity, smoke_detected, smoke_raw, distance_cm, presence_detected, screen_on):
    label = "FIRE EMERGENCY" if emergency_type == "fire" else "SMOKE EMERGENCY"
    payload = {
        "deviceId": DEVICE_ID,
        "sensorValue": 1,
        "rawPayload": {
            "boardType": BOARD_TYPE,
            "emergencyType": emergency_type,
            "emergencyLabel": label,
            "temperatureC": temp_c,
            "humidity": humidity,
            "smokeRaw": smoke_raw,
            "smokeThreshold": SMOKE_ANALOG_THRESHOLD,
            "smokeDetected": smoke_detected,
            "fireDetected": emergency_type == "fire",
            "ultrasonicDistanceCm": distance_cm,
            "presenceDetected": presence_detected,
            "screenOn": screen_on,
            "at": now_iso(),
            "firmware": FIRMWARE_NAME,
        },
    }

    try:
        post_json("/api/iot/fire-event", payload)
        print("Emergency posted:", label)
    except Exception as exc:
        print("Emergency event error:", exc)


def set_buzzer(on):
    if not BUZZER_ENABLED or buzzer is None:
        return
    set_output(buzzer, on, BUZZER_ACTIVE_STATE)


def set_screen_power(on):
    if not SCREEN_ENABLED or screen_relay is None:
        return
    set_output(screen_relay, on, SCREEN_RELAY_ACTIVE_STATE)


def main():
    print("Smart Notice Board ESP32 agent started")
    print("Device:", DEVICE_ID)
    print("Backend:", BACKEND_URL)
    print("Smoke: enabled=%s input_type=%s pin=%s" % (SMOKE_ENABLED, SMOKE_INPUT_TYPE, SMOKE_PIN))
    print("DHT: enabled=%s type=%s pin=%s" % (DHT_ENABLED, DHT_TYPE, DHT_PIN))
    print("Buzzer: enabled=%s pin=%s" % (BUZZER_ENABLED, BUZZER_PIN))
    print("Ultrasonic: enabled=%s trigger_pin=%s echo_pin=%s" % (ULTRASONIC_ENABLED, ULTRASONIC_TRIGGER_PIN, ULTRASONIC_ECHO_PIN))
    print("Screen relay: enabled=%s pin=%s" % (SCREEN_ENABLED, SCREEN_RELAY_PIN))

    warn_if_backend_is_localhost()
    connect_wifi()
    setup_hardware()
    setup_dht_sensor()

    active_emergency = None
    candidate_emergency = None
    candidate_count = 0
    last_heartbeat_at = time.ticks_ms()
    last_presence_at = time.ticks_ms()
    screen_is_on = True

    heartbeat_interval_ms = int(HEARTBEAT_INTERVAL_SECONDS * 1000)
    screen_off_delay_ms = int(SCREEN_OFF_DELAY_SECONDS * 1000)
    poll_interval_ms = int(POLL_INTERVAL_SECONDS * 1000)

    while True:
        smoke_raw = read_smoke_raw()
        smoke_detected = smoke_detected_from_raw(smoke_raw)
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
                post_emergency_event(active_emergency, temp_c, humidity, smoke_detected, smoke_raw, distance_cm, presence_detected, screen_is_on)
            else:
                set_buzzer(False)
                post_heartbeat(None, temp_c, humidity, smoke_detected, smoke_raw, distance_cm, presence_detected, screen_is_on)
                print("Emergency cleared; display returns to normal")

        set_buzzer(active_emergency is not None)

        now_ms = time.ticks_ms()
        if presence_detected:
            last_presence_at = now_ms

        keep_screen_on = presence_detected or active_emergency is not None
        if not keep_screen_on and time.ticks_diff(now_ms, last_presence_at) < screen_off_delay_ms:
            keep_screen_on = True

        if screen_is_on != keep_screen_on:
            set_screen_power(keep_screen_on)
            screen_is_on = keep_screen_on

        if time.ticks_diff(now_ms, last_heartbeat_at) >= heartbeat_interval_ms:
            post_heartbeat(active_emergency, temp_c, humidity, smoke_detected, smoke_raw, distance_cm, presence_detected, screen_is_on)
            last_heartbeat_at = now_ms

        print(
            "temp_c=%s humidity=%s smoke_raw=%s smoke=%s threshold=%s distance_cm=%s presence=%s screen_on=%s emergency=%s"
            % (temp_c, humidity, smoke_raw, smoke_detected, SMOKE_ANALOG_THRESHOLD, distance_cm, presence_detected, screen_is_on, active_emergency)
        )
        time.sleep_ms(poll_interval_ms)


main()
