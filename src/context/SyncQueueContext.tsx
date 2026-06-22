import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { useSQLiteContext } from "expo-sqlite";
import * as Haptics from "expo-haptics";
import { useNetwork } from "./NetworkContext";
import { encrypt, decrypt } from "../services/encryption";

// --- Types ---

export type DeliveryPriority = "Express" | "Standard";
export type DeliveryStatus = "Pending" | "In Transit" | "Delivered" | "Failed";
export type SyncStatus = "Synced" | "Pending Sync";

export interface Delivery {
  id: string;
  customerName: string;
  address: string;
  priority: DeliveryPriority;
  status: DeliveryStatus;
  syncStatus: SyncStatus;
  signatureUri: string | null;
  photoUri: string | null;
  failReason: string | null;
}

interface SyncQueueItem {
  id: number;
  deliveryId: string;
  actionType: string;
  payload: string;
  createdAt: number;
}

interface SyncQueueContextType {
  deliveries: Delivery[];
  isSyncing: boolean;
  fetchDeliveries: () => Promise<void>;
  updateDeliveryStatus: (
    deliveryId: string,
    status: DeliveryStatus,
    options?: { failReason?: string; signatureUri?: string; photoUri?: string }
  ) => Promise<void>;
  clearDatabaseLogs: () => Promise<void>;
}

const SyncQueueContext = createContext<SyncQueueContextType | undefined>(undefined);

// --- Mock API Sync Simulator (with 20% random failure rate) ---
async function mockUploadToServer(deliveryId: string, payload: any): Promise<void> {
  // Simulate network roundtrip delay (800ms)
  await new Promise((resolve) => setTimeout(resolve, 800));

  // Introduce simulated 20% network failure rate
  if (Math.random() < 0.20) {
    throw new Error("503 Service Unavailable: Simulated Network Instability");
  }
}

