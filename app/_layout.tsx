import { ErrorBoundary } from "@/src/components/ErrorBoundary";
import { NetworkProvider } from "@/src/context/NetworkContext";
import { SyncQueueProvider } from "@/src/context/SyncQueueContext";
import { TelemetryProvider } from "@/src/context/TelemetryContext";
import { ThemeProvider } from "@/src/context/ThemeProvider";
import { encrypt, initializeEncryption } from "@/src/services/encryption";
import { Stack, useRouter, useSegments } from "expo-router";
import { SQLiteProvider, type SQLiteDatabase } from "expo-sqlite";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-get-random-values";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/context/AuthContext";

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SQLiteProvider databaseName="pulse_route.db" onInit={initializeDatabase}>
          <SafeAreaProvider>
            <ThemeProvider>
              <AuthProvider>
                <NetworkProvider>
                  <SyncQueueProvider>
                    <TelemetryProvider>
                      <RootNavigation />
                    </TelemetryProvider>
                  </SyncQueueProvider>
                </NetworkProvider>
              </AuthProvider>
            </ThemeProvider>
          </SafeAreaProvider>
        </SQLiteProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

function RootNavigation() {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    // Cast segments to string[] to bypass strict route tuple typing in Expo Router
    const segmentsArray = segments as string[];
    const inAuthGroup = segmentsArray[0] === "(auth)";

    if (!isAuthenticated && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (
      isAuthenticated &&
      (inAuthGroup || segmentsArray.length === 0 || segmentsArray[0] === "")
    ) {
      router.replace("/(main)/dashboard");
    }
  }, [isAuthenticated, segments, isLoading]);

  // Optionally render a skeleton loader or splash screen here while checking auth state
  if (isLoading) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)/login" options={{ gestureEnabled: false }} />
      <Stack.Screen name="(main)" />
    </Stack>
  );
}

async function initializeDatabase(db: SQLiteDatabase) {
  try {
    // Load and initialize database encryption key first
    await initializeEncryption();

    await db.execAsync(`PRAGMA journal_mode = WAL;`);
    // Create the deliveries table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS deliveries (
        id TEXT PRIMARY KEY NOT NULL,
        customerName TEXT NOT NULL,
        address TEXT NOT NULL,
        priority TEXT NOT NULL,
        status TEXT NOT NULL,
        syncStatus TEXT NOT NULL,
        signatureUri TEXT,
        photoUri TEXT,
        failReason TEXT
      );
    `);

    // Create the offline synchronization queue table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        deliveryId TEXT NOT NULL,
        actionType TEXT NOT NULL,
        payload TEXT NOT NULL,
        createdAt INTEGER NOT NULL
      );
    `);

    // Create the high-frequency telemetry logs table
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS telemetry_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tracking_id TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        speed_kmh REAL NOT NULL,
        battery_level INTEGER NOT NULL,
        network_latency_ms INTEGER NOT NULL
      );
    `);

    const countResult = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) as count FROM deliveries;"
    );

    if (countResult && countResult.count === 0) {
      console.log("Seeding initial deliveries data...");
      const seedItems = [
        ["PR-101", "John Doe", "123 Pine St, Floor 4, Suite B", "Express", "Pending", "Synced"],
        ["PR-102", "Sarah Jenkins", "456 Oak Avenue, Basement Locker 8", "Standard", "Pending", "Synced"],
        ["PR-103", "Marcus Aurelius", "789 Roman Blvd, Villa 3", "Express", "Pending", "Synced"],
        ["PR-104", "Elena Rostova", "101 Kremlin St, Apt 42", "Standard", "Pending", "Synced"],
        ["PR-105", "Bruce Wayne", "1007 Mountain Drive, Batcave", "Express", "Pending", "Synced"]
      ];

      for (const item of seedItems) {
        await db.runAsync(
          `INSERT INTO deliveries (id, customerName, address, priority, status, syncStatus) VALUES (?, ?, ?, ?, ?, ?);`,
          [
            item[0],
            encrypt(item[1]),
            encrypt(item[2]),
            item[3],
            item[4],
            item[5]
          ]
        );
      }
      console.log("Database seeded successfully (with AES-256 encryption).");
    } else {
      console.log("Database already has records, skipping seeding.");
    }

    console.log("Database initialized successfully.");
  } catch (error) {
    console.error("Database initialization failed:", error);
  }
}