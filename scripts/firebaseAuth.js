import { Platform } from 'react-native';
import { 
  initializeAuth, 
  inMemoryPersistence, 
  browserLocalPersistence 
} from "firebase/auth";
import { app } from "./firebaseConfig";

let _auth = null;

export function getFirebaseAuth() {
  if (_auth) return _auth;

  if (Platform.OS === 'web') {
    // ✅ Web: simpan session di localStorage browser
    // User tidak perlu login ulang setelah refresh/tutup tab
    _auth = initializeAuth(app, {
      persistence: browserLocalPersistence,
    });

  } else {
    // ✅ Native (iOS & Android): simpan session di AsyncStorage
    // User tidak perlu login ulang setelah tutup & buka app
    try {
      const { getReactNativePersistence } = require('firebase/auth');
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;

      _auth = initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    } catch (e) {
      // Fallback jika AsyncStorage belum diinstall
      console.warn("AsyncStorage tidak ditemukan, fallback ke inMemory:", e);
      _auth = initializeAuth(app, {
        persistence: inMemoryPersistence,
      });
    }
  }

  return _auth;
}