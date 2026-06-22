import React, { useEffect, useState } from "react";
import { 
  View, Text, StyleSheet, TouchableOpacity, ScrollView, 
  ActivityIndicator, useWindowDimensions, Platform, TextInput 
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../scripts/firebaseConfig";
import { useRouter } from "expo-router";
import { Feather } from '@expo/vector-icons';

export default function HRDAnalitik() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [loading, setLoading] = useState(true);
  const [karyawanData, setKaryawanData] = useState<any[]>([]);
  
  // ✅ Ditambahkan: State untuk fitur pencarian
  const [searchQuery, setSearchQuery] = useState("");
  
  const [stats, setStats] = useState({
    totalKaryawan: 0,
    rataKehadiran: 0,
    totalTerlambat: 0,
    totalCutiAktif: 0
  });

  const getCurrentMonthPrefix = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const fetchAnalitikData = async () => {
    setLoading(true);
    const monthPrefix = getCurrentMonthPrefix();

    try {
      const usersSnap = await getDocs(collection(db, "users"));
      const users = usersSnap.docs
        .map(doc => ({ id: doc.id, ...doc.data() as any }))
        .filter(u => u.role !== "HRD");

      const absenSnap = await getDocs(collection(db, "absensi"));
      const allAbsen = absenSnap.docs
        .map(doc => ({ ...doc.data() as any }))
        .filter(a => a.tanggal.startsWith(monthPrefix));

      const cutiSnap = await getDocs(query(collection(db, "cuti"), where("status", "==", "Disetujui")));
      const allCuti = cutiSnap.docs.map(doc => ({ ...doc.data() as any }));

      let totalKehadiranSemua = 0;
      let totalTerlambatSemua = 0;

      const rekapKaryawan = users.map(user => {
        const absenUser = allAbsen.filter(a => a.uid_karyawan === user.id);
        const cutiUser = allCuti.filter(c => c.uid_karyawan === user.id);
        
        const jmlHadir = absenUser.filter(a => a.status === "Hadir" || a.status === "Tepat Waktu").length;
        const jmlTerlambat = absenUser.filter(a => a.status === "Terlambat").length;
        const jmlCuti = cutiUser.length;

        const totalHariKerja = jmlHadir + jmlTerlambat;
        totalKehadiranSemua += totalHariKerja;
        totalTerlambatSemua += jmlTerlambat;

        return {
          ...user,
          jmlHadir,
          jmlTerlambat,
          jmlCuti,
          totalHariKerja
        };
      });

      const avgHadir = users.length > 0 ? Math.round((totalKehadiranSemua / (users.length * 22)) * 100) : 0;
      
      setStats({
        totalKaryawan: users.length,
        rataKehadiran: avgHadir > 100 ? 100 : avgHadir,
        totalTerlambat: totalTerlambatSemua,
        totalCutiAktif: allCuti.length
      });

      // Urutkan berdasarkan nama abjad agar rapi
      setKaryawanData(rekapKaryawan.sort((a, b) => (a.nama || "").localeCompare(b.nama || "")));

    } catch (error) {
      console.error("Gagal menarik data analitik:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalitikData();
  }, []);

  // ✅ Ditambahkan: Filter karyawan berdasarkan pencarian
  const filteredKaryawan = karyawanData.filter(k => 
    (k.nama || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Komponen Helper untuk Stat Card
  const StatCard = ({ icon, title, value, color, bgColor }: any) => (
    <View style={[styles.statCard, isDesktop ? { width: '23%' } : { width: '48%', marginBottom: 15 }]}>
      <View style={[styles.statIconWrapper, { backgroundColor: bgColor }]}>
        <Feather name={icon} size={20} color={color} />
      </View>
      <View style={styles.statInfo}>
        <Text style={styles.statLabel}>{title}</Text>
        <Text style={styles.statValue}>{value}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER OVERHAUL */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <Feather name="arrow-left" size={20} color="#0F172A" />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerSubtitle}>Laporan Bulan Ini</Text>
            <Text style={styles.headerTitle}>Analitik Performa</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7}>
          <Feather name="download-cloud" size={18} color="#4F46E5" />
          {isDesktop && <Text style={styles.actionBtnText}>Export</Text>}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wrapper}>
          
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#4F46E5" />
              <Text style={styles.loadingText}>Memuat data analitik...</Text>
            </View>
          ) : (
            <>
              {/* MODERN METRICS OVERVIEW */}
              <View style={isDesktop ? styles.statsDesktopContainer : styles.statsMobileContainer}>
                <StatCard 
                  icon="users" 
                  title="Total Karyawan" 
                  value={stats.totalKaryawan} 
                  color="#3B82F6" 
                  bgColor="#EFF6FF" 
                />
                <StatCard 
                  icon="activity" 
                  title="Rate Hadir" 
                  value={`${stats.rataKehadiran}%`} 
                  color="#10B981" 
                  bgColor="#ECFDF5" 
                />
                <StatCard 
                  icon="clock" 
                  title="Total Terlambat" 
                  value={stats.totalTerlambat} 
                  color="#F59E0B" 
                  bgColor="#FFFBEB" 
                />
                <StatCard 
                  icon="calendar" 
                  title="Total Cuti" 
                  value={stats.totalCutiAktif} 
                  color="#8B5CF6" 
                  bgColor="#F5F3FF" 
                />
              </View>

              {/* ========================================== */}
              {/* ✅ BAGIAN BAWAH YANG DIUBAH SESUAI PERINTAH */}
              {/* ========================================== */}
              
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Daftar Karyawan</Text>
                  <Text style={styles.sectionSubtitle}>Cari nama karyawan untuk melihat detail individu.</Text>
                </View>
              </View>

              {/* ✅ SEARCH BAR */}
              <View style={styles.searchContainer}>
                <Feather name="search" size={20} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Cari nama karyawan..."
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholderTextColor="#94A3B8"
                />
                {searchQuery !== "" && (
                  <TouchableOpacity onPress={() => setSearchQuery("")}>
                    <Feather name="x-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>

              {/* ✅ LIST KARYAWAN (UI BARU SESUAI GAMBAR) */}
              <View style={styles.listContainer}>
                {filteredKaryawan.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Feather name="user-x" size={40} color="#CBD5E1" />
                    <Text style={styles.emptyText}>Tidak ada karyawan yang cocok.</Text>
                  </View>
                ) : (
                  filteredKaryawan.map((karyawan, index) => (
                    <TouchableOpacity 
                      key={karyawan.id || index} 
                      style={styles.simpleCard}
                      activeOpacity={0.7}
                      onPress={() => {
                            // ✅ UNCOMMENT KODE INI AGAR BISA PINDAH HALAMAN
                            router.push({ pathname: "/hrd-detail-karyawan", params: { id: karyawan.id } });
                      }}
                    >
                      <View style={styles.cardLeft}>
                        {/* Avatar Kotak Tumpul (Sesuai Foto) */}
                        <View style={styles.squareAvatar}>
                          <Text style={styles.avatarText}>{karyawan.nama?.charAt(0).toUpperCase() || "?"}</Text>
                        </View>
                        <View>
                          <Text style={styles.karyawanName} numberOfLines={1}>{karyawan.nama}</Text>
                          <Text style={styles.karyawanEmail}>{karyawan.email}</Text>
                        </View>
                      </View>

                      <View style={styles.cardRight}>
                        <Text style={styles.detailText}>Detail</Text>
                        <Feather name="chevron-right" size={18} color="#94A3B8" />
                      </View>
                    </TouchableOpacity>
                  ))
                )}
              </View>
              {/* ========================================== */}

            </>
          )}

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: "#F8FAFC" // Slate 50
  },
  header: { 
    flexDirection: "row", 
    justifyContent: "space-between",
    alignItems: "center", 
    paddingHorizontal: 24, 
    paddingVertical: 16, 
    backgroundColor: "#FFFFFF", 
    borderBottomWidth: 1, 
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 4 },
      android: { elevation: 2 }
    })
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center"
  },
  backBtn: { 
    padding: 10, 
    backgroundColor: "#F1F5F9", 
    borderRadius: 12, 
    marginRight: 16 
  },
  headerSubtitle: { 
    fontSize: 12, 
    color: "#64748B", 
    fontWeight: "600", 
    letterSpacing: 0.5 
  },
  headerTitle: { 
    fontSize: 22, 
    fontWeight: "800", 
    color: "#0F172A", 
    marginTop: 2 
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8
  },
  actionBtnText: {
    color: "#4F46E5",
    fontWeight: "700",
    fontSize: 14
  },
  
  scroll: { 
    paddingBottom: 60 
  },
  wrapper: { 
    width: '100%', 
    maxWidth: 1200, 
    alignSelf: 'center', 
    padding: 24 
  },

  loadingContainer: {
    marginTop: 100,
    alignItems: 'center',
    justifyContent: 'center'
  },
  loadingText: {
    marginTop: 12,
    color: '#64748B',
    fontWeight: '500'
  },

  // MODERN METRICS CARDS
  statsDesktopContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 32,
    gap: 16
  },
  statsMobileContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  statCard: {
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.02, shadowRadius: 8 },
      android: { elevation: 1 }
    })
  },
  statIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16
  },
  statInfo: {
    flexDirection: "column",
  },
  statLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
    marginBottom: 4
  },
  statValue: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A"
  },

  // ✅ CSS BARU UNTUK BAGIAN BAWAH
  sectionHeader: { 
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 15 
  },
  sectionTitle: { 
    fontSize: 18, 
    fontWeight: "800", 
    color: "#0F172A" 
  },
  sectionSubtitle: { 
    fontSize: 13, 
    color: "#64748B", 
    marginTop: 4 
  },

  searchContainer: {
    flexDirection: "row", 
    alignItems: "center", 
    backgroundColor: "#FFFFFF",
    borderWidth: 1, 
    borderColor: "#E2E8F0", 
    borderRadius: 16, 
    paddingHorizontal: 16,
    marginBottom: 20,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.02, shadowRadius: 4 },
      android: { elevation: 1 }
    })
  },
  searchInput: {
    flex: 1, 
    paddingVertical: 14, 
    paddingHorizontal: 10, 
    fontSize: 15, 
    color: "#1E293B"
  },

  listContainer: { 
    flexDirection: "column", 
    gap: 12 
  },
  
  simpleCard: {
    flexDirection: "row", 
    alignItems: "center", 
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF", 
    padding: 16, 
    borderRadius: 16, 
    borderWidth: 1, 
    borderColor: "#F1F5F9",
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.02, shadowRadius: 5 },
      android: { elevation: 1 }
    })
  },
  cardLeft: { 
    flexDirection: "row", 
    alignItems: "center", 
    flex: 1 
  },
  squareAvatar: { 
    width: 48, 
    height: 48, 
    borderRadius: 14, 
    backgroundColor: "#F5F3FF", // Sesuai warna di foto (Light Purple)
    justifyContent: "center", 
    alignItems: "center", 
    marginRight: 16 
  },
  avatarText: { 
    fontSize: 20, 
    fontWeight: "900", 
    color: "#7C3AED" // Sesuai warna di foto (Vivid Purple)
  },
  karyawanName: { 
    fontSize: 16, 
    fontWeight: "800", 
    color: "#0F172A", 
    marginBottom: 2 
  },
  karyawanEmail: { 
    fontSize: 13, 
    color: "#64748B" 
  },
  cardRight: { 
    flexDirection: "row", 
    alignItems: "center", 
    gap: 4 
  },
  detailText: { 
    fontSize: 13, 
    fontWeight: "700", 
    color: "#94A3B8" 
  },
  emptyState: { 
    padding: 40, 
    alignItems: "center", 
    justifyContent: "center" 
  },
  emptyText: { 
    color: "#94A3B8", 
    fontSize: 14, 
    fontWeight: "600", 
    marginTop: 10 
  }
});