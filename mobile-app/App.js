import "react-native-gesture-handler";

import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import * as Linking from "expo-linking";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createDrawerNavigator } from "@react-navigation/drawer";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

import BoardDrawerContent from "./src/components/BoardDrawerContent";
import HomeScreen from "./src/screens/HomeScreen";
import LoginScreen from "./src/screens/LoginScreen";
import NoticeBoardScreen from "./src/screens/NoticeBoardScreen";
import RoleSelectScreen from "./src/screens/RoleSelectScreen";
import StudentAuthScreen from "./src/screens/StudentAuthScreen";
import { fetchAdminProfile, fetchBoards, fetchNotices } from "./src/api";
import { supabase } from "./src/supabaseClient";
import { clearStudentSession, loadStudentSession, saveStudentSession } from "./src/studentSession";

const Stack = createNativeStackNavigator();
const Drawer = createDrawerNavigator();
const NON_ADMIN_MESSAGE = "this email is not registered for admin. contact the supervisor";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function registerForPushNotificationsAsync() {
  if (Constants.appOwnership === "expo") {
    return null;
  }

  if (!Device.isDevice) {
    return null;
  }

  const settings = await Notifications.getPermissionsAsync();
  let status = settings.status;

  if (status !== "granted") {
    const request = await Notifications.requestPermissionsAsync();
    status = request.status;
  }

  if (status !== "granted") {
    return null;
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

function DrawerNavigator({ boards, student, admin, onStudentLogout, onAdminLogout }) {
  return (
    <Drawer.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: "#f5f2ea" },
        headerTintColor: "#24483d",
        sceneContainerStyle: { backgroundColor: "#eef6f1" },
        drawerStyle: { backgroundColor: "#ffffff" },
      }}
      drawerContent={(props) => (
        <BoardDrawerContent
          {...props}
          boards={boards}
          student={student}
          admin={admin}
          onStudentLogout={onStudentLogout}
          onAdminLogout={onAdminLogout}
        />
      )}
    >
      <Drawer.Screen
        name="NoticeBoard"
        component={NoticeBoardScreen}
        initialParams={{ boardId: "main-board", year: student?.year || 2 }}
        options={{ title: "Notice Board", headerShown: false }}
      />
    </Drawer.Navigator>
  );
}

function buildPublicBoards(notices) {
  const ids = new Set(["main-board"]);
  (notices || []).forEach((notice) => {
    (notice.target_board_ids || []).forEach((boardId) => {
      if (boardId) ids.add(boardId);
    });
  });
  return Array.from(ids).map((boardId) => ({
    board_id: boardId,
    name: boardId === "main-board" ? "Main Board" : boardId,
  }));
}

