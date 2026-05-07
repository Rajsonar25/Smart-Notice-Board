import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export default function HomeScreen({ navigation, profile, onLogout }) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>SN</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.brand}>Smart Notice Board</Text>
          <Text style={styles.subtitle}>{profile?.displayName || profile?.email || "Admin"}</Text>
        </View>
      </View>

      <Text style={styles.title}>Admin Page</Text>
      <Text style={styles.copy}>Manage the notice display flow from inside the mobile app. Open the display board to review live board/year filtering.</Text>

      <View style={styles.grid}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>Live</Text>
          <Text style={styles.statLabel}>Display Mode</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>2-4</Text>
          <Text style={styles.statLabel}>Year Filters</Text>
        </View>
      </View>

      <TouchableOpacity style={styles.button} onPress={() => navigation.replace("Drawer")}>
        <Text style={styles.buttonText}>Open Display</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.secondary} onPress={onLogout}>
        <Text style={styles.secondaryText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
    padding: 24,
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 24,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#e5e7eb",
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    color: "#374151",
    fontWeight: "900",
    fontSize: 18,
  },
  headerText: {
    flex: 1,
  },
  brand: {
    color: "#000000",
    fontSize: 18,
    fontWeight: "900",
  },
  title: {
    fontSize: 30,
    fontWeight: "900",
    color: "#000000",
  },
  subtitle: {
    fontSize: 14,
    color: "#6b7280",
    marginTop: 3,
  },
  copy: {
    color: "#6b7280",
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 24,
  },
  grid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 18,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 14,
    padding: 16,
    backgroundColor: "#f9fafb",
  },
  statValue: {
    color: "#000000",
    fontSize: 22,
    fontWeight: "900",
  },
  statLabel: {
    color: "#6b7280",
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
  },
  button: {
    backgroundColor: "#e5e7eb",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonText: {
    color: "#000000",
    fontWeight: "800",
    fontSize: 16,
  },
  secondary: {
    marginTop: 16,
    alignItems: "center",
  },
  secondaryText: {
    color: "#374151",
    fontWeight: "800",
  },
});
