import { useEffect, useMemo, useRef, useState } from "react";
import { DrawerContentScrollView } from "@react-navigation/drawer";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Picker } from "@react-native-picker/picker";

const YEARS = [2, 3, 4];

export default function BoardDrawerContent({ navigation, boards, notices, state, defaultYear, onLogout }) {
  const [selectedYear, setSelectedYear] = useState(defaultYear ?? YEARS[0]);
  const hasInitializedYear = useRef(false);

  const activeRoute = state?.routes?.[state.index];
  const activeBoardId = activeRoute?.params?.boardId || "main-board";
  const activeYear = activeRoute?.params?.year ?? null;

  useEffect(() => {
    if (hasInitializedYear.current) return;
    if (!defaultYear) return;
    setSelectedYear(defaultYear);
    hasInitializedYear.current = true;
  }, [defaultYear]);

  const boardList = useMemo(() => {
    const boardMap = new Map();
    [{ board_id: "main-board", name: "Main Board" }, ...(Array.isArray(boards) ? boards : [])].forEach((board) => {
      if (board?.board_id) {
        boardMap.set(board.board_id, board);
      }
    });

    if (!Array.isArray(notices) || !notices.length) {
      return Array.from(boardMap.values());
    }

    (notices || []).forEach((notice) => {
      const years = Array.isArray(notice.target_years) ? notice.target_years : [];
      const matchesYear = !years.length || years.includes(selectedYear);
      if (!matchesYear) return;
      (notice.target_board_ids || []).forEach((boardId) => {
        if (boardId && !boardMap.has(boardId)) {
          boardMap.set(boardId, { board_id: boardId, name: boardId });
        }
      });
    });

    return Array.from(boardMap.values());
  }, [boards, notices, selectedYear]);

  useEffect(() => {
    if (activeBoardId === "main-board") return;
    if (activeYear === selectedYear) return;
    navigation.navigate("NoticeBoard", { boardId: activeBoardId, year: selectedYear });
  }, [activeBoardId, activeYear, navigation, selectedYear]);

  const goToBoard = (boardId) => {
    const year = boardId === "main-board" ? null : selectedYear;
    navigation.navigate("NoticeBoard", { boardId, year });
  };

  return (
    <DrawerContentScrollView style={styles.container}>
      <View style={styles.brand}>
        <Text style={styles.icon}>SN</Text>
        <Text style={styles.brandText}>SMART NOTICE BOARD</Text>
      </View>

      <View style={styles.filterBlock}>
        <Text style={styles.filterLabel}>Year</Text>
        <View style={styles.pickerField}>
          <Picker selectedValue={selectedYear} onValueChange={setSelectedYear} dropdownIconColor="#e2e8f0" style={styles.picker}>
            {YEARS.map((year) => (
              <Picker.Item key={year} label={`Year ${year}`} value={year} />
            ))}
          </Picker>
        </View>
      </View>

      <Text style={styles.heading}>Boards</Text>
      {boardList.map((board) => (
        <View key={board.board_id} style={styles.group}>
          <TouchableOpacity
            style={[styles.boardItem, activeBoardId === board.board_id && styles.boardItemActive]}
            onPress={() => goToBoard(board.board_id)}
          >
            <Text style={[styles.boardText, activeBoardId === board.board_id && styles.boardTextActive]}>
              {board.name || board.board_id}
            </Text>
            <Text style={styles.boardMeta}>{board.board_id}</Text>
          </TouchableOpacity>
        </View>
      ))}

      <View style={styles.logoutSection}>
        <TouchableOpacity style={styles.logoutButton} onPress={onLogout}>
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>
    </DrawerContentScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#020617",
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#1e293b",
    backgroundColor: "#0f172a",
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#22d3ee",
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 20,
  },
  brandText: {
    color: "#e2e8f0",
    fontWeight: "900",
    letterSpacing: 1,
    flex: 1,
  },
  heading: {
    color: "#94a3b8",
    fontSize: 16,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginTop: 18,
    marginBottom: 10,
    textTransform: "uppercase",
  },
  filterBlock: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#1e293b",
    backgroundColor: "#0f172a",
  },
  filterLabel: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  pickerField: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#334155",
    overflow: "hidden",
    backgroundColor: "#020617",
  },
  picker: {
    color: "#e2e8f0",
  },
  group: {
    marginHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 12,
    backgroundColor: "#0f172a",
    padding: 10,
  },
  boardItem: {
    paddingVertical: 6,
  },
  boardItemActive: {
    borderRadius: 10,
    backgroundColor: "rgba(34, 211, 238, 0.12)",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  boardText: {
    color: "#f8fafc",
    fontSize: 15,
    fontWeight: "800",
  },
  boardTextActive: {
    color: "#67e8f9",
  },
  boardMeta: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 2,
  },
  logoutSection: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 24,
    borderTopWidth: 1,
    borderTopColor: "#1e293b",
    paddingTop: 16,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#0f172a",
  },
  logoutText: {
    color: "#fca5a5",
    fontWeight: "800",
  },
});
