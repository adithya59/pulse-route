import React, { useState } from "react";
import { StyleSheet, Text, View, TouchableOpacity, useColorScheme } from "react-native";
import { GestureDetector, Gesture } from "react-native-gesture-handler";
import Svg, { Path } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { Theme } from "../theme/theme";

interface SignaturePadProps {
  onSave: (signatureDataUrl: string) => void;
  onCancel: () => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ onSave, onCancel }) => {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Theme.colors.dark : Theme.colors.light;

  const [currentPath, setCurrentPath] = useState<string>("");
  const [completedPaths, setCompletedPaths] = useState<string[]>([]);

  // 1. Gesture Tracking for drawing lines
  const drawGesture = Gesture.Pan()
    .minDistance(1)
    .onStart((event) => {
      // Begin a new line path
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setCurrentPath(`M ${event.x.toFixed(1)} ${event.y.toFixed(1)}`);
    })
    .onUpdate((event) => {
      // Append coordinates to the active line path
      setCurrentPath((prev) => `${prev} L ${event.x.toFixed(1)} ${event.y.toFixed(1)}`);
    })
    .onEnd(() => {
      // Save completed lines
      if (currentPath) {
        setCompletedPaths((prev) => [...prev, currentPath]);
        setCurrentPath("");
      }
    });

  const clearCanvas = () => {
    setCompletedPaths([]);
    setCurrentPath("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleSave = () => {
    if (completedPaths.length === 0) return;

    // Package the drawing into a lightweight SVG XML string
    const svgContent = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 350 200" width="350" height="200">
        ${completedPaths.map((p) => `<path d="${p}" fill="none" stroke="#2563EB" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`).join("")}
      </svg>
    `;
    
    // Convert to standard data URI
    const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svgContent)}`;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSave(dataUri);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.header, { color: colors.text }]}>Sign below (Draw Signature)</Text>

      {/* Interactive Draw Area */}
      <GestureDetector gesture={drawGesture}>
        <View
          style={[
            styles.canvas,
            {
              backgroundColor: isDark ? "#0F172A" : "#F8FAFC",
              borderColor: colors.border,
            },
          ]}
          accessibilityLabel="Signature pad capture screen"
          accessibilityHint="Draw your signature inside this grey container using your finger"
        >
          <Svg style={StyleSheet.absoluteFill}>
            {/* Draw previously completed lines */}
            {completedPaths.map((path, index) => (
              <Path
                key={index}
                d={path}
                fill="none"
                stroke={Theme.colors.primary}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {/* Draw active line */}
            {currentPath ? (
              <Path
                d={currentPath}
                fill="none"
                stroke={Theme.colors.primary}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </Svg>
        </View>
      </GestureDetector>

      {/* Controller Buttons */}
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.btn, styles.clearBtn, { borderColor: colors.border }]}
          onPress={clearCanvas}
        >
          <Text style={[styles.btnText, { color: colors.text }]}>Reset</Text>
        </TouchableOpacity>

        <View style={styles.rightBtns}>
          <TouchableOpacity style={[styles.btn, styles.cancelBtn]} onPress={onCancel}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.btn,
              styles.saveBtn,
              { backgroundColor: Theme.colors.primary },
              completedPaths.length === 0 && { opacity: 0.5 },
            ]}
            onPress={handleSave}
            disabled={completedPaths.length === 0}
          >
            <Text style={styles.saveBtnText}>Apply Signature</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Theme.spacing.sm,
    marginVertical: Theme.spacing.xs,
  },
  header: {
    ...Theme.typography.caption,
    fontWeight: "700",
    marginBottom: Theme.spacing.xs,
  },
  canvas: {
    height: 180,
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
    marginBottom: Theme.spacing.sm,
  },
  buttonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rightBtns: {
    flexDirection: "row",
  },
  btn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  clearBtn: {
    borderWidth: 1,
  },
  cancelBtn: {
    marginRight: Theme.spacing.xs,
  },
  saveBtn: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  btnText: {
    fontSize: 12,
    fontWeight: "600",
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#EF4444",
  },
  saveBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
  },
});
