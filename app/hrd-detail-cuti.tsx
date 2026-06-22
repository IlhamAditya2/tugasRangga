import React, { useEffect, useState } from "react";
import { 
  View, Text, StyleSheet, TouchableOpacity, FlatList, 
  ActivityIndicator, Alert, Modal, TextInput 
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { collection, query, where, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "../scripts/firebaseConfig";

export default function HRDDetailCuti() {
  const router = useRouter();
  const params = useLocalSearchParams();
  
  // Amankan data params agar tidak ada yang undefined
  const uid = params.uid as string;
  const nama = String(params.nama || "Tanpa Nama");
  const email = String(params.email || "Tanpa Email");
  const sisa_cuti = params.sisa_cuti ? String(params.sisa_cuti) : "0";

  const [loading, setLoading] = useState(true);
  const [riwayatCuti, setRiwayatCuti] = useState<any[]>([]);
  const [currentSisaCuti, setCurrentSisaCuti] = useState(Number(sisa_cuti));
  const [modalVisible, setModalVisible] = useState(false);
  const [newQuota, setNewQuota] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (uid) {
      fetchRiwayatCuti();
    }
  }, [uid]);

  const fetchRiwayatCuti = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, "cuti"), where("uid_karyawan", "==", uid));
      const querySnapshot = await getDocs(q);
      const data: any[] = [];
      querySnapshot.forEach((doc) => {
        data.push({ id: doc.id, ...doc.data() });
      });
      data.sort((a, b) => (b.tanggal_pengajuan || "").localeCompare(a.tanggal_pengajuan || ""));
      setRiwayatCuti(data);
    } catch (error: any) {
      Alert.alert("Gagal", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateQuota = async () => {
    if (!newQuota || isNaN(Number(newQuota))) {
      Alert.alert("Perhatian", "Harap masukkan angka yang valid.");
      return;
    }
    setIsUpdating(true);
    try {
      const userRef = doc(db, "users", uid);
      await updateDoc(userRef, { sisa_cuti: Number(newQuota) });
      setCurrentSisaCuti(Number(newQuota));
      setModalVisible(false);
      Alert.alert("Sukses", "Data diperbarui!");
    } catch (error: any) {
      Alert.alert("Gagal", error.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.historyCard}>
      <View style={styles.historyHeader}>
        <Text style={styles.historyDateTitle}>
          {item.tanggal_mulai || "-"} s/d {item.tanggal_selesai || "-"}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: item.status === "Disetujui" ? "#DCFCE7" : "#FEE2E2" }]}>
          <Text style={{ color: item.status === "Disetujui" ? "#16A34A" : "#DC2626", fontWeight: "700" }}>
            {item.status || "Pending"}
          </Text>
        </View>
      </View>
      <View style={styles.historyBody}>
        <Text style={styles.reasonLabel}>Alasan Cuti:</Text>
        <Text style={styles.reasonText}>{item.alasan || "-"}</Text>
      </View>
      <Text style={styles.submitDate}>Diajukan: {item.tanggal_pengajuan || "-"}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Feather name="arrow-left" size={24} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Detail Karyawan</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.profileCard}>
        <View style={styles.profileInfo}>
          <View style={styles.avatarBox}>
            <Feather name="user" size={32} color="#3B82F6" />
          </View>
          <View>
            <Text style={styles.profileName}>{nama}</Text>
            <Text style={styles.profileEmail}>{email}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.quotaSection}>
          <Text style={styles.quotaLabel}>Total Jatah Cuti Tersisa</Text>
          <View style={styles.quotaBox}>
            <Text style={styles.quotaNumber}>{currentSisaCuti}</Text>
            <Text style={styles.quotaText}>Hari</Text>
            <TouchableOpacity style={styles.editBtn} onPress={() => {
              setNewQuota(String(currentSisaCuti));
              setModalVisible(true);
            }}>
              <Feather name="edit-2" size={18} color="#3B82F6" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={styles.listSection}>
        <Text style={styles.listTitle}>Riwayat Pengajuan Cuti</Text>
        {loading ? (
          <ActivityIndicator size="large" color="#3B82F6" />
        ) : (
          <FlatList
            data={riwayatCuti}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContainer}
            ListEmptyComponent={<Text style={styles.emptyText}>Belum ada riwayat.</Text>}
          />
        )}
      </View>

      <Modal visible={modalVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <Text style={styles.modalTitle}>Atur Jatah Cuti</Text>
            <TextInput 
              style={styles.modalInput} 
              keyboardType="numeric" 
              value={newQuota} 
              onChangeText={setNewQuota} 
              placeholder="Masukkan angka..."
            />
            <View style={styles.modalAction}>
              <TouchableOpacity style={styles.btnCancel} onPress={() => setModalVisible(false)}>
                <Text>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSave} onPress={handleUpdateQuota}>
                <Text style={{color: '#FFF'}}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 20, backgroundColor: "#FFF", borderBottomWidth: 1, borderColor: "#E2E8F0" },
  headerTitle: { fontSize: 18, fontWeight: "700" },
  profileCard: { backgroundColor: "#FFF", margin: 20, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: "#F1F5F9" },
  profileInfo: { flexDirection: "row", alignItems: "center", marginBottom: 15 },
  avatarBox: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#EFF6FF", justifyContent: "center", alignItems: "center", marginRight: 15 },
  profileName: { fontSize: 20, fontWeight: "800" },
  profileEmail: { fontSize: 14, color: "#64748B" },
  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 15 },
  quotaSection: { alignItems: "center" },
  quotaLabel: { fontSize: 14, color: "#64748B", fontWeight: "600" },
  quotaBox: { flexDirection: "row", alignItems: "baseline" },
  quotaNumber: { fontSize: 42, fontWeight: "900", color: "#3B82F6" },
  quotaText: { fontSize: 18, fontWeight: "600", color: "#94A3B8" },
  editBtn: { marginLeft: 10 },
  listSection: { flex: 1, paddingHorizontal: 20 },
  listTitle: { fontSize: 16, fontWeight: "700", marginBottom: 10 },
  listContainer: { paddingBottom: 20 },
  historyCard: { backgroundColor: "#FFF", borderRadius: 12, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: "#E2E8F0" },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  historyDateTitle: { fontSize: 15, fontWeight: "700" },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  historyBody: { backgroundColor: "#F8FAFC", padding: 10, borderRadius: 8 },
  reasonLabel: { fontSize: 12, color: "#64748B" },
  reasonText: { fontSize: 14 },
  submitDate: { fontSize: 11, color: "#94A3B8", marginTop: 8, textAlign: "right" },
  emptyText: { textAlign: "center", marginTop: 20, color: "#94A3B8" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  modalContainer: { backgroundColor: "#FFF", width: 300, padding: 20, borderRadius: 16 },
  modalTitle: { fontSize: 18, fontWeight: "700", marginBottom: 15 },
  modalInput: { borderWidth: 1, borderColor: "#E2E8F0", padding: 10, borderRadius: 8, marginBottom: 15, textAlign: "center" },
  modalAction: { flexDirection: "row", justifyContent: "space-between" },
  btnCancel: { padding: 10 },
  btnSave: { backgroundColor: "#3B82F6", padding: 10, borderRadius: 8, width: 100, alignItems: "center" }
});