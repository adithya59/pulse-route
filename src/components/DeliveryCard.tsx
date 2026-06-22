import React, { useState, useRef } from "react";
import {
  StyleSheet,
  Text,
  View,
  useColorScheme,
  Pressable,
  Modal,
  FlatList,
  TouchableOpacity,
  Alert,
} from "react-native";
import Swipeable from "react-native-gesture-handler/Swipeable";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Theme } from "../theme/theme";
import { Delivery, DeliveryStatus } from "../context/SyncQueueContext";
import { SignaturePad } from "./SignaturePad";

interface DeliveryCardProps {
  item: Delivery;
  onPress: () => void;
  onDeliver: (options: { signatureUri?: string; photoUri?: string }) => void;
  onFail: (reason: string) => void;
}

const FAIL_REASONS = [
  "Customer Not Available",
  "Incorrect Address / Can't Locate",
  "Package Damaged / Refused",
  "Access Denied (Gate/Security)",
];

// Swipe action background views
const RenderLeftActions = (isDark: boolean) => {
  return (
    <View style={[styles.swipeAction, styles.deliverSwipe, { paddingLeft: Theme.spacing.md }]}>
      <Text style={styles.swipeText}>✓ Deliver</Text>
    </View>
  );
};

const RenderRightActions = (isDark: boolean) => {
  return (
    <View style={[styles.swipeAction, styles.failSwipe, { paddingRight: Theme.spacing.md }]}>
      <Text style={styles.swipeText}>✗ Fail</Text>
    </View>
  );
};

