import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra ?? Constants.manifest?.extra ?? {};

export const APP_CONFIG = {
  backendUrl: extra.backendUrl || "",
  supabaseUrl: extra.supabaseUrl || "",
  supabaseAnonKey: extra.supabaseAnonKey || "",
  googleWebClientId: extra.googleWebClientId || "",
};
