import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { fetchDisplayState } from "../api";
import { filterActiveNotices } from "../utils/notices";

const YEARS = [2, 3, 4];

function formatPublished(value) {
  if (!value) return "";
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return "Today, " + date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function NoticeBoardScreen({ route }) {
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
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Text style={styles.brandIconText}>SN</Text>
          </View>
          <View>
            <Text style={styles.heading}>SMART NOTICE BOARD</Text>
            <Text style={styles.subheading}>{boardId}</Text>
          </View>
        </View>
        <View style={styles.statusRow}>
          <Text style={[styles.status, connected ? styles.live : styles.offline]}>{connected ? "LIVE" : "OFFLINE"}</Text>
          <Text style={styles.time}>{timeStr}</Text>
        </View>
      </View>

      <View style={styles.highlightBar}>
        <Text style={styles.highlightLabel}>Highlight</Text>
        <Text style={styles.highlightText} numberOfLines={1}>
          {highlightNotices.length ? highlightNotices[0].title : "No highlighted notices for this year"}
        </Text>
      </View>

      <View style={styles.toolbar}>
        <View>
          <Text style={styles.date}>{dateStr}</Text>
          <Text style={styles.filterLabel}>Filtering Year {selectedYear}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.yearTabs}>
          {YEARS.map((item) => (
            <TouchableOpacity key={item} style={[styles.yearTab, selectedYear === item && styles.yearTabActive]} onPress={() => setSelectedYear(item)}>
              <Text style={[styles.yearTabText, selectedYear === item && styles.yearTabTextActive]}>Year {item}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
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
            <View style={styles.metaRow}>
              <Text style={styles.meta}>From: {item.sender_name || "Teacher"}</Text>
              <Text style={styles.meta}>Target: Year {selectedYear}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No notices available.</Text>}
      />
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
  header: {
    borderBottomWidth: 1,
    borderBottomColor: "#1e293b",
    backgroundColor: "#0f172a",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#22d3ee",
  },
  brandIconText: {
    color: "#020617",
    fontWeight: "900",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  yearTabs: {
    gap: 8,
  },
  yearTab: {
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#020617",
  },
  yearTabActive: {
    backgroundColor: "#22d3ee",
    borderColor: "#22d3ee",
  },
  yearTabText: {
    color: "#cbd5e1",
    fontWeight: "800",
  },
  yearTabTextActive: {
    color: "#020617",
  },
  heading: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1,
  },
  subheading: {
    color: "#94a3b8",
    marginTop: 2,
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