export const DeliveryCard: React.FC<DeliveryCardProps> = React.memo(({
  item,
  onPress,
  onDeliver,
  onFail,
}) => {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Theme.colors.dark : Theme.colors.light;

  const swipeableRef = useRef<Swipeable>(null);

  // Modals visibility states
  const [showDeliverModal, setShowDeliverModal] = useState<boolean>(false);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [showFailModal, setShowFailModal] = useState<boolean>(false);

  // Set up local animation state per card instance
  const cardHeight = useSharedValue(155);
  const cardOpacity = useSharedValue(1);
  const cardMargin = useSharedValue(4);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      height: cardHeight.value,
      opacity: cardOpacity.value,
      marginVertical: cardMargin.value,
    };
  });

  const getStatusColor = (status: DeliveryStatus) => {
    switch (status) {
      case "Delivered":
        return Theme.colors.success;
      case "Failed":
        return Theme.colors.error;
      case "In Transit":
        return Theme.colors.primary;
      default:
        return "#64748B";
    }
  };

  const getPriorityStyle = (priority: string) => {
    if (priority === "Express") {
      return { bg: "rgba(220, 38, 38, 0.1)", text: Theme.colors.error };
    }
    return { bg: "rgba(37, 99, 235, 0.1)", text: Theme.colors.primary };
  };

  const priorityColors = getPriorityStyle(item.priority);
  const statusColor = getStatusColor(item.status);

  // 1. Gesture trigger: Opens input prompts and closes the swipeable slider
  const handleSwipeOpen = (direction: "left" | "right") => {
    swipeableRef.current?.close(); // Reset the swiped card visually
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (direction === "left") {
      // Swiped right -> Open Deliver Proof Chooser Modal
      setIsDrawing(false);
      setShowDeliverModal(true);
    } else {
      // Swiped left -> Open Failure reasons
      setShowFailModal(true);
    }
  };

  // 2. Collapse animation runner (Triggers ONLY after prompts are submitted)
  const animateExit = (onAnimationComplete: () => void) => {
    cardHeight.value = withTiming(0, { duration: 250 });
    cardMargin.value = withTiming(0, { duration: 250 });
    cardOpacity.value = withTiming(0, { duration: 250 }, (isFinished) => {
      if (isFinished) {
        runOnJS(onAnimationComplete)();
      }
    });
  };

  const handleSaveSignature = (signatureUri: string) => {
    setShowDeliverModal(false);
    animateExit(() => onDeliver({ signatureUri }));
  };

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
        setShowDeliverModal(false);
        // Animate out and commit with photoUri
        animateExit(() => onDeliver({ photoUri: capturedUri }));
      }
    } catch (err) {
      console.error("Error launching camera from swipe card:", err);
      Alert.alert("Error", "Could not open camera on this device.");
    }
  };

  const handleSelectFailReason = (reason: string) => {
    setShowFailModal(false);
    animateExit(() => onFail(reason));
  };

  const a11yLabel = `Delivery ${item.id} for ${item.customerName}. Priority: ${item.priority}. Current status: ${item.status}, ${item.syncStatus}. Address: ${item.address}.`;
  const a11yHint = `Swipe right to collect signature or snap a photo. Swipe left to report delivery failure reasons. Tap to view detailed telemetry logs.`;

  return (
    <Animated.View style={[animatedStyle, { overflow: "hidden" }]}>
      <Swipeable
        ref={swipeableRef}
        renderLeftActions={() => RenderLeftActions(isDark)}
        renderRightActions={() => RenderRightActions(isDark)}
        onSwipeableOpen={handleSwipeOpen}
        friction={1.5}
        leftThreshold={80}
        rightThreshold={80}
      >
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [
            styles.cardContainer,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
          accessibilityLabel={a11yLabel}
          accessibilityHint={a11yHint}
          accessibilityRole="button"
        >
          <View style={styles.cardHeader}>
            <View style={styles.leftHeader}>
              <Text style={[styles.trackingId, { color: colors.text }]}>{item.id}</Text>
              <View style={[styles.priorityBadge, { backgroundColor: priorityColors.bg }]}>
                <Text style={[styles.priorityText, { color: priorityColors.text }]}>
                  {item.priority}
                </Text>
              </View>
            </View>
            <View style={styles.syncContainer}>
              <View
                style={[
                  styles.syncBadge,
                  {
                    backgroundColor:
                      item.syncStatus === "Synced" ? "rgba(22, 163, 74, 0.1)" : "rgba(202, 138, 4, 0.1)",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.syncText,
                    { color: item.syncStatus === "Synced" ? Theme.colors.success : Theme.colors.warning },
                  ]}
                >
                  ● {item.syncStatus}
                </Text>
              </View>
            </View>
          </View>

          <Text style={[styles.customerName, { color: colors.text }]}>{item.customerName}</Text>
          <Text style={[styles.address, { color: colors.textMuted }]}>{item.address}</Text>

          <View style={styles.cardFooter}>
            <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
              <Text style={styles.statusText}>{item.status}</Text>
            </View>

            {item.failReason && (
              <Text style={[styles.failReason, { color: Theme.colors.error }]} numberOfLines={1}>
                Reason: {item.failReason}
              </Text>
            )}
          </View>
        </Pressable>
      </Swipeable>

      {/* Deliver Proof of Delivery Modal (Signature / Camera Chooser) */}
      <Modal
        visible={showDeliverModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDeliverModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalHeading, { color: colors.text }]}>
              Finalize Delivery ({item.id})
            </Text>
            
            {isDrawing ? (
              // Display signature board inside the modal
              <View style={{ marginTop: 10 }}>
                <SignaturePad
                  onSave={handleSaveSignature}
                  onCancel={() => setIsDrawing(false)}
                />
              </View>
            ) : (
              // Display proof method selection buttons
              <View style={{ paddingVertical: Theme.spacing.sm }}>
                <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
                  Select a verification method to complete:
                </Text>
                
                <TouchableOpacity
                  style={[styles.chooserBtn, { borderColor: Theme.colors.primary, borderWidth: 1 }]}
                  onPress={() => setIsDrawing(true)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.chooserBtnText, { color: Theme.colors.primary }]}>
                    ✍ Draw Customer Signature
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.chooserBtn, { backgroundColor: Theme.colors.primary }]}
                  onPress={handleTakePhoto}
                  accessibilityRole="button"
                >
                  <Text style={[styles.chooserBtnText, { color: "#FFFFFF" }]}>
                    📷 Capture Delivery Photo
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setShowDeliverModal(false)}
                >
                  <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Fail Confirmation Modal Sheet */}
      <Modal
        visible={showFailModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalHeading, { color: colors.text }]}>
              Report Delivery Failure ({item.id})
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.textMuted }]}>
              Identify the cause for package:
            </Text>

            <FlatList
              data={FAIL_REASONS}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.reasonRow, { borderColor: colors.border }]}
                  onPress={() => handleSelectFailReason(item)}
                >
                  <Text style={[styles.reasonText, { color: colors.text }]}>{item}</Text>
                </TouchableOpacity>
              )}
            />

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setShowFailModal(false)}
            >
              <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  cardContainer: {
    padding: Theme.spacing.sm,
    borderWidth: 1,
    borderRadius: 8,
    marginVertical: Theme.spacing.xs / 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Theme.spacing.xs,
  },
  leftHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  trackingId: {
    ...Theme.typography.caption,
    fontWeight: "700",
    marginRight: Theme.spacing.xs,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: "700",
  },
  syncContainer: {
    flexDirection: "row",
    alignItems: "center",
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
  customerName: {
    ...Theme.typography.subhead,
    marginBottom: 4,
  },
  address: {
    ...Theme.typography.body,
    fontSize: 13,
    marginBottom: Theme.spacing.xs,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: Theme.spacing.xs / 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  failReason: {
    ...Theme.typography.caption,
    fontSize: 11,
    maxWidth: "65%",
  },
  swipeAction: {
    flex: 1,
    justifyContent: "center",
    marginVertical: Theme.spacing.xs / 2,
    borderRadius: 8,
  },
  deliverSwipe: {
    backgroundColor: Theme.colors.success,
    alignItems: "flex-start",
  },
  failSwipe: {
    backgroundColor: Theme.colors.error,
    alignItems: "flex-end",
  },
  swipeText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 16,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: Theme.spacing.md,
    maxHeight: "85%",
  },
  modalHeading: {
    ...Theme.typography.subhead,
    fontSize: 16,
    marginBottom: 4,
    fontWeight: "700",
  },
  modalSubtitle: {
    ...Theme.typography.caption,
    marginBottom: Theme.spacing.sm,
  },
  chooserBtn: {
    height: 48,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 6,
  },
  chooserBtnText: {
    fontSize: 14,
    fontWeight: "700",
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
