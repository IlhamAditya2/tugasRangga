import React, { useState, useEffect, useRef } from "react";
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, 
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
  useWindowDimensions 
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { getFirebaseAuth } from "../scripts/firebaseAuth";
import { db } from "../scripts/firebaseConfig";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { useRouter } from "expo-router";
import { Feather } from '@expo/vector-icons'; 

export default function LoginScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  
  // Deteksi apakah dijalankan di layar besar (Web/Desktop/Tablet)
  const isDesktop = width >= 768;
  
  // States
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nama, setNama] = useState("");
  const [role, setRole] = useState("Karyawan");
  
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  
  // State khusus untuk error message UI
  const [errorMessage, setErrorMessage] = useState("");

  // References untuk navigasi keyboard UX
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const docSnap = await getDoc(doc(db, "users", currentUser.uid));
          if (docSnap.exists()) {
            docSnap.data().role === "HRD" 
              ? router.replace("/hrd") 
              : router.replace("/karyawan");
          }
        } catch (error) { 
          console.log(error); 
        }
      }
      setInitialLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleAuth = async () => {
    setErrorMessage(""); // Bersihkan error sebelumnya

    if (!email || !password) {
      setErrorMessage("Email dan password wajib diisi!");
      return;
    }

    setLoading(true);
    const auth = getFirebaseAuth();

    try {
      if (isRegisterMode) {
        if (!nama) {
          setErrorMessage("Nama lengkap wajib diisi!");
          setLoading(false);
          return;
        }
        
        // Register Logic
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await setDoc(doc(db, "users", cred.user.uid), {
          nama,
          email: email.toLowerCase(),
          role,
          sisa_cuti: role === "Karyawan" ? 12 : 0,
        });
        
        // Pindah otomatis atau beri tahu sukses (di sini otomatis masuk karena onAuthStateChanged)
        setIsRegisterMode(false);
        setPassword("");
      } else {
        // Login Logic
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (error: any) {
      let errorMsg = "Terjadi kesalahan. Silakan coba lagi.";
      
      // Menangkap berbagai jenis error autentikasi Firebase
      if (error.code === "auth/email-already-in-use") errorMsg = "Email ini sudah terdaftar.";
      if (
        error.code === "auth/invalid-credential" || 
        error.code === "auth/user-not-found" || 
        error.code === "auth/wrong-password"
      ) {
        errorMsg = "Email atau password salah.";
      }
      if (error.code === "auth/weak-password") errorMsg = "Password minimal 6 karakter.";
      if (error.code === "auth/invalid-email") errorMsg = "Format email tidak valid.";
      
      setErrorMessage(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        style={styles.flex1}
      >
        <View style={[styles.mainContainer, isDesktop ? styles.row : styles.column]}>
          
          {/* PANEL KIRI: Branding Perusahaan (Hanya tampil elegan di Desktop) */}
          {isDesktop && (
            <View style={styles.brandPanel}>
              {/* Ornamen Abstrak Background */}
              <View style={styles.circle1} />
              <View style={styles.circle2} />
              <View style={styles.circle3} />
              
              <View style={styles.brandContent}>
                {/* Tempat Logo Perusahaan (Ganti Feather dengan Image logomu nanti) */}
                <View style={styles.logoPlaceholder}>
                  <Feather name="command" size={40} color="#FFFFFF" />
                </View>
                <Text style={styles.brandTitle}>Enterprise{"\n"}Workspace</Text>
                <Text style={styles.brandSubtitle}>
                  Platform Human Resource Management & Presensi real-time terintegrasi untuk mendukung produktivitas tim Anda.
                </Text>
                
                <View style={styles.featureList}>
                  <View style={styles.featureItem}>
                    <Feather name="check-circle" size={20} color="#818CF8" />
                    <Text style={styles.featureText}>Akurasi Presensi Real-time</Text>
                  </View>
                  <View style={styles.featureItem}>
                    <Feather name="check-circle" size={20} color="#818CF8" />
                    <Text style={styles.featureText}>Manajemen Cuti Otomatis</Text>
                  </View>
                  <View style={styles.featureItem}>
                    <Feather name="check-circle" size={20} color="#818CF8" />
                    <Text style={styles.featureText}>Sistem Keamanan Terenkripsi</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* PANEL KANAN: Form Autentikasi */}
          <View style={[styles.formPanel, !isDesktop && styles.formPanelMobile]}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              
              <View style={[isDesktop ? styles.formWrapperDesktop : styles.formCardMobile]}>
                
                {/* Header Form */}
                <View style={styles.formHeader}>
                  {!isDesktop && (
                    <View style={styles.mobileLogoWrapper}>
                      <Feather name="command" size={28} color="#4F46E5" />
                    </View>
                  )}
                  <Text style={styles.title}>
                    {isRegisterMode ? "Buat Akun Baru" : "Selamat Datang"}
                  </Text>
                  <Text style={styles.subtitle}>
                    {isRegisterMode 
                      ? "Lengkapi data di bawah untuk bergabung" 
                      : "Silakan masuk ke akun perusahaan Anda"}
                  </Text>
                </View>

                {/* Form Inputs */}
                <View style={styles.formSection}>
                  {isRegisterMode && (
                    <View style={styles.inputContainer}>
                      <Feather name="user" size={20} color="#94A3B8" style={styles.inputIcon} />
                      <TextInput 
                        style={[styles.input, Platform.OS === 'web' && { outlineStyle: 'none' } as any]} 
                        placeholder="Nama Lengkap Sesuai KTP" 
                        placeholderTextColor="#94A3B8"
                        value={nama} 
                        onChangeText={(text) => {
                          setNama(text);
                          setErrorMessage(""); // Hapus error saat mengetik
                        }} 
                        returnKeyType="next"
                        onSubmitEditing={() => emailRef.current?.focus()}
                        blurOnSubmit={false}
                      />
                    </View>
                  )}

                  <View style={[styles.inputContainer, errorMessage && !email ? styles.inputError : null]}>
                    <Feather name="mail" size={20} color={errorMessage && !email ? "#EF4444" : "#94A3B8"} style={styles.inputIcon} />
                    <TextInput 
                      ref={emailRef}
                      style={[styles.input, Platform.OS === 'web' && { outlineStyle: 'none' } as any]} 
                      placeholder="Email Perusahaan" 
                      placeholderTextColor="#94A3B8"
                      value={email} 
                      onChangeText={(text) => {
                        setEmail(text);
                        setErrorMessage(""); // Hapus error saat mengetik
                      }} 
                      autoCapitalize="none" 
                      keyboardType="email-address" 
                      returnKeyType="next"
                      onSubmitEditing={() => passwordRef.current?.focus()}
                      blurOnSubmit={false}
                    />
                  </View>

                  <View style={[styles.inputContainer, errorMessage && !password ? styles.inputError : null]}>
                    <Feather name="lock" size={20} color={errorMessage && !password ? "#EF4444" : "#94A3B8"} style={styles.inputIcon} />
                    <TextInput 
                      ref={passwordRef}
                      style={[styles.input, Platform.OS === 'web' && { outlineStyle: 'none' } as any]} 
                      placeholder="Kata Sandi" 
                      placeholderTextColor="#94A3B8"
                      value={password} 
                      onChangeText={(text) => {
                        setPassword(text);
                        setErrorMessage(""); // Hapus error saat mengetik
                      }} 
                      secureTextEntry={!showPassword} 
                      returnKeyType="done"
                      onSubmitEditing={handleAuth}
                    />
                    <TouchableOpacity 
                      style={styles.eyeIcon} 
                      onPress={() => setShowPassword(!showPassword)}
                    >
                      <Feather name={showPassword ? "eye-off" : "eye"} size={20} color="#94A3B8" />
                    </TouchableOpacity>
                  </View>

                  {isRegisterMode && (
                    <View style={styles.roleWrapper}>
                      <Text style={styles.roleLabel}>Pilih Departemen / Peran</Text>
                      <View style={styles.roleContainer}>
                        <TouchableOpacity 
                          style={[styles.roleBtn, role === "Karyawan" && styles.roleBtnActive]} 
                          onPress={() => setRole("Karyawan")}
                        >
                          <Feather name="user-check" size={16} color={role === "Karyawan" ? "#4F46E5" : "#64748B"} />
                          <Text style={[styles.roleText, role === "Karyawan" && styles.roleTextActive]}>Karyawan</Text>
                        </TouchableOpacity>
                        
                        <TouchableOpacity 
                          style={[styles.roleBtn, role === "HRD" && styles.roleBtnActive]} 
                          onPress={() => setRole("HRD")}
                        >
                          <Feather name="briefcase" size={16} color={role === "HRD" ? "#4F46E5" : "#64748B"} />
                          <Text style={[styles.roleText, role === "HRD" && styles.roleTextActive]}>HRD Admin</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {!isRegisterMode && (
                    <TouchableOpacity style={styles.forgotPassword}>
                      <Text style={styles.forgotPasswordText}>Lupa kata sandi?</Text>
                    </TouchableOpacity>
                  )}

                  {/* Tampilan Error Message */}
                  {errorMessage ? (
                    <View style={styles.errorBox}>
                      <Feather name="alert-circle" size={16} color="#EF4444" />
                      <Text style={styles.errorText}>{errorMessage}</Text>
                    </View>
                  ) : null}

                  {/* Submit Button */}
                  <TouchableOpacity style={styles.submitBtn} onPress={handleAuth} disabled={loading}>
                    {loading ? (
                      <ActivityIndicator color="#FFF" />
                    ) : (
                      <>
                        <Text style={styles.submitBtnText}>{isRegisterMode ? "DAFTAR SEKARANG" : "MASUK PORTAL"}</Text>
                        <Feather name="arrow-right" size={18} color="#FFF" />
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Toggle Login/Register */}
                <View style={styles.toggleContainer}>
                  <Text style={styles.toggleTextLuted}>
                    {isRegisterMode ? "Sudah menjadi bagian dari tim?" : "Belum terdaftar di sistem?"}
                  </Text>
                  <TouchableOpacity onPress={() => {
                    setIsRegisterMode(!isRegisterMode);
                    setPassword("");
                    setErrorMessage(""); // Bersihkan error saat ganti mode
                  }}>
                    <Text style={styles.toggleTextAction}>
                      {isRegisterMode ? " Masuk di sini" : " Daftar akun baru"}
                    </Text>
                  </TouchableOpacity>
                </View>

              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8FAFC" },
  flex1: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8FAFC" },
  
  // Layout Utama
  mainContainer: { flex: 1 },
  row: { flexDirection: "row" },
  column: { flexDirection: "column" },

  // --- PANEL KIRI (BRANDING DESKTOP) ---
  brandPanel: {
    flex: 1.2,
    backgroundColor: "#0F172A", // Warna dark enterprise
    justifyContent: "center",
    paddingHorizontal: 80,
    position: "relative",
    overflow: "hidden",
  },
  // Ornamen lingkaran abstrak untuk kesan modern
  circle1: { position: "absolute", top: -100, left: -100, width: 400, height: 400, borderRadius: 200, backgroundColor: "rgba(79, 70, 229, 0.15)" },
  circle2: { position: "absolute", bottom: -150, right: -50, width: 500, height: 500, borderRadius: 250, backgroundColor: "rgba(79, 70, 229, 0.1)" },
  circle3: { position: "absolute", top: '40%', right: -80, width: 200, height: 200, borderRadius: 100, backgroundColor: "rgba(56, 189, 248, 0.05)" },
  
  brandContent: { zIndex: 1 },
  logoPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: "#4F46E5",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 40,
    shadowColor: "#4F46E5",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 15,
  },
  brandTitle: { fontSize: 48, fontWeight: "900", color: "#FFFFFF", letterSpacing: -1, lineHeight: 54, marginBottom: 20 },
  brandSubtitle: { fontSize: 18, color: "#94A3B8", lineHeight: 28, marginBottom: 40, maxWidth: '90%' },
  featureList: { gap: 16 },
  featureItem: { flexDirection: "row", alignItems: "center", gap: 12 },
  featureText: { fontSize: 16, color: "#CBD5E1", fontWeight: "500" },

  // --- PANEL KANAN (FORM AUTENTIKASI) ---
  formPanel: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
  },
  formPanelMobile: {
    backgroundColor: "#F8FAFC",
  },
  scrollContent: { 
    flexGrow: 1, 
    justifyContent: "center", 
    padding: 24 
  },
  
  formWrapperDesktop: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    padding: 20,
  },
  formCardMobile: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 28,
    width: "100%",
    maxWidth: 450,
    alignSelf: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 20,
    elevation: 3,
  },

  formHeader: { marginBottom: 32 },
  mobileLogoWrapper: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  title: { fontSize: 28, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5, marginBottom: 8 },
  subtitle: { fontSize: 15, color: "#64748B" },

  formSection: { gap: 16 },
  
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  inputError: {
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
  },
  inputIcon: { marginRight: 12 },
  input: {
    flex: 1,
    paddingVertical: 18,
    fontSize: 15,
    fontWeight: "500",
    color: "#1E293B",
  },
  eyeIcon: { padding: 10 },

  roleWrapper: { marginTop: 4 },
  roleLabel: { fontSize: 13, fontWeight: "700", color: "#475569", marginBottom: 12, marginLeft: 4 },
  roleContainer: { flexDirection: "row", gap: 12 },
  roleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    gap: 8,
  },
  roleBtnActive: { backgroundColor: "#EEF2FF", borderColor: "#4F46E5" },
  roleText: { color: "#64748B", fontWeight: "700", fontSize: 14 },
  roleTextActive: { color: "#4F46E5" },

  forgotPassword: { alignSelf: "flex-end", paddingVertical: 4 },
  forgotPasswordText: { color: "#4F46E5", fontWeight: "600", fontSize: 14 },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
    marginTop: 4,
    gap: 8,
  },
  errorText: {
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },

  submitBtn: {
    backgroundColor: "#4F46E5",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 18,
    borderRadius: 16,
    gap: 12,
    marginTop: 8,
    shadowColor: "#4F46E5",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  submitBtnText: { color: "#FFF", fontWeight: "800", fontSize: 15, letterSpacing: 0.5 },

  toggleContainer: { 
    flexDirection: "row", 
    justifyContent: "center", 
    marginTop: 32,
    alignItems: "center"
  },
  toggleTextLuted: { color: "#64748B", fontSize: 14, fontWeight: "500" },
  toggleTextAction: { color: "#4F46E5", fontWeight: "700", fontSize: 14 },
});