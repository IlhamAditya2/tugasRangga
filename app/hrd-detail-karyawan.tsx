import React, { useEffect, useState } from "react";
import { 
  View, Text, StyleSheet, TouchableOpacity, ScrollView, 
  ActivityIndicator, useWindowDimensions, Platform 
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from "expo-router";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "../scripts/firebaseConfig";
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, G } from 'react-native-svg';

export default function HRDDetailKaryawan() {
  const router = useRouter();
  const { id } = useLocalSearchParams(); // Menangkap ID dari halaman sebelumnya
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [loading, setLoading] = useState(true);
  const [karyawanData, setKaryawanData] = useState<any>(null);
  
  const [stats, setStats] = useState({
    hadir: 0,
    tepatWaktu: 0,
    terlambat: 0,
    cuti: 0,
    tidakHadir: 0
  });

  const [riwayatTerakhir, setRiwayatTerakhir] = useState<any[]>([]);

  useEffect(() => {
    if (!id) return;
    
    const fetchDetailKaryawan = async () => {
      try {
        // 1. Ambil Data User
        const userRef = doc(db, "users", id as string);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          setKaryawanData({ id: userSnap.id, ...userSnap.data() });
        }

        // 2. Ambil Semua Absensi
        const qAbsen = query(collection(db, "absensi"), where("uid_karyawan", "==", id));
        const absenSnap = await getDocs(qAbsen);
        const allAbsen = absenSnap.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));

        // 3. Ambil Semua Cuti
        const qCuti = query(collection(db, "cuti"), where("uid_karyawan", "==", id), where("status", "==", "Disetujui"));
        const cutiSnap = await getDocs(qCuti);
        
        let hadir = 0;
        let tepatWaktu = 0;
        let terlambat = 0;

        allAbsen.forEach(a => {
          if (a.status === "Hadir" || a.status === "Tepat Waktu") {
            hadir++;
            tepatWaktu++;
          } else if (a.status === "Terlambat") {
            hadir++;
            terlambat++;
          }
        });

        setStats({
          hadir,
          tepatWaktu,
          terlambat,
          cuti: cutiSnap.docs.length,
          tidakHadir: 0 // Default 0, bisa dikembangkan dengan membandingkan total hari kerja
        });

        // Simpan 5 riwayat terakhir untuk list di sebelah kiri
        setRiwayatTerakhir(
          allAbsen.sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 5)
        );

      } catch (error) {
        console.error("Gagal load detail:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDetailKaryawan();
  }, [id]);

  // ==========================================
  // KALKULASI GRAFIK DONAT (LINGKARAN)
  // ==========================================
  const totalKehadiran = stats.tepatWaktu + stats.terlambat;
  const radius = 70;
  const strokeWidth = 35;
  const circumference = 2 * Math.PI * radius;
  // Jika tidak ada data, donat hijau 0%
  const greenPercentage = totalKehadiran === 0 ? 0 : (stats.tepatWaktu / totalKehadiran);
  const greenStrokeDasharray = `${greenPercentage * circumference} ${circumference}`;

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER & BACK BUTTON */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={20} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{karyawanData?.nama || "Detail Karyawan"}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wrapper}>
          
          <View style={styles.pageHeader}>
            <Text style={styles.pageTitle}>Riwayat Aktivitas</Text>
            <Text style={styles.pageSubtitle}>Lihat riwayat aktifitas Anda disini. Tingkatkan kinerja Anda dengan datang tepat waktu dan tidak terlambat sampai di kantor.</Text>
          </View>

          {/* 3 KOTAK STATISTIK (HADIR, IZIN/TIDAK HADIR, CUTI) */}
          <View style={styles.topCardsRow}>
            <View style={styles.miniCard}>
              <Text style={styles.miniCardTitle}>Hadir</Text>
              <Text style={[styles.miniCardValue, { color: '#10B981' }]}>{stats.hadir}</Text>
              <Text style={[styles.miniCardUnit, { color: '#10B981' }]}>Hari</Text>
            </View>
            <View style={styles.miniCard}>
              <Text style={styles.miniCardTitle}>Tidak Hadir</Text>
              <Text style={[styles.miniCardValue, { color: '#64748B' }]}>{stats.tidakHadir}</Text>
              <Text style={[styles.miniCardUnit, { color: '#64748B' }]}>Hari</Text>
            </View>
            <View style={styles.miniCard}>
              <Text style={styles.miniCardTitle}>Cuti</Text>
              <Text style={[styles.miniCardValue, { color: '#64748B' }]}>{stats.cuti}</Text>
              <Text style={[styles.miniCardUnit, { color: '#64748B' }]}>Hari</Text>
            </View>
          </View>

          {/* BAGIAN GRAFIK DAN LOG (KIRI-KANAN DI DESKTOP, ATAS-BAWAH DI MOBILE) */}
          <View style={isDesktop ? styles.contentRow : styles.contentCol}>
            
            {/* KIRI: RIWAYAT TERAKHIR */}
            <View style={[styles.widgetBox, isDesktop && { flex: 1.2, marginRight: 20 }]}>
              <View style={styles.widgetHeader}>
                <Text style={styles.widgetTitle}>Aktivitas Terakhir</Text>
                <Text style={styles.widgetSub}>5 Kehadiran terakhir di kantor</Text>
              </View>
              
              <View style={styles.listContainer}>
                {riwayatTerakhir.length === 0 ? (
                  <Text style={styles.emptyText}>Belum ada riwayat aktivitas.</Text>
                ) : (
                  riwayatTerakhir.map((item, index) => (
                    <View key={index} style={styles.logItem}>
                      <View style={styles.logDateBox}>
                        <Text style={styles.logDate}>{item.tanggal.split('-')[2]}</Text>
                        <Text style={styles.logMonth}>{item.tanggal.split('-')[1]}</Text>
                      </View>
                      <View style={styles.logInfo}>
                        <Text style={styles.logStatus}>{item.status}</Text>
                        <Text style={styles.logTime}>{item.waktu_absen || "--:--"}</Text>
                      </View>
                      <View style={[styles.logIndicator, { backgroundColor: item.status === "Terlambat" ? "#F97316" : "#22C55E" }]} />
                    </View>
                  ))
                )}
              </View>
            </View>

            {/* KANAN: GRAFIK DONAT KEHADIRAN */}
            <View style={[styles.widgetBox, isDesktop && { flex: 1 }]}>
              <Text style={[styles.widgetTitle, { textAlign: 'center', marginBottom: 20 }]}>Kehadiran</Text>
              
              {/* LEGEND GRAFIK */}
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendBox, { backgroundColor: '#22C55E' }]} />
                  <Text style={styles.legendText}>Tepat Waktu</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendBox, { backgroundColor: '#F97316' }]} />
                  <Text style={styles.legendText}>Terlambat</Text>
                </View>
              </View>

              {/* RENDER SVG DONUT CHART */}
              <View style={styles.chartContainer}>
                <Svg width="200" height="200" viewBox="0 0 200 200">
                  {/* Rotasi -90 derajat agar grafik dimulai dari atas (jam 12) */}
                  <G rotation="-90" origin="100, 100">
                    
                    {/* Lingkaran Oranye (Background / Terlambat) */}
                    {/* Jika total 0, tampilkan abu-abu kosong */}
                    <Circle
                      cx="100" cy="100" r={radius}
                      stroke={totalKehadiran === 0 ? "#E2E8F0" : "#F97316"}
                      strokeWidth={strokeWidth}
                      fill="transparent"
                    />

                    {/* Lingkaran Hijau (Foreground / Tepat Waktu) */}
                    {totalKehadiran > 0 && (
                      <Circle
                        cx="100" cy="100" r={radius}
                        stroke="#22C55E"
                        strokeWidth={strokeWidth}
                        fill="transparent"
                        strokeDasharray={greenStrokeDasharray}
                        strokeLinecap="butt" // Potongan garis lurus
                      />
                    )}
                  </G>
                </Svg>
                
                {/* Teks di tengah lubang donat */}
                <View style={styles.donutHoleText}>
                  <Text style={styles.donutTotalNum}>{totalKehadiran}</Text>
                  <Text style={styles.donutTotalLabel}>Total</Text>
                </View>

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
  header: { 
    flexDirection: "row", alignItems: "center", paddingHorizontal: 20, 
    paddingVertical: 16, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderColor: "#E2E8F0" 
  },
  backBtn: { padding: 10, backgroundColor: "#F1F5F9", borderRadius: 12, marginRight: 16 },
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  
  scroll: { paddingBottom: 60 },
  wrapper: { width: '100%', maxWidth: 1000, alignSelf: 'center', padding: 24 },

  pageHeader: { marginBottom: 24 },
  pageTitle: { fontSize: 24, fontWeight: "800", color: "#0F172A", marginBottom: 6 },
  pageSubtitle: { fontSize: 14, color: "#64748B", lineHeight: 22 },

  // KOTAK HADIR CUTI IZIN
  topCardsRow: { flexDirection: "row", justifyContent: "space-between", gap: 15, marginBottom: 24 },
  miniCard: {
    flex: 1, backgroundColor: "#FFF", paddingVertical: 20, alignItems: "center",
    borderRadius: 16, borderWidth: 1, borderColor: "#E2E8F0",
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.02, shadowRadius: 5 },
      android: { elevation: 1 }
    })
  },
  miniCardTitle: { fontSize: 14, color: "#64748B", fontWeight: "600", marginBottom: 8 },
  miniCardValue: { fontSize: 32, fontWeight: "900", marginBottom: 2 },
  miniCardUnit: { fontSize: 12, fontWeight: "700" },

  contentRow: { flexDirection: "row" },
  contentCol: { flexDirection: "column", gap: 20 },

  // WIDGET BOX KIRI KANAN
  widgetBox: {
    backgroundColor: "#FFF", borderRadius: 20, padding: 24, borderWidth: 1, borderColor: "#E2E8F0",
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.02, shadowRadius: 5 },
      android: { elevation: 1 }
    })
  },
  widgetHeader: { marginBottom: 20 },
  widgetTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  widgetSub: { fontSize: 13, color: "#64748B", marginTop: 4 },

  // LOG AKTIVITAS (KIRI)
  listContainer: { flexDirection: "column", gap: 12 },
  logItem: { flexDirection: "row", alignItems: "center", backgroundColor: "#F8FAFC", padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#F1F5F9" },
  logDateBox: { backgroundColor: "#FFF", width: 50, height: 50, borderRadius: 10, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: "#E2E8F0", marginRight: 15 },
  logDate: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  logMonth: { fontSize: 10, fontWeight: "700", color: "#64748B" },
  logInfo: { flex: 1 },
  logStatus: { fontSize: 15, fontWeight: "800", color: "#1E293B" },
  logTime: { fontSize: 12, color: "#64748B", marginTop: 2 },
  logIndicator: { width: 10, height: 10, borderRadius: 5 },
  emptyText: { color: "#94A3B8", fontStyle: "italic" },

  // GRAFIK DONAT (KANAN)
  legendRow: { flexDirection: "row", justifyContent: "center", gap: 20, marginBottom: 30 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  legendBox: { width: 24, height: 10, borderRadius: 2 }, // Berbentuk kotak pipih seperti di gambar
  legendText: { fontSize: 12, color: "#64748B", fontWeight: "600" },

  chartContainer: { alignItems: "center", justifyContent: "center", position: "relative" },
  donutHoleText: { position: "absolute", justifyContent: "center", alignItems: "center" },
  donutTotalNum: { fontSize: 32, fontWeight: "900", color: "#0F172A" },
  donutTotalLabel: { fontSize: 12, fontWeight: "700", color: "#64748B" }
});