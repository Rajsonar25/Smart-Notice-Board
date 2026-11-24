import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function RoleSelectScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.brandBlock}>
        <Image source={require("../../assets/college-logo-wide.png")} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>Smart Notice Board</Text>
        <Text style={styles.subtitle}>Choose your role to continue</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>I am a...</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.navigate("StudentAuth")}>
          <Text style={styles.primaryButtonText}>Student</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.navigate("Login")}>
          <Text style={styles.secondaryButtonText}>Admin</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#eef6f1",
    padding: 24,
    justifyContent: "center",
  },
  brandBlock: {
    alignItems: "center",
    marginBottom: 28,
  },
  logo: {
    width: "100%",
    maxWidth: 340,
    height: 86,
    marginBottom: 16,
  },
  title: {
    fontSize: 30,
    fontWeight: "900",
    color: "#000000",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: "#6b7280",
    marginTop: 6,
    textAlign: "center",
  },
  card: {
    borderWidth: 1,
    borderColor: "#c8ded3",
    borderRadius: 10,
    backgroundColor: "#ffffff",
    padding: 22,
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 5,
  },
  cardTitle: {
    color: "#000000",
    fontWeight: "800",
    fontSize: 18,
    marginBottom: 18,
  },
  primaryButton: {
    backgroundColor: "#147a5a",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 16,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#ffffff",
  },
  secondaryButtonText: {
    color: "#111827",
    fontWeight: "800",
    fontSize: 16,
  },
});
