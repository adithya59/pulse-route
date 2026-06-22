import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DeliveryCard } from "../../src/components/DeliveryCard";
import { useAuth } from "../../src/context/AuthContext";
import { useNetwork } from "../../src/context/NetworkContext";
import { Delivery, useSyncQueue } from "../../src/context/SyncQueueContext";
import { Theme } from "../../src/theme/theme";
const OptimizedFlashList = FlashList as any;

// Failure reasons list
const FAIL_REASONS = [
  "Customer Not Available",
  "Incorrect Address / Can't Locate",
  "Package Damaged / Refused",
  "Access Denied (Gate/Security)",
];

type FilterType = "All" | "Pending" | "Completed";

export default function DashboardScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Theme.colors.dark : Theme.colors.light;

  const { user, logout } = useAuth();
  const { isOnline, isSimulatedOffline, toggleSimulation } = useNetwork();
  const { deliveries, updateDeliveryStatus, clearDatabaseLogs, isSyncing } = useSyncQueue();

  // Screen UI state
  const [activeFilter, setActiveFilter] = useState<FilterType>("Pending");
  const [sortByPriority, setSortByPriority] = useState<boolean>(false);



  // 1. Process local database package filtering and sorting
  const processedDeliveries = useMemo(() => {
    let result = [...deliveries];

    // Filter by status
    if (activeFilter === "Pending") {
      result = result.filter((d) => d.status === "Pending" || d.status === "In Transit");
    } else if (activeFilter === "Completed") {
      result = result.filter((d) => d.status === "Delivered" || d.status === "Failed");
    }

    // Apply primary sorting: Active tasks (Pending/In Transit) first, Completed (Delivered/Failed) last
    result.sort((a, b) => {
      const aDone = a.status === "Delivered" || a.status === "Failed";
      const bDone = b.status === "Delivered" || b.status === "Failed";

      // If one is completed and the other is active, push the completed one to the bottom
      if (aDone && !bDone) return 1;
      if (!aDone && bDone) return -1;

      // If they have the same completion state, sort by "Express First" if selected
      if (sortByPriority) {
        if (a.priority === "Express" && b.priority !== "Express") return -1;
        if (a.priority !== "Express" && b.priority === "Express") return 1;
      }

      // Stable fallback: Sort by tracking ID
      return a.id.localeCompare(b.id);
    });

    return result;
  }, [deliveries, activeFilter, sortByPriority]);

  // 2. Swiping action triggers
  const handleDeliver = (deliveryId: string, options: { signatureUri?: string; photoUri?: string }) => {
    updateDeliveryStatus(deliveryId, "Delivered", options);
  };

  const handleFail = (deliveryId: string, reason: string) => {
    updateDeliveryStatus(deliveryId, "Failed", { failReason: reason });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* Header Profile Section */}
      <View style={[styles.header, { borderColor: colors.border }]}>
        <View>
          <Text style={[styles.welcomeText, { color: colors.textMuted }]}>Pulse Route</Text>
          <Text style={[styles.nameText, { color: colors.text }]}>{user?.name || "Courier"}</Text>
        </View>
        <TouchableOpacity
          style={[styles.logoutBtn, { borderColor: colors.border }]}
          onPress={logout}
          accessibilityLabel="Log out button"
          accessibilityRole="button"
        >
          <Text style={[styles.logoutText, { color: Theme.colors.error }]}>Exit</Text>
        </TouchableOpacity>
      </View>

      {/* Sticky Connection Banner */}
      <View
        style={[
          styles.networkBanner,
          {
            backgroundColor: isOnline ? "rgba(22, 163, 74, 0.06)" : "rgba(202, 138, 4, 0.06)",
            borderColor: isOnline ? "rgba(22, 163, 74, 0.15)" : "rgba(202, 138, 4, 0.15)",
          },
        ]}
      >
        <Text
          style={[
            styles.networkText,
            { color: isOnline ? Theme.colors.success : Theme.colors.warning },
          ]}
        >
          {isOnline
            ? `● Connected ${isSimulatedOffline ? "(Simulated)" : ""}`
            : `⚡ Offline Mode (Queue Active)`}
          {isSyncing ? " | Syncing..." : ""}
        </Text>
      </View>

      {/* Network simulation toggles & DB reset panel */}
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.switchRow}>
          <Text style={[styles.panelLabel, { color: colors.text }]}>Simulate Offline State</Text>
          <Switch
            value={isSimulatedOffline}
            onValueChange={toggleSimulation}
            trackColor={{ false: "#D1D5DB", true: Theme.colors.primary }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Simulate offline status switch"
          />
        </View>

        <TouchableOpacity
          style={styles.resetBtn}
          onPress={clearDatabaseLogs}
          accessibilityLabel="Reset package list button"
          accessibilityRole="button"
        >
          <Text style={styles.resetBtnText}>↻ Re-Seed & Reset Deliveries</Text>
        </TouchableOpacity>
      </View>

      {/* Filter/Sort Chip Array */}
      <View style={styles.filterContainer}>
        <View style={styles.chipRow}>
          {(["All", "Pending", "Completed"] as FilterType[]).map((filter) => {
            const isSelected = activeFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[
                  styles.chip,
                  isSelected
                    ? { backgroundColor: Theme.colors.primary }
                    : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
                ]}
                onPress={() => setActiveFilter(filter)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
              >
                <Text style={[styles.chipText, isSelected ? { color: "#FFFFFF" } : { color: colors.text }]}>
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={[
            styles.sortChip,
            sortByPriority
              ? { backgroundColor: "rgba(220, 38, 38, 0.1)", borderColor: Theme.colors.error, borderWidth: 1 }
              : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
          ]}
          onPress={() => setSortByPriority(!sortByPriority)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: sortByPriority }}
        >
          <Text style={[styles.sortChipText, { color: sortByPriority ? Theme.colors.error : colors.text }]}>
            ⚠ Express First
          </Text>
        </TouchableOpacity>
      </View>

      {/* Virtualized FlashList Feed */}
      <View style={styles.feedWrapper}>
        <OptimizedFlashList
          data={processedDeliveries}
          estimatedItemSize={125}
          keyExtractor={(item: Delivery) => item.id}
          renderItem={({ item }: { item: Delivery }) => (
            <DeliveryCard
              item={item}
              onPress={() => {
                router.push({
                  pathname: "/(main)/detail",
                  params: { id: item.id },
                });
              }}
              onDeliver={(options) => handleDeliver(item.id, options)}
              onFail={(reason) => handleFail(item.id, reason)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No Packages Found</Text>
              <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                Try changing your filters or resetting the database deliveries.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listPadding}
        />
      </View>


    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  networkBanner: {
    paddingVertical: 5,
    borderBottomWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  networkText: {
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
  },
  syncStatusLabel: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Theme.spacing.sm,
    borderBottomWidth: 1,
  },
  welcomeText: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  nameText: {
    ...Theme.typography.subhead,
    fontSize: 18,
  },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  logoutText: {
    ...Theme.typography.caption,
    fontWeight: "700",
  },
  panel: {
    margin: Theme.spacing.sm,
    padding: Theme.spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Theme.spacing.xs,
  },
  panelLabel: {
    ...Theme.typography.body,
    fontWeight: "600",
  },
  resetBtn: {
    paddingVertical: 8,
    alignItems: "center",
  },
  resetBtnText: {
    ...Theme.typography.caption,
    color: Theme.colors.primary,
    fontWeight: "600",
  },
  filterContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Theme.spacing.sm,
    marginBottom: Theme.spacing.xs,
  },
  chipRow: {
    flexDirection: "row",
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 6,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  sortChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  feedWrapper: {
    flex: 1,
    paddingHorizontal: Theme.spacing.sm,
  },
  listPadding: {
    paddingBottom: Theme.spacing.md,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: Theme.spacing.lg * 2,
    padding: Theme.spacing.md,
  },
  emptyTitle: {
    ...Theme.typography.subhead,
    marginBottom: Theme.spacing.xs,
  },
  emptySub: {
    ...Theme.typography.caption,
    textAlign: "center",
  },
  // Modal Sheet Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: Theme.spacing.md,
    maxHeight: "80%",
  },
  modalTitle: {
    ...Theme.typography.subhead,
    fontSize: 18,
    marginBottom: 4,
  },
  modalSubtitle: {
    ...Theme.typography.caption,
    marginBottom: Theme.spacing.md,
  },
  reasonRow: {
    paddingVertical: Theme.spacing.sm,
    borderBottomWidth: 1,
  },
  reasonText: {
    ...Theme.typography.body,
    fontWeight: "500",
  },
  cancelBtn: {
    marginTop: Theme.spacing.sm,
    paddingVertical: Theme.spacing.sm,
    alignItems: "center",
  },
  cancelBtnText: {
    ...Theme.typography.body,
    fontWeight: "700",
  },
});
