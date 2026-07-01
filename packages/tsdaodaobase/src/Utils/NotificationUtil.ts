import { Message, Channel } from "wukongimjssdk";
import WKApp from "../App";
import WKSDK from "wukongimjssdk";

// Extend window interface for Electron APIs
declare global {
  interface Window {
    __POWERED_ELECTRON__?: boolean;
    electronNotification?: {
      show: (options: any) => Promise<boolean>;
      close: (tag: string) => Promise<void>;
      closeAll: () => Promise<void>;
      onClicked: (callback: (data: any) => void) => void;
      onActionClicked: (callback: (data: any) => void) => void;
      showCallNotification: (fromUID: string, channelInfo: any) => void;
      closeCallNotification: (fromUID: string) => void;
      closeCallNotifications: () => void;
    };
  }
}

export interface NotificationOptions {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  channel?: Channel;
  fromUid?: string;
  onClick?: () => void;
  onShow?: () => void;
  onClose?: () => void;
  timeout?: number; // Auto-close timeout in milliseconds
}

export class NotificationUtil {
  private static instance: NotificationUtil;
  private messageNotification?: Notification | null;
  private messageNotificationTimeoutId?: number;
  private _callActionCallback?: (action: "accept" | "reject", fromUID: string) => void;

  private constructor() {
    this.setupElectronActionListener();
  }

  public static getInstance(): NotificationUtil {
    if (!NotificationUtil.instance) {
      NotificationUtil.instance = new NotificationUtil();
    }
    return NotificationUtil.instance;
  }

  /** Set a callback for call notification action clicks (accept/reject). */
  public setCallActionCallback(callback: (action: "accept" | "reject", fromUID: string) => void): void {
    this._callActionCallback = callback;
  }

  private setupElectronActionListener(): void {
    if (typeof window !== "undefined" && (window as any).electronNotification?.onActionClicked) {
      (window as any).electronNotification.onActionClicked((data: any) => {
        if (data.tag?.startsWith("call-")) {
          const fromUID = data.tag.replace("call-", "");
          if (data.actionIndex === 0) {
            // "接听" button
            this._callActionCallback?.("accept", fromUID);
          } else if (data.actionIndex === 1) {
            // "拒绝" button
            this._callActionCallback?.("reject", fromUID);
          }
        }
      });
    }
  }

  /**
   * Check if notifications are supported and permitted
   */
  public isNotificationSupported(): boolean {
    return !!(window.Notification && Notification.permission !== "denied");
  }

  /**
   * Request notification permission
   */
  public async requestPermission(): Promise<NotificationPermission> {
    if (!window.Notification) {
      return "denied";
    }
    
    if (Notification.permission === "default") {
      return await Notification.requestPermission();
    }
    
    return Notification.permission;
  }

  /**
   * Get the notification icon for the channel
   */
  private getNotificationIcon(channel?: Channel): string {
    if (channel) {
      return WKApp.shared.avatarChannel(channel);
    }
    return "";
  }

  /**
   * Check if Electron native notifications are available
   */
  private isElectronNativeNotificationAvailable(): boolean {
    return !!(window.__POWERED_ELECTRON__ && window.electronNotification);
  }

  /**
   * Create a notification using the appropriate API
   * Prefers Electron native notifications when available, falls back to Web API
   */
  private async createNotification(options: NotificationOptions): Promise<Notification | null> {
    if (!this.isNotificationSupported()) {
      return null;
    }

    // Try to use Electron native notifications first
    console.log("createNotification.....1")
    if (this.isElectronNativeNotificationAvailable()) {
      try {
        const electronOptions = {
          title: options.title,
          body: options.body,
          icon: options.icon || this.getNotificationIcon(),
          tag: options.tag,
          channel: options.channel,
          fromUid: options.fromUid,
          silent: false,
          urgency: 'normal' as const,
          timeoutType: 'default' as const,
        };

        const success = await window.electronNotification!.show(electronOptions);
        console.log("options.onClick--->",options.onClick,success)
        if (success) {
          // Set up click handler for Electron notifications
          
          if (options.onClick) {
            window.electronNotification!.onClicked((data: any) => {
              if (data.tag === options.tag) {
                options.onClick!();
              }
            });
          }

          // Return a mock notification object for compatibility
          return {
            close: () => {
              if (options.tag) {
                window.electronNotification!.close(options.tag);
              }
            },
            onclick: null,
            onshow: null,
            onclose: null,
            onerror: null,
          } as any;
        }
      } catch (error) {
        console.warn('Failed to create Electron native notification, falling back to Web API:', error);
      }
    }
    console.log("createNotification.....2")
    // Fallback to Web Notification API
    const notification = new window.Notification(options.title, {
      body: options.body,
      icon: options.icon || this.getNotificationIcon(),
      lang: "zh-CN",
      tag: options.tag,
    });

    // Set up event handlers
    if (options.onClick) {
      notification.onclick = options.onClick;
    }

    if (options.onShow) {
      notification.onshow = options.onShow;
    }

    if (options.onClose) {
      notification.onclose = options.onClose;
    }

    // Set up auto-close timeout if specified
    if (options.timeout && options.timeout > 0) {
      setTimeout(() => {
        notification.close();
      }, options.timeout);
    }

    return notification;
  }

