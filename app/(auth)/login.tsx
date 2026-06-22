import { useAuth } from "@/src/context/AuthContext";
import { Theme } from "@/src/theme/theme";
import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function LoginScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = isDark ? Theme.colors.dark : Theme.colors.light;

  const { login, isLoading, error: authError } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLocalError(null);
    if (!username.trim() || !password.trim()) {
      setLocalError("Please enter both username and password");
      return;
    }

    try {
      await login(username.trim(), password);
    } catch (err) {
      console.log("Login failed", err);
    }
  };

  const activeError = localError || authError;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerSection}>
          <Text style={[styles.title, { color: colors.text }]}>PulseRoute</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Last-Mile Courier Delivery System
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardHeader, { color: colors.text }]}>Login to your Account</Text>

          {activeError && (
            <View style={[styles.errorBox, { borderColor: Theme.colors.error }]}>
              <Text style={styles.errorText}>{activeError}</Text>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Username</Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: isDark ? "#0F172A" : "#F1F5F9",
                  borderColor: colors.border,
                },
              ]}
              placeholder="Username"
              placeholderTextColor={colors.textMuted}
              value={username}
              onChangeText={(text) => {
                setUsername(text);
                setLocalError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
              accessibilityLabel="Username entry field"
              accessibilityHint="Enter your courier account identifier"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Password</Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: isDark ? "#0F172A" : "#F1F5F9",
                  borderColor: colors.border,
                },
              ]}
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                setLocalError(null);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isLoading}
              accessibilityLabel="Password entry field"
              accessibilityHint="Enter your security password"
            />
            <Text style={[styles.label, {color: colors.text, alignSelf: "flex-end", marginTop: Theme.spacing.sm}]}>
              Forgot Password?
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: Theme.colors.primary },
              isLoading && { opacity: 0.7 },
            ]}
            onPress={handleLogin}
            disabled={isLoading}
            activeOpacity={0.8}
            accessibilityLabel="Sign in button"
            accessibilityRole="button"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.buttonText}>Login</Text>
            )}
          </TouchableOpacity>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: "center",
    padding: Theme.spacing.md, // 24px
  },
  headerSection: {
    alignItems: "center",
    marginBottom: Theme.spacing.lg, // 32px
  },
  title: {
    ...Theme.typography.header,
    marginBottom: Theme.spacing.xs, // 8px
  },
  subtitle: {
    ...Theme.typography.caption,
    textAlign: "center",
  },
  card: {
    borderRadius: Theme.spacing.sm, // 16px
    borderWidth: 1,
    padding: Theme.spacing.md, // 24px
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    ...Theme.typography.subhead,
    marginBottom: Theme.spacing.md, // 24px
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: Theme.spacing.xs, // 8px
    marginBottom: Theme.spacing.sm, // 16px
    backgroundColor: "rgba(220, 38, 38, 0.05)",
  },
  errorText: {
    ...Theme.typography.caption,
    color: Theme.colors.error,
    textAlign: "center",
  },
  inputGroup: {
    marginBottom: Theme.spacing.sm, // 16px
  },
  label: {
    ...Theme.typography.caption,
    fontWeight: "600",
    marginBottom: Theme.spacing.xs, // 8px
  },
  input: {
    ...Theme.typography.body,
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Theme.spacing.sm, // 16px
  },
  button: {
    height: 48,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginTop: Theme.spacing.xs, // 8px
  },
  buttonText: {
    ...Theme.typography.subhead,
    color: "#FFFFFF",
  },
  footerSection: {
    marginTop: Theme.spacing.lg, // 32px
    alignItems: "center",
  },
  footerText: {
    ...Theme.typography.caption,
    fontSize: 11,
    textAlign: "center",
  },
});
