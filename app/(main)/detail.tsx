import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SignaturePad } from "../../src/components/SignaturePad";
import { TerminalLog } from "../../src/components/TerminalLog";
import { useNetwork } from "../../src/context/NetworkContext";
import { useSyncQueue } from "../../src/context/SyncQueueContext";
import { useTelemetry } from "../../src/context/TelemetryContext";
import { Theme } from "../../src/theme/theme";

export default function DetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Theme.colors.dark : Theme.colors.light;

  const { deliveries, updateDeliveryStatus, isSyncing } = useSyncQueue();
  const { startSimulation, stopSimulation, latestTelemetry, recentLogs } = useTelemetry();
  const { isOnline, isSimulatedOffline } = useNetwork();

  const [showSignaturePad, setShowSignaturePad] = useState<boolean>(false);

  // Find current delivery item
  const deliveryItem = deliveries.find((d) => d.id === id);

  // 1. Simulation Lifecycle: Run GPS runner ONLY when viewing this detail screen
  useEffect(() => {
    if (id) {
      startSimulation(id);
    }
    return () => {
      stopSimulation();
    };
  }, [id]);

  if (!deliveryItem) {
    return (
      <SafeAreaView style={[styles.errorContainer, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.text }]}>Delivery not found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // 2. Camera Trigger via Expo Image Picker
  const handleTakePhoto = async () => {
    try {
      const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();
      if (!cameraPermission.granted) {
        Alert.alert("Permission Denied", "Camera permissions are required to capture photo proof.");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.6,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const capturedUri = result.assets[0].uri;
        
        // Save photo proof and mark package as Delivered
        await updateDeliveryStatus(deliveryItem.id, "Delivered", {
          photoUri: capturedUri,
        });
        
        Alert.alert("Success", "Photo proof captured. Delivery recorded.");
      }
    } catch (err) {
      console.error("Error launching camera:", err);
      Alert.alert("Error", "Could not open camera on this device.");
    }
  };

  // 3. Signature Save Trigger
  const handleSaveSignature = async (dataUri: string) => {
    await updateDeliveryStatus(deliveryItem.id, "Delivered", {
      signatureUri: dataUri,
    });
    setShowSignaturePad(false);
  };

  // Specialized drop-off details based on package ID
  const getDropoffInstructions = (id: string) => {
    const code = id.replace("PR-", "");
    return `Instruction #${code}: Contact customer upon arrival. Leave package in locker bin or at the reception desk if courier entry is restricted. Gate pin: *#098${code}`;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header Navigation Bar */}
      <View style={[styles.navbar, { borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backNavbarBtn, { borderColor: colors.border }]}
          onPress={() => router.back()}
          accessibilityLabel="Back to Run sheet"
          accessibilityRole="button"
        >
          <Text style={[styles.backNavText, { color: colors.text }]}>Back</Text>
        </TouchableOpacity>
        <Text style={[styles.navTitle, { color: colors.text }]}>Delivery Dispatch</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Subtle Connection Banner */}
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

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Package Summary Card */}
        <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text style={[styles.dispatchLabel, { color: colors.textMuted }]}>TRACKING NUMBER</Text>
            <View
              style={[
                styles.syncBadge,
                {
                  backgroundColor:
                    deliveryItem.syncStatus === "Synced" ? "rgba(22, 163, 74, 0.1)" : "rgba(202, 138, 4, 0.1)",
                },
              ]}
            >
              <Text
                style={[
                  styles.syncText,
                  { color: deliveryItem.syncStatus === "Synced" ? Theme.colors.success : Theme.colors.warning },
                ]}
              >
                {deliveryItem.syncStatus}
              </Text>
            </View>
          </View>
          <Text style={[styles.trackingId, { color: colors.text }]}>{deliveryItem.id}</Text>

          <Text style={[styles.dispatchLabel, { color: colors.textMuted }]}>CUSTOMER NAME</Text>
          <Text style={[styles.customerName, { color: colors.text }]}>{deliveryItem.customerName}</Text>

          <Text style={[styles.dispatchLabel, { color: colors.textMuted }]}>DELIVERY ADDRESS</Text>
          <Text style={[styles.address, { color: colors.text }]}>{deliveryItem.address}</Text>

          <Text style={[styles.dispatchLabel, { color: colors.textMuted }]}>DROP-OFF PROTOCOLS</Text>
          <Text style={[styles.instructions, { color: colors.text }]}>
            {getDropoffInstructions(deliveryItem.id)}
          </Text>
        </View>

        {/* Proof of Delivery (PoD) Section */}
        <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Proof of Delivery (PoD)</Text>

          {deliveryItem.status === "Delivered" ? (
            <View style={styles.successPodBox}>
              <Text style={[styles.successText, { color: Theme.colors.success }]}>
                ✓ Delivery Completed Successfully
              </Text>
              
              {deliveryItem.photoUri && (
                <View style={styles.photoContainer}>
                  <Text style={[styles.dispatchLabel, { color: colors.textMuted }]}>PHOTO PROOF</Text>
                  <Image source={{ uri: deliveryItem.photoUri }} style={styles.capturedPhoto} />
                </View>
              )}

              {deliveryItem.signatureUri && (
                <View style={styles.signatureContainer}>
                  <Text style={[styles.dispatchLabel, { color: colors.textMuted }]}>SIGNATURE CAPTURE</Text>
                  <View style={[styles.signaturePreviewFrame, { borderColor: colors.border }]}>
                    {/* Render standard SVG string inline using WebView or standard WebImage */}
                    <Text style={{ fontSize: 10, color: colors.textMuted, textAlign: "center" }}>
                      [SVG Signature Data Saved Locally]
                    </Text>
                  </View>
                </View>
              )}
            </View>
          ) : deliveryItem.status === "Failed" ? (
            <View style={styles.failPodBox}>
              <Text style={styles.failTitle}>✗ Delivery Marked as Failed</Text>
              <Text style={[styles.failReasonDetail, { color: colors.text }]}>
                Reason: {deliveryItem.failReason}
              </Text>
            </View>
          ) : (
            <View>
              <Text style={[styles.podInstruction, { color: colors.textMuted }]}>
                Acquire courier signatures or take a drop-off photograph to finalize delivery status.
              </Text>

              {showSignaturePad ? (
                <SignaturePad
                  onSave={handleSaveSignature}
                  onCancel={() => setShowSignaturePad(false)}
                />
              ) : (
                <View style={styles.podButtonRow}>
                  <TouchableOpacity
                    style={[styles.podBtn, { borderColor: Theme.colors.primary }]}
                    onPress={() => setShowSignaturePad(true)}
                  >
                    <Text style={[styles.podBtnText, { color: Theme.colors.primary }]}>
                      ✍ Collect Signature
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.podBtn, { backgroundColor: Theme.colors.primary }]}
                    onPress={handleTakePhoto}
                  >
                    <Text style={[styles.podBtnText, { color: "#FFFFFF" }]}>📷 Take Photo</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Live Navigation Mock Bounding Box */}
        <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>GPS Navigation Tracker</Text>
          <View style={[styles.mapPlaceholder, { backgroundColor: isDark ? "#0F172A" : "#F1F5F9" }]}>
            {latestTelemetry ? (
              <View style={styles.mapMetrics}>
                <Text style={[styles.mapCoords, { color: colors.text }]}>
                  Latitude: {latestTelemetry.telemetry.latitude.toFixed(6)}
                </Text>
                <Text style={[styles.mapCoords, { color: colors.text }]}>
                  Longitude: {latestTelemetry.telemetry.longitude.toFixed(6)}
                </Text>
                <View style={styles.gpsRow}>
                  <Text style={[styles.gpsSpeed, { color: Theme.colors.primary }]}>
                    Speed: {latestTelemetry.telemetry.speed_kmh} km/h
                  </Text>
                  <Text style={[styles.gpsLatency, { color: colors.textMuted }]}>
                    Latency: {latestTelemetry.device_metrics.network_latency_ms}ms
                  </Text>
                </View>
              </View>
            ) : (
              <Text style={[styles.mapPlaceholderText, { color: colors.textMuted }]}>
                [Connecting Satellite Link...]
              </Text>
            )}
          </View>
        </View>

        {/* High-Frequency Live Console Logs Terminal */}
        <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Live Telemetry Logs</Text>
          <TerminalLog logs={recentLogs} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  navbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  backNavbarBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  backNavText: {
    fontSize: 12,
    fontWeight: "700",
  },
  navTitle: {
    ...Theme.typography.subhead,
    fontSize: 16,
  },
  placeholder: {
    width: 60,
  },
  scrollContent: {
    padding: Theme.spacing.sm,
    paddingBottom: 40,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: Theme.spacing.sm,
    marginBottom: Theme.spacing.sm,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dispatchLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginBottom: 4,
    marginTop: 10,
  },
  trackingId: {
    ...Theme.typography.header,
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 4,
  },
  customerName: {
    ...Theme.typography.subhead,
    fontSize: 16,
    marginBottom: 4,
  },
  address: {
    ...Theme.typography.body,
    lineHeight: 18,
    marginBottom: 4,
  },
  instructions: {
    ...Theme.typography.body,
    fontSize: 13,
    lineHeight: 18,
    fontStyle: "italic",
  },
  syncBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  syncText: {
    fontSize: 10,
    fontWeight: "600",
  },
  sectionTitle: {
    ...Theme.typography.subhead,
    fontSize: 15,
    marginBottom: Theme.spacing.xs,
  },
  podInstruction: {
    ...Theme.typography.caption,
    lineHeight: 16,
    marginBottom: Theme.spacing.sm,
  },
  podButtonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  podBtn: {
    flex: 0.48,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  podBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  successPodBox: {
    padding: Theme.spacing.xs,
    borderRadius: 8,
    backgroundColor: "rgba(22, 163, 74, 0.05)",
  },
  successText: {
    ...Theme.typography.body,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 10,
  },
  photoContainer: {
    marginTop: Theme.spacing.xs,
    alignItems: "center",
  },
  capturedPhoto: {
    width: "100%",
    height: 200,
    borderRadius: 8,
    marginTop: 6,
  },
  signatureContainer: {
    marginTop: Theme.spacing.xs,
  },
  signaturePreviewFrame: {
    height: 100,
    borderWidth: 1,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.02)",
    marginTop: 6,
  },
  failPodBox: {
    padding: Theme.spacing.sm,
    borderRadius: 8,
    backgroundColor: "rgba(220, 38, 38, 0.05)",
  },
  failTitle: {
    ...Theme.typography.body,
    color: Theme.colors.error,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },
  failReasonDetail: {
    ...Theme.typography.caption,
    textAlign: "center",
  },
  mapPlaceholder: {
    height: 120,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    padding: Theme.spacing.sm,
  },
  mapPlaceholderText: {
    ...Theme.typography.caption,
  },
  mapMetrics: {
    width: "100%",
  },
  mapCoords: {
    fontFamily: "monospace",
    fontSize: 12,
    marginBottom: 4,
  },
  gpsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Theme.spacing.xs,
  },
  gpsSpeed: {
    ...Theme.typography.caption,
    fontWeight: "700",
  },
  gpsLatency: {
    ...Theme.typography.caption,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  errorText: {
    ...Theme.typography.subhead,
    marginBottom: Theme.spacing.sm,
  },
  backBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: Theme.colors.primary,
    borderRadius: 8,
  },
  backBtnText: {
    color: "#FFFFFF",
    fontWeight: "600",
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
});
