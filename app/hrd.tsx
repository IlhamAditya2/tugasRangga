import React, { useEffect, useState } from "react";
import { 
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, 
  ActivityIndicator, TextInput, Keyboard, useWindowDimensions,
  Platform // <-- 1. TAMBAHKAN PLATFORM DI SINI
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { getFirebaseAuth } from "../scripts/firebaseAuth";
import { db } from "../scripts/firebaseConfig";
import { signOut } from "firebase/auth";
import { 
  collection, addDoc, onSnapshot,  writeBatch, query, where, doc, getDoc, updateDoc 
} from "firebase/firestore";
import { useRouter, useRootNavigationState } from "expo-router";
import { Feather } from '@expo/vector-icons';

export default function HRDDashboard() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [loading, setLoading] = useState(false);
  const [currentPin, setCurrentPin] = useState("Kosong");
  const [newHrdPin, setNewHrdPin] = useState("");
  
  const [activeTab, setActiveTab] = useState<"absen" | "cuti">("absen");

  const [absensiHariIni, setAbsensiHariIni] = useState<any[]>([]);
  const [daftarSemuaCuti, setDaftarSemuaCuti] = useState<any[]>([]);

  const getTodayStr = () => {
    const d = new Date();
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - (offset * 60 * 1000));
    return local.toISOString().split("T")[0];
  };

  useEffect(() => {
    if (!rootNavigationState?.key) return; 

    const auth = getFirebaseAuth();
    if (!auth.currentUser) {
      // Menggunakan setTimeout agar aman dari error mounting root layout
      setTimeout(() => {
        router.replace("/");
      }, 0);
      return;
    }

    // =================================================================
    // 2. MINTA IZIN NOTIFIKASI WINDOWS/BROWSER SAAT HRD LOGIN
    // =================================================================
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        Notification.requestPermission();
      }
    }

    const todayStr = getTodayStr();

    // 1. Stream PIN Harian Aktif
    const qPin = query(collection(db, "kode_absen"), where("tanggal", "==", todayStr));
    const unsubscribePin = onSnapshot(qPin, (querySnap) => {
      if (!querySnap.empty) {
        const docData = querySnap.docs[querySnap.docs.length - 1].data();
        setCurrentPin(docData.pin);
      } else {
        setCurrentPin("Kosong");
      }
    });

    // 2. Stream Real-time Absensi (SUDAH DIOPTIMASI: Tidak ada getDoc di dalam loop)
    const qAbsen = query(collection(db, "absensi"), where("tanggal", "==", todayStr));
    const unsubscribeAbsen = onSnapshot(qAbsen, (querySnap) => {
      const dataList = querySnap.docs.map(document => {
        const data = document.data();
        return { 
          id: document.id, 
          nama: data.nama_karyawan || "Karyawan", 
          ...data 
        };
      });
      setAbsensiHariIni(dataList.sort((a: any, b: any) => (b.waktu_absen || "").localeCompare(a.waktu_absen || "")));
    });

    // =================================================================
    // 3. LOGIKA STREAM CUTI + INSTANT NOTIFIKASI WINDOWS
    // =================================================================
    let isFirstLoad = true; // Flag biar data lama gak ikutan muncul jadi pop-up pas pertama web dibuka

    const qCuti = query(collection(db, "cuti"));
    const unsubscribeCuti = onSnapshot(qCuti, (querySnap) => {
      const cutiList = querySnap.docs.map(document => {
        const data = document.data();
        return { 
          id: document.id, 
          nama: data.nama_karyawan || "Karyawan", 
          ...data 
        };
      });

      // JALANKAN NOTIFIKASI POP-UP JIKA ADA DATA BARU MASUK
      if (!isFirstLoad && Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
        querySnap.docChanges().forEach((change) => {
          // Jika ada data pengajuan baru masuk ke Firestore tabel cuti
          if (change.type === "added") {
            const dataBaru = change.doc.data();
            
            // Cek statusnya apakah memang pengajuan baru (Pending / Menunggu HRD)
            if (dataBaru.status === "Pending" || dataBaru.status === "Menunggu HRD") {
              if (Notification.permission === "granted") {
                // Trigger notifikasi banner Windows asli lewat Chrome/Edge!
                new Notification("Pengajuan Cuti Baru!", {
                  body: `${dataBaru.nama_karyawan || "Seorang Karyawan"} telah mengajukan permohonan cuti baru.`,
                  tag: change.doc.id, // Cegah duplikasi notifikasi untuk ID data yang sama
                });
              }
            }
          }
        });
      }

      isFirstLoad = false; // Set ke false setelah data load pertama beres dijalankan
      setDaftarSemuaCuti(cutiList.sort((a: any, b: any) => (b.tanggal_pengajuan || "").localeCompare(a.tanggal_pengajuan || "")));
    });

    return () => {
      unsubscribePin();
      unsubscribeAbsen();
      unsubscribeCuti();
    };
  }, [rootNavigationState?.key]);

  const handleLogout = async () => {
    const auth = getFirebaseAuth();
    await signOut(auth);
    router.replace("/");
  };

  const handleUpdateTodayPin = async () => {
    Keyboard.dismiss();
    if (!newHrdPin || newHrdPin.trim().length !== 4) {
      Alert.alert("Perhatian", "Harap masukkan 4-digit angka PIN.");
      return;
    }

    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      await addDoc(collection(db, "kode_absen"), {
        tanggal: getTodayStr(),
        pin: newHrdPin.trim(),
        dibuat_oleh: auth.currentUser?.uid
      });
      Alert.alert("Sukses", `PIN harian berhasil diubah menjadi ${newHrdPin}`);
      setNewHrdPin("");
    } catch (error: any) {
      Alert.alert("Gagal", error.message);
    } finally {
      setLoading(false);
    }
  };

  // Helper function untuk kirim Push Notif ke HP
  const sendPushNotification = async (pushToken: string, title: string, body: string, data: any = {}) => {
    try {
      await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          to: pushToken,
          title: title,
          body: body,
          sound: "default",
          data: data,
        }),
      });
    } catch (err) {
      console.log("Notif failed:", err);
    }
  };

  const handleApproveCuti = async (cutiId: string, employeeUid: string, startDate: string, endDate: string) => {
    setLoading(true);
    try {
      const batch = writeBatch(db);
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      const userRef = doc(db, "users", employeeUid);
      const userSnap = await getDoc(userRef);
      let pushToken: string | null = null;
      let namaKaryawan = "Karyawan";
      
      if (userSnap.exists()) {
        const userData = userSnap.data();
        namaKaryawan = userData.nama || "Karyawan";
        const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        batch.update(userRef, {
          sisa_cuti: Math.max(0, userData.sisa_cuti - totalDays),
        });
        pushToken = userData.pushToken || null;
      }
      
      let loopDate = new Date(start);
      while (loopDate <= end) {
        const dateStr = loopDate.toISOString().split("T")[0];
        const newAbsenRef = doc(collection(db, "absensi"));
        batch.set(newAbsenRef, {
          uid_karyawan: employeeUid,
          nama_karyawan: namaKaryawan, // Disimpan agar dashboard HRD gak perlu getDoc lagi
          tanggal: dateStr,
          status: "Cuti",
          keterangan: "Cuti Disetujui HRD",
          waktu_absen: "",
        });
        loopDate.setDate(loopDate.getDate() + 1);
      }
      
      batch.update(doc(db, "cuti", cutiId), { status: "Disetujui" });
      await batch.commit();
      
      if (pushToken) {
        await sendPushNotification(
          pushToken, 
          "✅ Cuti Disetujui!", 
          `Permohonan cuti Anda (${startDate} s/d ${endDate}) telah disetujui HRD.`,
          { cutiId }
        );
      }
      
      Alert.alert("Sukses", "Cuti disetujui & data absensi otomatis tercatat!");
    } catch (err: any) {
      Alert.alert("Gagal", err.message);
    } finally {
      setLoading(false);
    }
  };

  // ✅ Push Notifikasi saat Reject
  const handleRejectCuti = async (cutiId: string, employeeUid: string, startDate: string) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, "cuti", cutiId), { status: "Ditolak" });
      
      // Ambil push token untuk kirim notif
      const userSnap = await getDoc(doc(db, "users", employeeUid));
      if (userSnap.exists()) {
        const pushToken = userSnap.data().pushToken;
        if (pushToken) {
          await sendPushNotification(
            pushToken, 
            "❌ Cuti Ditolak", 
            `Maaf, permohonan cuti Anda mulai ${startDate} tidak disetujui HRD.`,
            { cutiId }
          );
        }
      }

      Alert.alert("Sukses", "Permohonan cuti berhasil ditolak.");
    } catch (err: any) {
      Alert.alert("Gagal", err.message);
    } finally {
      setLoading(false);
    }
  };

  const pendingLeaves = daftarSemuaCuti.filter(c => c.status === "Pending" || c.status === "Menunggu HRD");
  
  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER RESPONSIF */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIconBox}>
            <Feather name="calendar" size={22} color="#4F46E5" />
          </View>
          <View style={styles.headerTextContainer}>
            <Text style={styles.greeting}>Dasbor Utama</Text>
            <Text style={styles.title} numberOfLines={1}>Portal HRD Admin</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {/* Sembunyikan tanggal di HP agar tombol keluar tidak tertimpa */}
          {isDesktop && (
            <View style={styles.datePill}>
              <Feather name="clock" size={12} color="#64748B" />
              <Text style={styles.datePillText}>Hari ini: {getTodayStr()}</Text>
            </View>
          )}
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <Feather name="log-out" size={14} color="#BE123C" />
            <Text style={styles.logoutText}>Keluar</Text>
          </TouchableOpacity>
        </View>
      </View>
      
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wrapper}>
          
          {/* BANNER UTAMA HRD */}
          <View style={styles.heroBanner}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>HRD Administration</Text>
            </View>
            <Text style={styles.heroTitle}>Kelola Absensi & Cuti</Text>
            <Text style={styles.heroDesc}>
              Pantau kedatangan karyawan, sebarkan PIN presensi harian, dan berikan persetujuan permohonan cuti secara terpusat.
            </Text>
            <Feather name="shield" size={100} color="#312E81" style={styles.heroIconWatermark} />
          </View>

                    {/* MENU NAVIGASI GRID (REPLACE HERO BANNER) */}
          <View style={isDesktop ? styles.desktopGrid : styles.mobileGrid}>
            
            <TouchableOpacity style={styles.menuCard} onPress={() => router.push("/hrd-rekap-absen")}>
              <View style={[styles.menuIconBox, { backgroundColor: "#EFF6FF" }]}>
                <Feather name="clipboard" size={24} color="#3B82F6" />
              </View>
              <View>
                <Text style={styles.menuTitle}>Rekap Absensi</Text>
                <Text style={styles.menuDesc}>Cek kehadiran per hari/bulan.</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuCard} onPress={() => router.push("/hrd-analitik")}>
              <View style={[styles.menuIconBox, { backgroundColor: "#F0FDF4" }]}>
                <Feather name="pie-chart" size={24} color="#22C55E" />
              </View>
              <View>
                <Text style={styles.menuTitle}>Analitik Performa</Text>
                <Text style={styles.menuDesc}>Statistik & performa karyawan.</Text>
              </View>
            </TouchableOpacity>

            {/* --- TAMBAHAN MENU KELOLA CUTI --- */}
            <TouchableOpacity style={styles.menuCard} onPress={() => router.push("/hrd-kelola-cuti")}>
              <View style={[styles.menuIconBox, { backgroundColor: "#FAF5FF" }]}>
                <Feather name="users" size={24} color="#A855F7" />
              </View>
              <View>
                <Text style={styles.menuTitle}>Kelola Cuti</Text>
                <Text style={styles.menuDesc}>Data sisa cuti karyawan.</Text>
              </View>
            </TouchableOpacity>

          </View>

          {/* DYNAMIC GRID LAYOUT (Responsif Web vs Mobile) */}
          <View style={isDesktop ? styles.desktopGrid : styles.mobileGrid}>
            
            {/* KIRI: MANAGER PIN ABSEN */}
            <View style={[styles.card, isDesktop && { flex: 1 }]}>
              <View style={styles.cardHeader}>
                <Feather name="key" size={18} color="#4F46E5" />
                <Text style={styles.cardTitle}>Set Kode PIN Kehadiran</Text>
              </View>
              <Text style={styles.cardDesc}>Karyawan wajib memasukkan PIN ini untuk absensi hari ini.</Text>
              
              <View style={styles.pinInputRow}>
                <TextInput
                  style={styles.pinInput}
                  placeholder="e.g. 8899"
                  maxLength={4}
                  keyboardType="numeric"
                  value={newHrdPin}
                  onChangeText={(text) => setNewHrdPin(text.replace(/[^0-9]/g, ''))}
                />
                <TouchableOpacity style={styles.pinBtn} onPress={handleUpdateTodayPin} disabled={loading}>
                  {loading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.pinBtnText}>Simpan</Text>}
                </TouchableOpacity>
              </View>

              <View style={styles.activePinBox}>
                <Text style={styles.activePinLabel}>PIN Kerja Aktif:</Text>
                <View style={styles.activePinBadge}>
                  <Text style={styles.activePinValue}>{currentPin}</Text>
                </View>
              </View>
            </View>

            {/* KANAN: PERSETUJUAN CUTI */}
           <View style={[styles.card, isDesktop && { flex: 1.5 }]}>
            <View style={styles.cardHeader}>
              <Feather name="file-text" size={18} color="#4F46E5" />
              <Text style={styles.cardTitle}>Persetujuan Cuti Staf ({pendingLeaves.length})</Text>
            </View>
            <Text style={styles.cardDesc}>Tinjau dan tindak lanjuti antrean permohonan jatah cuti karyawan.</Text>

            {/* ✅ Ganti View menjadi ScrollView, tambahkan nestedScrollEnabled */}
            <ScrollView 
              style={styles.scrollableListArea}
              contentContainerStyle={{ paddingBottom: 15 }} 
              nestedScrollEnabled={true} 
              showsVerticalScrollIndicator={true}
            >
              {pendingLeaves.length === 0 ? (
                <View style={styles.emptyStateBoxDashed}>
                  <Feather name="info" size={24} color="#94A3B8" style={{ marginBottom: 10 }} />
                  <Text style={styles.emptyStateText}>Semua pengajuan bersih (0 pending)</Text>
                </View>
              ) : (
                pendingLeaves.map(item => {
                  const duration = Math.ceil(Math.abs(new Date(item.tanggal_selesai).getTime() - new Date(item.tanggal_mulai).getTime()) / (1000 * 60 * 60 * 24)) + 1;
                  return (
                    <View key={item.id} style={styles.pendingItemCard}>
                      <View style={styles.pendingItemHeader}>
                        <Text style={styles.pendingItemName}>{item.nama}</Text>
                        <View style={styles.badgePending}><Text style={styles.badgePendingText}>MENUNGGU HRD</Text></View>
                      </View>
                      <Text style={styles.pendingItemDates}>
                        Tanggal: <Text style={{fontWeight:'700', color: '#334155'}}>{item.tanggal_mulai}</Text> s/d <Text style={{fontWeight:'700', color: '#334155'}}>{item.tanggal_selesai}</Text> ({duration} hari)
                      </Text>
                      <View style={styles.pendingItemReasonBox}>
                        <Text style={styles.pendingItemReasonText}>"{item.alasan}"</Text>
                      </View>
                      <View style={styles.pendingActionRow}>
                        <TouchableOpacity style={styles.btnReject} onPress={() => handleRejectCuti(item.id, item.uid_karyawan, item.tanggal_mulai)}>
                          <Text style={styles.btnRejectText}>Tolak</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.btnApprove} onPress={() => handleApproveCuti(item.id, item.uid_karyawan, item.tanggal_mulai, item.tanggal_selesai)}>
                          <Text style={styles.btnApproveText}>Setujui</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>

          </View>

          {/* LOG SELURUH RIWAYAT (BAWAH) */}
          <View style={styles.card}>
            <View style={{ marginBottom: 15 }}>
              <Text style={styles.cardTitle}>Log Alur Absensi & Cuti</Text>
              <Text style={styles.cardDesc}>Seluruh rekam jejak data masuk harian ke dalam sistem database.</Text>
            </View>

                        {/* --- TAB NAVIGATION BARU --- */}
            <View style={styles.tabContainer}>
              <View style={styles.tabHeader}>
                <TouchableOpacity 
                  style={[styles.tabButton, activeTab === "absen" && styles.activeTab]}
                  onPress={() => setActiveTab("absen")}
                >
                  <Text style={activeTab === "absen" ? styles.activeTabText : styles.tabText}>
                    Rekap Kehadiran ({absensiHariIni.length})
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[styles.tabButton, activeTab === "cuti" && styles.activeTab]}
                  onPress={() => setActiveTab("cuti")}
                >
                  <Text style={activeTab === "cuti" ? styles.activeTabText : styles.tabText}>
                    Riwayat Cuti ({daftarSemuaCuti.length})
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.tabContent}>
                {activeTab === "absen" ? (
                  absensiHariIni.length === 0 ? (
                    <Text style={styles.emptyStateText}>Belum ada absensi hari ini.</Text>
                  ) : (
                    absensiHariIni.map(item => (
                      <View key={item.id} style={styles.logItemRow}>
                        <View style={styles.flexItem}>
                          <Text style={styles.logItemName}>{item.nama}</Text>
                          <Text style={styles.logItemSub}>{item.tanggal} • {item.waktu_absen}</Text>
                        </View>
                        <View style={[styles.badgeSmall, { backgroundColor: item.status === "Terlambat" ? "#FEF3C7" : "#DBEAFE" }]}>
                          <Text style={[styles.badgeSmallText, { color: item.status === "Terlambat" ? "#B45309" : "#1D4ED8" }]}>{item.status}</Text>
                        </View>
                      </View>
                    ))
                  )
                ) : (
                  daftarSemuaCuti.length === 0 ? (
                    <Text style={styles.emptyStateText}>Belum ada data cuti sama sekali.</Text>
                  ) : (
                    daftarSemuaCuti.map(item => (
                      <View key={item.id} style={styles.logItemRow}>
                        <View style={styles.flexItem}>
                          <Text style={styles.logItemName}>{item.nama}</Text>
                          <Text style={styles.logItemSub}>{item.tanggal_mulai} s/d {item.tanggal_selesai}</Text>
                        </View>
                        <View style={[styles.badgeSmall, { 
                          backgroundColor: item.status === "Disetujui" ? "#D1FAE5" : item.status === "Ditolak" ? "#FFE4E6" : "#FEF3C7" 
                        }]}>
                          <Text style={[styles.badgeSmallText, { 
                            color: item.status === "Disetujui" ? "#047857" : item.status === "Ditolak" ? "#BE123C" : "#B45309" 
                          }]}>{item.status}</Text>
                        </View>
                      </View>
                    ))
                  )
                )}
              </View>
            </View>
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  
  // HEADER TERBARU (Aman di HP dan Laptop)
  header: { 
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", 
    paddingHorizontal: 20, paddingVertical: 16, backgroundColor: "#FFF", 
    borderBottomWidth: 1, borderColor: "#E2E8F0", zIndex: 10,
    gap: 10
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  headerIconBox: { backgroundColor: "#EEF2FF", padding: 10, borderRadius: 12, flexShrink: 0 },
  headerTextContainer: { flexShrink: 1 },
  greeting: { fontSize: 10, color: "#64748B", textTransform: "uppercase", fontWeight: "800", letterSpacing: 0.5 },
  title: { fontSize: 18, fontWeight: "800", color: "#1E293B", flexShrink: 1 },
  
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 0 },
  datePill: { flexDirection: "row", alignItems: "center", backgroundColor: "#F1F5F9", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, gap: 6 },
  datePillText: { fontSize: 12, color: "#475569", fontWeight: "600" },
  logoutBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFF1F2", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#FECDD3" },
  logoutText: { color: "#BE123C", fontWeight: "700", fontSize: 12 },

  // RESPONSIVE WRAPPER
  scroll: { paddingBottom: 40 },
  wrapper: { width: '100%', maxWidth: 896, alignSelf: 'center', padding: 16 },
  desktopGrid: { flexDirection: "row", gap: 16, marginBottom: 16, alignItems: "stretch" },
  mobileGrid: { flexDirection: "column", gap: 16, marginBottom: 16 },

  tabContainer: { 
    backgroundColor: "#FFF", borderRadius: 20, marginTop: 10, 
    borderWidth: 1, borderColor: "#E2E8F0", overflow: "hidden" 
  },
  tabHeader: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#E2E8F0" },
  tabButton: { flex: 1, padding: 15, alignItems: "center" },
  activeTab: { borderBottomWidth: 2, borderBottomColor: "#4F46E5" },
  tabText: { color: "#64748B" },
  activeTabText: { color: "#4F46E5", fontWeight: "800" },
  tabContent: { padding: 15 },

  // HERO BANNER
  heroBanner: { 
    backgroundColor: "#0F172A", padding: 24, borderRadius: 24, marginBottom: 16, 
    position: "relative", overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 
  },
  heroBadge: { backgroundColor: "#4F46E5", alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, marginBottom: 10 },
  heroBadgeText: { color: "#FFF", fontSize: 10, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase" },
  heroTitle: { color: "#FFF", fontSize: 24, fontWeight: "900", marginBottom: 6, letterSpacing: -0.5 },
  heroDesc: { color: "#94A3B8", fontSize: 13, lineHeight: 20, maxWidth: "85%", zIndex: 2 },
  heroIconWatermark: { position: "absolute", right: -10, top: 10, opacity: 0.3, zIndex: 1 },

  // GLOBAL CARD STYLE
  card: { backgroundColor: "#FFF", padding: 20, borderRadius: 20, borderWidth: 1, borderColor: "#E2E8F0", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 5, elevation: 1 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: "800", color: "#1E293B" },
  cardDesc: { fontSize: 12, color: "#64748B", lineHeight: 18 },

  // PIN WIDGET
  pinInputRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16, marginBottom: 12 },
  pinInput: { flex: 1, minWidth: 150, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, paddingHorizontal: 15, paddingVertical: 12, fontSize: 16, fontWeight: "900", letterSpacing: 4, textAlign: "center", color: "#1E293B" },
  pinBtn: { backgroundColor: "#4F46E5", justifyContent: "center", alignItems: "center", paddingHorizontal: 20, borderRadius: 12, minWidth: 100},
  pinBtnText: { color: "#FFF", fontWeight: "800", fontSize: 13 },
  activePinBox: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#F8FAFC", padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#F1F5F9" },
  activePinLabel: { fontSize: 12, color: "#64748B", fontWeight: "600" },
  activePinBadge: { backgroundColor: "#EEF2FF", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "#E0E7FF" },
  activePinValue: { fontSize: 14, fontWeight: "900", color: "#4F46E5", letterSpacing: 2 },

  // PENDING LEAVES WIDGET
  scrollableListArea: { maxHeight: 180, marginTop: 15 },
  emptyStateBoxDashed: { borderStyle: "dashed", borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#F8FAFC", borderRadius: 16, padding: 30, alignItems: "center" },
  emptyStateText: { fontSize: 12, color: "#94A3B8", fontWeight: "600", fontStyle: "italic", textAlign: "center", marginTop: 5 },
  
  pendingItemCard: { backgroundColor: "#F8FAFC", padding: 15, borderRadius: 16, borderWidth: 1, borderColor: "#F1F5F9", marginBottom: 10 },
  pendingItemHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  pendingItemName: { fontSize: 15, fontWeight: "800", color: "#1E293B", flexShrink: 1 },
  badgePending: { backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, flexShrink: 0 },
  badgePendingText: { fontSize: 9, fontWeight: "900", color: "#B45309" },
  pendingItemDates: { fontSize: 12, color: "#64748B", marginBottom: 8 },
  pendingItemReasonBox: { backgroundColor: "#FFF", padding: 10, borderRadius: 8, borderWidth: 1, borderColor: "#F1F5F9", marginBottom: 12 },
  pendingItemReasonText: { fontSize: 12, color: "#475569", fontStyle: "italic", lineHeight: 18 },
  
  pendingActionRow: { flexDirection: "row", gap: 10 },
  btnReject: { flex: 1, backgroundColor: "#FFF1F2", borderWidth: 1, borderColor: "#FECDD3", paddingVertical: 10, paddingHorizontal: 15, borderRadius: 10, alignItems: "center" },
  btnRejectText: { color: "#BE123C", fontWeight: "800", fontSize: 12 },
  btnApprove: { flex: 1, backgroundColor: "#059669", paddingVertical: 10, paddingHorizontal: 15, borderRadius: 10, alignItems: "center", shadowColor: "#059669", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 2 },
  btnApproveText: { color: "#FFF", fontWeight: "800", fontSize: 12 },

  // BOTTOM LOG WIDGETS
  logCategoryHeader: { backgroundColor: "#F1F5F9", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#E2E8F0" },
  logCategoryText: { fontSize: 12, fontWeight: "800", color: "#475569" },
  logItemRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 12, backgroundColor: "#F8FAFC", borderRadius: 12, borderWidth: 1, borderColor: "#F1F5F9", marginBottom: 8, gap: 10 },
  flexItem: { flex: 1 },
  logItemName: { fontSize: 13, fontWeight: "800", color: "#1E293B", marginBottom: 2 },
  logItemSub: { fontSize: 11, color: "#64748B", fontWeight: "500" },
  badgeSmall: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, flexShrink: 0 },
  badgeSmallText: { fontSize: 10, fontWeight: "900" },


  menuCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  menuIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
  },
  menuDesc: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
});