export const SyncQueueProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const db = useSQLiteContext();
  const { isOnline } = useNetwork();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const syncLock = useRef<boolean>(false);

  // 1. Fetch current deliveries state from SQLite
  const fetchDeliveries = async () => {
    try {
      const results = await db.getAllAsync<Delivery>(
        "SELECT * FROM deliveries ORDER BY id ASC;"
      );
      // Decrypt database records for local memory display
      const decryptedResults = results.map((d) => ({
        ...d,
        customerName: decrypt(d.customerName) || "",
        address: decrypt(d.address) || "",
        signatureUri: decrypt(d.signatureUri),
        photoUri: decrypt(d.photoUri),
        failReason: decrypt(d.failReason),
      }));
      setDeliveries(decryptedResults);
    } catch (err) {
      console.error("Failed to fetch deliveries from database:", err);
    }
  };

  // 2. Local database clean up utility (useful for testing)
  const clearDatabaseLogs = async () => {
    try {
      console.log("Wiping database and re-seeding with encrypted mock data...");
      await db.execAsync("DELETE FROM sync_queue;");
      await db.execAsync("DELETE FROM deliveries;");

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
      
      console.log("Database successfully re-seeded with AES-256 encrypted fields.");
      await fetchDeliveries();
    } catch (err) {
      console.error("Failed to clear database logs:", err);
    }
  };

  // 3. Status mutation trigger
  const updateDeliveryStatus = async (
    deliveryId: string,
    status: DeliveryStatus,
    options?: { failReason?: string; signatureUri?: string; photoUri?: string }
  ) => {
    const signatureUri = options?.signatureUri || null;
    const photoUri = options?.photoUri || null;
    const failReason = options?.failReason || null;

    try {
      // Step A: Write instantly to local database (Local Commit First - Encrypted)
      await db.runAsync(
        `UPDATE deliveries 
         SET status = ?, syncStatus = ?, signatureUri = ?, photoUri = ?, failReason = ?
         WHERE id = ?;`,
        [
          status,
          "Pending Sync",
          signatureUri ? encrypt(signatureUri) : null,
          photoUri ? encrypt(photoUri) : null,
          failReason ? encrypt(failReason) : null,
          deliveryId,
        ]
      );

      // Step B: Push action parameter to synchronization queue table (Encrypted)
      const actionPayload = JSON.stringify({ status, signatureUri, photoUri, failReason });
      await db.runAsync(
        `INSERT INTO sync_queue (deliveryId, actionType, payload, createdAt)
         VALUES (?, ?, ?, ?);`,
        [deliveryId, "UPDATE_STATUS", encrypt(actionPayload) || "", Date.now()]
      );

      // Step C: Trigger optimistic state update in memory to ensure fluid 60FPS list changes
      setDeliveries((prev) =>
        prev.map((item) =>
          item.id === deliveryId
            ? { ...item, status, syncStatus: "Pending Sync", signatureUri, photoUri, failReason }
            : item
        )
      );

      // Trigger background sync processing
      triggerSyncQueueProcessor();
    } catch (err) {
      console.error("Error updating delivery status locally:", err);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  // 4. Background Sync Queue Processing Engine
  const triggerSyncQueueProcessor = async () => {
    // Prevent simultaneous running threads or triggers when offline
    if (syncLock.current || !isOnline) return;

    syncLock.current = true;
    setIsSyncing(true);

    try {
      console.log("Background Sync Worker started processing queue...");
      
      while (true) {
        // Fetch the oldest pending action
        const oldestItem = await db.getFirstAsync<SyncQueueItem>(
          "SELECT * FROM sync_queue ORDER BY id ASC LIMIT 1;"
        );

        if (!oldestItem) {
          // Sync queue is empty
          break;
        }

        const payloadParsed = JSON.parse(decrypt(oldestItem.payload) || "{}");
        let success = false;
        let attempt = 0;
        const maxAttempts = 4;

        // Resilient Exponential Backoff Retry Loop
        while (attempt < maxAttempts && !success) {
          try {
            console.log(`Syncing ${oldestItem.deliveryId} (Attempt ${attempt + 1})...`);
            await mockUploadToServer(oldestItem.deliveryId, payloadParsed);

            // Successfully processed
            await db.withTransactionAsync(async () => {
              // Commit final "Synced" status locally
              await db.runAsync(
                "UPDATE deliveries SET syncStatus = 'Synced' WHERE id = ?;",
                [oldestItem.deliveryId]
              );
              // Remove item from queue
              await db.runAsync("DELETE FROM sync_queue WHERE id = ?;", [oldestItem.id]);
            });

            success = true;
            console.log(`Sync success for ${oldestItem.deliveryId}.`);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (err: any) {
            attempt++;
            console.warn(`Sync failed for ${oldestItem.deliveryId}: ${err.message}`);

            if (attempt >= maxAttempts) {
              console.error(`Max sync attempts reached for package ${oldestItem.deliveryId}. Skipping block for now.`);
              break;
            }

            // Exponential backoff calculation: delay = 1000 * 2^attempt + random jitter (0-500ms)
            const delay = 1000 * Math.pow(2, attempt) + Math.random() * 500;
            console.log(`Retrying sync in ${Math.round(delay)}ms...`);
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        }

        if (!success) {
          // A sync failure means we pause sequential operations until network conditions change or retry cycles reboot.
          break;
        }
      }
    } catch (err) {
      console.error("Critical error in sync worker:", err);
    } finally {
      // Fetch latest values from database and release lock
      await fetchDeliveries();
      setIsSyncing(false);
      syncLock.current = false;
      console.log("Background Sync Worker idle.");
    }
  };

  // Sync effect triggered on mount & network status transitions
  useEffect(() => {
    fetchDeliveries();
  }, []);

  useEffect(() => {
    if (isOnline) {
      triggerSyncQueueProcessor();
    }
  }, [isOnline]);

  return (
    <SyncQueueContext.Provider
      value={{
        deliveries,
        isSyncing,
        fetchDeliveries,
        updateDeliveryStatus,
        clearDatabaseLogs,
      }}
    >
      {children}
    </SyncQueueContext.Provider>
  );
};

export const useSyncQueue = () => {
  const context = useContext(SyncQueueContext);
  if (context === undefined) {
    throw new Error("useSyncQueue must be used within a SyncQueueProvider");
  }
  return context;
};
