import { WKApp, Row, Section } from "@tsdaodao/base";
import { IModule } from "@tsdaodao/base";
import React from "react";
import { BankCardList } from "./BankCard";
import { BankCard, ListItem } from "@tsdaodao/base";
import { RouteContextConfig } from "@tsdaodao/base";

export default class BankCardModule implements IModule {
    id(): string {
        return "BankCardModule";
    }

    init(): void {
        console.log("【BankCardModule】初始化");

        WKApp.route.register("/bankcard/list", (param: any): JSX.Element => {
            return <BankCardList />;
        });

        WKApp.route.register("/bankcard/edit", (param: any): JSX.Element => {
            const bankCard = param?.bankCard as BankCard | undefined;
            const BankCardEditPage = require("./BankCard/BankCardEdit").BankCardEditPage;
            return <BankCardEditPage bankCard={bankCard} />;
        });

        WKApp.shared.userInfoRegister(
            "userinfo.bankcard",
            (context: any) => {
                const routeData = context?.routeData?.();
                if (!routeData?.isSelf) {
                    return undefined;
                }
                return new Section({
                    rows: [
                        new Row({
                            cell: ListItem,
                            properties: {
                                title: "银行卡",
                                onClick: () => {
                                    WKApp.routeLeft.push(<BankCardList />);
                                },
                            },
                        }),
                    ],
                });
            },
            4000
        );
    }
}
