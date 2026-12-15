import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as DocumentPicker from "expo-document-picker";
import {
  createNotice,
  deleteManagedIotDevice,
  decideAdminRequest,
  deleteAllNotices,
  deleteNotice,
  fetchActiveAlert,
  fetchAdminNotices,
  fetchAdminRequests,
  fetchBoards,
  fetchIotStatus,
  fetchManagedIotDevices,
  fetchNotifications,
  resolveAlert,
  triggerManualAlert,
  updateNotice,
} from "../api";

const YEARS = [2, 3, 4];
const MAX_NOTICE_ATTACHMENTS = 10;
const MAX_NOTICE_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_ATTACHMENT_EXTENSION = /\.(jpe?g|png|gif|webp|pdf|docx?|pptx?|xlsx?|txt|csv|rtf|md|odt|ods|odp)$/i;
const ONLINE_WINDOW_MS = 60 * 1000;
const DEFAULT_FORM = {
  title: "",
  content: "",
  attachments: [],
  newAttachments: [],
  targetYears: YEARS,
  targetBoards: [],
  priority: 2,
  startAt: "",
  endAt: "",
};

function getNoticeAttachments(notice) {
  if (Array.isArray(notice.attachments) && notice.attachments.length) return notice.attachments;
  return notice.image_url
    ? [{ name: "Existing image", url: notice.image_url, path: null, mimeType: "image/jpeg", size: 0 }]
    : [];
}

