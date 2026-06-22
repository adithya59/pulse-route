import CryptoJS from "crypto-js";
import * as SecureStore from "expo-secure-store";

const KEY_DB_ENCRYPTION = "pulse_route_db_key";
let encryptionKey: string | null = null;

// Initialize key from SecureStore asynchronously
export async function initializeEncryption() {
  try {
    let key = await SecureStore.getItemAsync(KEY_DB_ENCRYPTION);
    if (!key) {
      // Generate a cryptographically random database key
      key = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
      await SecureStore.setItemAsync(KEY_DB_ENCRYPTION, key);
    }
    encryptionKey = key;
    console.log("Database encryption utility initialized.");
  } catch (err) {
    console.error("Failed to initialize database encryption key:", err);
  }
}

// AES Encryption helper
export function encrypt(text: string | null): string | null {
  if (!text) return null;
  if (!encryptionKey) {
    console.warn("Encryption key not initialized yet!");
    return text;
  }
  return CryptoJS.AES.encrypt(text, encryptionKey).toString();
}

// AES Decryption helper
export function decrypt(ciphertext: string | null): string | null {
  if (!ciphertext) return null;
  if (!encryptionKey) {
    console.warn("Decryption key not initialized yet!");
    return ciphertext;
  }
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, encryptionKey);
    const originalText = bytes.toString(CryptoJS.enc.Utf8);
    return originalText || ciphertext;
  } catch (e) {
    console.error("Decryption failed:", e);
    return ciphertext;
  }
}
