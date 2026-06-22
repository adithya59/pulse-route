# PulseRoute - Offline-First Last-Mile Delivery Application

PulseRoute is a highly performant, cross-platform React Native application designed for last-mile delivery couriers operating in fluctuating network conditions (elevators, basements, rural routes). 

This application implements a robust **offline-first architecture** with transaction-based local database caching, a resilient background synchronization queue with exponential backoff, high-frequency telemetry simulation with write-buffer optimizations, secure authentication, and column-level encryption-at-rest.

---

## 🚀 Get Started

### 1. Prerequisites
Ensure you have [Node.js](https://nodejs.org/) installed (v18+ recommended) and the Expo CLI setup.

### 2. Installation
Clone the repository and run the following command in the project root directory to install all dependencies:
```bash
npm install
```

### 3. Running the App
Start the Metro bundler server:
```bash
npx expo start
```

* **Android Emulator:** Press **`a`** in your terminal.
* **iOS Simulator:** Press **`i`** in your terminal.
* **Physical Device:** Download the **Expo Go** app on your phone (App Store/Google Play) and scan the QR code printed in the terminal.

---

## 📐 Design Decisions & UI/UX Architecture

### 1. Local Database Selection: SQLite vs. MMKV & WatermelonDB
For this application, **SQLite** (via `expo-sqlite`) was selected as the local persistence layer.
* **Why SQLite?** While MMKV is an exceptionally fast key-value store, it lacks query capabilities for complex relationships (like querying deliveries filtered by status while maintaining a separate transactional sync queue). WatermelonDB is highly performant but introduces significant boilerplate and setup complexity.
* **WAL Mode Performance:** We enabled **Write-Ahead Logging (WAL)** mode (`PRAGMA journal_mode = WAL;`). This separates database reads and writes into concurrent threads, allowing high-frequency telemetry logs to write in the background without locking or slowing down UI read queries.

### 2. UI Thread Protection under High-Frequency Ingestion (500ms)
A core challenge of this app is handling vehicle telemetry pings every 500ms without blocking the JS rendering thread (maintaining a fluid 60 FPS).
* **The Problem:** Writing to disk 2 times every second using independent SQL queries creates a massive I/O bottleneck, which causes frame drops during list scrolling, swipe gestures, or canvas signature drawing.
* **The Solution (Telemetry Buffer):** We implemented an in-memory accumulation buffer (`writeBuffer.current`). Pings are accumulated silently in RAM. Every 3 seconds, a timer flushes the buffer (6 logs) in a **single SQLite transaction** (`withTransactionAsync`). This reduces disk write cycles by **83%** and keeps the UI thread unblocked and touch-responsive.
* **Throttled rendering:** The detail screen maps the latest coordinates immediately for maps rendering, but batches the console text logs to avoid heavy rendering passes.

### 3. State Management & Core Hook Design
The application utilizes a context-backed hook design pattern:
* **`SyncQueueContext`:** Acts as the central state engine. It manages the active deliveries array, coordinates local writes, and controls the background sync queue.
* **Optimistic UI Updates:** When a status changes, the context instantly updates the in-memory React state (0ms latency), allowing cards to animate immediately. It then queues the SQL database write asynchronously.
* **`useSyncQueue`:** Exposes simplified hooks so screens can trigger status changes without knowing database structures.

### 4. Layout & Interaction Optimizations
* **List Virtualization (`FlashList`):** We integrated `@shopify/flash-list` rather than a standard `FlatList`. FlashList recycles view cells, preventing memory overhead. Elements are memoized using `React.memo` to prevent re-renders when sister items update.
* **Swipe-to-Action with Delayed Animation:** Cards are wrapped in `<Swipeable>` from `react-native-gesture-handler`. Swiping right triggers a signature/camera prompt. Only after the driver submits their proof does the card collapse its height dynamically (`useSharedValue` and `withTiming`) and fade to `0` before unmounting, providing a seamless layout transition.

---

## 🔒 Security & Authentication Architecture

### 1. Secure Token Storage (Keychain / Keystore)
Authentication tokens and sensitive user records are persistence-encrypted at the OS level using **`expo-secure-store`**.
* **iOS:** Tokens are saved inside the hardware-backed **Keychain**.
* **Android:** Data is stored inside **Keystore**, encrypted using AES-GCM-256.

### 2. Auth Lifecycle & Session Expiration
* The app automatically parses `expires_in` values from the mock API response.
* If a session has expired when the app mounts, it immediately clears local secure variables and redirects to `/login`.
* If the user is active, it starts a background logout timer using a React ref countdown.

### 3. Column-Level Encryption-at-Rest
To guarantee that sensitive data stored inside the local SQLite database file (`pulse_route.db`) cannot be extracted, we implemented **Column-Level Encryption**:
* **Hardware Key:** On first launch, the app generates a secure random key and writes it encrypted into `SecureStore`.
* **AES-256 Cryptography (CryptoJS):** Before executing SQL queries, PII columns (**`customerName`**, **`address`**, **`signatureUri`**, **`photoUri`**, **`failReason`**) are encrypted. 
* **Decryption on Ingestion:** When querying the database, the records are decrypted on the fly in memory.
* **Polyfill RNG Fallback:** We registered a JavaScript CSPRNG polyfill (`crypto-polyfill.ts`) running before `crypto-js` evaluates, ensuring that AES initial vectors are generated securely inside mobile JS engines without native failures.

---

## 🔄 Resilient Offline Sync Worker Flow
Our synchronization queue handles flaky network transitions gracefully:

```text
Status Change Committed
   │
   ├──► Local SQLite 'deliveries' updated (0ms)
   ├──► React state updated -> UI Animates Card Out
   │
   └──► SQLite 'sync_queue' item inserted (Pending Sync status)
         │
         └──► Connection is ONLINE?
               ├───► YES: Background worker picks up queue
               │           │
               │           └──► Upload to mock API server (800ms simulated delay)
               │                 ├───► SUCCESS (80)%: DB updated to "Synced"
               │                 │
               │                 └──► FAILURE (20)%: Pause -> Exponential Backoff
               │                                      (Wait 2s -> 4s -> 8s -> Retry)
               │
               └───► NO: Caches locally in SQLite until network state transitions to Online
```

---

## 🔌 Native Module & Sensor Bridging (Task 2 Guide)

In logistics applications, transferring high-frequency sensor readings (accelerometer, gyroscope, magnetometer at 50Hz–100Hz) is critical for driving safety algorithms. 

### 1. Architecture Choice: Bridge vs. JSI (TurboModules)
* **The Bridge (Legacy):** Traditional native modules serialize data into JSON strings, push them onto a queue, and pass them across the asynchronous Bridge to JavaScript. At 100Hz, JSON serialization overhead blocks the single JS thread, causing visible frame drops.
* **JSI (JavaScript Interface):** JSI allows C++ host objects to be bound directly to the JavaScript runtime. JS can invoke native C++ methods directly without serialization. This eliminates queue overhead entirely, allowing raw float arrays from accelerometer sensors to be processed in real-time.

### 2. Thread Safety & Synchronization
* **Background Sensor Thread:** Native sensors must be polled on a dedicated native background thread (e.g. Android SensorManager listener thread or iOS CoreMotion thread) to keep the Main UI Thread unblocked.
* **Dispatching Safely:** Once data is aggregated, it must be pushed back to the JS thread using thread-safe mechanisms (like `runOnJS` from Reanimated worklets, or scheduling runnables on the JS ReactQueue) to ensure the JS runtime is modified safely.

### 3. Lifecycle Awareness & Memory Leak Protection
* **Automatic Start/Stop:** The Native Module must override lifecycle hooks (`onHostResume`, `onHostPause`, `onCatalystInstanceDestroy`).
* **Battery Prevention:** Sensor polling must shut down automatically when the React Native component is unmounted or when the application is backgrounded, protecting the courier's device battery from draining in their pocket.
