import React, { Component, ErrorInfo, ReactNode } from "react";
import { StyleSheet, Text, View, TouchableOpacity, ScrollView } from "react-native";
import { Theme } from "../theme/theme";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    // Update state so the next render will show the fallback UI.
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error caught by ErrorBoundary:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.errorCard}>
            <Text style={styles.icon}>⚠️</Text>
            <Text style={styles.title}>System Interruption</Text>
            <Text style={styles.subtitle}>
              PulseRoute encountered a critical error during execution. Diagnostic details:
            </Text>

            <ScrollView style={styles.diagnosticBox}>
              <Text style={styles.diagnosticText}>
                {this.state.error?.toString() || "Unknown Error"}
              </Text>
            </ScrollView>

            <TouchableOpacity style={styles.resetBtn} onPress={this.handleReset}>
              <Text style={styles.resetBtnText}>Restart Application Session</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0F172A", // Dark theme background for diagnostic visibility
    justifyContent: "center",
    alignItems: "center",
    padding: Theme.spacing.md,
  },
  errorCard: {
    backgroundColor: "#1E293B",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#334155",
    padding: Theme.spacing.md,
    width: "100%",
    alignItems: "center",
  },
  icon: {
    fontSize: 48,
    marginBottom: Theme.spacing.xs,
  },
  title: {
    ...Theme.typography.header,
    color: "#F8FAFC",
    marginBottom: Theme.spacing.xs,
  },
  subtitle: {
    ...Theme.typography.body,
    color: "#94A3B8",
    textAlign: "center",
    marginBottom: Theme.spacing.sm,
  },
  diagnosticBox: {
    backgroundColor: "#0B0F19",
    width: "100%",
    maxHeight: 120,
    borderRadius: 8,
    padding: Theme.spacing.xs,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: "#1E293B",
  },
  diagnosticText: {
    fontFamily: "monospace",
    fontSize: 11,
    color: "#EF4444",
  },
  resetBtn: {
    backgroundColor: Theme.colors.primary,
    height: 48,
    borderRadius: 8,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  resetBtnText: {
    ...Theme.typography.subhead,
    color: "#FFFFFF",
    fontWeight: "700",
  },
});
