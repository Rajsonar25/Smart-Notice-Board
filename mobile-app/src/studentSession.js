import AsyncStorage from "@react-native-async-storage/async-storage";

const STUDENT_SESSION_KEY = "@smart-notice-board/student-session";

function normalizeStudent(student) {
  const email = typeof student?.email === "string" ? student.email.trim().toLowerCase() : "";
  const year = Number(student?.year);

  if (!email || !Number.isInteger(year) || year <= 0) {
    return null;
  }

  return {
    id: student.id == null ? null : String(student.id),
    email,
    year,
  };
}

export async function loadStudentSession() {
  const storedSession = await AsyncStorage.getItem(STUDENT_SESSION_KEY);
  if (!storedSession) return null;

  let parsedSession;
  try {
    parsedSession = JSON.parse(storedSession);
  } catch {
    await AsyncStorage.removeItem(STUDENT_SESSION_KEY);
    return null;
  }

  const student = normalizeStudent(parsedSession);
  if (!student) {
    await AsyncStorage.removeItem(STUDENT_SESSION_KEY);
    return null;
  }

  return student;
}

export async function saveStudentSession(studentProfile) {
  const student = normalizeStudent(studentProfile);
  if (!student) {
    throw new Error("Unable to save an invalid student session.");
  }

  await AsyncStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(student));
  return student;
}

export function clearStudentSession() {
  return AsyncStorage.removeItem(STUDENT_SESSION_KEY);
}
