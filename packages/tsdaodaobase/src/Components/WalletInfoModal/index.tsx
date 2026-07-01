import React, { Component } from "react";
import { Spin } from "@douyinfe/semi-ui";
import WKApp from "../../App";
import "./index.css";

interface WalletInfoModalProps {
  uid: string;
}

interface WalletInfo {
  balance: string;
  frozen_balance: string;
  wallet_balance: string;
  points: string;
}

export default class WalletInfoModal extends Component<WalletInfoModalProps> {
  state = {
    loading: false,
    info: null as WalletInfo | null,
    error: "" as string,
  };

  componentDidMount() {
    this.loadWalletInfo();
  }

  async loadWalletInfo() {
    this.setState({ loading: true, error: "" });
    try {
      const resp: any = await WKApp.apiClient.get(`user/balance`, {
        param: { uid: this.props.uid },
      });
      if (resp) {
        this.setState({ info: resp, loading: false });
      } else {
        this.setState({ info: null, loading: false });
      }
    } catch (err: any) {
      this.setState({ error: err.msg || "加载余额信息失败", loading: false });
    }
  }

  private formatBalance(value: string | undefined): string {
    if (!value) return "0.00";
    return parseFloat(value).toFixed(2);
  }

  render() {
    const { loading, info, error } = this.state;

    return (
      <div className="wk-walletinfo-modal">
        <div className="wk-walletinfo-header">
          <div className="wk-walletinfo-title">账户余额</div>
        </div>
        <div className="wk-walletinfo-content">
          {loading ? (
            <div className="wk-walletinfo-loading">
              <Spin></Spin>
            </div>
          ) : error ? (
            <div className="wk-walletinfo-error">{error}</div>
          ) : info ? (
            <div className="wk-walletinfo-list">
              <div className="wk-walletinfo-item">
                <span className="wk-walletinfo-label">可用余额</span>
                <span className="wk-walletinfo-value">
                  ¥{this.formatBalance(info.balance)}
                </span>
              </div>
              <div className="wk-walletinfo-item">
                <span className="wk-walletinfo-label">冻结金额</span>
                <span className="wk-walletinfo-value wk-walletinfo-frozen">
                  ¥{this.formatBalance(info.frozen_balance)}
                </span>
              </div>
              <div className="wk-walletinfo-item">
                <span className="wk-walletinfo-label">钱包余额</span>
                <span className="wk-walletinfo-value">
                  ¥{this.formatBalance(info.wallet_balance)}
                </span>
              </div>
              <div className="wk-walletinfo-item">
                <span className="wk-walletinfo-label">积分</span>
                <span className="wk-walletinfo-value">
                  {info.points || "0"}
                </span>
              </div>
            </div>
          ) : (
            <div className="wk-walletinfo-empty">暂无余额信息</div>
          )}
        </div>
      </div>
    );
  }
}
