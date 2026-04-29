#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <time.h>
#include <DHT.h>

// ----------------------------
// User settings
// ----------------------------
const char* DEVICE_ID = "esp32-node-01";
// Use your DEPLOYED backend URL (e.g., https://your-app.azurewebsites.net)
// OR laptop IP for local testing (e.g., http://192.168.1.50:3000)
const char* BACKEND_URL = "https://smart-notice-board-kohl.vercel.app/";
const char* IOT_DEVICE_KEY = "smartnoticeboardkey";

const char* WIFI_SSID = "hello";
const char* WIFI_PASSWORD = "12345678";
const unsigned long WIFI_CONNECT_TIMEOUT_MS = 20000;
const unsigned long REQUEST_TIMEOUT_MS = 5000;

const unsigned long POLL_INTERVAL_MS = 1000;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;
const unsigned long ALERT_POLL_INTERVAL_MS = 1500;
const int DEBOUNCE_COUNT = 2;

const bool SMOKE_ENABLED = true;
const bool SMOKE_INPUT_ANALOG = true;   // MQ2 analog output
const int SMOKE_PIN = 34;
const int SMOKE_ACTIVE_STATE = HIGH;
const int SMOKE_ANALOG_THRESHOLD = 1100;

const bool DHT_ENABLED = true;
const uint8_t DHT_PIN = 4;
const uint8_t DHT_TYPE = DHT11;         // change to DHT22 if needed
const float FIRE_TEMP_THRESHOLD_C = 40.0;
const unsigned long DHT_READ_INTERVAL_MS = 2000;

const bool BUZZER_ENABLED = true;
const int BUZZER_PIN = 23;
const int BUZZER_ACTIVE_STATE = HIGH;
const unsigned long BUZZER_BEEP_MS = 200;
const unsigned long BUZZER_BEEP_GAP_MS = 200;
const unsigned long BUZZER_PATTERN_GAP_MS = 1000;

const bool ULTRASONIC_ENABLED = true;
const int ULTRASONIC_TRIGGER_PIN = 5;
const int ULTRASONIC_ECHO_PIN = 18;
const float ULTRASONIC_PRESENCE_DISTANCE_CM = 120.0;
const unsigned long ULTRASONIC_TIMEOUT_US = 30000;
const unsigned long ULTRASONIC_READ_INTERVAL_MS = 300;

const bool SCREEN_ENABLED = true;
const unsigned long SCREEN_OFF_DELAY_MS = 30000;
const int SCREEN_RELAY_PIN = 26;
const int SCREEN_RELAY_ACTIVE_STATE = HIGH;
const unsigned long SAFE_CLEAR_MS = 10000;

// ----------------------------
// Globals
// ----------------------------
DHT dht(DHT_PIN, DHT_TYPE);

String activeEmergency = "";
String candidateEmergency = "";
int candidateCount = 0;
unsigned long lastHeartbeatAt = 0;
unsigned long lastAlertPollAt = 0;
unsigned long lastPresenceAt = 0;
bool screenIsOn = true;
bool remoteAlertActive = false;
bool buzzerIsOn = false;
unsigned long lastBuzzerStepAt = 0;
int buzzerStepIndex = 0;
bool dhtReady = false;
float lastDhtTemp = NAN;
float lastDhtHumidity = NAN;
unsigned long lastDhtReadAt = 0;
float lastUltrasonicDistance = NAN;
unsigned long lastUltrasonicReadAt = 0;
unsigned long safeClearStartedAt = 0;

// ----------------------------
// URL parsing
// ----------------------------
struct ParsedUrl {
  bool https;
  String host;
  uint16_t port;
  String path;
};

static String trimTrailingSlash(const String& value) {
  if (value.endsWith("/")) {
    return value.substring(0, value.length() - 1);
  }
  return value;
}