  /**
   * Close any existing message notification
   */
  private closeExistingMessageNotification(): void {
    if (this.messageNotification) {
      if (this.messageNotificationTimeoutId) {
        clearTimeout(this.messageNotificationTimeoutId);
        this.messageNotificationTimeoutId = undefined;
      }
      this.messageNotification.close();
      this.messageNotification = undefined;
    }
  }

  /**
   * Send a message notification
   */
  public async sendMessageNotification(message: Message, description?: string): Promise<void> {
    let channelInfo = WKSDK.shared().channelManager.getChannelInfo(message.channel);

    // Check if channel is muted
    if (channelInfo && channelInfo.mute) {
      return;
    }

    // Check if message should show red dot
    if (!message.header.reddot) {
      return;
    }

    // Check if description is provided
    if (description == undefined || description === "") {
      return;
    }

    // Check if message should persist
    if (message.header.noPersist) {
      return;
    }

    // ─── Electron 原生桌面通知 ─────────────────────────────
    if (this.isElectronNativeNotificationAvailable()) {
      try {
        const electronOptions = {
          title: channelInfo ? channelInfo.orgData.displayName : "通知",
          body: description,
          icon: this.getNotificationIcon(message.channel),
          tag: `msg-${message.channel.channelID}:${message.channel.channelType}`,
          channel: message.channel,
          fromUid: message.fromUID,
          silent: false,
          urgency: 'normal' as const,
          timeoutType: 'default' as const,
        };
        const success = await window.electronNotification!.show(electronOptions);
        if (success) {
          // 通知点击 → 跳转到会话
          window.electronNotification!.onClicked?.((data: any) => {
            window.focus();
            WKApp.endpoints.showConversation(message.channel);
          });
          return;
        }
      } catch (error) {
        console.warn('[NotificationUtil] Electron native notification failed, falling back to web API:', error);
      }
    }

    // ─── Web Notification API ─────────────────────────────────
    // Close any existing notification
    this.closeExistingMessageNotification();
    this.messageNotification = await this.createNotification({
      title: channelInfo ? channelInfo.orgData.displayName : "通知",
      body: description,
      channel: message.channel,
      fromUid: message.fromUID,
      tag: "message",
      icon: this.getNotificationIcon(message.channel),
      onClick: () => {
        console.log("点击通知");
        this.messageNotification?.close();
        window.focus();
        WKApp.endpoints.showConversation(message.channel);
      },
      onShow: () => {
        console.log("显示通知");
      },
      onClose: () => {
        console.log("通知关闭");
      },
      timeout: 5000, // 5 seconds auto-close
    });

    // Store timeout ID for cleanup
    if (this.messageNotification) {
      this.messageNotificationTimeoutId = window.setTimeout(() => {
        this.messageNotification?.close();
      }, 5000);
    }
  }

  /**
   * Send a call notification (with native action buttons on Electron)
   */
  public async sendCallNotification(fromUID: string, channelInfo: any, callType?: string): Promise<Notification | null> {
    const channel = new Channel(fromUID, 1); // ChannelTypePerson = 1

    // Prefer Electron native notification with action buttons when available
    if (this.isElectronNativeNotificationAvailable()) {
      try {
        window.electronNotification!.showCallNotification(fromUID, {
          title: channelInfo?.title || "陌生人",
          orgData: { displayName: channelInfo?.title || "陌生人" },
        });
        // Track the active call notification
        this.callNotification = {
          close: () => {
            if (window.electronNotification) {
              window.electronNotification.closeCallNotification(fromUID);
            }
          },
        } as any;
        return this.callNotification;
      } catch (e) {
        console.warn("[NotificationUtil] Electron call notification failed, falling back to web API:", e);
      }
    }

    // Fallback to web Notification API
    if (!this.isNotificationSupported()) {
      return null;
    }

    this.callNotification = await this.createNotification({
      title: channelInfo ? channelInfo.orgData?.displayName : "通知",
      body: `${channelInfo?.title || "有人"}正在呼叫您`,
      channel: channel,
      fromUid: fromUID,
      tag: "call",
      onClick: () => {
        this.callNotification?.close();
        window.focus();
        WKApp.endpoints.showConversation(channel);
      },
      onClose: () => {
        console.log("通知关闭");
      },
    });

    return this.callNotification;
  }

  /**
   * Send a generic notification
   */
  public async sendGenericNotification(options: NotificationOptions): Promise<Notification | null> {
    return await this.createNotification({
      ...options,
      icon: options.icon || this.getNotificationIcon(),
    });
  }

  /**
   * Close all notifications
   */
  public closeAllNotifications(): void {
    this.closeExistingMessageNotification();
    if (this.callNotification) {
      this.callNotification.close();
      this.callNotification = undefined;
    }
  }

  // Call notification instance
  private callNotification?: Notification | null;
}

// Export singleton instance
export const notificationUtil = NotificationUtil.getInstance();
