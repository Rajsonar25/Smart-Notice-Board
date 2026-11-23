import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as FileSystem from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import { fetchDisplayState, fetchSensorSnapshot, registerBoard, sendBoardHeartbeat } from "../api";
import { filterActiveNotices } from "../utils/notices";


function formatPublished(value) {
  if (!value) return "";
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return "Today, " + date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatAlertTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatDeadlineCountdown(endAt, now) {
  if (!endAt) return "";
  const diffMs = new Date(endAt).getTime() - now.getTime();
  if (diffMs <= 0) return "Deadline reached";
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m left`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s left`;
  return `${minutes}m ${seconds}s left`;
}

export default function NoticeBoardScreen({ route, navigation }) {
  const { boardId = "main-board", year } = route.params || {};
  const [selectedYear, setSelectedYear] = useState(year || 2);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notices, setNotices] = useState([]);
  const [mode, setMode] = useState("normal");
  const [alert, setAlert] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(() => new Date());
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerImage, setViewerImage] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [sensor, setSensor] = useState({ temperatureC: null, humidity: null });
  const [highlightIndex, setHighlightIndex] = useState(0);

  const loadNotices = useCallback(async () => {
    try {
      const data = await fetchDisplayState(boardId);
      const filtered = filterActiveNotices(data.notices || [], selectedYear);
      setNotices(filtered);
      setMode(data.mode || "normal");
      setAlert(data.alert || null);
      setConnected(true);
      setError("");
    } catch (err) {
      setConnected(false);
      setError(err.message || "Unable to load notices");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [boardId, selectedYear]);

  useEffect(() => {
    if (year && year !== selectedYear) {
      setSelectedYear(year);
    }
  }, [year, selectedYear]);

  useEffect(() => {
    setLoading(true);
    loadNotices();
  }, [loadNotices]);

  useEffect(() => {
    registerBoard(boardId, selectedYear).catch(() => {});
    fetchSensorSnapshot()
      .then((data) => {
        const devices = Array.isArray(data.devices) ? data.devices : [];
        const latest = [...devices].sort((a, b) => new Date(b.last_seen_at || 0) - new Date(a.last_seen_at || 0))[0];
        const payload = latest?.last_payload || {};
        const temperatureC = Number(payload.temperatureC);
        const humidity = Number(payload.humidity);
        setSensor({
          temperatureC: Number.isFinite(temperatureC) ? temperatureC : null,
          humidity: Number.isFinite(humidity) ? humidity : null,
        });
      })
      .catch(() => setSensor({ temperatureC: null, humidity: null }));
  }, [boardId, selectedYear]);

  useEffect(() => {
    const interval = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(loadNotices, 1000);
    return () => clearInterval(interval);
  }, [loadNotices]);

  useEffect(() => {
    const interval = setInterval(() => sendBoardHeartbeat(boardId, selectedYear).catch(() => {}), 5000);
    return () => clearInterval(interval);
  }, [boardId, selectedYear]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadNotices();
  };

  const downloadImage = useCallback(async (imageUrl) => {
    if (!imageUrl || downloading) return;

    try {
      setDownloading(true);
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Permission needed", "Allow photo access to save images to your gallery.");
        return;
      }

      const filename = imageUrl.split("/").pop() || `notice-${Date.now()}.jpg`;
      const targetUri = `${FileSystem.cacheDirectory}${filename}`;
      const download = await FileSystem.downloadAsync(imageUrl, targetUri);
      const asset = await MediaLibrary.createAssetAsync(download.uri);
      await MediaLibrary.createAlbumAsync("SmartNoticeBoard", asset, false);
      Alert.alert("Saved", "Image saved to your gallery.");
    } catch (err) {
      Alert.alert("Download failed", err?.message || "Unable to save image.");
    } finally {
      setDownloading(false);
    }
  }, [downloading]);

  const openImageViewer = useCallback((imageUrl) => {
    if (!imageUrl) return;
    setViewerImage(imageUrl);
    setViewerVisible(true);
    downloadImage(imageUrl);
  }, [downloadImage]);

  const closeImageViewer = useCallback(() => {
    setViewerVisible(false);
    setViewerImage(null);
  }, []);

  const highlightNotices = useMemo(() => notices.filter((notice) => notice.priority >= 2 || notice.end_at).slice(0, 5), [notices]);
  useEffect(() => {
    setHighlightIndex(0);
    if (highlightNotices.length <= 1) return undefined;
    const interval = setInterval(() => setHighlightIndex((current) => (current + 1) % highlightNotices.length), 3500);
    return () => clearInterval(interval);
  }, [highlightNotices]);
  const timeStr = clock.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = clock.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const tempLabel = Number.isFinite(sensor.temperatureC) ? `${sensor.temperatureC.toFixed(1)}°C` : "--°C";
  const humidityLabel = Number.isFinite(sensor.humidity) ? `${sensor.humidity.toFixed(1)}%` : "--%";

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#22c7df" />
      </View>
    );
  }

  if (mode === "fire" || mode === "manual") {
    const isFire = mode === "fire";
    const fireMessage = String(alert?.message || "");
    const isSmokeEmergency = isFire && fireMessage.toLowerCase().includes("smoke emergency");
    return (
      <View style={[styles.emergency, isFire ? styles.fireEmergency : styles.manualEmergency]}>
        <Text style={styles.emergencyIcon}>{isFire ? (isSmokeEmergency ? "💨" : "🔥") : "⚠️"}</Text>
        <Text style={styles.emergencyTitle}>{isFire ? (isSmokeEmergency ? "SMOKE ALERT" : "FIRE ALERT") : "EMERGENCY NOTICE"}</Text>
        <View style={styles.emergencyLine} />
        <Text style={styles.emergencyMessage}>
          {alert?.message || (isFire ? "EVACUATE IMMEDIATELY - Follow emergency exit procedures" : "Please wait for further instructions from authorities.")}
        </Text>
        <Text style={styles.emergencyTime}>{isFire ? "Alert triggered at " : "Issued at "}{formatAlertTime(alert?.created_at) || "-"}</Text>
        <Text style={styles.emergencyTime}>{timeStr}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => navigation?.openDrawer?.()}
            activeOpacity={0.8}
          >
            <View style={styles.menuIcon}>
              <View style={styles.menuLine} />
              <View style={styles.menuLine} />
              <View style={styles.menuLine} />
            </View>
          </TouchableOpacity>
          <View style={styles.topBarText}>
            <Text style={styles.kicker}>Currently viewing</Text>
            <Text style={styles.heading}>Board {boardId}</Text>
          </View>
          <View style={styles.brandIcon}>
            <Text style={styles.brandIconText}>SN</Text>
          </View>
          <Text style={[styles.status, connected ? styles.live : styles.offline]}>{connected ? "LIVE" : "OFFLINE"}</Text>
        </View>
        <Text style={styles.lockup}>SMART NOTICE BOARD</Text>
      </View>

      <View style={styles.highlightBar}>
        <Text style={styles.highlightLabel}>Notice</Text>
        <Text style={styles.highlightText} numberOfLines={1}>
          {highlightNotices.length ? highlightNotices[highlightIndex]?.title : "Important notices and near-deadline updates will appear here."}
        </Text>
        {highlightNotices[highlightIndex]?.sender_name ? <Text style={styles.highlightSource}>by {highlightNotices[highlightIndex].sender_name}</Text> : null}
      </View>

      <View style={styles.toolbar}>
        <View style={styles.toolbarRow}>
          <View style={styles.toolbarLeft}>
            <Text style={styles.date}>{dateStr}</Text>
          </View>
          <View style={styles.statusRowCompact}>
            <Text style={styles.weather}>°C {tempLabel.replace("°C", "")}  /  RH {humidityLabel}</Text>
          </View>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={notices}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#22c7df" />}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.priority}>P{item.priority || 2}</Text>
              <Text style={styles.posted}>{formatPublished(item.created_at)}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            {item.content ? <Text style={styles.body}>{item.content}</Text> : null}
            {item.notice_type === "image" && (item.image_url || item.imageUrl) ? (
              <Pressable onPress={() => openImageViewer(item.image_url || item.imageUrl)}>
                <Image source={{ uri: item.image_url || item.imageUrl }} style={styles.noticeImage} resizeMode="cover" />
              </Pressable>
            ) : null}
            <View style={styles.metaRow}>
              <Text style={styles.meta}>From: {item.sender_name || "Teacher"}</Text>
              {item.end_at ? <Text style={styles.deadline}>{formatDeadlineCountdown(item.end_at, clock)}</Text> : null}
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No notices available.</Text>}
      />

      <Modal visible={viewerVisible} transparent animationType="fade" onRequestClose={closeImageViewer}>
        <View style={styles.viewerBackdrop}>
          {viewerImage ? (
            <Image source={{ uri: viewerImage }} style={styles.viewerImage} resizeMode="contain" />
          ) : null}
          <View style={styles.viewerActions}>
            <TouchableOpacity style={styles.viewerButton} onPress={() => downloadImage(viewerImage)} disabled={downloading}>
              <Text style={styles.viewerButtonText}>{downloading ? "Saving..." : "Download"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.viewerButton, styles.viewerCloseButton]} onPress={closeImageViewer}>
              <Text style={[styles.viewerButtonText, styles.viewerCloseText]}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#eef6f1",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#eef6f1",
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: "#4f9d87",
    borderBottomWidth: 3,
    backgroundColor: "#f5f2ea",
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 45,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  menuButton: {
    
    paddingHorizontal: 12,
    paddingVertical: 8,
    
  },
  menuIcon: {
    width: 20,
    height: 14,
    justifyContent: "space-between",
  },
  menuLine: {
    height: 2,
    borderRadius: 999,
    backgroundColor: "#3f866d",
  },
  topBarText: {
    flex: 1,
    alignItems: "center",
  },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4f9d87",
  },
  brandIconText: {
    color: "#ffffff",
    fontWeight: "900",
  },
  statusRowCompact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  status: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    fontSize: 11,
    fontWeight: "900",
  },
  live: {
    borderColor: "#147a5a",
    color: "#147a5a",
  },
  offline: {
    borderColor: "#a14c3c",
    color: "#a14c3c",
  },
  time: {
    color: "#147a5a",
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  highlightBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginVertical: 10,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: "#4f9d87",
    backgroundColor: "#fbfefc",
    borderRadius: 0,
    padding: 12,
  },
  highlightLabel: {
    color: "#4f9d87",
    fontSize: 10,
    fontWeight: "900",
    textTransform: "uppercase",
    paddingHorizontal: 4,
  },
  highlightText: {
    color: "#162329",
    flex: 1,
    fontWeight: "800",
  },
  toolbar: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#c8ded3",
    backgroundColor: "rgba(238,246,241,0.92)",
    padding: 12,
    gap: 12,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  toolbarLeft: {
    flex: 1,
  },
  date: {
    color: "#667277",
    fontWeight: "800",
    fontSize: 16,
  },
  heading: {
    color: "#147a5a",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 1,
  },
  subheading: {
    color: "#667277",
    marginTop: 2,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  card: {
    borderRadius: 0,
    borderWidth: 1,
    borderColor: "#c8ded3",
    borderLeftWidth: 5,
    padding: 20,
    backgroundColor: "#fbfefc",
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  priority: {
    color: "#4f9d87",
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontWeight: "900",
    fontSize: 11,
  },
  posted: {
    color: "#667277",
    fontSize: 12,
    fontWeight: "700",
  },
  title: {
    color: "#162329",
    fontSize: 18,
    fontWeight: "900",
  },
  body: {
    color: "#667277",
    marginTop: 8,
    lineHeight: 21,
  },
  noticeImage: {
    marginTop: 12,
    width: "100%",
    height: 220,
    borderRadius: 0,
    backgroundColor: "#efede6",
  },
  metaRow: {
    marginTop: 12,
    gap: 4,
  },
  meta: {
    color: "#667277",
    fontSize: 12,
  },
  empty: {
    color: "#667277",
    textAlign: "center",
    marginTop: 40,
  },
  error: {
    color: "#a14c3c",
    marginHorizontal: 12,
    marginBottom: 8,
  },
  viewerBackdrop: {
    flex: 1,
    backgroundColor: "#162329",
  },
  viewerImage: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#162329",
  },
  viewerActions: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 24,
    flexDirection: "row",
    gap: 12,
  },
  viewerButton: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#4f9d87",
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#4f9d87",
  },
  viewerCloseButton: {
    backgroundColor: "#162329",
  },
  viewerButtonText: {
    color: "#ffffff",
    fontWeight: "900",
  },
  viewerCloseText: {
    color: "#ffffff",
  },
  emergency: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  fireEmergency: {
    backgroundColor: "#7f1d1d",
  },
  manualEmergency: {
    backgroundColor: "#9a3412",
  },
  emergencyIcon: {
    color: "#fef3c7",
    fontSize: 72,
    fontWeight: "900",
  },
  emergencyTitle: {
    color: "#fef2f2",
    fontSize: 40,
    fontWeight: "900",
    letterSpacing: 3,
    textAlign: "center",
  },
  emergencyLine: {
    width: 180,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#fde047",
    marginVertical: 22,
  },
  emergencyMessage: {
    color: "#fef3c7",
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "800",
    textAlign: "center",
  },
  emergencyTime: {
    color: "#ffedd5",
    borderWidth: 1,
    borderColor: "rgba(255,237,213,0.4)",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 28,
    fontWeight: "800",
  },
  kicker: {
    color: "#4f9d87",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  lockup: {
    color: "#147a5a",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    textAlign: "center",
    marginTop: 8,
  },
  highlightSource: {
    color: "#667277",
    fontSize: 11,
    marginLeft: 8,
  },
  weather: {
    color: "#667277",
    fontSize: 12,
    fontWeight: "700",
  },
  deadline: {
    color: "#8b5719",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 4,
  },
});