static ParsedUrl parseUrl(const String& url) {
  ParsedUrl parsed;
  parsed.https = false;

  String clean = url;
  clean.trim();

  if (clean.startsWith("https://")) {
    parsed.https = true;
    clean = clean.substring(8);
  } else if (clean.startsWith("http://")) {
    clean = clean.substring(7);
  }

  int slashIndex = clean.indexOf('/');
  String hostPart = clean;
  parsed.path = "/";
  if (slashIndex >= 0) {
    hostPart = clean.substring(0, slashIndex);
    parsed.path = clean.substring(slashIndex);
  }

  int colonIndex = hostPart.lastIndexOf(':');
  if (colonIndex >= 0) {
    parsed.host = hostPart.substring(0, colonIndex);
    parsed.port = static_cast<uint16_t>(hostPart.substring(colonIndex + 1).toInt());
  } else {
    parsed.host = hostPart;
    parsed.port = parsed.https ? 443 : 80;
  }

  return parsed;
}

// ----------------------------
// Time helpers
// ----------------------------
static void syncTime() {
  configTime(0, 0, "pool.ntp.org", "time.nist.gov", "time.google.com");
  struct tm timeInfo;
  for (int i = 0; i < 20; i++) {
    if (getLocalTime(&timeInfo, 500)) {
      return;
    }
    delay(500);
  }
}

static String nowIso() {
  struct tm timeInfo;
  if (getLocalTime(&timeInfo, 100)) {
    char buffer[25];
    strftime(buffer, sizeof(buffer), "%Y-%m-%dT%H:%M:%SZ", &timeInfo);
    return String(buffer);
  }
  return String(millis());
}

static void warnIfBackendIsLocalhost() {
  if (String(BACKEND_URL).startsWith("http://localhost") || String(BACKEND_URL).startsWith("https://localhost")) {
    Serial.println("Warning: BACKEND_URL uses localhost. Use your laptop IP or a deployed backend URL.");
  }
  if (String(BACKEND_URL).startsWith("http://127.0.0.1") || String(BACKEND_URL).startsWith("https://127.0.0.1")) {
    Serial.println("Warning: BACKEND_URL uses 127.0.0.1. The ESP32 cannot reach loopback.");
  }
}

// ----------------------------
// Hardware helpers
// ----------------------------
static void setOutput(int pin, bool on, int activeState) {
  if (pin < 0) {
    return;
  }
  int valueOn = (activeState == HIGH) ? HIGH : LOW;
  int valueOff = (activeState == HIGH) ? LOW : HIGH;
  digitalWrite(pin, on ? valueOn : valueOff);
}

static void resetBuzzerPattern() {
  buzzerStepIndex = 0;
  lastBuzzerStepAt = 0;
  buzzerIsOn = false;
  setOutput(BUZZER_PIN, false, BUZZER_ACTIVE_STATE);
}

static void updateBuzzerPattern(bool active) {
  if (!BUZZER_ENABLED) {
    return;
  }

  if (!active) {
    resetBuzzerPattern();
    return;
  }

  const unsigned long now = millis();
  if (lastBuzzerStepAt == 0) {
    lastBuzzerStepAt = now;
  }

  struct Step {
    bool on;
    unsigned long duration;
  };

  static const Step pattern[] = {
    { true, BUZZER_BEEP_MS },
    { false, BUZZER_BEEP_GAP_MS },
    { true, BUZZER_BEEP_MS },
    { false, BUZZER_BEEP_GAP_MS },
    { true, BUZZER_BEEP_MS },
    { false, BUZZER_PATTERN_GAP_MS }
  };

  const int patternLength = sizeof(pattern) / sizeof(pattern[0]);
  const Step current = pattern[buzzerStepIndex];

  if (buzzerIsOn != current.on) {
    buzzerIsOn = current.on;
    setOutput(BUZZER_PIN, buzzerIsOn, BUZZER_ACTIVE_STATE);
  }

  if (now - lastBuzzerStepAt >= current.duration) {
    lastBuzzerStepAt = now;
    buzzerStepIndex = (buzzerStepIndex + 1) % patternLength;
  }
}

