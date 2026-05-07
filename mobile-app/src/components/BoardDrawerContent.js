import { DrawerContentScrollView } from "@react-navigation/drawer";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

const YEARS = [2, 3, 4];

export default function BoardDrawerContent({ navigation, boards }) {
  const boardMap = new Map();
  [{ board_id: "main-board", name: "Main Board" }, ...(Array.isArray(boards) ? boards : [])].forEach((board) => {
    if (board?.board_id) {
      boardMap.set(board.board_id, board);
    }
  });
  const boardList = Array.from(boardMap.values());

  const goToBoard = (boardId, year) => {
    navigation.navigate("NoticeBoard", { boardId, year });
  };

  return (
    <DrawerContentScrollView style={styles.container}>
      <View style={styles.brand}>
        <Text style={styles.icon}>SN</Text>
        <Text style={styles.brandText}>SMART NOTICE BOARD</Text>
      </View>

      <Text style={styles.heading}>Boards</Text>
      {boardList.map((board) => (
        <View key={board.board_id} style={styles.group}>
          <TouchableOpacity style={styles.boardItem} onPress={() => goToBoard(board.board_id, null)}>
            <Text style={styles.boardText}>{board.name || board.board_id}</Text>
            <Text style={styles.boardMeta}>{board.board_id}</Text>
          </TouchableOpacity>
          <View style={styles.yearRow}>
            {YEARS.map((year) => (
              <TouchableOpacity key={`${board.board_id}-${year}`} style={styles.yearChip} onPress={() => goToBoard(board.board_id, year)}>
                <Text style={styles.yearText}>Year {year}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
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
  yearRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  yearChip: {
    borderWidth: 1,
    borderColor: "#334155",
    backgroundColor: "#020617",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  yearText: {
    color: "#cbd5e1",
    fontWeight: "700",
    fontSize: 12,
  },
});
