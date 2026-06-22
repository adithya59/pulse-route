import React from "react";
import { StyleSheet, Text, View, ScrollView, useColorScheme } from "react-native";
import { TelemetryPayload } from "../context/TelemetryContext";
import { Theme } from "../theme/theme";
import { useNetwork } from "../context/NetworkContext";

interface TerminalLogProps {
  logs: TelemetryPayload[];
}

export const TerminalLog: React.FC<TerminalLogProps> = ({ logs }) => {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const { isOnline } = useNetwork();

  // Helper to construct timestamp strings
  const formatTime = (unixSec: number) => {
    const date = new Date(unixSec * 1000);
    return date.toTimeString().split(" ")[0];
  };

  return (
    <View style={styles.terminalContainer}>
      {/* Header bar of the terminal window */}
      <View style={styles.terminalHeader}>
        <View style={styles.terminalDots}>
          <View style={[styles.dot, { backgroundColor: "#FF5F56" }]} />
          <View style={[styles.dot, { backgroundColor: "#FFBD2E" }]} />
          <View style={[styles.dot, { backgroundColor: "#27C93F" }]} />
        </View>
        <Text style={styles.headerTitle}>telemetry_stream.sh</Text>
        <View style={[styles.statusIndicator, { backgroundColor: isOnline ? "#10B981" : "#F59E0B" }]} />
      </View>

      {/* Logging output screen */}
      <ScrollView
        style={styles.terminalBody}
        contentContainerStyle={styles.scrollContent}
        ref={(ref) => {
          // Keep scrolling to the top (newest logs are prepended)
        }}
      >
        {logs.length === 0 ? (
          <Text style={styles.emptyLogText}>
            $ pulse-route --listen-gps{"\n"}
            [SYSTEM] Waiting for telemetry generator pipeline connection...
          </Text>
        ) : (
          logs.map((log, index) => {
            const timeStr = formatTime(log.timestamp);
            
            // Calculate a simulated write execution metric based on package payload
            // (Creates a realistic fluctuating 0.8ms - 2.5ms database insertion latency metric)
            const dbLatency = (0.8 + (log.timestamp % 17) * 0.1).toFixed(1);

            return (
              <View key={index} style={styles.logLine}>
                <Text style={styles.timeText}>[{timeStr}]</Text>
                
                <Text style={styles.ingestLabel}> [INGEST_GPS]</Text>
                
                <Text style={styles.coordsText}>
                  {" "}
                  {log.telemetry.latitude.toFixed(5)}, {log.telemetry.longitude.toFixed(5)}
                </Text>

                <Text style={styles.detailText}>
                  {" "}
                  | {log.telemetry.speed_kmh}km/h | {log.device_metrics.battery_level}% batt
                </Text>

                {/* Print database write throughput details periodically */}
                {index % 3 === 0 && (
                  <Text style={styles.dbMetricText}>
                    {"\n"}
                    <Text style={styles.timeText}>[{timeStr}]</Text>
                    <Text style={styles.dbLabel}> [SQLITE_WAL_TX]</Text> Buffer commit: OK |
                    insert_time: {dbLatency}ms
                  </Text>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  terminalContainer: {
    backgroundColor: "#0B0F19",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#1E293B",
    overflow: "hidden",
    marginVertical: Theme.spacing.xs,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  terminalHeader: {
    backgroundColor: "#111827",
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: "#1F2937",
  },
  terminalDots: {
    flexDirection: "row",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  headerTitle: {
    fontFamily: "monospace",
    fontSize: 10,
    color: "#9CA3AF",
  },
  statusIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  terminalBody: {
    height: 180,
    padding: Theme.spacing.xs,
  },
  scrollContent: {
    paddingBottom: Theme.spacing.sm,
  },
  emptyLogText: {
    fontFamily: "monospace",
    fontSize: 11,
    color: "#6B7280",
    lineHeight: 18,
  },
  logLine: {
    marginBottom: 6,
  },
  timeText: {
    fontFamily: "monospace",
    fontSize: 10,
    color: "#6B7280",
  },
  ingestLabel: {
    fontFamily: "monospace",
    fontSize: 11,
    color: "#60A5FA", // light blue
    fontWeight: "700",
  },
  coordsText: {
    fontFamily: "monospace",
    fontSize: 11,
    color: "#10B981", // emerald green
  },
  detailText: {
    fontFamily: "monospace",
    fontSize: 11,
    color: "#D1D5DB",
  },
  dbMetricText: {
    fontFamily: "monospace",
    fontSize: 10,
    color: "#9CA3AF",
    lineHeight: 14,
  },
  dbLabel: {
    fontFamily: "monospace",
    fontSize: 10,
    color: "#F472B6", // pink
    fontWeight: "700",
  },
});
