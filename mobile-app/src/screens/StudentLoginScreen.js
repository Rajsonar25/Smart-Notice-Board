import { useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { createStudentProfile, fetchStudentProfileByEmail, updateStudentLastLogin } from "../studentApi";

const YEARS = [2, 3, 4];
const BRANCHES = [
  "Computer",
  "Information Technology",
  "Electronics and Telecommunications",
  "Elecrical",
  "Instumentation",
  "AIDS",
];

export default function StudentLoginScreen({ onLogin, onBack, pushToken }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [year, setYear] = useState(YEARS[0]);
  const [branch, setBranch] = useState(BRANCHES[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const normalizedMobileNumber = useMemo(() => {
    const trimmed = mobileNumber.trim();
    const digits = trimmed.replace(/\D/g, "");
    if (trimmed.startsWith("+")) {
      return `+${digits}`;
    }
    if (digits.length === 10) {
      return `+91${digits}`;
    }
    return digits ? `+${digits}` : "";
  }, [mobileNumber]);
  const mobileNumberIsValid = /^\+[1-9]\d{7,14}$/.test(normalizedMobileNumber);
  const canSubmit = useMemo(
    () => email.trim().length > 3 && !loading && (mode !== "signup" || mobileNumberIsValid),
    [email, loading, mobileNumberIsValid, mode]
  );

  const handleLogin = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError("");

    try {
      const profile = await fetchStudentProfileByEmail(email);
      if (!profile) {
        setError("Student not found. Please sign up first.");
        return;
      }
      let nextProfile = profile;
      try {
        const updatedProfile = await updateStudentLastLogin(profile.email, pushToken);
        if (updatedProfile) {
          nextProfile = updatedProfile;
        }
      } catch {
        // Keep login flow moving even if last_login_at update fails.
      }

      onLogin(nextProfile);
    } catch (err) {
      setError(err?.message || "Unable to log in");
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError("");

    try {
      const profile = await createStudentProfile({ email, year, branch, mobileNumber: normalizedMobileNumber, pushToken });
      onLogin(profile);
    } catch (err) {
      const message = err?.message || "Unable to sign up";
      if (message.toLowerCase().includes("duplicate") || message.toLowerCase().includes("already")) {
        setError("Student already exists. Please log in.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.brandBlock}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>SN</Text>
          </View>
          <Text style={styles.title}>Student Access</Text>
          <Text style={styles.subtitle}>Log in if you already signed up, or create your student profile.</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeButton, mode === "login" && styles.modeButtonActive]}
              onPress={() => setMode("login")}
            >
              <Text style={[styles.modeText, mode === "login" && styles.modeTextActive]}>Login</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeButton, mode === "signup" && styles.modeButtonActive]}
              onPress={() => setMode("signup")}
            >
              <Text style={[styles.modeText, mode === "signup" && styles.modeTextActive]}>Sign up</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>College email</Text>
          <TextInput
            style={styles.input}
            placeholder="student@college.edu"
            placeholderTextColor="#94a3b8"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          {mode === "signup" ? (
            <>
              <Text style={styles.label}>Year</Text>
              <View style={styles.pickerField}>
                <Picker selectedValue={year} onValueChange={setYear} dropdownIconColor="#e2e8f0" style={styles.picker}>
                  {YEARS.map((item) => (
                    <Picker.Item key={item} label={`Year ${item}`} value={item} />
                  ))}
                </Picker>
              </View>

              <Text style={styles.label}>Branch</Text>
              <View style={styles.pickerField}>
                <Picker selectedValue={branch} onValueChange={setBranch} dropdownIconColor="#e2e8f0" style={styles.picker}>
                  {BRANCHES.map((item) => (
                    <Picker.Item key={item} label={item} value={item} />
                  ))}
                </Picker>
              </View>

              <Text style={styles.label}>Mobile number</Text>
              <TextInput
                style={styles.input}
                placeholder="+91 98765 43210"
                placeholderTextColor="#94a3b8"
                keyboardType="phone-pad"
                value={mobileNumber}
                onChangeText={setMobileNumber}
              />
            </>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.button, !canSubmit && styles.buttonDisabled]}
            onPress={mode === "signup" ? handleSignup : handleLogin}
            disabled={!canSubmit}
          >
            {loading ? (
              <ActivityIndicator color="#020617" />
            ) : (
              <Text style={styles.buttonText}>{mode === "signup" ? "Create Account" : "Login"}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Text style={styles.backButtonText}>Back to role selection</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0b1424",
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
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
    textAlign: "center",
  },
  card: {
    borderWidth: 1,
    borderColor: "#1e293b",
    backgroundColor: "#0f172a",
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  modeRow: {
    flexDirection: "row",
    backgroundColor: "#020617",
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: "#1e293b",
  },
  modeButton: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 10,
  },
  modeButtonActive: {
    backgroundColor: "#22d3ee",
  },
  modeText: {
    color: "#cbd5e1",
    fontWeight: "800",
  },
  modeTextActive: {
    color: "#020617",
  },
  label: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "700",
  },
  input: {
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#e2e8f0",
    backgroundColor: "#020617",
  },
  pickerField: {
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#020617",
  },
  picker: {
    color: "#e2e8f0",
  },
  button: {
    backgroundColor: "#22d3ee",
    borderRadius: 10,
    alignItems: "center",
    paddingVertical: 12,
    marginTop: 6,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#020617",
    fontWeight: "900",
    fontSize: 16,
  },
  backButton: {
    marginTop: 8,
    alignItems: "center",
  },
  backButtonText: {
    color: "#cbd5e1",
    fontWeight: "700",
  },
  error: {
    color: "#fca5a5",
    backgroundColor: "rgba(248,113,113,0.12)",
    borderRadius: 8,
    padding: 10,
  },
});
