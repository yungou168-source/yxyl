import { WKApp } from "@tsdaodao/base";
import { IModule } from "@tsdaodao/base";
import React from "react";
import { BillListPage } from "./Bill/BillList";

export default class BillModule implements IModule {
    id(): string {
        return "BillModule";
    }

    init(): void {
        console.log("【BillModule】初始化");

        WKApp.route.register("/bill/list", (param: any): JSX.Element => {
            return <BillListPage />;
        });
    }
}
