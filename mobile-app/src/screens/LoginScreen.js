import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { APP_CONFIG } from "../config";
import { supabase } from "../supabaseClient";

GoogleSignin.configure({
  webClientId: APP_CONFIG.googleWebClientId,
  offlineAccess: false,
});

export default function LoginScreen({ navigation, route, onLogin }) {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const hasAutoStarted = useRef(false);

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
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
      await onLogin({ session: sessionData.session });
    } catch (err) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) return;
      if (err.code === statusCodes.IN_PROGRESS) {
        setError("Google sign-in is already in progress.");
      } else {
        await supabase.auth.signOut();
        setError(err.message || "Google sign-in failed");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    if (!route?.params?.autoStart || hasAutoStarted.current) {
      return;
    }
    hasAutoStarted.current = true;
    handleGoogleLogin();
  }, [route?.params?.autoStart]);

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
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity style={styles.googleButton} onPress={handleGoogleLogin} disabled={googleLoading}>
          {googleLoading ? <ActivityIndicator color="#111827" /> : <Text style={styles.googleButtonText}>Continue with Google</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Back</Text>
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