static void setupHardware() {
  if (BUZZER_ENABLED) {
    pinMode(BUZZER_PIN, OUTPUT);
    setOutput(BUZZER_PIN, false, BUZZER_ACTIVE_STATE);
  }

  if (SCREEN_ENABLED && SCREEN_RELAY_PIN >= 0) {
    pinMode(SCREEN_RELAY_PIN, OUTPUT);
    setOutput(SCREEN_RELAY_PIN, false, SCREEN_RELAY_ACTIVE_STATE);
  }

  if (ULTRASONIC_ENABLED) {
    pinMode(ULTRASONIC_TRIGGER_PIN, OUTPUT);
    pinMode(ULTRASONIC_ECHO_PIN, INPUT);
    digitalWrite(ULTRASONIC_TRIGGER_PIN, LOW);
  }

  if (SMOKE_ENABLED && !SMOKE_INPUT_ANALOG) {
    pinMode(SMOKE_PIN, INPUT);
  }

  if (DHT_ENABLED) {
    dht.begin();
    dhtReady = true;
  }
}

static int readSmokeRaw() {
  if (!SMOKE_ENABLED) {
    return -1;
  }

  if (SMOKE_INPUT_ANALOG) {
    return analogRead(SMOKE_PIN);
  }

  return digitalRead(SMOKE_PIN);
}

static bool smokeDetectedFromRaw(int smokeRaw) {
  if (smokeRaw < 0) {
    return false;
  }

  if (SMOKE_INPUT_ANALOG) {
    return smokeRaw >= SMOKE_ANALOG_THRESHOLD;
  }

  return smokeRaw == SMOKE_ACTIVE_STATE;
}

static bool readDht(float& temperatureC, float& humidity) {
  if (!DHT_ENABLED || !dhtReady) {
    return false;
  }

  unsigned long now = millis();
  if (now - lastDhtReadAt < DHT_READ_INTERVAL_MS && !isnan(lastDhtTemp)) {
    temperatureC = lastDhtTemp;
    humidity = lastDhtHumidity;
    return true;
  }

  float temp = dht.readTemperature();
  float hum = dht.readHumidity();
  if (isnan(temp) || isnan(hum)) {
    Serial.println("DHT read error");
    lastDhtReadAt = now;
    return false;
  }

  lastDhtTemp = temp;
  lastDhtHumidity = hum;
  lastDhtReadAt = now;
  temperatureC = temp;
  humidity = hum;
  return true;
}

