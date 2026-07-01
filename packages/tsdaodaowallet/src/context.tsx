import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { WKApp } from "@tsdaodao/base";

/**
 * 格式化余额显示
 * 当余额为0时显示 "0"，当余额不为0时显示小数点后两位
 */
export function formatBalance(balance: string | number | undefined): string {
    if (balance === undefined || balance === null || balance === "") {
        return "0";
    }
    const num = typeof balance === "string" ? parseFloat(balance) : balance;
    if (isNaN(num)) {
        return "0";
    }
    if (num === 0) {
        return "0";
    }
    return num.toFixed(2);
}

interface WalletBalance {
    balance: string;
    frozenBalance: string;
    walletBalance: string;
    points: string;
}

interface WalletContextType {
    balance: WalletBalance;
    loading: boolean;
    reload: () => void;
}

const WalletContext = createContext<WalletContextType>({
    balance: { balance: "0.00", frozenBalance: "0.00", walletBalance: "0.00", points: "0" },
    loading: true,
    reload: () => {},
});

export function useWalletBalance(): WalletContextType {
    return useContext(WalletContext);
}

export function WalletProvider({ children }: { children: ReactNode }) {
    const [balance, setBalance] = useState<WalletBalance>({
        balance: "0.00",
        frozenBalance: "0.00",
        walletBalance: "0.00",
        points: "0",
    });
    const [loading, setLoading] = useState(true);

    const loadBalance = useCallback(async () => {
        try {
            const resp: any = await WKApp.apiClient.get("user/balance");
            if (resp) {
                setBalance({
                    balance: resp.balance || "0.00",
                    frozenBalance: resp.frozen_balance || "0.00",
                    walletBalance: resp.wallet_balance || resp.balance || "0.00",
                    points: resp.points || "0",
                });
            }
        } catch (err) {
            // ignore
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadBalance();
    }, [loadBalance]);

    useEffect(() => {
        if (typeof window === "undefined") {
            return;
        }

        const reloadWhenVisible = () => {
            if (document.visibilityState !== "hidden") {
                loadBalance();
            }
        };

        window.addEventListener("focus", reloadWhenVisible);
        window.addEventListener("hashchange", reloadWhenVisible);
        window.addEventListener("pageshow", reloadWhenVisible);
        document.addEventListener("visibilitychange", reloadWhenVisible);

        return () => {
            window.removeEventListener("focus", reloadWhenVisible);
            window.removeEventListener("hashchange", reloadWhenVisible);
            window.removeEventListener("pageshow", reloadWhenVisible);
            document.removeEventListener("visibilitychange", reloadWhenVisible);
        };
    }, [loadBalance]);

    return (
        <WalletContext.Provider value={{ balance, loading, reload: loadBalance }}>
            {children}
        </WalletContext.Provider>
    );
}
