import React, { useEffect, useState, useRef } from "react";
import { 
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, 
  Modal, TextInput, ActivityIndicator, Keyboard, TouchableWithoutFeedback, Platform 
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { getFirebaseAuth } from "../scripts/firebaseAuth";
import { db } from "../scripts/firebaseConfig";
import { signOut } from "firebase/auth";
import { 
  doc, onSnapshot, collection, query, where, getDocs, addDoc, updateDoc
} from "firebase/firestore";
import { useRouter } from "expo-router";
import { Feather } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';

// ✅ SAFE CONDITIONAL IMPORT
let NativeDatePicker: any = null;
let AndroidDatePicker: any = null;
if (Platform.OS !== 'web') {
  try {
    const pkg = require('@react-native-community/datetimepicker');
    NativeDatePicker = pkg.default;
    AndroidDatePicker = pkg.DateTimePickerAndroid;
  } catch (_) {}
}

Notifications.setNotificationHandler({
  handleNotification: () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  } as any),
});

export default function KaryawanDashboard() {
  const router = useRouter();
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const [riwayatAbsen, setRiwayatAbsen] = useState<any[]>([]);
  const [riwayatCuti, setRiwayatCuti] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"absen" | "cuti">("absen");

  const prevCutiStatusRef = useRef<Record<string, string>>({});
  const isFirstCutiLoad = useRef(true);

  // Modal Absen
  const [modalAbsenVisible, setModalAbsenVisible] = useState(false);
  const [typedPin, setTypedPin] = useState("");
  const [alasanTerlambat, setAlasanTerlambat] = useState("");
  const [isLate, setIsLate] = useState(false);

  // Modal Cuti
  const [modalCutiVisible, setModalCutiVisible] = useState(false);
  const [tanggalMulai, setTanggalMulai] = useState("");
  const [tanggalSelesai, setTanggalSelesai] = useState("");
  const [alasanCuti, setAlasanCuti] = useState("");
  
  // DatePicker
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateType, setDateType] = useState<"mulai" | "selesai">("mulai");
  const [tempDate, setTempDate] = useState(new Date());

  const getTodayDateStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const registerPushToken = async (uid: string) => {
    if (Platform.OS === 'web') return;
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') return;
      const tokenData = await Notifications.getExpoPushTokenAsync({ projectId: 'your-expo-project-id' });
      await updateDoc(doc(db, "users", uid), { pushToken: tokenData.data });
    } catch (err) {
      console.log("Push token error:", err);
    }
  };

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth.currentUser) {
      router.replace("/");
      return;
    }

    const uid = auth.currentUser.uid;
    registerPushToken(uid);

    const unsubscribeUser = onSnapshot(doc(db, "users", uid), (docSnap) => {
      if (docSnap.exists()) setUserData({ uid: docSnap.id, ...docSnap.data() });
      setInitialLoading(false);
    });

    const qAbsen = query(collection(db, "absensi"), where("uid_karyawan", "==", uid));
    const unsubscribeAbsen = onSnapshot(qAbsen, (querySnap) => {
      const data: any[] = [];
      querySnap.forEach((doc) => data.push({ id: doc.id, ...doc.data() }));
      setRiwayatAbsen(data.sort((a, b) => `${b.tanggal} ${b.waktu_absen}`.localeCompare(`${a.tanggal} ${a.waktu_absen}`)));
    });

    const qCuti = query(collection(db, "cuti"), where("uid_karyawan", "==", uid));
    const unsubscribeCuti = onSnapshot(qCuti, (querySnap) => {
      const data: any[] = [];
      querySnap.forEach((docSnap) => {
        const item = { id: docSnap.id, ...docSnap.data() as any };
        data.push(item);

        if (!isFirstCutiLoad.current) {
          const prevStatus = prevCutiStatusRef.current[docSnap.id];
          if (prevStatus && prevStatus !== item.status) {
            if (item.status === "Disetujui" || item.status === "Ditolak") {
              
              if (Platform.OS !== 'web') {
                Notifications.scheduleNotificationAsync({
                  content: {
                    title: item.status === "Disetujui" ? "✅ Cuti Disetujui!" : "❌ Cuti Ditolak",
                    body: item.status === "Disetujui" 
                      ? `Permohonan cuti (${item.tanggal_mulai}) telah disetujui HRD.`
                      : `Permohonan cuti (${item.tanggal_mulai}) ditolak HRD.`,
                    data: { cutiId: docSnap.id },
                  },
                  trigger: null,
                });
              } else {
                if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === "granted") {
                  new Notification(item.status === "Disetujui" ? "✅ Cuti Disetujui!" : "❌ Cuti Ditolak", {
                    body: item.status === "Disetujui" 
                      ? `Permohonan cuti (${item.tanggal_mulai}) telah disetujui HRD.`
                      : `Permohonan cuti (${item.tanggal_mulai}) ditolak HRD.`,
                  });
                }
              }

            }
          }
        }
        prevCutiStatusRef.current[docSnap.id] = item.status;
      });

      isFirstCutiLoad.current = false;
      setRiwayatCuti(data.sort((a, b) => b.tanggal_pengajuan.localeCompare(a.tanggal_pengajuan)));
    });

    return () => {
      unsubscribeUser();
      unsubscribeAbsen();
      unsubscribeCuti();
    };
  }, []);

  const handleLogout = async () => {
    const auth = getFirebaseAuth();
    await signOut(auth);
    router.replace("/");
  };

  // Fungsi picker iOS
  const handleIOSDateChange = (_event: any, selectedDate?: Date) => {
    if (selectedDate) {
      setTempDate(selectedDate);
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const formattedDate = `${year}-${month}-${day}`;
      
      if (dateType === "mulai") setTanggalMulai(formattedDate);
      else setTanggalSelesai(formattedDate);
    }
  };

  // Handle picker buka
  const openDatePicker = (type: "mulai" | "selesai") => {
    Keyboard.dismiss();
    setDateType(type);
    
    let initialDate = new Date();
    if (type === "mulai" && tanggalMulai) initialDate = new Date(tanggalMulai + 'T12:00:00');
    if (type === "selesai" && tanggalSelesai) initialDate = new Date(tanggalSelesai + 'T12:00:00');
    setTempDate(initialDate);

    if (Platform.OS === 'android' && AndroidDatePicker) {
      AndroidDatePicker.open({
        value: initialDate,
        mode: 'date',
        onChange: (event: any, selectedDate?: Date) => {
          if (event.type === 'set' && selectedDate) {
            setTempDate(selectedDate);
            const year = selectedDate.getFullYear();
            const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
            const day = String(selectedDate.getDate()).padStart(2, '0');
            const formattedDate = `${year}-${month}-${day}`;
            if (type === "mulai") setTanggalMulai(formattedDate);
            else setTanggalSelesai(formattedDate);
          }
        },
      });
    } else if (Platform.OS === 'ios') {
      setShowDatePicker(true);
    }
  };

  const handleWebDateChange = (type: "mulai" | "selesai", value: string) => {
    if (type === "mulai") setTanggalMulai(value);
    else setTanggalSelesai(value);
  };

  const submitAbsensi = async (status: string, reason: string) => {
    setLoading(true);
    const auth = getFirebaseAuth();
    const uid = auth.currentUser?.uid;
    const name = userData?.nama || "User Karyawan";

    try {
      const todayStr = getTodayDateStr();
      const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      await addDoc(collection(db, "absensi"), {
        uid_karyawan: uid,
        nama_karyawan: name,
        tanggal: todayStr,
        waktu_absen: timeStr,
        status: status,
        alasan_terlambat: status === "Terlambat" ? reason : ""
      });

      Alert.alert("Sukses", `Presensi "${status}" berhasil disimpan!`);
      closeModalAbsen();
    } catch (error: any) {
      Alert.alert("Error Database", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAbsenPIN = async () => {
    Keyboard.dismiss();
    if (!typedPin) return Alert.alert("Peringatan", "Masukkan PIN terlebih dahulu!");

    setLoading(true);
    const todayStr = getTodayDateStr();
    
    try {
      if (riwayatAbsen.some((item) => item.tanggal === todayStr)) {
        Alert.alert("Batalkan", "Anda sudah mengisi absensi masuk hari ini!");
        setLoading(false); return;
      }

      const q = query(collection(db, "kode_absen"), where("tanggal", "==", todayStr));
      const querySnap = await getDocs(q);
      
      if (querySnap.empty) {
        Alert.alert("Gagal", `HRD belum merilis PIN hari ini.`);
        setLoading(false); return;
      }
      
      let isMatched = false;
      querySnap.forEach((doc) => { if (doc.data().pin === typedPin.trim()) isMatched = true; });
      
      if (!isMatched) {
        Alert.alert("Pin Salah", "PIN harian tidak valid!");
        setLoading(false); return;
      }
      
      const now = new Date();
      const limit = new Date();
      limit.setHours(8, 15, 0, 0);
      
      if (now.getTime() > limit.getTime()) {
        setIsLate(true);
        setLoading(false);
      } else {
        await submitAbsensi("Hadir", "");
      }
    } catch (error: any) {
      Alert.alert("Error", error.message);
      setLoading(false);
    }
  };

  const handleAjukanCuti = async () => {
    Keyboard.dismiss();
    if (!tanggalMulai || !tanggalSelesai || !alasanCuti.trim()) {
      return Alert.alert("Peringatan", "Lengkapi seluruh formulir cuti!");
    }

    const start = new Date(tanggalMulai + 'T12:00:00');
    const end = new Date(tanggalSelesai + 'T12:00:00');
    const today = new Date(getTodayDateStr() + 'T12:00:00');

    if (start < today) return Alert.alert("Tidak Valid", "Tanggal tidak bisa di masa lalu.");
    if (end < start) return Alert.alert("Tidak Valid", "Tanggal selesai sebelum mulai.");

    const totalDays = Math.ceil(Math.abs(end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const currentAllowance = userData?.sisa_cuti || 0;

    if (totalDays > currentAllowance) {
      return Alert.alert("Ditolak", `Jatah cuti kurang.\nDiajukan: ${totalDays} hari.\nSisa: ${currentAllowance} hari.`);
    }

    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      await addDoc(collection(db, "cuti"), {
        uid_karyawan: auth.currentUser?.uid,
        nama_karyawan: userData?.nama || "User Karyawan",
        tanggal_pengajuan: getTodayDateStr(),
        tanggal_mulai: tanggalMulai,
        tanggal_selesai: tanggalSelesai,
        alasan: alasanCuti,
        status: "Pending" 
      });

      Alert.alert("Sukses", `Pengajuan cuti berhasil!`);
      closeModalCuti();
    } catch (error: any) {
      Alert.alert("Gagal", error.message);
    } finally {
      setLoading(false);
    }
  };

  const closeModalAbsen = () => {
    setModalAbsenVisible(false);
    setIsLate(false);
    setTypedPin("");
    setAlasanTerlambat("");
    Keyboard.dismiss();
  };

  const closeModalCuti = () => {
    setModalCutiVisible(false);
    setTanggalMulai("");
    setTanggalSelesai("");
    setAlasanCuti("");
    setShowDatePicker(false);
    Keyboard.dismiss();
  };

  if (initialLoading) return <View style={styles.center}><ActivityIndicator size="large" color="#4F46E5" /></View>;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Karyawan Aktif</Text>
          <Text style={styles.welcomeText}>Halo, {userData?.nama || "User"}!</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Keluar</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.gradientCard}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.label}>Sisa Jatah Cuti</Text>
            <Feather name="shield" size={16} color="#BAE6FD" />
          </View>
          <View style={styles.valueContainer}>
            <Text style={styles.value}>{userData?.sisa_cuti || 0}</Text>
            <Text style={styles.unit}>Hari</Text>
          </View>
          <Text style={styles.cardNote}>* Jatah cuti berkurang otomatis setelah disetujui HRD</Text>
        </View>

        <View style={styles.grid}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => setModalCutiVisible(true)}>
            <View style={[styles.iconBox, { backgroundColor: '#EFF6FF' }]}>
              <Feather name="calendar" size={20} color="#3B82F6" />
            </View>
            <Text style={styles.actionTitle}>Ajukan Cuti</Text>
            <Text style={styles.actionDesc}>Ajukan izin sakit atau tahunan.</Text>
          </TouchableOpacity>
          
          <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary]} onPress={() => setModalAbsenVisible(true)}>
            <View style={[styles.iconBox, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
              <Feather name="clock" size={20} color="#FFF" />
            </View>
            <Text style={[styles.actionTitle, { color: '#FFF' }]}>Absen Masuk</Text>
            <Text style={[styles.actionDesc, { color: '#E0E7FF' }]}>Input PIN harian dari HRD.</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabHeaderScroll}>
            <TouchableOpacity 
              style={[styles.tabButton, activeTab === "absen" && styles.tabButtonActive]}
              onPress={() => setActiveTab("absen")}
            >
              <Feather name="clock" size={16} color={activeTab === "absen" ? "#6D28D9" : "#64748B"} />
              <Text style={[styles.tabText, activeTab === "absen" && styles.tabTextActive]}>
                Riwayat Kehadiran ({riwayatAbsen.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.tabButton, activeTab === "cuti" && styles.tabButtonActive]}
              onPress={() => setActiveTab("cuti")}
            >
              <Feather name="file-text" size={16} color={activeTab === "cuti" ? "#6D28D9" : "#64748B"} />
              <Text style={[styles.tabText, activeTab === "cuti" && styles.tabTextActive]}>
                Status Pengajuan Cuti ({riwayatCuti.length})
              </Text>
            </TouchableOpacity>
          </ScrollView>

          <View style={styles.tabContent}>
            {activeTab === "absen" && (
              riwayatAbsen.length === 0 ? (
                <View style={styles.emptyBox}><Text style={styles.emptyText}>Belum melakukan absensi.</Text></View>
              ) : (
                riwayatAbsen.map((item) => (
                  <View key={item.id} style={styles.historyCard}>
                    <View style={[styles.historyIconBox, { backgroundColor: item.status === "Terlambat" ? "#FEF3C7" : item.status === "Cuti" ? "#DCFCE7" : "#F0F9FF" }]}>
                      <Feather name={item.status === "Cuti" ? "calendar" : "clock"} size={20} color={item.status === "Terlambat" ? "#D97706" : item.status === "Cuti" ? "#166534" : "#0284C7"} />
                    </View>
                    <View style={styles.historyContent}>
                      <View style={styles.historyTopRow}>
                        <View style={[styles.historyBadge, { backgroundColor: item.status === "Terlambat" ? "#FEF3C7" : item.status === "Cuti" ? "#DCFCE7" : "#F0F9FF" }]}>
                          <Text style={[styles.historyBadgeText, { color: item.status === "Terlambat" ? "#D97706" : item.status === "Cuti" ? "#166534" : "#0284C7" }]}>{item.status}</Text>
                        </View>
                        {item.waktu_absen ? <Text style={styles.historyTime}>{item.waktu_absen}</Text> : null}
                      </View>
                      <Text style={styles.historyDate}>{item.tanggal}</Text>
                      {item.alasan_terlambat ? <Text style={styles.historyReasonText}>Teralmbat: {item.alasan_terlambat}</Text> : null}
                    </View>
                  </View>
                ))
              )
            )}

            {activeTab === "cuti" && (
              riwayatCuti.length === 0 ? (
                <View style={styles.emptyBox}><Text style={styles.emptyText}>Belum ada riwayat pengajuan cuti.</Text></View>
              ) : (
                riwayatCuti.map((item) => (
                  <View key={item.id} style={styles.historyCard}>
                    <View style={[styles.historyIconBox, { backgroundColor: item.status === "Disetujui" ? "#DCFCE7" : item.status === "Ditolak" ? "#FEE2E2" : "#FEF3C7" }]}>
                      <Feather name="file-text" size={20} color={item.status === "Disetujui" ? "#166534" : item.status === "Ditolak" ? "#991B1B" : "#D97706"} />
                    </View>
                    <View style={styles.historyContent}>
                      <View style={styles.historyTopRow}>
                        <View style={[styles.historyBadge, { backgroundColor: item.status === "Disetujui" ? "#DCFCE7" : item.status === "Ditolak" ? "#FEE2E2" : "#FEF3C7" }]}>
                          <Text style={[styles.historyBadgeText, { color: item.status === "Disetujui" ? "#166534" : item.status === "Ditolak" ? "#991B1B" : "#D97706" }]}>{item.status}</Text>
                        </View>
                      </View>
                      <Text style={styles.historyDate}>{item.tanggal_mulai} s/d {item.tanggal_selesai}</Text>
                      <Text style={styles.historyReasonText}>Alasan: {item.alasan}</Text>
                    </View>
                  </View>
                ))
              )
            )}
          </View>
        </View>
      </ScrollView>

      {/* MODAL ABSEN */}
      <Modal animationType="fade" transparent={true} visible={modalAbsenVisible}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={closeModalAbsen}>
          <TouchableWithoutFeedback>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>{isLate ? "Form Alasan Terlambat" : "Verifikasi PIN Harian"}</Text>
              <Text style={styles.modalSub}>
                {isLate 
                  ? "Batas kehadiran kerja terlampaui. Harap berikan alasan logis:" 
                  : "Masukkan kode PIN aktif dari HRD hari ini."}
              </Text>
              <TextInput 
                style={styles.input} 
                placeholder={isLate ? "Macet lalu lintas..." : "Masukkan 4-Digit PIN"}
                value={isLate ? alasanTerlambat : typedPin} 
                onChangeText={isLate ? setAlasanTerlambat : setTypedPin} 
                keyboardType={isLate ? "default" : "numeric"}
                placeholderTextColor="#94A3B8"
              />
              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={closeModalAbsen}><Text style={styles.cancelBtnText}>Batal</Text></TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} onPress={isLate ? () => submitAbsensi("Terlambat", alasanTerlambat) : handleAbsenPIN} disabled={loading}>
                  {loading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.submitBtnText}>Kirim</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* MODAL CUTI - STRUKTUR SUDAH DIPERBAIKI! */}
      <Modal animationType="fade" transparent={true} visible={modalCutiVisible}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => { if(!showDatePicker) closeModalCuti(); }}>
          <TouchableWithoutFeedback>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Formulir Pengajuan Cuti</Text>
              <Text style={styles.modalSub}>Isi detail rentang cuti Anda.</Text>
              
              {Platform.OS === 'web' ? (
                <View>
                  <Text style={styles.webDateLabel}>Tanggal Mulai</Text>
                  <input type="date" value={tanggalMulai} min={getTodayDateStr()} onChange={(e: any) => handleWebDateChange("mulai", e.target.value)} style={webDateInputStyle} />
                  <Text style={[styles.webDateLabel, { marginTop: 10 }]}>Tanggal Selesai</Text>
                  <input type="date" value={tanggalSelesai} min={tanggalMulai || getTodayDateStr()} onChange={(e: any) => handleWebDateChange("selesai", e.target.value)} style={{ ...webDateInputStyle, marginBottom: 10 }} />
                </View>
              ) : (
                <>
                  <TouchableOpacity style={styles.datePickerBtn} onPress={() => openDatePicker("mulai")}>
                    <Text style={{ color: tanggalMulai ? "#1E293B" : "#94A3B8" }}>{tanggalMulai ? `Mulai: ${tanggalMulai}` : "Pilih Tanggal Mulai"}</Text>
                    <Feather name="calendar" size={18} color="#64748B" />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.datePickerBtn} onPress={() => openDatePicker("selesai")}>
                    <Text style={{ color: tanggalSelesai ? "#1E293B" : "#94A3B8" }}>{tanggalSelesai ? `Selesai: ${tanggalSelesai}` : "Pilih Tanggal Selesai"}</Text>
                    <Feather name="calendar" size={18} color="#64748B" />
                  </TouchableOpacity>
                </>
              )}

              <TextInput style={styles.input} placeholder="Sebutkan Alasan Cuti" value={alasanCuti} onChangeText={setAlasanCuti} placeholderTextColor="#94A3B8" />

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={closeModalCuti}><Text style={styles.cancelBtnText}>Batal</Text></TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} onPress={handleAjukanCuti} disabled={loading}>
                  {loading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.submitBtnText}>Ajukan</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>

        {/* ✅ IOS PICKER OVERLAY DI DALAM MODAL CUTI */}
        {Platform.OS === 'ios' && showDatePicker && NativeDatePicker && (
          <View style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 99 }]}>
            <View style={styles.iosPickerContainer}>
              <View style={styles.iosPickerHeader}>
                <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                  <Text style={styles.iosPickerDoneText}>Selesai</Text>
                </TouchableOpacity>
              </View>
              <NativeDatePicker
                value={tempDate}
                mode="date"
                display="spinner"
                onChange={handleIOSDateChange}
                textColor="#1E293B"
                style={{ backgroundColor: '#FFF' }}
              />
            </View>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const webDateInputStyle = { width: '100%', padding: '10px 14px', marginTop: '4px', marginBottom: '4px', borderRadius: '10px', border: '1px solid #E2E8F0', backgroundColor: '#F1F5F9', fontSize: '14px', color: '#1E293B', fontFamily: 'inherit', boxSizing: 'border-box', cursor: 'pointer', outline: 'none' } as React.CSSProperties;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 24, paddingVertical: 20, backgroundColor: "#FFF", borderBottomWidth: 1, borderColor: "#E2E8F0" },
  greeting: { fontSize: 11, color: "#64748B", textTransform: "uppercase", fontWeight: "700", letterSpacing: 1 },
  welcomeText: { fontSize: 20, fontWeight: "800", color: "#1E293B", marginTop: 2, letterSpacing: -0.5 },
  logoutBtn: { backgroundColor: "#FEE2E2", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  logoutText: { color: "#991B1B", fontWeight: "bold", fontSize: 12 },
  scroll: { paddingHorizontal: 20, paddingBottom: 30 },
  gradientCard: { backgroundColor: '#4F46E5', borderRadius: 24, padding: 24, marginTop: 15, marginBottom: 10 },
  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: '#E0F2FE', fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  valueContainer: { flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
  value: { color: '#FFFFFF', fontSize: 44, fontWeight: '800' },
  unit: { color: '#BAE6FD', fontSize: 16, marginLeft: 6, fontWeight: '700' },
  cardNote: { color: '#DBEAFE', fontSize: 11, marginTop: 12, fontWeight: "500" },
  grid: { flexDirection: "row", justifyContent: "space-between", marginVertical: 15 },
  actionBtn: { backgroundColor: "#FFF", padding: 20, borderRadius: 24, width: "48%", borderWidth: 1, borderColor: "#E2E8F0" },
  actionBtnPrimary: { backgroundColor: "#0284C7", borderColor: "#0284C7" },
  iconBox: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 15 },
  actionTitle: { fontWeight: "800", fontSize: 15, color: "#1E293B", marginBottom: 4 },
  actionDesc: { fontSize: 11, color: "#64748B", lineHeight: 16 },
  tabContainer: { backgroundColor: "#FFF", borderRadius: 20, marginTop: 10, borderWidth: 1, borderColor: "#E2E8F0", overflow: "hidden" },
  tabHeaderScroll: { borderBottomWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#FFF" },
  tabButton: { flexDirection: "row", alignItems: "center", paddingVertical: 16, paddingHorizontal: 20, gap: 8 },
  tabButtonActive: { borderBottomWidth: 2, borderBottomColor: "#6D28D9" },
  tabText: { fontSize: 14, fontWeight: "700", color: "#64748B" },
  tabTextActive: { color: "#6D28D9" },
  tabContent: { padding: 20, backgroundColor: "#FFF" },
  historyCard: { flexDirection: "row", backgroundColor: "#F8FAFC", padding: 16, borderRadius: 16, alignItems: "center", marginBottom: 12, borderWidth: 1, borderColor: "#F1F5F9" },
  historyIconBox: { width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 16 },
  historyContent: { flex: 1, justifyContent: "center" },
  historyTopRow: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  historyBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginRight: 8 },
  historyBadgeText: { fontSize: 12, fontWeight: "700" },
  historyTime: { fontSize: 12, color: "#94A3B8", fontWeight: "500" },
  historyDate: { fontSize: 15, fontWeight: "800", color: "#1E293B", marginBottom: 6 },
  historyReasonText: { fontSize: 12, color: "#475569" },
  emptyBox: { padding: 30, alignItems: "center" },
  emptyText: { color: "#94A3B8", fontSize: 13, fontWeight: "500" },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: "#FFF", width: '100%', maxWidth: 400, borderRadius: 24, padding: 25 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#1E293B", marginBottom: 6 },
  modalSub: { fontSize: 13, color: "#64748B", marginBottom: 20, lineHeight: 18 },
  input: { backgroundColor: "#F1F5F9", borderWidth: 1, borderColor: "#E2E8F0", padding: 14, borderRadius: 12, fontSize: 15, marginBottom: 15, color: "#1E293B" },
  datePickerBtn: { backgroundColor: "#F1F5F9", borderWidth: 1, borderColor: "#E2E8F0", padding: 14, borderRadius: 12, marginBottom: 15, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  webDateLabel: { fontSize: 12, fontWeight: "700", color: "#64748B", marginBottom: 4 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 5 },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 18 },
  cancelBtnText: { color: "#64748B", fontWeight: "700" },
  submitBtn: { backgroundColor: "#4F46E5", paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, minWidth: 90, alignItems: "center" },
  submitBtnText: { color: "#FFF", fontWeight: "700" },
  
  iosPickerContainer: { backgroundColor: "#FFF", paddingBottom: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  iosPickerHeader: { flexDirection: "row", justifyContent: "flex-end", padding: 16, borderBottomWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#F8FAFC", borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  iosPickerDoneText: { color: "#4F46E5", fontWeight: "bold", fontSize: 16 },
});