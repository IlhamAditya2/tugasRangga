import React, { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, SafeAreaView, Platform, useWindowDimensions, TextInput
} from "react-native";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../scripts/firebaseConfig";
import { useRouter } from "expo-router";
import { Feather } from '@expo/vector-icons';

// ✅ SAFE CONDITIONAL IMPORT — tidak crash di web
let NativeDatePicker: any = null;
let AndroidDatePicker: any = null;
if (Platform.OS !== 'web') {
  try {
    const pkg = require('@react-native-community/datetimepicker');
    NativeDatePicker = pkg.default;
    AndroidDatePicker = pkg.DateTimePickerAndroid;
  } catch (_) {}
}

// Pisahkan style khusus elemen HTML Web agar tidak merusak type checking StyleSheet React Native
const webInputStyle = {
  padding: '8px 14px',
  borderRadius: 12,
  border: '1.5px solid #E2E8F0',
  backgroundColor: '#F8FAFC',
  fontSize: '14px',
  fontWeight: '500',
  color: '#1E293B',
  cursor: 'pointer',
  outline: 'none',
  fontFamily: 'inherit',
};

export default function RekapAbsensi() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showIosPicker, setShowIosPicker] = useState(false);
  const [reportData, setReportData] = useState<any[]>([]);

  const formatDate = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const fetchData = async (dateObj: Date) => {
    setLoading(true);
    const dateStr = formatDate(dateObj);
    try {
      const usersSnap = await getDocs(collection(db, "users"));
      const allUsers = usersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));

      const qAbsen = query(collection(db, "absensi"), where("tanggal", "==", dateStr));
      const absenSnap = await getDocs(qAbsen);
      const absenList = absenSnap.docs.map(doc => ({ ...doc.data() as any }));

      const cutiSnap = await getDocs(collection(db, "cuti"));
      const cutiList = cutiSnap.docs.map(doc => ({ ...doc.data() as any }));

      const report = allUsers
        .filter(u => u.role !== "HRD")
        .map((user: any) => {
          const absen = absenList.find(a => a.uid_karyawan === user.id);
          if (absen) return { ...user, status: absen.status, info: absen.waktu_absen };

          const cuti = cutiList.find(c =>
            c.uid_karyawan === user.id &&
            dateStr >= c.tanggal_mulai && dateStr <= c.tanggal_selesai &&
            c.status === "Disetujui"
          );
          if (cuti) return { ...user, status: "Cuti", info: "Izin Cuti" };

          return { ...user, status: "Tidak Hadir", info: "Alpha" };
        });
      setReportData(report);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(selectedDate);
  }, [selectedDate]);

  const handleWebDateChange = (e: any) => {
    const val = e.target.value;
    if (val) {
      setSelectedDate(new Date(`${val}T12:00:00`));
    }
  };

  const openNativePicker = () => {
    if (Platform.OS === 'android' && AndroidDatePicker) {
      AndroidDatePicker.open({
        value: selectedDate,
        mode: 'date',
        onChange: (_event: any, date?: Date) => {
          if (date) setSelectedDate(date);
        },
      });
    } else if (Platform.OS === 'ios') {
      setShowIosPicker(true);
    }
  };

  // ✅ PERBAIKAN LOGIKA: Terlambat dihitung sebagai Hadir
  const hadir = reportData.filter(r => r.status === "Hadir" || r.status === "Tepat Waktu" || r.status === "Terlambat").length;
  const tidakHadir = reportData.filter(r => r.status === "Tidak Hadir").length;
  const cuti = reportData.filter(r => r.status === "Cuti").length;
  const terlambat = reportData.filter(r => r.status === "Terlambat").length;

  // Data statistik untuk card
  const statsData = [
    { label: "Hadir", value: hadir, icon: "check-circle", color: "#22C55E", bgIcon: "#E6F7EC" },
    { label: "Tidak Hadir", value: tidakHadir, icon: "x-circle", color: "#EF4444", bgIcon: "#FEE2E2" },
    { label: "Cuti", value: cuti, icon: "calendar", color: "#F59E0B", bgIcon: "#FEF3C7" },
    // ✅ PERBAIKAN: Card Total diganti menjadi Terlambat
    { label: "Terlambat", value: terlambat, icon: "clock", color: "#6366F1", bgIcon: "#E0E7FF" },
  ];

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER - style referensi */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={20} color="#1E293B" />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerSubtitle}>HRD PORTAL</Text>
            <Text style={styles.headerTitle}>Rekap Absensi</Text>
          </View>
        </View>
        {/* Tidak ada actionBtn di referensi, bisa dikosongkan */}
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.wrapper}>
          {/* FILTER TANGGAL - ditambahkan dengan gaya konsisten */}
          <View style={styles.filterBar}>
            <Feather name="calendar" size={18} color="#4F46E5" />
            <Text style={styles.filterLabel}>Pilih Tanggal</Text>
            {Platform.OS === 'web' ? (
              <input
                type="date"
                value={formatDate(selectedDate)}
                onChange={handleWebDateChange}
                style={webInputStyle as any}
              />
            ) : (
              <TouchableOpacity style={styles.datePickerBtn} onPress={openNativePicker}>
                <Text style={styles.dateText}>{formatDate(selectedDate)}</Text>
                <Feather name="chevron-down" size={14} color="#4F46E5" />
              </TouchableOpacity>
            )}
          </View>

          {/* STATISTIK CARD - modern seperti referensi */}
          <View style={isDesktop ? styles.statsDesktopContainer : styles.statsMobileContainer}>
            {statsData.map((stat, idx) => (
              <View 
                key={idx} 
                style={[
                  styles.statCard, 
                  isDesktop ? { flex: 1 } : { width: '48%', marginBottom: 16 }
                ]}
              >
                <View style={[styles.statIconWrapper, { backgroundColor: stat.bgIcon }]}>
                  <Feather name={stat.icon as any} size={24} color={stat.color} />
                </View>
                <View style={styles.statInfo}>
                  <Text style={styles.statLabel}>{stat.label}</Text>
                  <Text style={styles.statValue}>{stat.value}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* DAFTAR KARYAWAN - persis seperti referensi + badge status */}
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Daftar Karyawan</Text>
              <Text style={styles.sectionSubtitle}>Klik karyawan untuk melihat detail individu</Text>
            </View>
          </View>

          <View style={styles.listContainer}>
            {loading ? (
              <ActivityIndicator size="large" color="#4F46E5" style={{ marginTop: 50 }} />
            ) : reportData.length === 0 ? (
              <View style={styles.emptyState}>
                <Feather name="users" size={40} color="#CBD5E1" />
                <Text style={styles.emptyText}>Tidak ada data karyawan</Text>
              </View>
            ) : (
              reportData.map((karyawan, index) => {
                // ✅ PERBAIKAN: Penentuan warna badge yang lebih spesifik
                const isHadir = karyawan.status === "Hadir" || karyawan.status === "Tepat Waktu";
                const isTerlambat = karyawan.status === "Terlambat";
                const isCuti = karyawan.status === "Cuti";
                
                let badgeColor = "#FEE2E2"; // Default merah (Tidak Hadir)
                let badgeTextColor = "#991B1B";
                
                if (isHadir) {
                  badgeColor = "#DCFCE7";
                  badgeTextColor = "#166534";
                } else if (isTerlambat) {
                  badgeColor = "#FFEDD5"; // Warna oranye muda
                  badgeTextColor = "#9A3412";
                } else if (isCuti) {
                  badgeColor = "#FEF3C7"; // Warna kuning muda
                  badgeTextColor = "#92400E";
                }

                return (
                  <TouchableOpacity
                    key={karyawan.id || index}
                    style={styles.simpleCard}
                    activeOpacity={0.7}
                    onPress={() => router.push({ pathname: "/hrd-detail-karyawan", params: { id: karyawan.id } })}
                  >
                    <View style={styles.cardLeft}>
                      <View style={styles.squareAvatar}>
                        <Text style={styles.avatarText}>
                          {karyawan.nama?.charAt(0)?.toUpperCase() || "?"}
                        </Text>
                      </View>
                      <View>
                        <Text style={styles.karyawanName} numberOfLines={1}>{karyawan.nama}</Text>
                        <Text style={styles.karyawanEmail}>{karyawan.email}</Text>
                        {karyawan.info && karyawan.info !== "Alpha" && (
                          <Text style={styles.userExtra}>{karyawan.info}</Text>
                        )}
                      </View>
                    </View>
                    <View style={styles.cardRight}>
                      {/* Badge status */}
                      <View style={[styles.statusBadge, { backgroundColor: badgeColor }]}>
                        <Text style={[styles.statusText, { color: badgeTextColor }]}>
                          {karyawan.status}
                        </Text>
                      </View>
                      <Text style={styles.detailText}>Detail</Text>
                      <Feather name="chevron-right" size={18} color="#94A3B8" />
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      {/* iOS Picker overlay */}
      {Platform.OS === 'ios' && showIosPicker && NativeDatePicker && (
        <View style={styles.iosPickerOverlay}>
          <View style={styles.iosPickerBox}>
            <TouchableOpacity style={styles.iosPickerDone} onPress={() => setShowIosPicker(false)}>
              <Text style={styles.iosPickerDoneText}>Selesai</Text>
            </TouchableOpacity>
            <NativeDatePicker
              value={selectedDate}
              mode="date"
              display="spinner"
              textColor="#000000"
              onChange={(_e: any, d?: Date) => {
                if (d) setSelectedDate(d);
              }}
            />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: "#F8FAFC" 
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
  scroll: { 
    paddingBottom: 60 
  },
  wrapper: { 
    width: '100%', 
    maxWidth: 1200, 
    alignSelf: 'center', 
    padding: 24 
  },
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 24,
    gap: 12,
    flexWrap: "wrap",
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.02, shadowRadius: 4 },
      android: { elevation: 1 }
    })
  },
  filterLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
  },
  datePickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EEF2FF",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },
  dateText: {
    fontWeight: "700",
    color: "#4F46E5",
    fontSize: 14,
  },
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
    marginBottom: 8,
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
    backgroundColor: "#F5F3FF",
    justifyContent: "center", 
    alignItems: "center", 
    marginRight: 16 
  },
  avatarText: { 
    fontSize: 20, 
    fontWeight: "900", 
    color: "#7C3AED"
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
  userExtra: {
    fontSize: 11,
    color: "#4F46E5",
    fontWeight: "600",
    marginTop: 2,
  },
  cardRight: { 
    flexDirection: "row", 
    alignItems: "center", 
    gap: 8 
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: {
    fontWeight: "700",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.3,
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
  },
  iosPickerOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 999,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  iosPickerBox: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  iosPickerDone: {
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: "#E9EEF3",
  },
  iosPickerDoneText: {
    color: '#4F46E5',
    fontWeight: '700',
    fontSize: 16,
  },
});