function getOAuthParams(url) {
  const value = String(url || "");
  const code = value.match(/[?#&]code=([^&]+)/)?.[1];
  const queryOrHash = value.split("#")[1] || value.split("?")[1] || "";
  const params = new URLSearchParams(queryOrHash);
  return {
    code: code ? decodeURIComponent(code) : "",
    accessToken: params.get("access_token"),
    refreshToken: params.get("refresh_token"),
  };
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [student, setStudent] = useState(null);
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pushToken, setPushToken] = useState(null);
  const navigationRef = useRef(null);

  const hydrateSession = async (nextSession) => {
    if (!nextSession?.access_token) {
      setSession(null);
      setProfile(null);
      return;
    }

    try {
      const profileData = await fetchAdminProfile(nextSession.access_token);
      setSession(nextSession);
      setProfile(profileData.user);
    } catch (err) {
      const message = err?.message || "";
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      if (message.toLowerCase() === NON_ADMIN_MESSAGE) {
        throw new Error(NON_ADMIN_MESSAGE);
      }
      throw err;
    }
  };

  useEffect(() => {
    let isMounted = true;

    const handleAuthUrl = async (url) => {
      const { code, accessToken, refreshToken } = getOAuthParams(url);
      if (!code && (!accessToken || !refreshToken)) return;

      try {
        if (code) {
          const { data: sessionData, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
          await hydrateSession(sessionData.session);
          return;
        }

        const { data: sessionData, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) throw error;
        await hydrateSession(sessionData.session);
      } catch {
        await supabase.auth.signOut();
      }
    };

    const restoreSession = async () => {
      try {
        const [savedStudent, authResult] = await Promise.all([
          loadStudentSession().catch((restoreError) => {
            console.error("Unable to restore the saved student session.", restoreError);
            return null;
          }),
          supabase.auth.getSession().catch((restoreError) => ({
            data: null,
            error: restoreError,
          })),
        ]);
        if (!isMounted) return;

        if (authResult.error) {
          console.error("Unable to restore the saved admin session.", authResult.error);
        }

        if (authResult.data?.session) {
          try {
            await hydrateSession(authResult.data.session);
          } catch {
            if (isMounted) {
              await supabase.auth.signOut();
              if (savedStudent) setStudent(savedStudent);
            }
          }
        } else {
          setStudent(savedStudent);
        }
      } catch (restoreError) {
        console.error("Unable to restore the saved app session.", restoreError);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    restoreSession();

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "SIGNED_IN") return;
      if (nextSession) {
        hydrateSession(nextSession).catch(() => {});
      } else {
        setSession(null);
        setProfile(null);
      }
    });

    Linking.getInitialURL().then((url) => {
      if (url) {
        handleAuthUrl(url);
      }
    });

    const urlListener = Linking.addEventListener("url", ({ url }) => {
      handleAuthUrl(url);
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
      urlListener.remove();
    };
  }, []);

  useEffect(() => {
    if (!session?.access_token) {
      fetchNotices()
        .then((data) => setBoards(buildPublicBoards(data.notices || [])))
        .catch(() => setBoards([{ board_id: "main-board", name: "Main Board" }]));
      return;
    }

    fetchBoards(session.access_token)
      .then((data) => setBoards(data.boards || []))
      .catch(() => setBoards([]));
  }, [session?.access_token]);

  useEffect(() => {
    registerForPushNotificationsAsync().then(setPushToken);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!session && !student) {
      navigationRef.current?.resetRoot({
        index: 0,
        routes: [{ name: "RoleSelect" }],
      });
    }
  }, [loading, session, student]);

  const handleLogin = async ({ session: nextSession, profile: nextProfile }) => {
    if (nextProfile) {
      setSession(nextSession);
      setProfile(nextProfile);
      return;
    }

    await hydrateSession(nextSession);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  };

  const handleStudentLogin = async (studentProfile) => {
    const savedStudent = await saveStudentSession(studentProfile);
    setStudent(savedStudent);
  };

  const handleStudentLogout = async () => {
    await clearStudentSession();
    setStudent(null);
    navigationRef.current?.resetRoot({
      index: 0,
      routes: [{ name: "RoleSelect" }],
    });
  };

  const navigationKey = session ? "admin" : student ? "student" : "guest";

  const stackContent = useMemo(() => {
    if (session) {
      return (
        <>
          <Stack.Screen name="Home" options={{ headerShown: false }}>
            {(props) => <HomeScreen {...props} profile={profile} sessionToken={session.access_token} onLogout={handleLogout} />}
          </Stack.Screen>
          <Stack.Screen name="Drawer" options={{ headerShown: false }}>
          {() => <DrawerNavigator boards={boards} admin={profile} onAdminLogout={handleLogout} />}
          </Stack.Screen>
        </>
      );
    }

    if (student) {
      return (
        <Stack.Screen name="PublicDisplay" options={{ headerShown: false }}>
          {() => <DrawerNavigator boards={boards} student={student} onStudentLogout={handleStudentLogout} />}
        </Stack.Screen>
      );
    }

    return (
      <>
        <Stack.Screen name="RoleSelect" options={{ headerShown: false }}>
          {(props) => <RoleSelectScreen {...props} />}
        </Stack.Screen>
        <Stack.Screen name="StudentAuth" options={{ headerShown: false }}>
          {(props) => <StudentAuthScreen {...props} onStudentLogin={handleStudentLogin} />}
        </Stack.Screen>
        <Stack.Screen name="Login" options={{ headerShown: false }}>
          {(props) => <LoginScreen {...props} onLogin={handleLogin} />}
        </Stack.Screen>
        <Stack.Screen name="PublicDisplay" options={{ headerShown: false }}>
          {() => <DrawerNavigator boards={boards} />}
        </Stack.Screen>
      </>
    );
  }, [session, profile, boards, student, handleStudentLogout]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#22c7df" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <NavigationContainer ref={navigationRef}>
        <Stack.Navigator
          key={navigationKey}
          screenOptions={{ headerShown: false }}
          initialRouteName={session ? "Home" : student ? "PublicDisplay" : "RoleSelect"}
        >
          {stackContent}
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#eef6f1",
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#eef6f1",
  },
});
