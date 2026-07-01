/**
 * AccountSwitcher - 账号切换器组件
 *
 * 显示已保存账号列表，支持切换账号、退出账号、新建账号。
 * 由主进程发送 "show-account-switcher" 消息触发显示。
 */

import React, { useState, useEffect } from 'react';
import { Modal, Button, Avatar, Spin, Toast } from '@douyinfe/semi-ui';
import { WKApp } from "@tsdaodao/base";

interface ProfileInfo {
  uid: string;
  name?: string;
  avatar?: string;
  lastLoginAt: number;
  token?: string;
  shortNo?: string;
}

interface AccountSwitcherProps {
  visible: boolean;
  onClose: () => void;
}

export const AccountSwitcher: React.FC<AccountSwitcherProps> = ({ visible, onClose }) => {
  const [profiles, setProfiles] = useState<ProfileInfo[]>([]);
  const [currentUid, setCurrentUid] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (visible) {
      loadProfiles();
    }
  }, [visible]);

  const loadProfiles = async () => {
    // 非 Electron 环境跳过
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
      console.warn("[AccountSwitcher] Not in Electron environment, skip loading profiles");
      setProfiles([]);
      setCurrentUid(undefined);
      return;
    }
    try {
      setLoading(true);
      const [list, uid] = await Promise.all([
        (window as any).profileAPI.list().catch((err: any) => {
          console.error("[AccountSwitcher] list failed:", err);
          return [];
        }),
        (window as any).profileAPI.getCurrentUid().catch((err: any) => {
          console.error("[AccountSwitcher] getCurrentUid failed:", err);
          return undefined;
        }),
      ]);
      setProfiles(list || []);
      setCurrentUid(uid);
    } catch (err) {
      console.error("[AccountSwitcher] loadProfiles failed:", err);
    } finally {
      setLoading(false);
    }
  };

  /** 切换到其他账号 */
  const handleSwitchAccount = async (uid: string) => {
    if (uid === currentUid) {
      onClose();
      return;
    }
    // 非 Electron 环境跳过
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
      console.warn("[AccountSwitcher] Not in Electron environment");
      return;
    }
    try {
      setSwitching(true);
      console.log(`[AccountSwitcher] Switching to account: ${uid}`);
      const result = await (window as any).profileAPI.switchAccount(uid);
      // switchAccount 在 main process handler 返回 { success, error }，但 preload 签名返回 Promise<boolean>
      // 兼容两种类型
      const success = typeof result === 'boolean' ? result : (result as any)?.success;
      const error = (result as any)?.error;
      if (!success) {
        console.error("[AccountSwitcher] Switch account failed:", error);
        Toast.error(error || "切换账号失败");
        setSwitching(false);
      }
    } catch (err) {
      console.error("[AccountSwitcher] switchAccount error:", err);
      setSwitching(false);
    }
  };

  /** 退出当前账号 */
  const handleLogout = async () => {
    // 非 Electron 环境跳过
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
      console.warn("[AccountSwitcher] Not in Electron environment");
      return;
    }
    try {
      setSwitching(true);
      // 先清除渲染进程本地登录态
      WKApp.loginInfo.logout();
      WKApp.shared.logout({ reload: false });
      // logoutReload：清除主进程的 login_info.json，然后重新加载当前窗口
      const result = await (window as any).profileAPI.logoutReload().catch((err: any) => {
        console.error("[AccountSwitcher] logoutReload failed:", err);
        return { success: false, error: "退出失败" };
      });
      if (!result || !result.success) {
        console.error("[AccountSwitcher] logoutReload failed:", result?.error);
        Toast.error(result?.error || "退出失败");
        setSwitching(false);
      }
    } catch (err) {
      console.error("[AccountSwitcher] logout error:", err);
      Toast.error("退出失败");
      setSwitching(false);
    }
  };

  /** 新建账号 */
  const handleCreateNewAccount = async () => {
    // 非 Electron 环境跳过
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
      console.warn("[AccountSwitcher] Not in Electron environment");
      return;
    }
    try {
      console.log("[AccountSwitcher] Creating new account window");
      const result = await (window as any).profileAPI.createNewWindow();
      if (!result.success) {
        Toast.error(result.error || "新建窗口失败");
        return;
      }
      onClose();
    } catch (err) {
      console.error("[AccountSwitcher] createNewWindow error:", err);
    }
  };

  const formatLastLogin = (timestamp: number): string => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days === 0) return '今天';
    if (days === 1) return '昨天';
    if (days < 7) return `${days}天前`;
    return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  const getDisplayName = (profile: ProfileInfo): string => {
    return profile.name || profile.shortNo || profile.uid || '未知账号';
  };

  const getAvatarFallback = (profile: ProfileInfo): string => {
    const name = getDisplayName(profile);
    return name.length > 0 ? name.charAt(0).toUpperCase() : '?';
  };

  return (
    <Modal
      visible={visible}
      onCancel={onClose}
      footer={null}
      width={400}
      centered
      closable
      title="切换账号"
      className="account-switcher-modal"
    >
      <div style={{ minHeight: 200 }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
            <Spin />
          </div>
        ) : (
          <>
            {/* 账号列表 */}
            <div style={{ marginBottom: 16 }}>
              {profiles.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#999', padding: '20px 0' }}>
                  暂无已保存账号
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {profiles.map((profile) => {
                    const isCurrent = profile.uid === currentUid;
                    return (
                      <div
                        key={profile.uid}
                        onClick={() => !switching && handleSwitchAccount(profile.uid)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '12px 16px',
                          borderRadius: 8,
                          background: isCurrent ? '#FFF5F5' : '#fafafa',
                          border: isCurrent ? '1px solid #E46342' : '1px solid #eee',
                          cursor: switching ? 'not-allowed' : 'pointer',
                          transition: 'all 0.2s',
                          opacity: switching ? 0.6 : 1,
                        }}
                      >
                        <Avatar
                          size="small"
                          src={profile.avatar || undefined}
                          onError={() => {
                            // 头像加载失败时，Avatar 会自动显示 children
                            console.log(`[AccountSwitcher] Avatar load failed for uid=${profile.uid}, showing fallback`);
                          }}
                          style={{ marginRight: 12, background: '#E46342', color: '#fff' }}
                        >
                          {getAvatarFallback(profile)}
                        </Avatar>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontWeight: 500, color: '#333', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {getDisplayName(profile)}
                            </span>
                            {isCurrent && (
                              <span style={{ fontSize: 12, color: '#E46342', background: '#FFF0ED', padding: '2px 8px', borderRadius: 10 }}>
                                当前
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 12, color: '#999', marginTop: 2 }}>
                            {profile.shortNo ? `短号: ${profile.shortNo}` : formatLastLogin(profile.lastLoginAt)}
                          </div>
                        </div>
                        {isCurrent && !switching && (
                          <Button
                            type="danger"
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLogout();
                            }}
                          >
                            退出
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 底部按钮 */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Button
                type="primary"
                theme="solid"
                onClick={handleCreateNewAccount}
                disabled={switching}
              >
                + 添加新账号
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
