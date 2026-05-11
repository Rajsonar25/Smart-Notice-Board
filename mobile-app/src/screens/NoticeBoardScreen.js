import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, Modal, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as FileSystem from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchDisplayState } from "../api";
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

export default function NoticeBoardScreen({ route, navigation }) {
  const { boardId = "main-board", year } = route.params || {};
  const insets = useSafeAreaInsets();
  const [selectedYear, setSelectedYear] = useState(year ?? 2);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notices, setNotices] = useState([]);
  const [mode, setMode] = useState("normal");
  const [alert, setAlert] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(() => new Date());
  const [activeImageUrl, setActiveImageUrl] = useState(null);
  const [downloadStatus, setDownloadStatus] = useState("");

  const loadNotices = useCallback(async () => {
    try {
      const data = await fetchDisplayState(boardId);
      const effectiveYear = boardId === "main-board" ? null : selectedYear;
      const filtered = filterActiveNotices(data.notices || [], effectiveYear);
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
    if (boardId === "main-board") return;
    if (year !== null && year !== undefined && year !== selectedYear) {
      setSelectedYear(year);
    }
  }, [boardId, year, selectedYear]);

  useEffect(() => {
    setLoading(true);
    loadNotices();
  }, [loadNotices]);

  useEffect(() => {
    const interval = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      loadNotices();
    }, 5000);
    return () => clearInterval(interval);
  }, [loadNotices]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadNotices();
  };

  const highlightNotices = useMemo(() => notices.filter((notice) => notice.priority >= 2 || notice.end_at).slice(0, 5), [notices]);
  const timeStr = clock.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = clock.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const showYearInfo = boardId !== "main-board";

  const handleDownloadImage = async () => {
    if (!activeImageUrl) return;
    setDownloadStatus("Saving...");

    const permission = await MediaLibrary.requestPermissionsAsync();
    if (!permission.granted) {
      setDownloadStatus("Storage permission denied.");
      return;
    }

    try {
      const extension = activeImageUrl.split("?")[0].split(".").pop() || "jpg";
      const fileName = `notice-${Date.now()}.${extension}`;
      const downloadPath = `${FileSystem.documentDirectory}${fileName}`;
      const download = await FileSystem.downloadAsync(activeImageUrl, downloadPath);
      const asset = await MediaLibrary.createAssetAsync(download.uri);
      const album = await MediaLibrary.getAlbumAsync("Smart Notice Board");
      if (album) {
        await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
      } else {
        await MediaLibrary.createAlbumAsync("Smart Notice Board", asset, false);
      }
      setDownloadStatus("Saved to gallery.");
    } catch (err) {
      setDownloadStatus("Unable to save image.");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#22c7df" />
      </View>
    );
  }

  if (mode === "fire" || mode === "manual") {
    const isFire = mode === "fire";
    return (
      <View style={[styles.emergency, isFire ? styles.fireEmergency : styles.manualEmergency]}>
        <Text style={styles.emergencyIcon}>{isFire ? "!" : "!!"}</Text>
        <Text style={styles.emergencyTitle}>{isFire ? "FIRE ALERT" : "EMERGENCY NOTICE"}</Text>
        <View style={styles.emergencyLine} />
        <Text style={styles.emergencyMessage}>
          {alert?.message || (isFire ? "EVACUATE IMMEDIATELY - Follow emergency exit procedures" : "Please wait for further instructions from authorities.")}
        </Text>
        <Text style={styles.emergencyTime}>{timeStr}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 8) }]}> 
        <TouchableOpacity style={styles.menuButton} onPress={() => navigation.toggleDrawer()}>
          <View style={styles.menuIcon}>
            <View style={styles.menuLine} />
            <View style={styles.menuLine} />
            <View style={styles.menuLine} />
          </View>
        </TouchableOpacity>
        <View style={styles.topBarText}>
          <Text style={styles.topBarTitle}>Notice Board</Text>
          <Text style={styles.topBarSubtitle}>{boardId === "main-board" ? "Main Board" : boardId}</Text>
        </View>
        <View style={styles.topBarLogo}>
          <Text style={styles.topBarLogoText}>SN</Text>
        </View>
      </View>

      <View style={styles.highlightBar}>
        <Text style={styles.highlightLabel}>HIGHLIGHT</Text>
        <Text style={styles.highlightText} numberOfLines={1}>
          {highlightNotices.length ? highlightNotices[0].title : "No highlighted notices right now"}
        </Text>
        {highlightNotices[0]?.sender_name ? (
          <View style={styles.highlightAuthor}>
            <View style={styles.highlightDivider} />
            <Text style={styles.highlightAuthorText}>by {highlightNotices[0].sender_name}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.toolbar}>
        <View style={styles.toolbarRow}>
          <View style={styles.toolbarLeft}>
            <Text style={styles.date}>{dateStr}</Text>
            {showYearInfo ? <Text style={styles.filterLabel}>Year {selectedYear}</Text> : null}
          </View>
          <View style={styles.statusRowCompact}>
            <Text style={[styles.status, connected ? styles.live : styles.offline]}>{connected ? "LIVE" : "OFFLINE"}</Text>
            <Text style={styles.time}>{timeStr}</Text>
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
            {item.image_url ? (
              <TouchableOpacity activeOpacity={0.9} onPress={() => setActiveImageUrl(item.image_url)}>
                <Image source={{ uri: item.image_url }} style={styles.noticeImage} resizeMode="cover" />
              </TouchableOpacity>
            ) : null}
            {item.content ? <Text style={styles.body}>{item.content}</Text> : null}
            <View style={styles.metaRow}>
              <Text style={styles.meta}>From: {item.sender_name || "Teacher"}</Text>
              {showYearInfo ? <Text style={styles.meta}>Target: Year {selectedYear}</Text> : null}
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No notices available.</Text>}
      />
      <Modal
        visible={Boolean(activeImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setActiveImageUrl(null);
          setDownloadStatus("");
        }}
      >
        <View style={styles.imageOverlay}>
          <TouchableOpacity style={styles.imageBackdrop} activeOpacity={1} onPress={() => setActiveImageUrl(null)} />
          <View style={styles.imagePreview}>
            <Image source={{ uri: activeImageUrl || "" }} style={styles.fullImage} resizeMode="contain" />
            <View style={styles.imageActions}>
              <TouchableOpacity
                style={styles.downloadButton}
                onPress={handleDownloadImage}
              >
                <Text style={styles.downloadText}>Save</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.closeButton} onPress={() => setActiveImageUrl(null)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>
            {downloadStatus ? <Text style={styles.downloadStatus}>{downloadStatus}</Text> : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#020617",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#020617",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1e293b",
    backgroundColor: "#0f172a",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  menuButton: {
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#020617",
  },
  menuText: {
    color: "#e2e8f0",
    fontWeight: "800",
    fontSize: 12,
    textTransform: "uppercase",
  },
  menuIcon: {
    width: 20,
    height: 14,
    justifyContent: "space-between",
  },
  menuLine: {
    height: 2,
    borderRadius: 999,
    backgroundColor: "#e2e8f0",
  },
  topBarText: {
    flex: 1,
    alignItems: "center",
  },
  topBarTitle: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "900",
  },
  topBarSubtitle: {
    color: "#94a3b8",
    marginTop: 2,
  },
  topBarLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#22d3ee",
  },
  topBarLogoText: {
    color: "#020617",
    fontWeight: "900",
  },
  statusRowCompact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  status: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: "900",
  },
  live: {
    borderColor: "#10b981",
    color: "#34d399",
    backgroundColor: "rgba(16,185,129,0.12)",
  },
  offline: {
    borderColor: "#475569",
    color: "#64748b",
    backgroundColor: "rgba(71,85,105,0.22)",
  },
  time: {
    color: "#22d3ee",
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  highlightBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    margin: 12,
    borderWidth: 1,
    borderColor: "rgba(34,211,238,0.25)",
    backgroundColor: "rgba(34,211,238,0.09)",
    borderRadius: 12,
    padding: 12,
  },
  highlightLabel: {
    backgroundColor: "#22d3ee",
    color: "#020617",
    fontSize: 10,
    fontWeight: "900",
    textTransform: "uppercase",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  highlightText: {
    color: "#f8fafc",
    flex: 1,
    fontWeight: "800",
  },
  toolbar: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#1e293b",
    backgroundColor: "#0f172a",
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
    color: "#f8fafc",
    fontWeight: "800",
    fontSize: 16,
  },
  filterLabel: {
    color: "#94a3b8",
    marginTop: 2,
    fontSize: 12,
  },
  highlightAuthor: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  highlightDivider: {
    width: 1,
    height: 16,
    backgroundColor: "rgba(226, 232, 240, 0.7)",
  },
  highlightAuthorText: {
    color: "#cbd5e1",
    fontSize: 12,
    fontWeight: "600",
  },
  list: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#1e293b",
    padding: 16,
    backgroundColor: "#0f172a",
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  priority: {
    color: "#020617",
    backgroundColor: "#22d3ee",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontWeight: "900",
    fontSize: 11,
  },
  posted: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "700",
  },
  title: {
    color: "#f8fafc",
    fontSize: 18,
    fontWeight: "900",
  },
  body: {
    color: "#cbd5e1",
    marginTop: 8,
    lineHeight: 21,
  },
  noticeImage: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    marginTop: 10,
    backgroundColor: "#0b1424",
  },
  imageOverlay: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 23, 0.92)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  imageBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  imagePreview: {
    width: "100%",
    maxWidth: 720,
    height: "88%",
    alignItems: "center",
  },
  imageActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },
  downloadStatus: {
    color: "#e2e8f0",
    fontWeight: "700",
    marginTop: 10,
    textAlign: "center",
  },
  downloadButton: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: "#22d3ee",
  },
  downloadText: {
    color: "#020617",
    fontWeight: "900",
  },
  closeButton: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#334155",
    backgroundColor: "rgba(2, 6, 23, 0.8)",
  },
  closeText: {
    color: "#e2e8f0",
    fontWeight: "800",
  },
  fullImage: {
    width: "100%",
    flex: 1,
  },
  metaRow: {
    marginTop: 12,
    gap: 4,
  },
  meta: {
    color: "#94a3b8",
    fontSize: 12,
  },
  empty: {
    color: "#94a3b8",
    textAlign: "center",
    marginTop: 40,
  },
  error: {
    color: "#f87171",
    marginHorizontal: 12,
    marginBottom: 8,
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
});
