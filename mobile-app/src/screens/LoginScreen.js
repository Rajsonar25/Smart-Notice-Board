import { useState } from "react";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { fetchAdminProfile } from "../api";
import { supabase } from "../supabaseClient";

WebBrowser.maybeCompleteAuthSession();

function getAuthCodeFromUrl(url) {
  const match = String(url || "").match(/[?#&]code=([^&]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function getTokensFromUrl(url) {
  const params = new URLSearchParams(String(url || "").split("#")[1] || String(url || "").split("?")[1] || "");
  return {
    accessToken: params.get("access_token"),
    refreshToken: params.get("refresh_token"),
  };
}

export default function LoginScreen({ onLogin, onBack }) {
  const redirectTo = Linking.createURL("auth/callback", { scheme: "aissms-ioit-notices" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    setLoading(true);
    setError("");

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (authError || !data?.session) {
      setLoading(false);
      setError(authError?.message || "Unable to sign in");
      return;
    }

    try {
      const profile = await fetchAdminProfile(data.session.access_token);
      onLogin({ session: data.session, profile: profile.user });
    } catch (err) {
      await supabase.auth.signOut();
      setError(err.message || "Account is not authorized");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setError("");

    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (oauthError) {
        throw oauthError;
      }

      if (!data?.url) {
        throw new Error("Unable to start Google sign-in");
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, {
        preferEphemeralSession: true,
        showInRecents: false,
      });
      if (result.type !== "success") {
        return;
      }

      const code = getAuthCodeFromUrl(result.url);
      if (code) {
        const { data: sessionData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError || !sessionData?.session) {
          throw exchangeError || new Error("Unable to finish Google sign-in");
        }
        await onLogin({ session: sessionData.session });
        return;
      }

      const { accessToken, refreshToken } = getTokensFromUrl(result.url);
      if (accessToken && refreshToken) {
        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError || !sessionData?.session) {
          throw sessionError || new Error("Unable to finish Google sign-in");
        }
        await onLogin({ session: sessionData.session });
        return;
      }

      throw new Error(`Google sign-in returned an unexpected URL: ${result.url}`);
    } catch (err) {
      await supabase.auth.signOut();
      setError(err.message || "Google sign-in failed");
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.brandBlock}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>SN</Text>
        </View>
        <Text style={styles.title}>Smart Notice Board</Text>
        <Text style={styles.subtitle}>Teacher/Admin Sign In</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sign in to continue</Text>
        <Text style={styles.label}>Email address</Text>
        <TextInput
          style={styles.input}
          placeholder="you@school.edu"
          placeholderTextColor="#9ca3af"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor="#9ca3af"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
          {loading ? <ActivityIndicator color="#111827" /> : <Text style={styles.buttonText}>Sign In</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.googleButton} onPress={handleGoogleLogin} disabled={googleLoading}>
          {googleLoading ? <ActivityIndicator color="#111827" /> : <Text style={styles.googleButtonText}>Continue with Google</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>Back to role selection</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: "#ffffff",
    padding: 24,
    justifyContent: "center",
  },
  brandBlock: {
    marginBottom: 28,
    alignItems: "center",
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: "#e5e7eb",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  logoText: {
    color: "#374151",
    fontWeight: "900",
    fontSize: 20,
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
    borderColor: "#d1d5db",
    borderRadius: 16,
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
  button: {
    backgroundColor: "#e5e7eb",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  buttonText: {
    color: "#000000",
    fontWeight: "800",
    fontSize: 16,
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
  backButton: {
    marginTop: 16,
    paddingVertical: 10,
    alignItems: "center",
  },
  backButtonText: {
    color: "#4b5563",
    fontWeight: "700",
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
