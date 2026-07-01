import { WKApp, BankCard, ProviderListener } from "@tsdaodao/base";
import { Toast } from "@douyinfe/semi-ui";

export class BankCardListVM extends ProviderListener {
    private _bankCards: BankCard[] = [];
    private _loading: boolean = false;

    get bankCards(): BankCard[] {
        return this._bankCards;
    }

    get loading(): boolean {
        return this._loading;
    }

    async loadBankCards() {
        this._loading = true;
        this.notifyListener();
        try {
            this._bankCards = await WKApp.dataSource.bankCardDataSource.bankCardList();
        } catch (err: any) {
            Toast.error(err?.msg || err?.message || String(err) || "加载银行卡列表失败");
        } finally {
            this._loading = false;
            this.notifyListener();
        }
    }

    async deleteBankCard(bankCard: BankCard) {
        try {
            await WKApp.dataSource.bankCardDataSource.bankCardDelete(bankCard.id);
            Toast.success("删除成功");
            await this.loadBankCards();
        } catch (err: any) {
            Toast.error(err?.msg || err?.message || String(err) || "删除失败");
        }
    }

    async setDefaultBankCard(bankCard: BankCard) {
        if (bankCard.isDefault) {
            return;
        }
        try {
            await WKApp.dataSource.bankCardDataSource.bankCardSetDefault(bankCard.id);
            Toast.success("设置成功");
            await this.loadBankCards();
        } catch (err: any) {
            Toast.error(err?.msg || err?.message || String(err) || "设置失败");
        }
    }
}
