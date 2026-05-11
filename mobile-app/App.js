import "react-native-gesture-handler";

import { useEffect, useMemo, useState } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createDrawerNavigator } from "@react-navigation/drawer";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

import BoardDrawerContent from "./src/components/BoardDrawerContent";
import HomeScreen from "./src/screens/HomeScreen";
import LoginScreen from "./src/screens/LoginScreen";
import RoleSelectScreen from "./src/screens/RoleSelectScreen";
import NoticeBoardScreen from "./src/screens/NoticeBoardScreen";
import StudentLoginScreen from "./src/screens/StudentLoginScreen";
import { fetchAdminProfile, fetchBoards, fetchNotices } from "./src/api";
import { fetchBoardsPublic } from "./src/studentApi";
import { supabase } from "./src/supabaseClient";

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

function DrawerNavigator({ boards, defaultYear, notices, onLogout }) {
  return (
    <Drawer.Navigator
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: "#0b1424" },
        headerTintColor: "#e6edf7",
        sceneContainerStyle: { backgroundColor: "#0b1424" },
        drawerStyle: { backgroundColor: "#0b1424" },
      }}
      drawerContent={(props) => (
        <BoardDrawerContent
          {...props}
          boards={boards}
          notices={notices}
          defaultYear={defaultYear}
          onLogout={onLogout}
        />
      )}
    >
      <Drawer.Screen
        name="NoticeBoard"
        component={NoticeBoardScreen}
        initialParams={{ boardId: "main-board", year: null }}
        options={{ title: "Notice Board" }}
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

export default function App() {
  const [role, setRole] = useState(null);
  const [adminSession, setAdminSession] = useState(null);
  const [adminProfile, setAdminProfile] = useState(null);
  const [studentProfile, setStudentProfile] = useState(null);
  const [boards, setBoards] = useState([]);
  const [studentNotices, setStudentNotices] = useState([]);
  const [pushToken, setPushToken] = useState(null);

  const hydrateSession = async (nextSession) => {
    if (!nextSession?.access_token) {
      setAdminSession(null);
      setAdminProfile(null);
      return;
    }

    try {
      const profileData = await fetchAdminProfile(nextSession.access_token);
      setAdminSession(nextSession);
      setAdminProfile(profileData.user);
    } catch (err) {
      const message = err?.message || "";
      await supabase.auth.signOut();
      setAdminSession(null);
      setAdminProfile(null);
      if (message.toLowerCase() === NON_ADMIN_MESSAGE) {
        throw new Error(NON_ADMIN_MESSAGE);
      }
      throw err;
    }
  };

  useEffect(() => {
    if (role === "admin" && adminSession?.access_token) {
      fetchBoards(adminSession.access_token)
        .then((data) => setBoards(data.boards || []))
        .catch(() => setBoards([]));
      return;
    }

    if (role === "student" && studentProfile) {
      fetchBoardsPublic()
        .then((data) => {
          if (data.length) {
            setBoards(data);
            return;
          }
          fetchNotices()
            .then((noticeData) => setBoards(buildPublicBoards(noticeData.notices || [])))
            .catch(() => setBoards([{ board_id: "main-board", name: "Main Board" }]));
        })
        .catch(() => {
          fetchNotices()
            .then((data) => setBoards(buildPublicBoards(data.notices || [])))
            .catch(() => setBoards([{ board_id: "main-board", name: "Main Board" }]));
        });

      fetchNotices()
        .then((data) => setStudentNotices(data.notices || []))
        .catch(() => setStudentNotices([]));
      return;
    }

    setBoards([{ board_id: "main-board", name: "Main Board" }]);
    setStudentNotices([]);
  }, [adminSession?.access_token, role, studentProfile]);

  useEffect(() => {
    registerForPushNotificationsAsync().then(setPushToken);
  }, []);

  const handleAdminLogin = async ({ session: nextSession, profile: nextProfile }) => {
    if (nextProfile) {
      setAdminSession(nextSession);
      setAdminProfile(nextProfile);
      return;
    }

    await hydrateSession(nextSession);
  };

  const handleStudentLogin = (profile) => {
    setStudentProfile(profile);
  };

  const handleRoleSelect = async (nextRole) => {
    await supabase.auth.signOut();
    setAdminSession(null);
    setAdminProfile(null);
    setStudentProfile(null);
    setRole(nextRole);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setAdminSession(null);
    setAdminProfile(null);
    setStudentProfile(null);
    setRole(null);
  };

  const stackContent = useMemo(() => {
    if (!role) {
      return (
        <>
          <Stack.Screen name="RoleSelect" options={{ headerShown: false }}>
            {() => <RoleSelectScreen onSelectRole={handleRoleSelect} />}
          </Stack.Screen>
        </>
      );
    }

    if (role === "student") {
      if (!studentProfile) {
        return (
          <>
            <Stack.Screen name="StudentLogin" options={{ headerShown: false }}>
              {() => <StudentLoginScreen onLogin={handleStudentLogin} onBack={() => setRole(null)} pushToken={pushToken} />}
            </Stack.Screen>
          </>
        );
      }

      return (
        <>
          <Stack.Screen name="StudentDrawer" options={{ headerShown: false }}>
            {() => (
              <DrawerNavigator
                boards={boards}
                defaultYear={studentProfile?.year}
                onLogout={handleLogout}
                notices={studentNotices}
              />
            )}
          </Stack.Screen>
        </>
      );
    }

    if (!adminSession) {
      return (
        <>
          <Stack.Screen name="Login" options={{ headerShown: false }}>
            {(props) => <LoginScreen {...props} onLogin={handleAdminLogin} onBack={() => setRole(null)} />}
          </Stack.Screen>
        </>
      );
    }

    return (
      <>
        <Stack.Screen name="Home" options={{ headerShown: false }}>
          {(props) => <HomeScreen {...props} profile={adminProfile} onLogout={handleLogout} />}
        </Stack.Screen>
        <Stack.Screen name="Drawer" options={{ headerShown: false }}>
          {() => <DrawerNavigator boards={boards} onLogout={handleLogout} />}
        </Stack.Screen>
      </>
    );
  }, [adminProfile, adminSession, boards, pushToken, role, studentProfile]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>{stackContent}</Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0b1424",
  },
});
