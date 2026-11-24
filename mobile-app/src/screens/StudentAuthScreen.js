import { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../supabaseClient";

const YEARS = [2, 3, 4];

export default function StudentAuthScreen({ navigation, onStudentLogin }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [year, setYear] = useState(2);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const normalizeEmail = (value) => value.trim().toLowerCase();

  const fetchStudent = async (emailValue) => {
    const { data, error: fetchError } = await supabase
      .from("students")
      .select("id, email, year, mobile")
      .eq("email", normalizeEmail(emailValue))
      .limit(1);

    if (fetchError) {
      throw fetchError;
    }

    return data?.[0] || null;
  };

  const handleLogin = async () => {
    setError("");
    if (!email.trim()) {
      setError("Enter your email to continue.");
      return;
    }

    setLoading(true);
    try {
      const student = await fetchStudent(email);
      if (!student) {
        setError("Student not found. Please sign up first.");
        return;
      }
      await onStudentLogin?.(student);
      navigation.reset({ index: 0, routes: [{ name: "PublicDisplay" }] });
    } catch (err) {
      setError(err?.message || "Unable to log in.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async () => {
    setError("");
    if (!email.trim() || !mobile.trim()) {
      setError("Please fill in email, mobile number, and year.");
      return;
    }

    setLoading(true);
    try {
      const existing = await fetchStudent(email);
      if (existing) {
        setError("Account already exists. Please login instead.");
        return;
      }

      const { data, error: insertError } = await supabase
        .from("students")
        .insert({
          email: normalizeEmail(email),
          year: Number(year),
          mobile: mobile.trim(),
        })
        .select("id, email, year, mobile")
        .single();

      if (insertError) {
        throw insertError;
      }

      await onStudentLogin?.(data);
      navigation.reset({ index: 0, routes: [{ name: "PublicDisplay" }] });
    } catch (err) {
      setError(err?.message || "Unable to sign up.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.brandBlock}>
        <Image source={require("../../assets/college-logo-wide.png")} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>Student Access</Text>
        <Text style={styles.subtitle}>Login or sign up to view notices</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabButton, mode === "login" && styles.tabButtonActive]}
            onPress={() => setMode("login")}
          >
            <Text style={[styles.tabText, mode === "login" && styles.tabTextActive]}>Login</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, mode === "signup" && styles.tabButtonActive]}
            onPress={() => setMode("signup")}
          >
            <Text style={[styles.tabText, mode === "signup" && styles.tabTextActive]}>Sign Up</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Email address</Text>
        <TextInput
          style={styles.input}
          placeholder="you@school.edu"
          placeholderTextColor="#66766c"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        {mode === "signup" ? (
          <>
            <Text style={styles.label}>Mobile number</Text>
            <TextInput
              style={styles.input}
              placeholder="9876543210"
              placeholderTextColor="#66766c"
              keyboardType="phone-pad"
              value={mobile}
              onChangeText={setMobile}
            />

            <Text style={styles.label}>Year</Text>
            <View style={styles.yearRow}>
              {YEARS.map((value) => (
                <TouchableOpacity
                  key={`year-${value}`}
                  style={[styles.yearChip, year === value && styles.yearChipActive]}
                  onPress={() => setYear(value)}
                >
                  <Text style={[styles.yearChipText, year === value && styles.yearChipTextActive]}>Year {value}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={styles.button}
          onPress={mode === "login" ? handleLogin : handleSignup}
          disabled={loading}
        >
          {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>{mode === "login" ? "Login" : "Sign Up"}</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.navigate("RoleSelect")}>
          <Text style={styles.secondaryButtonText}>Back</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: "#eef6f1" },
  container: {
    flexGrow: 1,
    backgroundColor: "#eef6f1",
    padding: 24,
    justifyContent: "center",
  },
  brandBlock: {
    marginBottom: 28,
    alignItems: "center",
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
  tabRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 18,
  },
  tabButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  tabButtonActive: {
    backgroundColor: "#147a5a",
    borderColor: "#147a5a",
  },
  tabText: {
    color: "#6b7280",
    fontWeight: "800",
  },
  tabTextActive: {
    color: "#ffffff",
  },
  label: {
    color: "#6b7280",
    fontWeight: "700",
    fontSize: 13,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#111827",
    marginBottom: 12,
    backgroundColor: "#ffffff",
  },
  yearRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  yearChip: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "#ffffff",
  },
  yearChipActive: {
    backgroundColor: "#147a5a",
    borderColor: "#147a5a",
  },
  yearChipText: {
    color: "#6b7280",
    fontWeight: "800",
  },
  yearChipTextActive: {
    color: "#ffffff",
  },
  button: {
    backgroundColor: "#147a5a",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 6,
  },
  buttonText: {
    color: "#ffffff",
    fontWeight: "800",
    fontSize: 16,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 10,
    backgroundColor: "#ffffff",
  },
  secondaryButtonText: {
    color: "#111827",
    fontWeight: "800",
    fontSize: 16,
  },
  error: {
    color: "#374151",
    backgroundColor: "#f3f4f6",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
});
