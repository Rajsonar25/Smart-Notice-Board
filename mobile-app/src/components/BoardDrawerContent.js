import { useEffect, useState } from "react";
import { DrawerContentScrollView } from "@react-navigation/drawer";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const YEARS = [2, 3, 4];

export default function BoardDrawerContent({ navigation, boards, state, student, onStudentLogout }) {
  const [selectedYear, setSelectedYear] = useState(student?.year || 2);
  const [yearOpen, setYearOpen] = useState(false);
  const studentInitial = (student?.email || "S").charAt(0).toUpperCase();

  const handleLogout = () => {
    if (onStudentLogout) {
      onStudentLogout();
    }
    // Reset navigation to RoleSelect after logout
    const parent = navigation.getParent();
    if (parent) {
      parent.reset({
        index: 0,
        routes: [{ name: "RoleSelect" }],
      });
    }
  };
  const boardMap = new Map();
  [{ board_id: "main-board", name: "Main Board" }, ...(Array.isArray(boards) ? boards : [])].forEach((board) => {
    if (board?.board_id) {
      boardMap.set(board.board_id, board);
    }
  });
  const boardList = Array.from(boardMap.values());

  const activeRoute = state?.routes?.[state?.index ?? 0];
  const activeBoardId = activeRoute?.params?.boardId || "main-board";
  const activeYear = activeRoute?.params?.year;

  useEffect(() => {
    if (typeof activeYear === "number" && activeYear !== selectedYear) {
      setSelectedYear(activeYear);
    }
  }, [activeYear, selectedYear]);

  const goToBoard = (boardId) => {
    navigation.navigate("NoticeBoard", { boardId, year: selectedYear });
  };

  const applyYear = (year) => {
    setSelectedYear(year);
    setYearOpen(false);
    navigation.navigate("NoticeBoard", { boardId: activeBoardId, year });
  };

  return (
    <View style={styles.wrapper}>
      <DrawerContentScrollView style={styles.container}>
        <View style={styles.brand}>
          <Text style={styles.icon}>SN</Text>
          <Text style={styles.brandText}>SMART NOTICE BOARD</Text>
        </View>

        <View style={styles.yearSection}>
          <Text style={styles.yearTitle}>Filter notices by year</Text>
          <TouchableOpacity style={styles.yearSelector} onPress={() => setYearOpen((prev) => !prev)}>
            <View>
              <Text style={styles.yearSelectorLabel}>Selected year</Text>
              <Text style={styles.yearSelectorValue}>Year {selectedYear}</Text>
            </View>
            <Text style={styles.yearSelectorChevron}>{yearOpen ? "-" : "+"}</Text>
          </TouchableOpacity>
          {yearOpen ? (
            <View style={styles.yearOptions}>
              {YEARS.map((year) => (
                <TouchableOpacity
                  key={`year-${year}`}
                  style={[styles.yearOption, selectedYear === year && styles.yearOptionActive]}
                  onPress={() => applyYear(year)}
                >
                  <Text style={[styles.yearOptionText, selectedYear === year && styles.yearOptionTextActive]}>
                    Year {year}
                  </Text>
                  <Text style={[styles.yearOptionMeta, selectedYear === year && styles.yearOptionMetaActive]}>
                    {selectedYear === year ? "Selected" : "Tap to select"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>

        <Text style={styles.heading}>Boards</Text>
        {boardList.map((board) => (
          <View key={board.board_id} style={styles.group}>
            <TouchableOpacity style={styles.boardItem} onPress={() => goToBoard(board.board_id)}>
              <Text style={styles.boardText}>{board.name || board.board_id}</Text>
              <Text style={styles.boardMeta}>{board.board_id}</Text>
            </TouchableOpacity>
          </View>
        ))}
      </DrawerContentScrollView>

      {student ? (
        <View style={styles.footer}>
          <View style={styles.studentCard}>
            <View style={styles.studentAvatar}>
              <Text style={styles.studentAvatarText}>{studentInitial}</Text>
            </View>
            <View style={styles.studentInfo}>
              <Text style={styles.studentEmail}>{student.email}</Text>
              <Text style={styles.studentMeta}>Year {student.year}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutButtonText}>Logout</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: "#020617",
  },
  container: {
    backgroundColor: "#020617",
    flex: 1,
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
  yearSection: {
    marginHorizontal: 12,
    marginTop: 16,
    marginBottom: 6,
  },
  yearTitle: {
    color: "#cbd5e1",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 10,
  },
  yearSelector: {
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 12,
    backgroundColor: "#0f172a",
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  yearSelectorLabel: {
    color: "#94a3b8",
    fontWeight: "700",
    textTransform: "uppercase",
    fontSize: 12,
  },
  yearSelectorValue: {
    color: "#f8fafc",
    fontWeight: "800",
    marginTop: 2,
  },
  yearSelectorChevron: {
    color: "#22d3ee",
    fontWeight: "900",
    fontSize: 18,
  },
  yearOptions: {
    marginTop: 10,
    gap: 8,
  },
  yearOption: {
    borderWidth: 1,
    borderColor: "#334155",
    backgroundColor: "#020617",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  yearOptionActive: {
    backgroundColor: "#22d3ee",
    borderColor: "#22d3ee",
  },
  yearOptionText: {
    color: "#cbd5e1",
    fontWeight: "700",
    fontSize: 12,
  },
  yearOptionTextActive: {
    color: "#020617",
  },
  yearOptionMeta: {
    color: "#64748b",
    fontSize: 11,
    marginTop: 4,
  },
  yearOptionMetaActive: {
    color: "#0f172a",
    fontWeight: "700",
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
  boardText: {
    color: "#f8fafc",
    fontSize: 15,
    fontWeight: "800",
  },
  boardMeta: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 2,
  },
  footer: {
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#1e293b",
    paddingTop: 12,
  },
  studentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  studentAvatar: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#22d3ee",
    alignItems: "center",
    justifyContent: "center",
  },
  studentAvatarText: {
    color: "#020617",
    fontWeight: "900",
    fontSize: 16,
  },
  studentInfo: {
    flex: 1,
  },
  studentEmail: {
    color: "#f8fafc",
    fontWeight: "800",
    fontSize: 13,
  },
  studentMeta: {
    color: "#94a3b8",
    fontSize: 12,
    marginTop: 2,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 10,
    backgroundColor: "#020617",
    paddingVertical: 10,
    alignItems: "center",
  },
  logoutButtonText: {
    color: "#f8fafc",
    fontWeight: "800",
    fontSize: 14,
  },
});
