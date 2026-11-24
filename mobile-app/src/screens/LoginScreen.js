import { useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { APP_CONFIG } from "../config";
import { fetchAdminProfile, requestAdminSignup, requestGoogleAdminApproval } from "../api";
import { supabase } from "../supabaseClient";

const NON_ADMIN_MESSAGE = "this email is not registered for admin. contact the supervisor";

GoogleSignin.configure({
  webClientId: APP_CONFIG.googleWebClientId,
  offlineAccess: false,
});

export default function LoginScreen({ navigation, onLogin }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [requestLoading, setRequestLoading] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function finishSignIn(session) {
    try {
      const profile = await fetchAdminProfile(session.access_token);
      await onLogin({ session, profile: profile.user });
    } catch (authError) {
      if (String(authError?.message || "").toLowerCase().includes(NON_ADMIN_MESSAGE)) {
        try {
          const approval = await requestGoogleAdminApproval(session.access_token);
          await supabase.auth.signOut();
          setFeedback(approval.alreadyRequested
            ? "Your admin access request is already waiting for superadmin approval."
            : "Your admin access request was sent to the superadmin.");
          return;
        } catch (requestError) {
          await supabase.auth.signOut();
          throw requestError;
        }
      }
      throw authError;
    }
  }

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setFeedback("");
    setError("");

    try {
      if (!APP_CONFIG.googleWebClientId || APP_CONFIG.googleWebClientId.startsWith("YOUR_")) {
        throw new Error("Native Google sign-in is not configured. Add the Google web client ID to app.json.");
      }

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

      let response = null;
      const canUseSilentSignIn = typeof GoogleSignin.hasPreviousSignIn === "function";
      const hasPreviousSignIn = canUseSilentSignIn ? await GoogleSignin.hasPreviousSignIn() : false;
      if (hasPreviousSignIn) {
        try {
          response = await GoogleSignin.signInSilently();
        } catch {
          response = await GoogleSignin.signIn();
        }
      } else {
        response = await GoogleSignin.signIn();
      }

      const idToken = response.data?.idToken || response.idToken;
      if (!idToken) {
        throw new Error("Google did not return an ID token.");
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.signInWithIdToken({
        provider: "google",
        token: idToken,
      });
      if (sessionError || !sessionData?.session) {
        throw sessionError || new Error("Unable to finish Google sign-in");
      }
      await finishSignIn(sessionData.session);
    } catch (err) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) return;
      if (err.code === statusCodes.IN_PROGRESS) {
        setError("Google sign-in is already in progress.");
      } else {
        setError(err.message || "Google sign-in failed");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  async function handleEmailLogin() {
    setEmailLoading(true);
    setFeedback("");
    setError("");
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
      if (!data.session) throw new Error("Unable to start an admin session.");
      await finishSignIn(data.session);
    } catch (authError) {
      setError(authError?.message || "Email sign-in failed.");
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleAdminRequest() {
    setRequestLoading(true);
    setFeedback("");
    setError("");
    try {
      await requestAdminSignup({ displayName, email, password });
      setPassword("");
      setMode("login");
      setFeedback("Request sent. The superadmin will review it.");
    } catch (requestError) {
      setError(requestError?.message || "Unable to submit admin request.");
    } finally {
      setRequestLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.brandBlock}>
        <Image source={require("../../assets/college-logo-wide.png")} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>Smart Notice Board</Text>
        <Text style={styles.subtitle}>Admin Portal v2.0</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{mode === "login" ? "Admin sign in" : "Request admin access"}</Text>
        {feedback ? <Text style={styles.success}>{feedback}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {mode === "request" ? (
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Full name"
            placeholderTextColor="#66766c"
            autoCapitalize="words"
            style={styles.input}
          />
        ) : null}
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email address"
          placeholderTextColor="#66766c"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          style={styles.input}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder={mode === "request" ? "Password (at least 8 characters)" : "Password"}
          placeholderTextColor="#66766c"
          secureTextEntry
          autoComplete={mode === "request" ? "new-password" : "current-password"}
          style={styles.input}
        />

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={mode === "login" ? handleEmailLogin : handleAdminRequest}
          disabled={emailLoading || requestLoading}
        >
          {(emailLoading || requestLoading) ? <ActivityIndicator color="#ffffff" /> : (
            <Text style={styles.primaryButtonText}>{mode === "login" ? "Sign in with email" : "Submit access request"}</Text>
          )}
        </TouchableOpacity>

        {mode === "login" ? (
          <>
            <View style={styles.separator}><View style={styles.separatorLine} /><Text style={styles.separatorText}>or</Text><View style={styles.separatorLine} /></View>
            <TouchableOpacity style={styles.googleButton} onPress={handleGoogleLogin} disabled={googleLoading}>
              {googleLoading ? <ActivityIndicator color="#111827" /> : <Text style={styles.googleButtonText}>Continue with Google</Text>}
            </TouchableOpacity>
          </>
        ) : null}

        <TouchableOpacity
          style={styles.modeButton}
          onPress={() => { setMode(mode === "login" ? "request" : "login"); setError(""); setFeedback(""); }}
        >
          <Text style={styles.modeButtonText}>{mode === "login" ? "Need admin access? Request it" : "Already have an account? Sign in"}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Back</Text>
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
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 10,
    backgroundColor: "#ffffff",
    color: "#111827",
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  primaryButton: {
    backgroundColor: "#147a5a",
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 2,
  },
  primaryButtonText: { color: "#ffffff", fontWeight: "800", fontSize: 15 },
  separator: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 14 },
  separatorLine: { flex: 1, height: 1, backgroundColor: "#e5e7eb" },
  separatorText: { color: "#6b7280", fontSize: 13 },
  modeButton: { alignItems: "center", paddingVertical: 12 },
  modeButtonText: { color: "#374151", fontWeight: "700" },
  success: {
    color: "#166534",
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  googleButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#ffffff",
  },
  googleButtonText: {
    color: "#000000",
    fontWeight: "800",
    fontSize: 16,
  },
  redirectHint: {
    color: "#6b7280",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 8,
  },
  backButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#ffffff",
  },
  backButtonText: {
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