function displayDate(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";
  return date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function noticeStatus(notice) {
  const now = Date.now();
  if (notice.is_active === false || (notice.end_at && new Date(notice.end_at).getTime() < now)) return "Expired";
  if (notice.start_at && new Date(notice.start_at).getTime() > now) return "Scheduled";
  return "Active";
}

function isOnline(lastSeen) {
  const time = lastSeen ? new Date(lastSeen).getTime() : 0;
  return Boolean(time && Date.now() - time <= ONLINE_WINDOW_MS);
}

function SectionTitle({ title, action, onAction, busy }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onAction ? (
        <TouchableOpacity style={styles.smallButton} onPress={onAction} disabled={busy}>
          {busy ? <ActivityIndicator size="small" color="#135f4b" /> : <Text style={styles.smallButtonText}>{action || "Refresh"}</Text>}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function ChoiceChip({ label, selected, onPress, disabled }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.disabled]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Field({ label, value, onChangeText, placeholder, multiline, keyboardType, secureTextEntry }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#66766c"
        multiline={multiline}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        textAlignVertical={multiline ? "top" : "center"}
        style={[styles.input, multiline && styles.textArea]}
      />
    </View>
  );
}

export default function HomeScreen({ navigation, profile, sessionToken, onLogout }) {
  const [activeTab, setActiveTab] = useState("notices");
  const [notices, setNotices] = useState([]);
  const [noticeImageAspectRatios, setNoticeImageAspectRatios] = useState({});
  const [boards, setBoards] = useState([]);
  const [devices, setDevices] = useState([]);
  const [managedDevices, setManagedDevices] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activeAlert, setActiveAlert] = useState(null);
  const [alertMode, setAlertMode] = useState("normal");
  const [adminRequests, setAdminRequests] = useState([]);
  const [noticeForm, setNoticeForm] = useState(DEFAULT_FORM);
  const [editingId, setEditingId] = useState("");
  const [formVisible, setFormVisible] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");
  const [noticeFilter, setNoticeFilter] = useState("All");
  const [deviceStates, setDeviceStates] = useState(["online", "offline"]);
  const [boardStates, setBoardStates] = useState(["online", "offline"]);
  const [notificationTypes, setNotificationTypes] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [datePickerField, setDatePickerField] = useState("");
  const [pickerDate, setPickerDate] = useState(new Date());
  const [pickerTime, setPickerTime] = useState("09:00");
  const [menuVisible, setMenuVisible] = useState(false);

  const handleNoticeImageLoad = (noticeId, event) => {
    const { width, height } = event.nativeEvent.source || {};
    if (width > 0 && height > 0) {
      const aspectRatio = width / height;
      setNoticeImageAspectRatios((current) => (
        current[noticeId] === aspectRatio ? current : { ...current, [noticeId]: aspectRatio }
      ));
    }
  };

  const loadNotices = useCallback(async () => {
    const result = await fetchAdminNotices(sessionToken);
    setNotices(result.notices || []);
  }, [sessionToken]);

  const loadEmergency = useCallback(async () => {
    const [alertResult, notificationResult] = await Promise.all([
      fetchActiveAlert(sessionToken),
      fetchNotifications(sessionToken, 25),
    ]);
    setAlertMode(alertResult.mode || "normal");
    setActiveAlert(alertResult.alert || null);
    setNotifications(notificationResult.notifications || []);
  }, [sessionToken]);

  const loadDevices = useCallback(async () => {
    const [deviceResult, boardResult, managedDeviceResult] = await Promise.all([
      fetchIotStatus(sessionToken),
      fetchBoards(sessionToken),
      profile?.isSuperadmin
        ? fetchManagedIotDevices(sessionToken)
        : Promise.resolve({ devices: [] }),
    ]);
    setDevices(deviceResult.devices || []);
    setBoards(boardResult.boards || []);
    setManagedDevices(managedDeviceResult.devices || []);
  }, [profile?.isSuperadmin, sessionToken]);

  const loadRequests = useCallback(async () => {
    if (!profile?.isSuperadmin) return;
    const result = await fetchAdminRequests(sessionToken);
    setAdminRequests(result.requests || []);
  }, [profile?.isSuperadmin, sessionToken]);

  const refreshCurrentTab = useCallback(async (showSpinner = true) => {
    if (showSpinner) setRefreshing(true);
    setError("");
    try {
      if (activeTab === "notices") await loadNotices();
      if (activeTab === "emergency") await loadEmergency();
      if (activeTab === "devices") await loadDevices();
      if (activeTab === "approvals") await loadRequests();
    } catch (loadError) {
      setError(loadError?.message || "Unable to refresh admin data.");
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, [activeTab, loadDevices, loadEmergency, loadNotices, loadRequests]);

  useEffect(() => {
    refreshCurrentTab(false);
  }, [refreshCurrentTab]);

  useEffect(() => {
    const timer = setInterval(() => refreshCurrentTab(false), activeTab === "emergency" ? 4000 : 12000);
    return () => clearInterval(timer);
  }, [activeTab, refreshCurrentTab]);

  const noticeStats = useMemo(() => {
    const statuses = notices.map(noticeStatus);
    return {
      total: notices.length,
      active: statuses.filter((status) => status === "Active").length,
      scheduled: statuses.filter((status) => status === "Scheduled").length,
      expired: statuses.filter((status) => status === "Expired").length,
    };
  }, [notices]);

  const filteredNotices = useMemo(() => (
    noticeFilter === "All" ? notices : notices.filter((notice) => noticeStatus(notice) === noticeFilter)
  ), [noticeFilter, notices]);

  const availableNotificationTypes = useMemo(() => (
    Array.from(new Set(notifications.map((item) => item.type || item.event_type || "event")))
  ), [notifications]);

  const filteredNotifications = useMemo(() => (
    notificationTypes.length
      ? notifications.filter((item) => notificationTypes.includes(item.type || item.event_type || "event"))
      : notifications
  ), [notificationTypes, notifications]);

  function showSuccess(message) {
    setError("");
    setSuccess(message);
    setTimeout(() => setSuccess(""), 3500);
  }

  function startNewNotice() {
    setNoticeForm({ ...DEFAULT_FORM, targetYears: [...YEARS], targetBoards: [], attachments: [], newAttachments: [] });
    setEditingId("");
    setFormVisible(true);
    setError("");
  }

  function startEditNotice(notice) {
    setNoticeForm({
      title: notice.title || "",
      content: notice.content || "",
      attachments: getNoticeAttachments(notice),
      newAttachments: [],
      targetYears: notice.target_years?.length ? notice.target_years : [...YEARS],
      targetBoards: notice.target_board_ids || [],
      priority: notice.priority || 2,
      startAt: notice.start_at || "",
      endAt: notice.end_at || "",
    });
    setEditingId(notice.id);
    setFormVisible(true);
    setError("");
  }

  async function pickNoticeAttachments() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const selected = result.assets || [];
      const unsupported = selected.find((asset) => !ALLOWED_ATTACHMENT_EXTENSION.test(asset.name || ""));
      if (unsupported) {
        setError(`Unsupported attachment type: ${unsupported.name || "unnamed file"}.`);
        return;
      }
      const tooLarge = selected.find((asset) => asset.size > MAX_NOTICE_ATTACHMENT_BYTES);
      if (tooLarge) {
        setError(`${tooLarge.name} exceeds the 10 MB per-file limit.`);
        return;
      }
      if (noticeForm.attachments.length + noticeForm.newAttachments.length + selected.length > MAX_NOTICE_ATTACHMENTS) {
        setError(`A notice can have up to ${MAX_NOTICE_ATTACHMENTS} attachments.`);
        return;
      }

      setError("");
      setNoticeForm((current) => ({
        ...current,
        newAttachments: [...current.newAttachments, ...selected],
      }));
    } catch (pickError) {
      setError(pickError?.message || "Unable to select attachments.");
    }
  }

  async function openNoticeAttachment(attachment) {
    try {
      await Linking.openURL(attachment.url);
    } catch (openError) {
      setError(openError?.message || "Unable to open attachment.");
    }
  }

  function openSchedulePicker(field) {
    const value = noticeForm[field] ? new Date(noticeForm[field]) : new Date();
    setPickerDate(value);
    setPickerTime(`${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`);
    setDatePickerField(field);
  }

  function applySchedule() {
    const [hour, minute] = pickerTime.split(":").map(Number);
    const value = new Date(pickerDate);
    value.setHours(Number.isFinite(hour) ? hour : 9, Number.isFinite(minute) ? minute : 0, 0, 0);
    setNoticeForm((current) => ({ ...current, [datePickerField]: value.toISOString() }));
    setDatePickerField("");
  }

  async function saveNotice() {
    if (!noticeForm.title.trim()) {
      setError("Title is required.");
      return;
    }
    if (noticeForm.startAt && noticeForm.endAt && new Date(noticeForm.endAt) <= new Date(noticeForm.startAt)) {
      setError("End time must be after the start time.");
      return;
    }
    setBusyAction("notice-save");
    setError("");
    try {
      const payload = {
        title: noticeForm.title.trim(),
        content: noticeForm.content.trim() || null,
        attachments: noticeForm.attachments,
        targetYears: noticeForm.targetYears.length ? noticeForm.targetYears : [...YEARS],
        targetBoards: noticeForm.targetBoards,
        priority: noticeForm.priority,
        startAt: noticeForm.startAt || null,
        endAt: noticeForm.endAt || null,
      };
      const body = new FormData();
      body.append("notice", JSON.stringify(payload));
      noticeForm.newAttachments.forEach((attachment) => {
        body.append("attachments", {
          uri: attachment.uri,
          name: attachment.name,
          type: attachment.mimeType || "application/octet-stream",
        });
      });
      if (editingId) {
        await updateNotice(sessionToken, editingId, body);
        showSuccess("Notice updated.");
      } else {
        await createNotice(sessionToken, body);
        showSuccess("Notice published.");
      }
      setFormVisible(false);
      setEditingId("");
      await loadNotices();
    } catch (saveError) {
      setError(saveError?.message || "Unable to save notice.");
    } finally {
      setBusyAction("");
    }
  }

  function confirmDeleteNotice(notice) {
    Alert.alert("Delete notice?", `“${notice.title}” will be removed.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setBusyAction(`delete-${notice.id}`);
          try {
            await deleteNotice(sessionToken, notice.id);
            await loadNotices();
            showSuccess("Notice deleted.");
          } catch (deleteError) {
            setError(deleteError?.message || "Unable to delete notice.");
          } finally {
            setBusyAction("");
          }
        },
      },
    ]);
  }

  function confirmDeleteAll() {
    Alert.alert("Clear all notices?", "This permanently deletes notices created by your admin account.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear all",
        style: "destructive",
        onPress: async () => {
          setBusyAction("delete-all");
          try {
            await deleteAllNotices(sessionToken);
            await loadNotices();
            showSuccess("All your notices were deleted.");
          } catch (deleteError) {
            setError(deleteError?.message || "Unable to clear notices.");
          } finally {
            setBusyAction("");
          }
        },
      },
    ]);
  }

  function confirmTriggerAlert() {
    Alert.alert("Trigger emergency?", "This broadcasts a message to every display and overrides normal notices.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Trigger alert",
        style: "destructive",
        onPress: async () => {
          setBusyAction("alert");
          setError("");
          try {
            await triggerManualAlert(sessionToken, alertMessage.trim() || "Manual emergency. Please stand by for further instructions.");
            setAlertMessage("");
            await loadEmergency();
            showSuccess("Emergency alert sent to displays.");
          } catch (alertError) {
            setError(alertError?.message || "Unable to trigger emergency alert.");
          } finally {
            setBusyAction("");
          }
        },
      },
    ]);
  }

  function confirmResolveAlert() {
    if (!activeAlert) return;
    Alert.alert("Resolve active alert?", "Displays will return to normal mode.", [
      { text: "Keep active", style: "cancel" },
      {
        text: "Resolve alert",
        onPress: async () => {
          setBusyAction("alert");
          try {
            await resolveAlert(sessionToken, activeAlert.id);
            await loadEmergency();
            showSuccess("Alert resolved.");
          } catch (resolveError) {
            setError(resolveError?.message || "Unable to resolve alert.");
          } finally {
            setBusyAction("");
          }
        },
      },
    ]);
  }

  function toggleStatusFilter(current, setCurrent, value) {
    const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    setCurrent(next.length ? next : ["online", "offline"]);
  }

  async function handleApproval(requestId, decision) {
    setBusyAction(`approval-${requestId}`);
    setError("");
    try {
      await decideAdminRequest(sessionToken, requestId, decision);
      await loadRequests();
      showSuccess(decision === "approve" ? "Admin approved." : "Request rejected.");
    } catch (approvalError) {
      setError(approvalError?.message || "Unable to update access request.");
    } finally {
      setBusyAction("");
    }
  }

  function confirmDeleteManagedDevice(device) {
    Alert.alert(
      "Delete ESP32 registration?",
      `${device.name} (${device.device_id}) will be removed and its managed key will stop working immediately. Existing emergency alerts and history will remain.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setBusyAction(`delete-managed-device-${device.device_id}`);
            setError("");
            try {
              await deleteManagedIotDevice(sessionToken, device.device_id);
              await loadDevices();
              showSuccess(`${device.name} registration deleted.`);
            } catch (deleteError) {
              setError(deleteError?.message || "Unable to delete ESP32 registration.");
            } finally {
              setBusyAction("");
            }
          },
        },
      ]
    );
  }

  const tabs = [
    { id: "notices", label: "Notices" },
    { id: "emergency", label: "Emergency" },
    { id: "devices", label: "Devices" },
    ...(profile?.isSuperadmin ? [{ id: "approvals", label: "Approvals" }] : []),
  ];

  const onlineDevices = devices.filter((device) => deviceStates.includes(isOnline(device.last_seen_at) ? "online" : "offline"));
  const onlineBoards = boards.filter((board) => boardStates.includes(isOnline(board.last_seen) ? "online" : "offline"));
  const pendingRequests = adminRequests.filter((request) => request.status === "pending").length;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.brandBlock}>
            <Image source={require("../../assets/college-logo-small.png")} style={styles.brandMark} resizeMode="contain" />
            <View style={styles.brandCopy}>
              <Text style={styles.brandTitle}>Smart Notice Board</Text>
              <Text style={styles.brandSubtitle} numberOfLines={1}>{profile?.displayName || profile?.email || "Admin"} · Admin</Text>
            </View>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open admin menu"
            accessibilityState={{ expanded: menuVisible }}
            style={styles.menuButton}
            onPress={() => setMenuVisible(true)}
          >
            <View style={styles.menuIconLine} />
            <View style={styles.menuIconLine} />
            <View style={styles.menuIconLine} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {tabs.map((tab) => (
            <TouchableOpacity key={tab.id} onPress={() => { setActiveTab(tab.id); setError(""); }} style={[styles.tab, activeTab === tab.id && styles.tabActive]}>
              <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>{tab.label}</Text>
              {tab.id === "approvals" && pendingRequests > 0 ? <Text style={styles.badge}>{pendingRequests}</Text> : null}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {error || success ? (
        <View style={[styles.messageBanner, error ? styles.errorBanner : styles.successBanner]}>
          <Text style={[styles.messageText, error ? styles.errorText : styles.successText]}>{error || success}</Text>
          <TouchableOpacity onPress={() => { setError(""); setSuccess(""); }}><Text style={styles.dismiss}>×</Text></TouchableOpacity>
        </View>
      ) : null}

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => refreshCurrentTab(true)} tintColor="#176b54" />}
      >
        {activeTab === "notices" ? (
          <>
            <Text style={styles.pageTitle}>Notices</Text>
            <Text style={styles.pageDescription}>Create and manage announcements across campus displays.</Text>

            <View style={styles.statsGrid}>
              {[
                ["Total", noticeStats.total], ["Active", noticeStats.active],
                ["Scheduled", noticeStats.scheduled], ["Expired", noticeStats.expired],
              ].map(([label, value]) => (
                <View key={label} style={styles.stat}>
                  <Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text>
                </View>
              ))}
            </View>

            <SectionTitle title={editingId ? "Edit notice" : "Create notice"} />
            {!formVisible ? (
              <View style={styles.rowActions}>
                <TouchableOpacity style={styles.primaryButton} onPress={startNewNotice}><Text style={styles.primaryButtonText}>+ New notice</Text></TouchableOpacity>
                <TouchableOpacity style={styles.dangerOutlineButton} onPress={confirmDeleteAll} disabled={!notices.length}><Text style={styles.dangerOutlineText}>Clear all</Text></TouchableOpacity>
              </View>
            ) : (
              <View style={styles.panel}>
                <Field label="Title *" value={noticeForm.title} onChangeText={(value) => setNoticeForm((form) => ({ ...form, title: value }))} placeholder="Notice title" />
                <Field label="Content" value={noticeForm.content} onChangeText={(value) => setNoticeForm((form) => ({ ...form, content: value }))} placeholder="Details (optional)" multiline />

                <View style={styles.attachmentSection}>
                  <Text style={styles.fieldLabel}>Attachments</Text>
                  <Text style={styles.helperText}>Add up to 10 images or documents (PDF, Word, Excel, PowerPoint, text). Each file can be up to 10 MB.</Text>
                  <TouchableOpacity style={styles.secondaryButton} onPress={pickNoticeAttachments}>
                    <Text style={styles.secondaryButtonText}>Add attachments</Text>
                  </TouchableOpacity>
                  {noticeForm.attachments.map((attachment, index) => (
                    <View key={attachment.path || attachment.url || `existing-${index}`} style={styles.attachmentRow}>
                      <Text style={styles.attachmentName} numberOfLines={1}>{attachment.name || "Attached file"}</Text>
                      <TouchableOpacity onPress={() => setNoticeForm((current) => ({
                        ...current,
                        attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index),
                      }))}>
                        <Text style={styles.attachmentRemove}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                  {noticeForm.newAttachments.map((attachment, index) => (
                    <View key={`${attachment.name}-${index}`} style={styles.attachmentRow}>
                      <Text style={styles.attachmentName} numberOfLines={1}>{attachment.name}</Text>
                      <TouchableOpacity onPress={() => setNoticeForm((current) => ({
                        ...current,
                        newAttachments: current.newAttachments.filter((_, itemIndex) => itemIndex !== index),
                      }))}>
                        <Text style={styles.attachmentRemove}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>

                <Text style={styles.fieldLabel}>Priority</Text>
                <View style={styles.chipRow}>
                  {[{ value: 3, label: "High" }, { value: 2, label: "Medium" }, { value: 1, label: "Low" }].map((item) => (
                    <ChoiceChip key={item.value} label={item.label} selected={noticeForm.priority === item.value} onPress={() => setNoticeForm((form) => ({ ...form, priority: item.value }))} />
                  ))}
                </View>

                <Text style={styles.fieldLabel}>Target years</Text>
                <View style={styles.chipRow}>
                  {YEARS.map((year) => <ChoiceChip key={year} label={`${year}${year === 2 ? "nd" : year === 3 ? "rd" : "th"}`} selected={noticeForm.targetYears.includes(year)} onPress={() => setNoticeForm((form) => {
                    const targetYears = form.targetYears.includes(year) ? form.targetYears.filter((value) => value !== year) : [...form.targetYears, year].sort();
                    return { ...form, targetYears: targetYears.length ? targetYears : [...YEARS] };
                  })} />)}
                </View>

                <SectionTitle title="Target boards" action="Refresh" onAction={loadDevices} />
                {!boards.length ? <Text style={styles.helperText}>No registered boards. This notice will be visible on all boards.</Text> : (
                  <View style={styles.wrapList}>
                    {boards.map((board) => (
                      <ChoiceChip
                        key={board.board_id}
                        label={board.name || board.board_id}
                        selected={noticeForm.targetBoards.includes(board.board_id)}
                        onPress={() => setNoticeForm((form) => ({
                          ...form,
                          targetBoards: form.targetBoards.includes(board.board_id)
                            ? form.targetBoards.filter((id) => id !== board.board_id)
                            : [...form.targetBoards, board.board_id],
                        }))}
                      />
                    ))}
                  </View>
                )}
                <Text style={styles.helperText}>No board selected means all displays.</Text>

                <View style={styles.scheduleRow}>
                  <View style={styles.scheduleField}>
                    <Text style={styles.fieldLabel}>Starts</Text>
                    <TouchableOpacity style={styles.dateButton} onPress={() => openSchedulePicker("startAt")}><Text style={styles.dateButtonText}>{noticeForm.startAt ? displayDate(noticeForm.startAt) : "Now"}</Text></TouchableOpacity>
                    {noticeForm.startAt ? <TouchableOpacity onPress={() => setNoticeForm((form) => ({ ...form, startAt: "" }))}><Text style={styles.clearDate}>Clear start</Text></TouchableOpacity> : null}
                  </View>
                  <View style={styles.scheduleField}>
                    <Text style={styles.fieldLabel}>Ends</Text>
                    <TouchableOpacity style={styles.dateButton} onPress={() => openSchedulePicker("endAt")}><Text style={styles.dateButtonText}>{noticeForm.endAt ? displayDate(noticeForm.endAt) : "No expiry"}</Text></TouchableOpacity>
                    {noticeForm.endAt ? <TouchableOpacity onPress={() => setNoticeForm((form) => ({ ...form, endAt: "" }))}><Text style={styles.clearDate}>Clear end</Text></TouchableOpacity> : null}
                  </View>
                </View>

                <View style={styles.rowActions}>
                  <TouchableOpacity style={styles.primaryButton} onPress={saveNotice} disabled={busyAction === "notice-save"}>
                    {busyAction === "notice-save" ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>{editingId ? "Update notice" : "Publish notice"}</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.secondaryButton} onPress={() => { setFormVisible(false); setEditingId(""); }}><Text style={styles.secondaryButtonText}>Cancel</Text></TouchableOpacity>
                </View>
              </View>
            )}

            <SectionTitle title={`All notices · ${notices.length}`} action="Refresh" onAction={() => loadNotices()} />
            <View style={styles.chipRow}>
              {["All", "Active", "Scheduled", "Expired"].map((filter) => <ChoiceChip key={filter} label={filter} selected={noticeFilter === filter} onPress={() => setNoticeFilter(filter)} />)}
            </View>
            {filteredNotices.length ? filteredNotices.map((notice) => (
              <View key={notice.id} style={styles.noticeCard}>
                <View style={styles.noticeTopRow}>
                  <Text style={styles.statusPill}>{noticeStatus(notice)}</Text>
                  <Text style={styles.priorityLabel}>{notice.priority === 3 ? "High" : notice.priority === 1 ? "Low" : "Medium"}</Text>
                </View>
                <Text style={styles.noticeTitle}>{notice.title}</Text>
                {notice.content ? <Text style={styles.noticeContent}>{notice.content}</Text> : null}
                {getNoticeAttachments(notice).map((attachment, index) => {
                  const attachmentKey = `${notice.id}-${index}`;
                  return attachment.mimeType?.startsWith("image/") ? (
                    <Image
                      key={attachmentKey}
                      source={{ uri: attachment.url }}
                      style={[styles.noticeImage, { aspectRatio: noticeImageAspectRatios[attachmentKey] || 1 }]}
                      resizeMode="contain"
                      onLoad={(event) => handleNoticeImageLoad(attachmentKey, event)}
                    />
                  ) : (
                    <TouchableOpacity
                      key={attachmentKey}
                      style={styles.attachmentLink}
                      onPress={() => openNoticeAttachment(attachment)}
                    >
                      <Text style={styles.attachmentLinkText}>{attachment.name || "Open attachment"}</Text>
                    </TouchableOpacity>
                  );
                })}
                <Text style={styles.noticeMeta}>Years: {(notice.target_years || YEARS).join(", ")} · Boards: {notice.target_board_ids?.length ? notice.target_board_ids.join(", ") : "All"}</Text>
                <Text style={styles.noticeMeta}>From {displayDate(notice.start_at)} · Until {notice.end_at ? displayDate(notice.end_at) : "No expiry"}</Text>
                <View style={styles.rowActions}>
                  <TouchableOpacity style={styles.secondaryButton} onPress={() => startEditNotice(notice)}><Text style={styles.secondaryButtonText}>Edit</Text></TouchableOpacity>
                  <TouchableOpacity style={styles.dangerOutlineButton} onPress={() => confirmDeleteNotice(notice)}><Text style={styles.dangerOutlineText}>Delete</Text></TouchableOpacity>
                </View>
              </View>
            )) : <Text style={styles.emptyText}>No notices match this filter.</Text>}
          </>
        ) : null}

        {activeTab === "emergency" ? (
          <>
            <Text style={styles.pageTitle}>Emergency</Text>
            <Text style={styles.pageDescription}>Monitor alerts and broadcast an emergency message to displays.</Text>
            <View style={[styles.statusPanel, alertMode !== "normal" && styles.statusPanelAlert]}>
              <Text style={styles.panelEyebrow}>Current system status</Text>
              <Text style={[styles.statusHeadline, alertMode !== "normal" && styles.alertColor]}>{alertMode === "normal" ? "All clear" : alertMode === "fire" ? "Fire alert active" : "Manual emergency active"}</Text>
              {activeAlert?.message ? <Text style={styles.panelBody}>{activeAlert.message}</Text> : null}
              {activeAlert?.created_at ? <Text style={styles.noticeMeta}>Started {displayDate(activeAlert.created_at)}</Text> : null}
              {activeAlert ? <TouchableOpacity style={styles.dangerButton} onPress={confirmResolveAlert} disabled={busyAction === "alert"}><Text style={styles.dangerButtonText}>{busyAction === "alert" ? "Working…" : "Resolve and clear alert"}</Text></TouchableOpacity> : null}
            </View>
            {alertMode === "normal" ? (
              <View style={styles.panel}>
                <SectionTitle title="Trigger manual emergency" />
                <Text style={styles.helperText}>This overrides normal notices on every connected display.</Text>
                <Field label="Emergency message" value={alertMessage} onChangeText={setAlertMessage} placeholder="Enter instructions for campus…" multiline />
                <TouchableOpacity style={styles.dangerButton} onPress={confirmTriggerAlert} disabled={busyAction === "alert"}><Text style={styles.dangerButtonText}>{busyAction === "alert" ? "Sending…" : "Trigger emergency alert"}</Text></TouchableOpacity>
              </View>
            ) : null}

            <SectionTitle title="Recent notifications" action="Refresh" onAction={loadEmergency} />
            <Text style={styles.helperText}>Select notification types to filter; no selection shows all.</Text>
            <View style={styles.wrapList}>
              {availableNotificationTypes.map((type) => <ChoiceChip key={type} label={type} selected={notificationTypes.includes(type)} onPress={() => setNotificationTypes((current) => current.includes(type) ? current.filter((item) => item !== type) : [...current, type])} />)}
            </View>
            {filteredNotifications.length ? filteredNotifications.map((item) => (
              <View key={item.id} style={styles.notificationRow}>
                <Text style={styles.notificationMessage}>{item.message}</Text>
                <Text style={styles.noticeMeta}>{item.type || item.event_type || "event"} · {displayDate(item.created_at)}</Text>
              </View>
            )) : <Text style={styles.emptyText}>No notifications to show.</Text>}
          </>
        ) : null}

        {activeTab === "devices" ? (
          <>
            <Text style={styles.pageTitle}>Devices</Text>
            <Text style={styles.pageDescription}>Live IoT heartbeat and display availability.</Text>
            <SectionTitle title="IoT device status" action="Refresh" onAction={loadDevices} />
            <View style={styles.chipRow}>
              {["online", "offline"].map((state) => <ChoiceChip key={state} label={state} selected={deviceStates.includes(state)} onPress={() => toggleStatusFilter(deviceStates, setDeviceStates, state)} />)}
            </View>
            {devices.length ? onlineDevices.map((device) => (
              <View key={device.device_id} style={styles.deviceRow}>
                <View style={[styles.stateDot, isOnline(device.last_seen_at) ? styles.onlineDot : styles.offlineDot]} />
                <View style={styles.deviceCopy}>
                  <Text style={styles.deviceName}>{device.device_id}</Text>
                  <Text style={styles.noticeMeta}>Last seen {displayDate(device.last_seen_at)} · Sensor {device.last_sensor_value ?? "-"}</Text>
                  <Text style={styles.noticeMeta}>Last fire {device.last_fire_at ? displayDate(device.last_fire_at) : "-"}</Text>
                </View>
                <Text style={styles.stateText}>{isOnline(device.last_seen_at) ? "Online" : "Offline"}</Text>
              </View>
            )) : <Text style={styles.emptyText}>No IoT heartbeat received yet.</Text>}

            {profile?.isSuperadmin ? (
              <>
                <SectionTitle title="Managed ESP32 registrations" action="Refresh" onAction={loadDevices} />
                {managedDevices.length ? managedDevices.map((device) => {
                  const deleting = busyAction === `delete-managed-device-${device.device_id}`;
                  return (
                    <View key={device.device_id} style={styles.deviceRow}>
                      <View style={[styles.stateDot, isOnline(device.last_seen_at) ? styles.onlineDot : styles.offlineDot]} />
                      <View style={styles.deviceCopy}>
                        <Text style={styles.deviceName}>{device.name}</Text>
                        <Text style={styles.noticeMeta}>{device.device_id}{device.board_id ? ` · Linked to ${boards.find((board) => board.board_id === device.board_id)?.name || device.board_id}` : " · No screen linked"}</Text>
                        <Text style={styles.noticeMeta}>{device.is_active ? "Registered" : "Disabled"} · {device.last_seen_at ? `Last seen ${displayDate(device.last_seen_at)}` : "Awaiting first heartbeat"}</Text>
                      </View>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${device.name} registration`}
                        disabled={Boolean(busyAction)}
                        onPress={() => confirmDeleteManagedDevice(device)}
                        style={[styles.dangerOutlineButton, busyAction && styles.disabled]}
                      >
                        {deleting ? <ActivityIndicator size="small" color="#9c3932" /> : <Text style={styles.dangerOutlineText}>Delete</Text>}
                      </TouchableOpacity>
                    </View>
                  );
                }) : <Text style={styles.emptyText}>No managed ESP32 registrations.</Text>}
              </>
            ) : null}

            <SectionTitle title="Display board status" action="Refresh" onAction={loadDevices} />
            <View style={styles.chipRow}>
              {["online", "offline"].map((state) => <ChoiceChip key={state} label={state} selected={boardStates.includes(state)} onPress={() => toggleStatusFilter(boardStates, setBoardStates, state)} />)}
            </View>
            {boards.length ? onlineBoards.map((board) => (
              <View key={board.board_id} style={styles.deviceRow}>
                <View style={[styles.stateDot, isOnline(board.last_seen) ? styles.onlineDot : styles.offlineDot]} />
                <View style={styles.deviceCopy}>
                  <Text style={styles.deviceName}>{board.name || board.board_id}</Text>
                  <Text style={styles.noticeMeta}>{board.location || board.board_id} · Last seen {displayDate(board.last_seen)}</Text>
                </View>
                <Text style={styles.stateText}>{isOnline(board.last_seen) ? "Online" : "Offline"}</Text>
              </View>
            )) : <Text style={styles.emptyText}>No display board has registered yet.</Text>}
          </>
        ) : null}

        {activeTab === "approvals" && profile?.isSuperadmin ? (
          <>
            <Text style={styles.pageTitle}>Admin approvals</Text>
            <Text style={styles.pageDescription}>Approve or reject requests for admin access.</Text>
            <SectionTitle title="Access requests" action="Refresh" onAction={loadRequests} />
            {adminRequests.length ? adminRequests.map((request) => (
              <View key={request.id} style={styles.approvalCard}>
                <Text style={styles.noticeTitle}>{request.display_name || "Unnamed applicant"}</Text>
                <Text style={styles.noticeContent}>{request.email}</Text>
                <Text style={styles.noticeMeta}>{request.status} · Submitted {displayDate(request.created_at)}</Text>
                {request.status === "pending" ? (
                  <View style={styles.rowActions}>
                    <TouchableOpacity style={styles.primaryButton} onPress={() => handleApproval(request.id, "approve")} disabled={busyAction === `approval-${request.id}`}><Text style={styles.primaryButtonText}>Approve</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.dangerOutlineButton} onPress={() => handleApproval(request.id, "reject")} disabled={busyAction === `approval-${request.id}`}><Text style={styles.dangerOutlineText}>Reject</Text></TouchableOpacity>
                  </View>
                ) : null}
              </View>
            )) : <Text style={styles.emptyText}>No admin requests yet.</Text>}
          </>
        ) : null}
      </ScrollView>

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuVisible(false)}>
          <Pressable style={styles.menuPanel} onPress={(event) => event.stopPropagation()}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => { setMenuVisible(false); navigation.navigate("Drawer"); }}
            >
              <Text style={styles.menuItemText}>Open display</Text>
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => { setMenuVisible(false); onLogout(); }}
            >
              <Text style={styles.menuSignOutText}>Sign out</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={Boolean(datePickerField)} transparent animationType="slide" onRequestClose={() => setDatePickerField("")}>
        <View style={styles.modalBackdrop}>
          <View style={styles.dateModal}>
            <Text style={styles.sectionTitle}>{datePickerField === "startAt" ? "Schedule start" : "Schedule end"}</Text>
            <DateTimePicker value={pickerDate} mode="date" display="spinner" onChange={(_event, value) => { if (value) setPickerDate(value); }} />
            <Text style={styles.fieldLabel}>Time (24-hour)</Text>
            <TextInput value={pickerTime} onChangeText={setPickerTime} placeholder="09:00" keyboardType="numbers-and-punctuation" style={styles.input} />
            <View style={styles.rowActions}>
              <TouchableOpacity style={styles.primaryButton} onPress={applySchedule}><Text style={styles.primaryButtonText}>Set time</Text></TouchableOpacity>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => setDatePickerField("")}><Text style={styles.secondaryButtonText}>Cancel</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#f3f6f4" },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: "#f5f2ea", borderBottomWidth: 1, borderBottomColor: "#c8ded3" },
  headerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  brandBlock: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  brandMark: { width: 44, height: 44 },
  brandCopy: { flex: 1 },
  brandTitle: { color: "#15221c", fontWeight: "800", fontSize: 16 },
  brandSubtitle: { color: "#64736b", fontSize: 12, marginTop: 2 },
  menuButton: { width: 42, height: 42, alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 1, borderColor: "#c8ded3", borderRadius: 8, backgroundColor: "#fbfefc" },
  menuIconLine: { width: 18, height: 2, borderRadius: 2, backgroundColor: "#147a5a" },
  menuBackdrop: { flex: 1, alignItems: "flex-end", paddingTop: 58, paddingHorizontal: 14, backgroundColor: "rgba(19, 34, 26, 0.18)" },
  menuPanel: { width: 190, borderWidth: 1, borderColor: "#dce4df", borderRadius: 9, backgroundColor: "#ffffff", paddingVertical: 5, shadowColor: "#18231d", shadowOpacity: 0.14, shadowRadius: 16, elevation: 8 },
  menuItem: { minHeight: 46, justifyContent: "center", paddingHorizontal: 15 },
  menuItemText: { color: "#24483d", fontSize: 14, fontWeight: "700" },
  menuSignOutText: { color: "#9b3932", fontSize: 14, fontWeight: "700" },
  menuDivider: { height: 1, backgroundColor: "#e6ece8" },
  tabsWrap: { backgroundColor: "#ffffff", borderBottomWidth: 1, borderBottomColor: "#dce4df" },
  tabs: { paddingHorizontal: 12, gap: 6 },
  tab: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabActive: { borderBottomColor: "#176b54" },
  tabText: { color: "#66736c", fontWeight: "700", fontSize: 13 },
  tabTextActive: { color: "#135f4b" },
  badge: { color: "#ffffff", backgroundColor: "#be3c35", overflow: "hidden", borderRadius: 10, paddingHorizontal: 6, fontSize: 11, fontWeight: "800" },
  messageBanner: { marginHorizontal: 14, marginTop: 10, borderRadius: 8, borderWidth: 1, padding: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  errorBanner: { backgroundColor: "#fff1f0", borderColor: "#f2c3bf" },
  successBanner: { backgroundColor: "#eff9f3", borderColor: "#b9dfc8" },
  messageText: { flex: 1, fontSize: 13, lineHeight: 18 },
  errorText: { color: "#9b302b" },
  successText: { color: "#226642" },
  dismiss: { color: "#536259", fontSize: 22, paddingHorizontal: 5 },
  content: { flex: 1 },
  contentInner: { padding: 16, paddingBottom: 36, gap: 12 },
  pageTitle: { color: "#17231d", fontSize: 25, fontWeight: "800", marginTop: 4 },
  pageDescription: { color: "#64736b", fontSize: 13, lineHeight: 19, marginBottom: 4 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { width: "48%", flexGrow: 1, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#dce4df", borderRadius: 10, padding: 13 },
  statLabel: { color: "#6e7c74", fontSize: 12, fontWeight: "700" },
  statValue: { color: "#1c2a22", fontSize: 23, fontWeight: "800", marginTop: 4 },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, marginBottom: 2 },
  sectionTitle: { color: "#1b2b22", fontSize: 17, fontWeight: "800", flex: 1 },
  smallButton: { minHeight: 34, justifyContent: "center", borderWidth: 1, borderColor: "#d2ddd6", borderRadius: 7, paddingHorizontal: 11, backgroundColor: "#ffffff" },
  smallButtonText: { color: "#315345", fontWeight: "700", fontSize: 12 },
  panel: { padding: 14, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#dce4df", borderRadius: 10, gap: 9 },
  fieldGroup: { marginBottom: 8 },
  fieldLabel: { color: "#405249", fontSize: 12, fontWeight: "700", marginBottom: 6 },
  input: { minHeight: 44, borderWidth: 1, borderColor: "#d5dfd9", backgroundColor: "#fbfcfb", color: "#18231d", borderRadius: 8, paddingHorizontal: 11, paddingVertical: 10, fontSize: 14 },
  textArea: { minHeight: 90 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 8 },
  wrapList: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: { borderWidth: 1, borderColor: "#d7e0da", borderRadius: 8, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: "#ffffff" },
  chipSelected: { backgroundColor: "#e7f2ec", borderColor: "#4e8d70" },
  chipText: { color: "#56665d", fontSize: 12, fontWeight: "700" },
  chipTextSelected: { color: "#195c43" },
  disabled: { opacity: 0.5 },
  helperText: { color: "#718078", fontSize: 12, lineHeight: 17, marginBottom: 8 },
  scheduleRow: { flexDirection: "row", gap: 10 },
  scheduleField: { flex: 1 },
  dateButton: { borderWidth: 1, borderColor: "#d5dfd9", borderRadius: 8, padding: 10, minHeight: 42, justifyContent: "center", backgroundColor: "#fbfcfb" },
  dateButtonText: { color: "#24372c", fontSize: 12, fontWeight: "600" },
  clearDate: { color: "#8b4a40", fontSize: 11, fontWeight: "700", paddingTop: 6 },
  rowActions: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 8 },
  primaryButton: { flex: 1, minHeight: 42, backgroundColor: "#176b54", borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 13, paddingVertical: 10 },
  primaryButtonText: { color: "#ffffff", fontWeight: "800", fontSize: 13, textAlign: "center" },
  secondaryButton: { minHeight: 42, borderWidth: 1, borderColor: "#d3ddd7", borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#ffffff" },
  secondaryButtonText: { color: "#405249", fontWeight: "700", fontSize: 13 },
  dangerOutlineButton: { minHeight: 42, borderWidth: 1, borderColor: "#e8c7c3", borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#ffffff" },
  dangerOutlineText: { color: "#9c3932", fontWeight: "700", fontSize: 13 },
  dangerButton: { minHeight: 44, backgroundColor: "#a73630", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12, alignItems: "center", justifyContent: "center", marginTop: 10 },
  dangerButtonText: { color: "#ffffff", fontWeight: "800", fontSize: 14 },
  attachmentSection: { gap: 7 },
  attachmentRow: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, borderWidth: 1, borderColor: "#dce4df", borderRadius: 8, backgroundColor: "#ffffff" },
  attachmentName: { flex: 1, color: "#405249", fontSize: 12 },
  attachmentRemove: { color: "#9b3932", fontSize: 12, fontWeight: "700" },
  attachmentLink: { paddingVertical: 4 },
  attachmentLinkText: { color: "#176b54", fontSize: 12, fontWeight: "700", textDecorationLine: "underline" },
  noticeCard: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#dce4df", borderRadius: 10, padding: 13, gap: 7 },
  noticeTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statusPill: { color: "#315a45", backgroundColor: "#e9f3ec", overflow: "hidden", borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4, fontSize: 11, fontWeight: "800" },
  priorityLabel: { color: "#69776f", fontSize: 11, fontWeight: "700" },
  noticeTitle: { color: "#19251e", fontSize: 16, fontWeight: "800" },
  noticeContent: { color: "#53635a", fontSize: 13, lineHeight: 19 },
  noticeMeta: { color: "#718078", fontSize: 11, lineHeight: 16 },
  noticeImage: { width: "100%", borderRadius: 8, backgroundColor: "#eef2ef" },
  emptyText: { color: "#738078", textAlign: "center", paddingVertical: 22, fontSize: 13 },
  statusPanel: { padding: 16, borderRadius: 10, backgroundColor: "#edf6ef", borderWidth: 1, borderColor: "#c7e3cf", gap: 7 },
  statusPanelAlert: { backgroundColor: "#fff0ec", borderColor: "#efc5bb" },
  panelEyebrow: { color: "#718078", fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  statusHeadline: { color: "#236444", fontSize: 23, fontWeight: "900" },
  alertColor: { color: "#a63b31" },
  panelBody: { color: "#4d5e54", fontSize: 14, lineHeight: 20 },
  notificationRow: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#dce4df", borderRadius: 9, padding: 12, gap: 6 },
  notificationMessage: { color: "#27382e", fontSize: 13, fontWeight: "600", lineHeight: 18 },
  deviceRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#dce4df", borderRadius: 9 },
  stateDot: { width: 9, height: 9, borderRadius: 5 },
  onlineDot: { backgroundColor: "#2d9562" },
  offlineDot: { backgroundColor: "#b55249" },
  deviceCopy: { flex: 1, gap: 3 },
  deviceName: { color: "#24342b", fontWeight: "800", fontSize: 13 },
  stateText: { color: "#57675e", fontSize: 11, fontWeight: "800" },
  approvalCard: { backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#dce4df", borderRadius: 10, padding: 14, gap: 7 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(12, 24, 18, 0.42)" },
  dateModal: { backgroundColor: "#ffffff", borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 18, paddingBottom: Platform.OS === "ios" ? 30 : 18, gap: 9 },
});