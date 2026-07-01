import { WKApp } from "@tsdaodao/base";
import { IModule } from "@tsdaodao/base";
import React from "react";
import { WalletPage, RechargePage, WithdrawPage, UpdatePasswordPage, UpdatePayPasswordPage } from "./Wallet";
import { BankCardList } from "@tsdaodao/bankcard";
import { BillListPage } from "@tsdaodao/bill";
import { Row, Section, ListItem } from "@tsdaodao/base";

export class WalletModule implements IModule {
    id(): string {
        return "WalletModule";
    }

    init(): void {
        console.log("【WalletModule】初始化");

        WKApp.route.register("/wallet", (_param: any): JSX.Element => {
            return <WalletPage />;
        });

        WKApp.route.register("/wallet/recharge", (_param: any): JSX.Element => {
            return <RechargePage onBack={() => window.history.back()} />;
        });

        WKApp.route.register("/wallet/withdraw", (_param: any): JSX.Element => {
            return <WithdrawPage onBack={() => window.history.back()} />;
        });

        WKApp.route.register("/wallet/bankcard", (_param: any): JSX.Element => {
            return <BankCardList />;
        });

        WKApp.route.register("/wallet/bill", (_param: any): JSX.Element => {
            return <BillListPage />;
        });

        WKApp.route.register("/wallet/updatepwd", (_param: any): JSX.Element => {
            return <UpdatePasswordPage onBack={() => window.history.back()} />;
        });

        WKApp.route.register("/wallet/updatepaypwd", (_param: any): JSX.Element => {
            return <UpdatePayPasswordPage onBack={() => window.history.back()} />;
        });

        WKApp.shared.userInfoRegister(
            "userinfo.wallet",
            (_context: any) => {
                return new Section({
                    rows: [
                        new Row({
                            cell: ListItem,
                            properties: {
                                title: "钱包管理",
                                onClick: () => {
                                    WKApp.routeLeft.push(<WalletPage />);
                                },
                            },
                        }),
                    ],
                });
            },
            5000
        );
    }
}