static float readUltrasonicDistanceCm() {
  if (!ULTRASONIC_ENABLED) {
    return NAN;
  }

  unsigned long now = millis();
  if (now - lastUltrasonicReadAt < ULTRASONIC_READ_INTERVAL_MS && !isnan(lastUltrasonicDistance)) {
    return lastUltrasonicDistance;
  }

  digitalWrite(ULTRASONIC_TRIGGER_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(ULTRASONIC_TRIGGER_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(ULTRASONIC_TRIGGER_PIN, LOW);

  unsigned long pulseUs = pulseIn(ULTRASONIC_ECHO_PIN, HIGH, ULTRASONIC_TIMEOUT_US);
  lastUltrasonicReadAt = now;
  if (pulseUs == 0) {
    lastUltrasonicDistance = NAN;
    return NAN;
  }

  lastUltrasonicDistance = (pulseUs * 0.0343f) / 2.0f;
  return lastUltrasonicDistance;
}

static bool isPresenceDetected(float distanceCm) {
  if (isnan(distanceCm)) {
    return false;
  }
  return distanceCm <= ULTRASONIC_PRESENCE_DISTANCE_CM;
}

static bool isFireDetected(float tempC) {
  if (isnan(tempC)) {
    return false;
  }
  return tempC >= FIRE_TEMP_THRESHOLD_C;
}

static String chooseEmergencyType(float tempC, bool smokeDetected) {
  if (isFireDetected(tempC)) {
    return "fire";
  }
  if (smokeDetected) {
    return "smoke";
  }
  return "";
}

// ----------------------------
// JSON helpers
// ----------------------------
static String jsonString(const String& value) {
  String escaped;
  escaped.reserve(value.length() + 8);
  for (size_t i = 0; i < value.length(); i++) {
    char c = value[i];
    if (c == '"' || c == '\\') {
      escaped += '\\';
    }
    escaped += c;
  }
  return "\"" + escaped + "\"";
}

static String jsonMaybeNumber(bool valid, float value) {
  if (!valid) {
    return "null";
  }
  return String(value, 2);
}

static String jsonMaybeInt(bool valid, int value) {
  if (!valid) {
    return "null";
  }
  return String(value);
}

static String jsonBool(bool value) {
  return value ? "true" : "false";
}

// ----------------------------
// HTTP helpers
// ----------------------------
static bool postJson(const String& path, const String& body) {
  ParsedUrl parsed = parseUrl(trimTrailingSlash(BACKEND_URL) + path);
  if (parsed.host.length() == 0) {
    Serial.println("Invalid BACKEND_URL");
    return false;
  }

  String requestPath = parsed.path;
  
  WiFiClientSecure secureClient;
  WiFiClient client;
  
  Client* netClient = nullptr;
  bool connected = false;
  
  if (parsed.https) {
    secureClient.setInsecure();
    connected = secureClient.connect(parsed.host.c_str(), parsed.port);
    if (!connected) {
      Serial.println("HTTPS connection failed");
      return false;
    }
    netClient = &secureClient;
  } else {
    connected = client.connect(parsed.host.c_str(), parsed.port);
    if (!connected) {
      Serial.println("HTTP connection failed");
      return false;
    }
    netClient = &client;
  }
  
  if (!netClient) {
    Serial.println("Client initialization failed");
    return false;
  }

  String request;
  request.reserve(body.length() + 256);
  request += "POST ";
  request += requestPath;
  request += " HTTP/1.1\r\nHost: ";
  request += parsed.host;
  if (!(parsed.https && parsed.port == 443) && !(!parsed.https && parsed.port == 80)) {
    request += ":";
    request += String(parsed.port);
  }
  request += "\r\nUser-Agent: SmartNoticeBoardESP32\r\nContent-Type: application/json\r\nContent-Length: ";
  request += String(body.length());
  request += "\r\nConnection: close\r\n";
  if (strlen(IOT_DEVICE_KEY) > 0) {
    request += "x-device-key: ";
    request += IOT_DEVICE_KEY;
    request += "\r\n";
  }
  request += "\r\n";
  request += body;

  netClient->print(request);

  unsigned long start = millis();
  String responseLine;
  while (millis() - start < REQUEST_TIMEOUT_MS) {
    while (netClient->available()) {
      char c = static_cast<char>(netClient->read());
      if (c == '\n') {
        if (responseLine.startsWith("HTTP/1.1 ") || responseLine.startsWith("HTTP/1.0 ")) {
          int status = responseLine.substring(9, 12).toInt();
          if (status >= 400) {
            Serial.printf("POST %s failed with status %d\n", path.c_str(), status);
            return false;
          }
          return true;
        }
        responseLine = "";
      } else if (c != '\r') {
        responseLine += c;
      }
    }

    if (!netClient->connected() && !netClient->available()) {
      break;
    }

    delay(1);
  }

  return true;
}

static bool fetchAlertMode(String& modeOut) {
  ParsedUrl parsed = parseUrl(trimTrailingSlash(BACKEND_URL) + "/api/alerts/active");
  if (parsed.host.length() == 0) {
    Serial.println("Invalid BACKEND_URL");
    return false;
  }

  WiFiClientSecure secureClient;
  WiFiClient client;

  Client* netClient = nullptr;
  bool connected = false;

  if (parsed.https) {
    secureClient.setInsecure();
    connected = secureClient.connect(parsed.host.c_str(), parsed.port);
    if (!connected) {
      Serial.println("HTTPS connection failed");
      return false;
    }
    netClient = &secureClient;
  } else {
    connected = client.connect(parsed.host.c_str(), parsed.port);
    if (!connected) {
      Serial.println("HTTP connection failed");
      return false;
    }
    netClient = &client;
  }

  if (!netClient) {
    Serial.println("Client initialization failed");
    return false;
  }

  String request;
  request.reserve(256);
  request += "GET ";
  request += parsed.path;
  request += " HTTP/1.1\r\nHost: ";
  request += parsed.host;
  if (!(parsed.https && parsed.port == 443) && !(!parsed.https && parsed.port == 80)) {
    request += ":";
    request += String(parsed.port);
  }
  request += "\r\nUser-Agent: SmartNoticeBoardESP32\r\nConnection: close\r\n\r\n";

  netClient->print(request);

  unsigned long start = millis();
  String responseLine;
  String body;
  bool inBody = false;
  int status = 0;

  while (millis() - start < REQUEST_TIMEOUT_MS) {
    while (netClient->available()) {
      char c = static_cast<char>(netClient->read());
      if (c == '\n') {
        if (responseLine.startsWith("HTTP/1.1 ") || responseLine.startsWith("HTTP/1.0 ")) {
          status = responseLine.substring(9, 12).toInt();
        }
        if (responseLine.length() == 0) {
          inBody = true;
        }
        responseLine = "";
      } else if (c != '\r') {
        responseLine += c;
        if (inBody) {
          body += c;
          if (body.length() > 2048) {
            break;
          }
        }
      }
    }

    if (!netClient->connected() && !netClient->available()) {
      break;
    }
  }

  if (status >= 400) {
    return false;
  }

  if (body.indexOf("\"mode\":\"manual\"") >= 0) {
    modeOut = "manual";
  } else if (body.indexOf("\"mode\":\"fire\"") >= 0) {
    modeOut = "fire";
  } else if (body.indexOf("\"mode\":\"normal\"") >= 0) {
    modeOut = "normal";
  } else {
    modeOut = "";
  }

  return true;
}

static void postHeartbeat(
  const String& emergencyType,
  float tempC,
  float humidity,
  bool smokeDetected,
  int smokeRaw,
  float distanceCm,
  bool presenceDetected,
  bool screenOn
) {
  String body = "{";
  body += "\"deviceId\":" + jsonString(DEVICE_ID) + ",";
  body += "\"sensorValue\":" + String(emergencyType.length() > 0 ? 1 : 0) + ",";
  body += "\"timestamp\":" + jsonString(nowIso()) + ",";
  body += "\"rawPayload\":{";
  body += "\"boardType\":" + jsonString("esp32") + ",";
  body += "\"emergencyType\":" + (emergencyType.length() > 0 ? jsonString(emergencyType) : String("null")) + ",";
  body += "\"temperatureC\":" + jsonMaybeNumber(!isnan(tempC), tempC) + ",";
  body += "\"humidity\":" + jsonMaybeNumber(!isnan(humidity), humidity) + ",";
  body += "\"smokeRaw\":" + jsonMaybeInt(smokeRaw >= 0, smokeRaw) + ",";
  body += "\"smokeThreshold\":" + String(SMOKE_ANALOG_THRESHOLD) + ",";
  body += "\"smokeDetected\":" + jsonBool(smokeDetected) + ",";
  body += "\"fireDetected\":" + jsonBool(emergencyType == "fire") + ",";
  body += "\"ultrasonicDistanceCm\":" + jsonMaybeNumber(!isnan(distanceCm), distanceCm) + ",";
  body += "\"presenceDetected\":" + jsonBool(presenceDetected) + ",";
  body += "\"screenOn\":" + jsonBool(screenOn) + ",";
  body += "\"firmware\":" + jsonString("smart-notice-board-esp32") + "}";
  body += "}";

  if (!postJson("/api/iot/heartbeat", body)) {
    Serial.println("Heartbeat error");
  }
}

static void postEmergencyEvent(
  const String& emergencyType,
  float tempC,
  float humidity,
  bool smokeDetected,
  int smokeRaw,
  float distanceCm,
  bool presenceDetected,
  bool screenOn
) {
  String label = emergencyType == "fire" ? "FIRE EMERGENCY" : "SMOKE EMERGENCY";
  String body = "{";
  body += "\"deviceId\":" + jsonString(DEVICE_ID) + ",";
  body += "\"sensorValue\":1,";
  body += "\"rawPayload\":{";
  body += "\"boardType\":" + jsonString("esp32") + ",";
  body += "\"emergencyType\":" + jsonString(emergencyType) + ",";
  body += "\"emergencyLabel\":" + jsonString(label) + ",";
  body += "\"temperatureC\":" + jsonMaybeNumber(!isnan(tempC), tempC) + ",";
  body += "\"humidity\":" + jsonMaybeNumber(!isnan(humidity), humidity) + ",";
  body += "\"smokeRaw\":" + jsonMaybeInt(smokeRaw >= 0, smokeRaw) + ",";
  body += "\"smokeThreshold\":" + String(SMOKE_ANALOG_THRESHOLD) + ",";
  body += "\"smokeDetected\":" + jsonBool(smokeDetected) + ",";
  body += "\"fireDetected\":" + jsonBool(emergencyType == "fire") + ",";
  body += "\"ultrasonicDistanceCm\":" + jsonMaybeNumber(!isnan(distanceCm), distanceCm) + ",";
  body += "\"presenceDetected\":" + jsonBool(presenceDetected) + ",";
  body += "\"screenOn\":" + jsonBool(screenOn) + ",";
  body += "\"at\":" + jsonString(nowIso()) + ",";
  body += "\"firmware\":" + jsonString("smart-notice-board-esp32") + "}";
  body += "}";

  if (postJson("/api/iot/fire-event", body)) {
    Serial.println("Emergency posted: " + label);
  } else {
    Serial.println("Emergency event error");
  }
}

// ----------------------------
// Wi-Fi
// ----------------------------
static void connectWifi() {
  if (strlen(WIFI_SSID) == 0) {
    Serial.println("WIFI_SSID is empty");
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < WIFI_CONNECT_TIMEOUT_MS) {
    delay(250);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi connection timed out");
    return;
  }

  Serial.print("Wi-Fi connected: ");
  Serial.println(WiFi.localIP());
}

// ----------------------------
// Arduino setup/loop
// ----------------------------
void setup() {
  Serial.begin(115200);
  delay(1000);

  analogReadResolution(12);
  // Set attenuation for smoke pin to read full 0-3.3V range
  // ADC_11db = 11dB attenuation (~0-3.6V input range)
  analogSetAttenuation(ADC_11db);
  
  if (SMOKE_PIN >= 0) {
    pinMode(SMOKE_PIN, INPUT);
    analogSetPinAttenuation(SMOKE_PIN, ADC_11db);
  }

  Serial.println("Smart Notice Board ESP32 sketch started");
  Serial.print("Device: ");
  Serial.println(DEVICE_ID);
  Serial.print("Backend: ");
  Serial.println(BACKEND_URL);
  Serial.printf("Smoke: enabled=%d analog=%d pin=%d\n", SMOKE_ENABLED, SMOKE_INPUT_ANALOG, SMOKE_PIN);
  Serial.printf("DHT: enabled=%d pin=%d\n", DHT_ENABLED, DHT_PIN);
  Serial.printf("Buzzer: enabled=%d pin=%d\n", BUZZER_ENABLED, BUZZER_PIN);
  Serial.printf("Ultrasonic: enabled=%d trig=%d echo=%d\n", ULTRASONIC_ENABLED, ULTRASONIC_TRIGGER_PIN, ULTRASONIC_ECHO_PIN);
  Serial.printf("Screen relay: enabled=%d pin=%d\n", SCREEN_ENABLED, SCREEN_RELAY_PIN);

  warnIfBackendIsLocalhost();
  connectWifi();
  syncTime();
  setupHardware();
  lastHeartbeatAt = millis();
  lastAlertPollAt = millis();
  lastPresenceAt = millis();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
  }

  int smokeRaw = readSmokeRaw();
  bool smokeDetected = smokeDetectedFromRaw(smokeRaw);
  if (!smokeDetected && smokeRaw >= SMOKE_ANALOG_THRESHOLD && smokeRaw <= 4095) {
    smokeDetected = true;
  }
  float tempC = NAN;
  float humidity = NAN;
  readDht(tempC, humidity);
  float distanceCm = readUltrasonicDistanceCm();
  bool presenceDetected = isPresenceDetected(distanceCm);
  String currentEmergency = chooseEmergencyType(tempC, smokeDetected);

  unsigned long now = millis();
  if (now - lastAlertPollAt >= ALERT_POLL_INTERVAL_MS) {
    String mode;
    if (fetchAlertMode(mode)) {
      remoteAlertActive = (mode == "manual" || mode == "fire");
    } else {
      remoteAlertActive = false;
    }
    lastAlertPollAt = now;
  }

  if (currentEmergency == candidateEmergency) {
    candidateCount++;
  } else {
    candidateEmergency = currentEmergency;
    candidateCount = 1;
  }

  String confirmedEmergency = activeEmergency;
  if (candidateCount >= DEBOUNCE_COUNT) {
    confirmedEmergency = candidateEmergency;
  }

  if (confirmedEmergency != activeEmergency) {
    activeEmergency = confirmedEmergency;
    safeClearStartedAt = 0;
    if (activeEmergency.length() > 0) {
      updateBuzzerPattern(true);
      postEmergencyEvent(activeEmergency, tempC, humidity, smokeDetected, smokeRaw, distanceCm, presenceDetected, screenIsOn);
    } else {
      updateBuzzerPattern(false);
      postHeartbeat("", tempC, humidity, smokeDetected, smokeRaw, distanceCm, presenceDetected, screenIsOn);
      Serial.println("Emergency cleared; display returns to normal");
    }
  }

  bool shouldBuzz = activeEmergency.length() > 0 || remoteAlertActive;
  updateBuzzerPattern(shouldBuzz);

  if (activeEmergency.length() > 0) {
    if (currentEmergency.length() == 0) {
      if (safeClearStartedAt == 0) {
        safeClearStartedAt = now;
      } else if (now - safeClearStartedAt >= SAFE_CLEAR_MS) {
        activeEmergency = "";
        candidateEmergency = "";
        candidateCount = 0;
        safeClearStartedAt = 0;
        updateBuzzerPattern(false);
        postHeartbeat("", tempC, humidity, smokeDetected, smokeRaw, distanceCm, presenceDetected, screenIsOn);
        Serial.println("Emergency auto-cleared after safe readings");
      }
    } else {
      safeClearStartedAt = 0;
    }
  }
  if (presenceDetected) {
    lastPresenceAt = now;
  }

  bool keepScreenOn = presenceDetected || activeEmergency.length() > 0 || remoteAlertActive;
  if (!keepScreenOn && (now - lastPresenceAt) < SCREEN_OFF_DELAY_MS) {
    keepScreenOn = true;
  }

  if (SCREEN_ENABLED && SCREEN_RELAY_PIN >= 0 && screenIsOn != keepScreenOn) {
    setOutput(SCREEN_RELAY_PIN, keepScreenOn, SCREEN_RELAY_ACTIVE_STATE);
    screenIsOn = keepScreenOn;
  }

  if (now - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
    postHeartbeat(activeEmergency, tempC, humidity, smokeDetected, smokeRaw, distanceCm, presenceDetected, screenIsOn);
    lastHeartbeatAt = now;
  }

  char tempBuffer[16];
  char humidityBuffer[16];
  char distanceBuffer[16];
  
  String tempStr = isnan(tempC) ? String("nan") : String(tempC, 2);
  String humidityStr = isnan(humidity) ? String("nan") : String(humidity, 2);
  String distanceStr = isnan(distanceCm) ? String("nan") : String(distanceCm, 2);
  
  snprintf(tempBuffer, sizeof(tempBuffer), "%s", tempStr.c_str());
  snprintf(humidityBuffer, sizeof(humidityBuffer), "%s", humidityStr.c_str());
  snprintf(distanceBuffer, sizeof(distanceBuffer), "%s", distanceStr.c_str());
  
  Serial.printf("temp_c=%s humidity=%s smoke_raw=%d smoke=%d threshold=%d distance_cm=%s presence=%d screen_on=%d emergency=%s remote_alert=%d\n",
                tempBuffer,
                humidityBuffer,
                smokeRaw,
                smokeDetected ? 1 : 0,
                SMOKE_ANALOG_THRESHOLD,
                distanceBuffer,
                presenceDetected ? 1 : 0,
                screenIsOn ? 1 : 0,
                activeEmergency.length() > 0 ? activeEmergency.c_str() : "none",
                remoteAlertActive ? 1 : 0);

  delay(POLL_INTERVAL_MS);
}
