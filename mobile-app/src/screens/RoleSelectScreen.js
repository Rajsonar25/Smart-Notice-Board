import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export default function RoleSelectScreen({ onSelectRole }) {
  return (
    <View style={styles.container}>
      <View style={styles.brandBlock}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>SN</Text>
        </View>
        <Text style={styles.title}>Smart Notice Board</Text>
        <Text style={styles.subtitle}>Choose how you want to continue</Text>
      </View>

      <View style={styles.card}>
        <TouchableOpacity style={styles.primaryButton} onPress={() => onSelectRole("student")}>
          <Text style={styles.primaryButtonText}>Student</Text>
          <Text style={styles.primaryHint}>Email OTP + year + branch</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryButton} onPress={() => onSelectRole("admin")}>
          <Text style={styles.secondaryButtonText}>Teacher / Admin</Text>
          <Text style={styles.secondaryHint}>Email + password</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0b1424",
    padding: 24,
    justifyContent: "center",
  },
  brandBlock: {
    alignItems: "center",
    marginBottom: 24,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "#22d3ee",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  logoText: {
    color: "#020617",
    fontWeight: "900",
    fontSize: 20,
  },
  title: {
    color: "#f8fafc",
    fontSize: 26,
    fontWeight: "900",
  },
  subtitle: {
    color: "#94a3b8",
    marginTop: 6,
  },
  card: {
    borderWidth: 1,
    borderColor: "#1e293b",
    backgroundColor: "#0f172a",
    borderRadius: 16,
    padding: 20,
    gap: 14,
  },
  primaryButton: {
    borderRadius: 12,
    backgroundColor: "#22d3ee",
    paddingVertical: 16,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#020617",
    fontWeight: "900",
    fontSize: 18,
  },
  secondaryButton: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#38bdf8",
    paddingVertical: 16,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#e2e8f0",
    fontWeight: "900",
    fontSize: 18,
  },
  primaryHint: {
    color: "#0f172a",
    marginTop: 6,
    fontWeight: "700",
  },
  secondaryHint: {
    color: "#cbd5e1",
    marginTop: 6,
    fontWeight: "700",
  },
});
