import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBMieddTEYcBOtpyvSldiIHMqsnp0LDcwc",
  authDomain: "rangga-project-7be7a.firebaseapp.com",
  projectId: "rangga-project-7be7a",
  storageBucket: "rangga-project-7be7a.firebasestorage.app",
  messagingSenderId: "401489224372",
  appId: "1:401489224372:web:cdf60baf9e2c380e062de1",
};

export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);