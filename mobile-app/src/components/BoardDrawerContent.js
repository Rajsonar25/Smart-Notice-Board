import { useEffect, useState } from "react";
import { DrawerContentScrollView } from "@react-navigation/drawer";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

const YEARS = [2, 3, 4];

export default function BoardDrawerContent({ navigation, boards, state, student, admin, onStudentLogout, onAdminLogout }) {
  const [selectedYear, setSelectedYear] = useState(student?.year || 2);
  const [yearOpen, setYearOpen] = useState(false);
  const accountEmail = student?.email || admin?.email || "";
  const accountName = student?.email || admin?.displayName || admin?.email || "Account";
  const accountLabel = student ? `Year ${student.year}` : admin?.role || "Admin";
  const accountInitial = accountName.charAt(0).toUpperCase();

  const handleLogout = async () => {
    if (admin) {
      await onAdminLogout?.();
    } else {
      await onStudentLogout();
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
          <Image source={require("../../assets/college-logo-small.png")} style={styles.brandLogo} resizeMode="contain" />
          <Text style={styles.brandText}>Smart Notice Board</Text>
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
            <TouchableOpacity style={[styles.boardItem, activeBoardId === board.board_id && styles.boardItemActive]} onPress={() => goToBoard(board.board_id)}>
              <Text style={styles.boardText}>{board.name || board.board_id}</Text>
              <Text style={styles.boardMeta}>{board.board_id}</Text>
            </TouchableOpacity>
          </View>
        ))}
      </DrawerContentScrollView>

      {student || admin ? (
        <View style={styles.footer}>
          <View style={styles.studentCard}>
            <View style={styles.studentAvatar}>
              <Text style={styles.studentAvatarText}>{accountInitial}</Text>
            </View>
            <View style={styles.studentInfo}>
              <Text style={styles.studentEmail}>{accountName}</Text>
              <Text style={styles.studentMeta}>{accountLabel}{accountEmail && accountName !== accountEmail ? ` · ${accountEmail}` : ""}</Text>
            </View>
          </View>
          {admin ? (
            <TouchableOpacity style={styles.backToAdminButton} onPress={() => navigation.getParent()?.navigate("Home")}>
              <Text style={styles.backToAdminText}>Back to admin</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutButtonText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  container: {
    backgroundColor: "#ffffff",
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
    borderBottomColor: "#dce4df",
    backgroundColor: "#f5f2ea",
  },
  brandLogo: {
    width: 42,
    height: 42,
  },
  brandText: {
    color: "#24483d",
    fontWeight: "900",
    flex: 1,
    fontSize: 15,
  },
  heading: {
    color: "#64736b",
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
    color: "#52645a",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 10,
  },
  yearSelector: {
    borderWidth: 1,
    borderColor: "#dce4df",
    borderRadius: 10,
    backgroundColor: "#f8faf8",
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  yearSelectorLabel: {
    color: "#718078",
    fontWeight: "700",
    textTransform: "uppercase",
    fontSize: 12,
  },
  yearSelectorValue: {
    color: "#24483d",
    fontWeight: "800",
    marginTop: 2,
  },
  yearSelectorChevron: {
    color: "#147a5a",
    fontWeight: "900",
    fontSize: 18,
  },
  yearOptions: {
    marginTop: 10,
    gap: 8,
  },
  yearOption: {
    borderWidth: 1,
    borderColor: "#dce4df",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  yearOptionActive: {
    backgroundColor: "#e8f2ed",
    borderColor: "#4f9d87",
  },
  yearOptionText: {
    color: "#52645a",
    fontWeight: "700",
    fontSize: 12,
  },
  yearOptionTextActive: {
    color: "#155c45",
  },
  yearOptionMeta: {
    color: "#718078",
    fontSize: 11,
    marginTop: 4,
  },
  yearOptionMetaActive: {
    color: "#155c45",
    fontWeight: "700",
  },
  group: {
    marginHorizontal: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#dce4df",
    borderRadius: 10,
    backgroundColor: "#ffffff",
    padding: 10,
  },
  boardItem: {
    paddingVertical: 6,
  },
  boardItemActive: {
    borderLeftWidth: 3,
    borderLeftColor: "#147a5a",
    paddingLeft: 9,
  },
  boardText: {
    color: "#24483d",
    fontSize: 15,
    fontWeight: "800",
  },
  boardMeta: {
    color: "#718078",
    fontSize: 12,
    marginTop: 2,
  },
  footer: {
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#dce4df",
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
    backgroundColor: "#e8f2ed",
    alignItems: "center",
    justifyContent: "center",
  },
  studentAvatarText: {
    color: "#155c45",
    fontWeight: "900",
    fontSize: 16,
  },
  studentInfo: {
    flex: 1,
  },
  studentEmail: {
    color: "#24483d",
    fontWeight: "800",
    fontSize: 13,
  },
  studentMeta: {
    color: "#718078",
    fontSize: 12,
    marginTop: 2,
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: "#d3ddd7",
    borderRadius: 8,
    backgroundColor: "#ffffff",
    paddingVertical: 10,
    alignItems: "center",
  },
  logoutButtonText: {
    color: "#24483d",
    fontWeight: "800",
    fontSize: 14,
  },
  backToAdminButton: {
    borderRadius: 8,
    backgroundColor: "#147a5a",
    paddingVertical: 10,
    alignItems: "center",
    marginBottom: 8,
  },
  backToAdminText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 14,
  },
});
