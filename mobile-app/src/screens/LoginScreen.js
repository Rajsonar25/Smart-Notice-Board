import { useState } from "react";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { fetchAdminProfile } from "../api";
import { APP_CONFIG } from "../config";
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

export default function LoginScreen({ navigation, onLogin }) {
  const redirectTo = APP_CONFIG.oauthRedirectUrl || Linking.createURL("auth/callback");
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

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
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

  const openDisplay = () => {
    navigation.navigate("PublicDisplay");
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.brandBlock}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>SN</Text>
        </View>
        <Text style={styles.title}>Smart Notice Board</Text>
        <Text style={styles.subtitle}>Admin Portal v2.0</Text>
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
        <Text style={styles.redirectHint}>OAuth redirect: {redirectTo}</Text>

      </View>

      <View style={styles.displayPanel}>
        <Text style={styles.displayTitle}>Public Display Board</Text>
        <Text style={styles.displayCopy}>Open the live notice display for classroom screens and hallway kiosks.</Text>
        <TouchableOpacity style={styles.displayPanelButton} onPress={openDisplay}>
          <Text style={styles.displayButtonText}>Open Display Page</Text>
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
  redirectHint: {
    color: "#6b7280",
    fontSize: 11,
    lineHeight: 15,
    marginTop: 8,
  },
  displayButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#f3f4f6",
  },
  displayButtonText: {
    color: "#374151",
    fontWeight: "800",
    fontSize: 16,
  },
  displayPanel: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 16,
    backgroundColor: "#ffffff",
    padding: 22,
    marginTop: 22,
    alignItems: "center",
  },
  displayTitle: {
    color: "#000000",
    fontSize: 20,
    fontWeight: "900",
  },
  displayCopy: {
    color: "#6b7280",
    textAlign: "center",
    marginTop: 10,
    lineHeight: 20,
  },
  displayPanelButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 18,
    backgroundColor: "#f3f4f6",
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
