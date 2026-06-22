import React, { useEffect, useState } from "react";
import { 
  View, Text, StyleSheet, TouchableOpacity, FlatList, 
  ActivityIndicator, Alert, TextInput 
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../scripts/firebaseConfig";

export default function HRDKelolaCuti() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [karyawanList, setKaryawanList] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetchDataKaryawan();
  }, []);

  const fetchDataKaryawan = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, "users"), where("role", "==", "Karyawan"));
      const querySnapshot = await getDocs(q);
      
      const data: any[] = [];
      querySnapshot.forEach((doc) => {
        data.push({ id: doc.id, ...doc.data() });
      });

      data.sort((a, b) => (a.nama || "").localeCompare(b.nama || ""));
      setKaryawanList(data);
    } catch (error: any) {
      Alert.alert("Gagal Memuat Data", error.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredKaryawan = karyawanList.filter((item) => {
    const namaKaryawan = item.nama ? item.nama.toLowerCase() : "";
    return namaKaryawan.includes(searchQuery.toLowerCase());
  });

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.cardContainer}>
      
      <View style={styles.infoSection}>
        <View style={styles.avatarBox}>
          <Feather name="user" size={24} color="#475569" />
        </View>
        <View style={styles.textData}>
          <Text style={styles.namaText}>{item.nama || "Tanpa Nama"}</Text>
          <Text style={styles.emailText}>{item.email || "Email tidak tersedia"}</Text>
        </View>
      </View>

      <View style={styles.actionSection}>
        <View style={styles.sisaCutiBox}>
          <Text style={styles.sisaCutiLabel}>Sisa Cuti</Text>
          <Text style={styles.sisaCutiAngka}>{item.sisa_cuti !== undefined ? item.sisa_cuti : 0} Hari</Text>
        </View>
        
        <TouchableOpacity 
          style={styles.btnDetail} 
          onPress={() => {
            router.push({
              pathname: "/hrd-detail-cuti",
              params: {
                uid: item.id,
                nama: item.nama,
                email: item.email,
                sisa_cuti: item.sisa_cuti
              }
            });
          }}
        >
          <Text style={styles.btnDetailText}>Detail</Text>
          <Feather name="chevron-right" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Feather name="arrow-left" size={24} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Kelola Jatah Cuti</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.searchWrapper}>
        <View style={styles.searchContainer}>
          <Feather name="search" size={20} color="#94A3B8" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama karyawan..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery("")} style={styles.clearIcon}>
              <Feather name="x-circle" size={20} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Memuat data karyawan...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredKaryawan}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Feather name="users" size={48} color="#CBD5E1" />
              <Text style={styles.emptyText}>
                {searchQuery ? "Karyawan tidak ditemukan." : "Belum ada data karyawan."}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1E293B",
  },
  searchWrapper: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 45,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: "#0F172A",
    height: "100%",
  },
  clearIcon: {
    padding: 5,
  },
  centerLoading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    color: "#64748B",
    fontSize: 14,
  },
  listContainer: {
    padding: 20,
  },
  cardContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    padding: 15,
    borderRadius: 12,
    marginBottom: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2, 
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  infoSection: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  avatarBox: {
    width: 45,
    height: 45,
    borderRadius: 25,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  textData: {
    flex: 1,
  },
  namaText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 2,
  },
  emailText: {
    fontSize: 12,
    color: "#64748B",
  },
  actionSection: {
    flexDirection: "row",
    alignItems: "center",
  },
  sisaCutiBox: {
    alignItems: "flex-end",
    marginRight: 15,
  },
  sisaCutiLabel: {
    fontSize: 10,
    color: "#94A3B8",
    textTransform: "uppercase",
    fontWeight: "600",
    marginBottom: 2,
  },
  sisaCutiAngka: {
    fontSize: 18,
    fontWeight: "800",
    color: "#3B82F6",
  },
  btnDetail: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#3B82F6",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  btnDetailText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
    marginRight: 4,
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 50,
  },
  emptyText: {
    marginTop: 10,
    color: "#94A3B8",
    fontSize: 16,
  },
});