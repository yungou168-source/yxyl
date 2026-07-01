import { WKApp, Menus, ThemeMode, MeInfo } from "@tsdaodao/base";
import { WKAvatar } from "@tsdaodao/base";
import { Channel, ChannelTypePerson } from "wukongimjssdk";
import classnames from "classnames";
import React from "react";
import { Component } from "react";
import MainVM, { VersionInfo } from "./vm";
import SignalModule from "./components/SignalModule";
import "./tab_normal_screen.css";
import { Badge, Modal, Toast, Progress, Button } from "@douyinfe/semi-ui";

export interface TabNormalScreenProps {
  vm: MainVM;
}

interface TabNormalScreenState {
  minimizeToTray: boolean;
}

export class TabNormalScreen extends Component<TabNormalScreenProps, TabNormalScreenState> {
  state: TabNormalScreenState = {
    minimizeToTray: true,
  };

  componentDidMount() {
    WKApp.menus.setRefresh = () => {
      this.setState({});
    };
    this.loadMinimizeToTraySetting();
  }

  async loadMinimizeToTraySetting() {
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).ipc) return;
    try {
      const minimizeToTray = await (window as any).ipc.getMinimizeToTray();
      this.setState({ minimizeToTray });
    } catch (err) {
      console.error("[TabNormalScreen] 获取托盘设置失败:", err);
    }
  }

  render() {
    const { vm } = this.props;
    return (
      <div className="wk-main-sider">
        <ul className="wk-main-sider-content">
          <li
            className="wk-main-sider-avatar"
            onClick={() => {
              const uid = WKApp.loginInfo.uid;
              WKApp.apiClient
                .get(`/users/${uid}`)
                .then((data: any) => {
                  if (!data) {
                    console.warn("[TabNormalScreen] 获取用户信息失败");
                    vm.showMeInfo = true;
                    return;
                  }
                  const loginInfo = WKApp.loginInfo;
                  loginInfo.shortNo = data?.short_no ?? "";
                  loginInfo.name = data.name || "";
                  loginInfo.sex = data?.sex ?? 0;
                  loginInfo.save();

                  vm.showMeInfo = true;
                })
                .catch((err) => {
                  console.error("[TabNormalScreen] 获取用户信息异常:", err);
                  vm.showMeInfo = true;
                });
            }}
          >
            <WKAvatar
              channel={new Channel(WKApp.loginInfo.uid || "", ChannelTypePerson)}
              style={{ width: "40px", height: "40px", borderRadius: "50%" }}
              fallbackName={WKApp.loginInfo.name}
            />
          </li>
          {vm.menusList.map((menus: Menus) => {
            return (
              <li
                className={`wk-main-sider-item ${menus.id === vm.currentMenus?.id ? 'wk-main-sider-item-selected' : ''}`}
                title={menus.title}
                key={menus.id}
                onClick={() => {
                  vm.currentMenus = menus;
                  if (menus.onPress) {
                    menus.onPress();
                  } else {
                    WKApp.routeLeft.popToRoot();
                    if (menus.routePath) {
                      WKApp.route.push(menus.routePath);
                    }
                  }
                }}
              >
                {menus.badge && menus.badge > 0 ? (
                  <div className="wk-main-sider-item-badge">
                    <Badge count={menus.badge} type="danger"></Badge>
                  </div>
                ) : undefined}
                {menus.id === vm.currentMenus?.id
                  ? menus.selectedIcon
                  : menus.icon}
                <span className="wk-main-sider-item-label">{menus.title}</span>
              </li>
            );
          })}

          <li
            className="wk-main-sider-setting-box"
            onClick={() => {
              vm.settingSelected = !vm.settingSelected;
            }}
          >
            {vm.hasNewVersion ? (
              <div className="wk-main-sider-setting-badge">
                <Badge type="danger" dot>
                  {" "}
                </Badge>
              </div>
            ) : undefined}
            <div
              className={classnames(
                "wk-main-sider-setting",
                vm.settingSelected ? "collapsed" : undefined
              )}
            >
              <span className="wk-sider-setting-position-re wk-icon-bar"></span>
              <span className="wk-icon-bar"></span>
              <span className="wk-sider-setting-position-re wk-icon-bar"></span>
            </div>
          </li>

          {/* 信号模块 - 移至左下角 */}
          <li className="wk-main-sider-signal-box">
            <SignalModule ipc={(window as any).ipc} />
          </li>
        </ul>
        <ul
          className={classnames(
            "wk-sider-setting-list",
            vm.settingSelected ? "open" : undefined
          )}
        >
          <li
            onClick={() => {
              vm.settingSelected = false;
              if (WKApp.config.themeMode === ThemeMode.dark) {
                WKApp.config.themeMode = ThemeMode.light;
              } else {
                WKApp.config.themeMode = ThemeMode.dark;
              }
            }}
          >{`${WKApp.config.themeMode === ThemeMode.dark ? "关闭" : "打开"
            }黑暗模式`}</li>
          <li
            onClick={async () => {
              vm.settingSelected = false;
              if (!(window as any).__POWERED_ELECTRON__ || !(window as any).ipc) {
                Toast.warning("仅桌面端支持此功能");
                return;
              }
              const current = await (window as any).ipc.getAlwaysOnTop();
              await (window as any).ipc.setAlwaysOnTop(!current);
              Toast.success(!current ? "已开启窗口置顶" : "已关闭窗口置顶");
            }}
          >
            窗口置顶
          </li>
          <li
            onClick={async () => {
              vm.settingSelected = false;
              if (!(window as any).__POWERED_ELECTRON__ || !(window as any).ipc) {
                Toast.warning("仅桌面端支持此功能");
                return;
              }
              try {
                const next = !this.state.minimizeToTray;
                await (window as any).ipc.setMinimizeToTray(next);
                this.setState({ minimizeToTray: next });
                Toast.success(next ? "已开启关闭时最小化托盘" : "已关闭最小化托盘");
              } catch (e) {
                Toast.error("设置失败");
              }
            }}
          >
            关闭时最小化托盘
          </li>
          <li
            onClick={async () => {
              vm.settingSelected = false;
              if (!(window as any).__POWERED_ELECTRON__ || !(window as any).ipc) {
                Toast.warning("仅桌面端支持此功能");
                return;
              }
              try {
                const current = await (window as any).ipc.getAutoLaunch();
                await (window as any).ipc.setAutoLaunch(!current);
                Toast.success(!current ? "已开启开机自启" : "已关闭开机自启");
              } catch (e) {
                Toast.error("设置失败");
              }
            }}
          >
            开机自启
          </li>
          <li
            onClick={() => {
              vm.settingSelected = false;
              if ((window as any).__POWERED_ELECTRON__) {
                (window as any).ipc.send("check-update");
              } else {
                if (vm.hasNewVersion) {
                  vm.showNewVersion = true;
                } else {
                  Toast.success("已经是最新版本");
                }
              }
            }}
          >
            检查版本&nbsp;v{WKApp.config.appVersion}&nbsp;
            {vm.hasNewVersion ? <Badge dot type="danger"></Badge> : undefined}
          </li>
          <li
            onClick={() => {
              vm.settingSelected = false;
              WKApp.shared.notificationIsClose =
                !WKApp.shared.notificationIsClose;
            }}
          >
            {WKApp.shared.notificationIsClose ? "打开" : "关闭"}桌面通知
          </li>
          <li
            onClick={() => {
              vm.settingSelected = false;
              WKApp.shared.notificationSound =
                !WKApp.shared.notificationSound;
            }}
          >
            {WKApp.shared.notificationSound ? "关闭" : "打开"}消息音效
          </li>
          <li
            onClick={async () => {
              vm.settingSelected = false;
              if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
                Toast.warning("仅桌面端支持多账号功能");
                return;
              }
              try {
                const result = await (window as any).profileAPI.createNewWindow();
                if (result && result.success) {
                  Toast.success("新账号窗口已打开");
                } else if (result?.error) {
                  Toast.error(result.error);
                }
              } catch (err) {
                console.error("[TabNormalScreen] 添加账号失败:", err);
                Toast.error("添加账号失败，请重试");
              }
            }}
          >
            添加账号
          </li>
          <li
            onClick={async () => {
              vm.settingSelected = false;
              if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
                Toast.warning("仅桌面端支持此功能");
                return;
              }
              try {
                WKApp.loginInfo.logout();
                WKApp.shared.logout({ reload: false });
                await (window as any).profileAPI.logoutReload();
              } catch (err) {
                console.error("[TabNormalScreen] 退出登录失败:", err);
                WKApp.loginInfo.logout();
                WKApp.shared.logout({ reload: false });
                window.location.reload();
              }
            }}
          >
            退出登录
          </li>
        </ul>

        <Modal
          title="检测到新版本信息"
          visible={vm.showNewVersion}
          footer={null}
          onCancel={() => {
            vm.showNewVersion = false;
          }}
        >
          {vm.lastVersionInfo ? (
            <VersionCheckView lastVersion={vm.lastVersionInfo} />
          ) : undefined}
        </Modal>

        <Modal
          title="检测更新"
          visible={vm.showAppVersion}
          centered
          closeOnEsc={false}
          maskClosable={false}
          bodyStyle={{ overflow: "auto", height: 200 }}
          onCancel={() => {
            vm.showAppVersion = false;
            vm.notifyListener();
          }}
          footer={
            vm.showAppUpdateOperation ? (
              <>
                <Button
                  theme="solid"
                  type="tertiary"
                  onClick={() => {
                    vm.showAppVersion = false;
                    vm.notifyListener();
                  }}
                >
                  取消
                </Button>
                <Button
                  theme="solid"
                  type="primary"
                  onClick={() => {
                    vm.installUpdate();
                  }}
                >
                  更新
                </Button>
              </>
            ) : undefined
          }
        >
          {vm.lastVersionInfo ? (
            <div className="wk-versioncheckview">
              <div className="wk-versioncheckview-content">
                <div className="wk-versioncheckview-updateinfo">
                  <ul>
                    <li>
                      当前版本: {WKApp.config.appVersion} &nbsp;&nbsp;目标版本:{" "}
                      {vm.lastVersionInfo.appVersion}
                    </li>
                    <li>更新内容：</li>
                    <li>
                      <pre>{vm.lastVersionInfo.updateDesc}</pre>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          ) : undefined}
          {vm.showAppUpdate ? (
            <Progress
              percent={vm.appUpdateProgress}
              style={{ height: "8px" }}
              showInfo={true}
              aria-label="disk usage"
            />
          ) : undefined}
        </Modal>

        <Modal
          width={400}
          className="wk-main-sider-modal wk-main-sider-meinfo"
          footer={null}
          closeIcon={<div></div>}
          visible={vm.showMeInfo}
          mask={false}
          onCancel={() => {
            vm.showMeInfo = false;
          }}
        >
          <MeInfo
            onClose={() => {
              vm.showMeInfo = false;
            }}
          ></MeInfo>
        </Modal>
      </div>
    );
  }
}

