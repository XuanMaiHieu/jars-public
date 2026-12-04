import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

/**
 * Lưu cặp key/value theo thiết bị: localStorage trên web, AsyncStorage trên native.
 * Mọi lỗi (private mode, quota…) bị nuốt: app vẫn chạy với giá trị mặc định.
 */
export const storage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (Platform.OS === "web") {
        return typeof localStorage === "undefined"
          ? null
          : localStorage.getItem(key);
      }
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === "web") {
        if (typeof localStorage !== "undefined")
          localStorage.setItem(key, value);
        return;
      }
      await AsyncStorage.setItem(key, value);
    } catch {
      // bỏ qua
    }
  },
};

export const STORAGE_KEYS = {
  theme: "jars.theme",
  font: "jars.font",
  hideBalance: "jars.hideBalance",
} as const;
