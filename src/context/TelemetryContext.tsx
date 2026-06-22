import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { useSQLiteContext } from "expo-sqlite";

// --- Types ---

export interface TelemetryPayload {
  tracking_id: string;
  timestamp: number;
  telemetry: {
    latitude: number;
    longitude: number;
    speed_kmh: number;
  };
  device_metrics: {
    battery_level: number;
    network_latency_ms: number;
  };
}

interface TelemetryContextType {
  latestTelemetry: TelemetryPayload | null;
  recentLogs: TelemetryPayload[];
  isSimulating: boolean;
  startSimulation: (trackingId: string) => void;
  stopSimulation: () => void;
}

const TelemetryContext = createContext<TelemetryContextType | undefined>(undefined);

// --- Base Coordinates (Bangalore) ---
const BASE_LAT = 12.9716;
const BASE_LNG = 77.5946;

export const TelemetryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const db = useSQLiteContext();
  const [latestTelemetry, setLatestTelemetry] = useState<TelemetryPayload | null>(null);
  const [recentLogs, setRecentLogs] = useState<TelemetryPayload[]>([]);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  // References for keeping values across intervals
  const activeTrackingId = useRef<string | null>(null);
  const currentCoords = useRef<{ lat: number; lng: number }>({ lat: BASE_LAT, lng: BASE_LNG });
  const batteryLevel = useRef<number>(90);
  const telemetryInterval = useRef<any>(null);
  const databaseFlushInterval = useRef<any>(null);

  // The database write buffer
  const writeBuffer = useRef<TelemetryPayload[]>([]);

  // 1. Telemetry Generator (every 500ms)
  const generateTelemetryPing = () => {
    if (!activeTrackingId.current) return;

    // Simulate movement using a random walk (small increments/decrements)
    const latDelta = (Math.random() - 0.5) * 0.0003;
    const lngDelta = (Math.random() - 0.5) * 0.0003;
    currentCoords.current = {
      lat: currentCoords.current.lat + latDelta,
      lng: currentCoords.current.lng + lngDelta,
    };

    // Simulate battery drainage (slowly decrease, reset when charging is simulated)
    if (Math.random() < 0.05) {
      batteryLevel.current = Math.max(1, batteryLevel.current - 1);
    }

    const payload: TelemetryPayload = {
      tracking_id: activeTrackingId.current,
      timestamp: Math.floor(Date.now() / 1000),
      telemetry: {
        latitude: currentCoords.current.lat,
        longitude: currentCoords.current.lng,
        speed_kmh: Math.round(30 + Math.random() * 25), // 30 to 55 km/h
      },
      device_metrics: {
        battery_level: batteryLevel.current,
        network_latency_ms: Math.round(20 + Math.random() * 80), // 20ms to 100ms
      },
    };

    // Push into database write buffer
    writeBuffer.current.push(payload);

    // Update the single object state (for lightweight map visual movement)
    setLatestTelemetry(payload);

    // Append to in-memory visual logs (capped at latest 15 entries for UI performance)
    setRecentLogs((prev) => [payload, ...prev.slice(0, 14)]);
  };

  // 2. Optimized Database Injector (Transaction Batching every 3 seconds)
  const flushBufferToDatabase = async () => {
    if (writeBuffer.current.length === 0) return;

    // Copy and clear the buffer array instantly to avoid race conditions during write loops
    const logsToInject = [...writeBuffer.current];
    writeBuffer.current = [];

    try {
      // Execute the bulk writes inside a single transaction context (WAL performs this under 5ms)
      await db.withTransactionAsync(async () => {
        for (const log of logsToInject) {
          await db.runAsync(
            `INSERT INTO telemetry_logs (tracking_id, timestamp, latitude, longitude, speed_kmh, battery_level, network_latency_ms)
             VALUES (?, ?, ?, ?, ?, ?, ?);`,
            [
              log.tracking_id,
              log.timestamp,
              log.telemetry.latitude,
              log.telemetry.longitude,
              log.telemetry.speed_kmh,
              log.device_metrics.battery_level,
              log.device_metrics.network_latency_ms,
            ]
          );
        }
      });
      // console.log(`Injected ${logsToInject.length} telemetry records in a single batch transaction.`);
    } catch (err) {
      console.error("Failed to batch write telemetry logs to SQLite:", err);
    }
  };

  // 3. Controller Actions
  const startSimulation = (trackingId: string) => {
    // Reset coords and clean old interval locks
    stopSimulation();

    activeTrackingId.current = trackingId;
    currentCoords.current = { lat: BASE_LAT, lng: BASE_LNG };
    setIsSimulating(true);

    // Generator ticks every 500ms
    telemetryInterval.current = setInterval(generateTelemetryPing, 500);

    // Database batch flush ticks every 3000ms (3 seconds)
    databaseFlushInterval.current = setInterval(flushBufferToDatabase, 3000);
    
    console.log(`Telemetry generator started for delivery ID: ${trackingId}`);
  };

  const stopSimulation = () => {
    if (telemetryInterval.current) {
      clearInterval(telemetryInterval.current);
      telemetryInterval.current = null;
    }
    if (databaseFlushInterval.current) {
      clearInterval(databaseFlushInterval.current);
      databaseFlushInterval.current = null;
    }

    // Flush any leftover logs before shutting down
    flushBufferToDatabase();

    activeTrackingId.current = null;
    setLatestTelemetry(null);
    setRecentLogs([]);
    setIsSimulating(false);
    console.log("Telemetry generator stopped.");
  };

  // Clean up on component unmount
  useEffect(() => {
    return () => stopSimulation();
  }, []);

  return (
    <TelemetryContext.Provider
      value={{
        latestTelemetry,
        recentLogs,
        isSimulating,
        startSimulation,
        stopSimulation,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
};

export const useTelemetry = () => {
  const context = useContext(TelemetryContext);
  if (context === undefined) {
    throw new Error("useTelemetry must be used within a TelemetryProvider");
  }
  return context;
};