interface VersionCheckViewProps {
  lastVersion: VersionInfo; // 最新版本
}
class VersionCheckView extends Component<VersionCheckViewProps> {
  render() {
    const { lastVersion } = this.props;
    return (
      <div className="wk-versioncheckview">
        <div className="wk-versioncheckview-content">
          <div className="wk-versioncheckview-updateinfo">
            <ul>
              <li>
                当前版本: {WKApp.config.appVersion} &nbsp;&nbsp;目标版本:{" "}
                {lastVersion.appVersion}
              </li>
              <li>更新内容：</li>
              <li>
                <pre>{lastVersion.updateDesc}</pre>
              </li>
            </ul>
          </div>
          <div className="wk-versioncheckview-tip">
            <div className="wk-versioncheckview-tip-title">更新方法：</div>
            <div className="wk-versioncheckview-tip-content">
              <ul>
                <li>
                  1. Windows系统中的某些浏览器: Ctrl + F5刷新。如Chrome谷
                  歌、Opera欧鹏、FireFox火狐浏览器等。
                </li>
                <li>2. MacOS系统的Safari浏览器: Command + Option + R刷新。</li>
                <li>
                  3. MacOS系统中的某些浏览器: Command + Shift +
                  R刷新。如Chrome谷歌、Opera欧鹏、 FireFox火狐浏览器等 。
                </li>
                <li>
                  {`4.浏览器打开"设置" -> "清理浏览数据" ->勾选"缓存的图片和
文件”(其他不勾选) -> "清理" ->刷新页面。`}
                </li>
                <li>5.若上述方法都不行，请直接清理浏览器的数据或缓存。</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
