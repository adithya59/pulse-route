import NetInfo from "@react-native-community/netinfo";
import React, { createContext, useContext, useEffect, useState } from "react";

interface NetworkContextType {
    isRealOnline: boolean;          // True physical connectivity
    isSimulatedOffline: boolean;    // User override setting
    isOnline: boolean;              // Combined state (Real Online AND not simulated offline)
    toggleSimulation: () => void;
}

const NetworkContext = createContext<NetworkContextType | undefined>(undefined);

export const NetworkProvider = ({ children }: { children: React.ReactNode }) => {
    const [isRealOnline, setIsRealOnline] = useState<boolean>(true);
    const [isSimulatedOffline, setIsSimulatedOffline] = useState<boolean>(false);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            setIsRealOnline(!!state.isConnected && !!state.isInternetReachable);
        });

        return () => unsubscribe();
    }, []);

    // Combined offline-first network indicator
    const isOnline = isRealOnline && !isSimulatedOffline;

    const toggleSimulation = () => {
        setIsSimulatedOffline((prev) => !prev);
    };

    return (
        <NetworkContext.Provider
            value={{
                isRealOnline,
                isSimulatedOffline,
                isOnline,
                toggleSimulation,
            }}
        >
            {children}
        </NetworkContext.Provider>
    );
};

export const useNetwork = () => {
    const context = useContext(NetworkContext);
    if (context === undefined) {
        throw new Error("useNetwork must be used within a NetworkProvider");
    }
    return context;
};