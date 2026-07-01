import {
  Channel,
  ChannelTypePerson,
  WKSDK,
  Message,
  MessageContentType,
  ConversationAction,
  ChannelTypeGroup,
  ChannelInfo,
  CMDContent,
  MessageText,
  Subscriber,
} from "wukongimjssdk";
import React, { ElementType } from "react";
import { Howl, Howler } from "howler";
import WKApp, { FriendApply, FriendApplyState, ThemeMode } from "./App";
import { Menus } from "./Service/Menus";
import ChannelQRCode from "./Components/ChannelQRCode";
import SendLimitSetting from "./Components/SendLimitSetting";
import MuteDurationModal from "./Components/MuteDurationModal";
import MemberSendLimitSetting from "./Components/MemberSendLimitSetting";
import { ChannelSettingRouteData } from "./Components/ChannelSetting/context";
import { IndexTableItem } from "./Components/IndexTable";
import { InputEdit } from "./Components/InputEdit";
import {
  ListItem,
  ListItemButton,
  ListItemButtonType,
  ListItemIcon,
  ListItemMuliteLine,
  ListItemMuliteLineWithAction,
  ListItemSwitch,
  ListItemSwitchContext,
  ListItemTextLink,
  ListItemTip,
} from "./Components/ListItem";
import { Subscribers } from "./Components/Subscribers";
import UserSelect, { ContactsSelect } from "./Components/UserSelect";
import { Card, CardCell } from "./Messages/Card";
import { GifCell, GifContent } from "./Messages/Gif";
import { HistorySplitCell, HistorySplitContent } from "./Messages/HistorySplit";
import { ImageCell, ImageContent } from "./Messages/Image";
import { JoinOrganizationCell, JoinOrganizationContent } from "./Messages/JoinOrganization";
import {
  SignalMessageCell,
  SignalMessageContent,
} from "./Messages/SignalMessage/signalmessage";
import { SystemCell } from "./Messages/System";
import { TextCell } from "./Messages/Text";
import { TimeCell } from "./Messages/Time";
import { UnknownCell } from "./Messages/Unknown";
import { UnsupportCell, UnsupportContent } from "./Messages/Unsupport";
import {
  ChannelTypeCustomerService,
  EndpointCategory,
  EndpointID,
  GroupRole,
  MessageContentTypeConst,
  unsupportMessageTypes,
  UserRelation,
} from "./Service/Const";
import RouteContext, {
  FinishButtonContext,
  RouteContextConfig,
} from "./Service/Context";
import { ChannelField } from "./Service/DataSource/DataSource";
import { IModule } from "./Service/Module";
import { Row, Section } from "./Service/Section";
import { VoiceCell, VoiceContent } from "./Messages/Voice";
import { VideoCell, VideoContent } from "./Messages/Video";
import { FileCell, FileContent } from "./Messages/File";
import { TypingCell } from "./Messages/Typing";
import { LottieSticker, LottieStickerCell } from "./Messages/LottieSticker";
import { LocationCell, LocationContent } from "./Messages/Location";
import { Toast } from "@douyinfe/semi-ui";
import { ChannelSettingManager } from "./Service/ChannelSetting";
import { DefaultEmojiService } from "./Service/EmojiService";
import IconClick from "./Components/IconClick";
import EmojiToolbar from "./Components/EmojiToolbar";
import MergeforwardContent, { MergeforwardCell } from "./Messages/Mergeforward";
import { UserInfoRouteData } from "./Components/UserInfo/vm";
import { IconAlertCircle } from "@douyinfe/semi-icons";
import { TypingManager } from "./Service/TypingManager";
import APIClient from "./Service/APIClient";
import { ChannelAvatar } from "./Components/ChannelAvatar";
import { ScreenshotCell, ScreenshotContent } from "./Messages/Screenshot";
import ImageToolbar from "./Components/ImageToolbar";
import { ProhibitwordsService } from "./Service/ProhibitwordsService";
import { SubscriberList } from "./Components/Subscribers/list";
import GlobalSearch from "./Components/GlobalSearch";
import { handleGlobalSearchClick } from "./Pages/Chat/vm";
import { ApproveGroupMemberCell } from "./Messages/ApproveGroupMember";
import { RichTextContent, RichTextCell } from "./Messages/RichText";
import { notificationUtil } from "./Utils/NotificationUtil";
import { RTCMessageHandler } from "./Service/RTC/RTCMessageHandler";
import { RTCCell } from "./Messages/RTCCell/index";
import DeviceInfoModal from "./Components/DeviceInfoModal";
import WalletInfoModal from "./Components/WalletInfoModal";

export default class BaseModule implements IModule {
  messageTone?: Howl;

  id(): string {
    return "base";
  }
  init(): void {

    APIClient.shared.logoutCallback = () => {
      // Only trigger logout if user actually has a token (i.e., was previously logged in).
      // Prevents infinite reload loops when unauthenticated requests (e.g., from LandingPage,
      // WalletProvider, or WalletModule hooks) fail with 401.
      if (WKApp.loginInfo.token && WKApp.loginInfo.token !== "") {
        WKApp.shared.logout();
      }
    };

    WKApp.endpointManager.setMethod(
      EndpointID.emojiService,
      () => DefaultEmojiService.shared
    );

    // 注册侧边栏菜单
    WKApp.menus.register("conversation", () => {
      return new Menus(
        "conversation",
        "/conversation",
        "会话",
        <img src={require("./assets/conversation.png")} alt="" />,
        <img src={require("./assets/conversation_selected.png")} alt="" />
      );
    }, 1);

    WKApp.menus.register("contacts", () => {
      return new Menus(
        "contacts",
        "/contacts",
        "联系人",
        <img src={require("./assets/contacts.png")} alt="" />,
        <img src={require("./assets/contacts_selected.png")} alt="" />
      );
    }, 2);

    // 注册路由
    WKApp.route.register("/conversation", () => {
      const ChatPage = require("./Pages/Chat").default;
      return <ChatPage />;
    });

    WKApp.route.register("/contacts", () => {
      const { ContactsList } = require("@tsdaodao/contacts");
      return <ContactsList />;
    });

    WKApp.messageManager.registerMessageFactor(
      (contentType: number): ElementType | undefined => {
        switch (contentType) {
          case MessageContentType.text: // 文本消息
            return TextCell;
          case MessageContentType.image: // 图片消息
            return ImageCell;
          case MessageContentTypeConst.card: // 名片
            return CardCell;
          case MessageContentTypeConst.gif: // gif
            return GifCell;
          case MessageContentTypeConst.voice: // 语音
            return VoiceCell;
          case MessageContentTypeConst.mergeForward: // 合并转发
            return MergeforwardCell;
          case MessageContentTypeConst.joinOrganization: // 加入组织
            return JoinOrganizationCell;
          case MessageContentTypeConst.smallVideo: // 小视频
            return VideoCell;
          case MessageContentTypeConst.file: // 文件
            return FileCell;
          case MessageContentTypeConst.historySplit: // 历史消息风格线
            return HistorySplitCell;
          case MessageContentTypeConst.time: // 时间消息
            return TimeCell;
          case MessageContentTypeConst.typing: // 输入中...
            return TypingCell;
          case MessageContentTypeConst.lottieSticker: // 动图
          case MessageContentTypeConst.lottieEmojiSticker:
            return LottieStickerCell;
          case MessageContentTypeConst.location: // 定位
            return LocationCell;
          case MessageContentTypeConst.screenshot:
            return ScreenshotCell;
          case MessageContentTypeConst.richText:
            return RichTextCell;
          case MessageContentType.signalMessage: // 端对端加密错误消息
          case MessageContentTypeConst.approveGroupMember: // 审批群成员
            return ApproveGroupMemberCell;
          case 98:
            return SignalMessageCell;
          case MessageContentTypeConst.rtcReceived:
          case MessageContentTypeConst.rtcAccept:
          case MessageContentTypeConst.rtcRefuse:
          case MessageContentTypeConst.rtcHangup:
          case MessageContentTypeConst.rtcCancel:
          case MessageContentTypeConst.rtcMissed:
          case MessageContentTypeConst.rtcResult:
          case MessageContentTypeConst.rtcSwitchToVideo:
          case MessageContentTypeConst.rtcSwitchToVideoReply:
          case MessageContentTypeConst.rtcSwitchToAudio:
            return RTCCell;
          default:
            if (contentType <= 2000 && contentType >= 1000) {
              return SystemCell;
            }
        }
      }
    );

    WKSDK.shared().register(MessageContentType.image, () => new ImageContent()); // 图片

    WKSDK.shared().register(MessageContentTypeConst.card, () => new Card()); // 名片
    WKSDK.shared().register(
      MessageContentTypeConst.gif,
      () => new GifContent()
    ); // gif动图
    WKSDK.shared().register(
      MessageContentTypeConst.voice,
      () => new VoiceContent()
    ); // 语音正文
    WKSDK.shared().register(
      MessageContentTypeConst.smallVideo,
      () => new VideoContent()
    ); // 视频正文
    WKSDK.shared().register(
      MessageContentTypeConst.historySplit,
      () => new HistorySplitContent()
    ); // 历史分割线
    WKSDK.shared().register(
      MessageContentTypeConst.location,
      () => new LocationContent()
    ); // 定位
    WKSDK.shared().register(
      MessageContentTypeConst.lottieSticker,
      () => new LottieSticker()
    ); // 动图
    WKSDK.shared().register(
      MessageContentTypeConst.lottieEmojiSticker,
      () => new LottieSticker()
    ); // 动图
    WKSDK.shared().register(
      MessageContentTypeConst.mergeForward,
      () => new MergeforwardContent()
    ); // 合并转发
    WKSDK.shared().register(
      MessageContentTypeConst.richText,
      () => new RichTextContent()
    );
    WKSDK.shared().register(
      MessageContentTypeConst.screenshot,
      () => new ScreenshotContent()
    );
    // 加入组织
    WKSDK.shared().register(
      MessageContentTypeConst.joinOrganization,
      () => new JoinOrganizationContent()
    );

    // 未知消息
    WKApp.messageManager.registerCell(
      MessageContentType.unknown,
      (): ElementType => {
        return UnknownCell;
      }
    );

    // 不支持的消息
    for (const unsupportMessageType of unsupportMessageTypes) {
      WKSDK.shared().register(
        unsupportMessageType,
        () => new UnsupportContent()
      );
      WKApp.messageManager.registerCell(
        unsupportMessageType,
        (): ElementType => {
          return UnsupportCell;
        }
      );
    }

    RTCMessageHandler.shared.register();
    notificationUtil.setCallActionCallback((action, fromUID) => {
      const RTCService = require("./Service/RTC/RTCService").RTCService;
      if (action === "accept") {
        RTCService.shared.accept();
      } else if (action === "reject") {
        RTCService.shared.refuse();
      }
    });

    WKSDK.shared().chatManager.addCMDListener((message: Message) => {
      console.log("收到CMD->", message);
      const cmdContent = message.content as CMDContent;
      const param = cmdContent.param;

      if (cmdContent.cmd === "channelUpdate") {
        // 频道信息更新
        WKSDK.shared().channelManager.fetchChannelInfo(
          new Channel(param.channel_id, param.channel_type)
        );
      } else if (cmdContent.cmd === "typing") {
        TypingManager.shared.addTyping(
          new Channel(
            cmdContent.param.channel_id,
            cmdContent.param.channel_type
          ),
          cmdContent.param.from_uid,
          cmdContent.param.from_name
        );
      } else if (cmdContent.cmd === "groupAvatarUpdate") {
        // 改变群头像缓存
        WKApp.shared.changeChannelAvatarTag(new Channel(param.group_no, ChannelTypeGroup));
        // 通过触发channelInfoListener来更新UI
        WKSDK.shared().channelManager.fetchChannelInfo(
          new Channel(param.group_no, ChannelTypeGroup)
        );
      } else if (cmdContent.cmd === "unreadClear") {
        // 清除最近会话未读数量
        const channel = new Channel(param.channel_id, param.channel_type);
        const conversation =
          WKSDK.shared().conversationManager.findConversation(channel);
        let unread = 0;
        if (param.unread > 0) {
          unread = param.unread;
        }
        if (conversation) {
          conversation.unread = unread;
          WKSDK.shared().conversationManager.notifyConversationListeners(
            conversation,
            ConversationAction.update
          );
        }
      } else if (cmdContent.cmd === "conversationDeleted") {
        // 最近会话删除
        const channel = new Channel(param.channel_id, param.channel_type);
        WKSDK.shared().conversationManager.removeConversation(channel);
      } else if (cmdContent.cmd === "friendRequest") {
        // 好友申请
        const friendApply = new FriendApply();
        friendApply.uid = param.apply_uid;
        friendApply.to_name = param.apply_name;
        friendApply.status = FriendApplyState.apply;
        friendApply.remark = param.remark;
        friendApply.token = param.token;
        friendApply.unread = true;
        friendApply.createdAt = message.timestamp;
        WKApp.shared.addFriendApply(friendApply);
        WKApp.shared.setFriendApplysUnreadCount();
        this.tipsAudio();
      } else if (cmdContent.cmd === "friendAccept") {
        // 接受好友申请
        const toUID = param.to_uid;
        if (!toUID || toUID === "") {
          return;
        }
        if (param.from_uid) {
          WKSDK.shared().channelManager.fetchChannelInfo(
            new Channel(param.from_uid, ChannelTypePerson)
          );
        }

        WKApp.dataSource.contactsSync(); // 同步联系人
        WKApp.mittBus.emit("friend-accepted"); // 通知联系人列表刷新

        // 刷新联系人列表 UI（显示新好友）
        ContactsListManager.shared.refreshList();

        const friendApplys = WKApp.shared.getFriendApplys();
        if (friendApplys && friendApplys.length > 0) {
          for (const friendApply of friendApplys) {
            if (toUID === friendApply.uid) {
              friendApply.unread = false;
              friendApply.status = FriendApplyState.accepted;
              WKApp.shared.updateFriendApply(friendApply);
              WKApp.endpointManager.invokes(
                EndpointCategory.friendApplyDataChange
              );
              break;
            }
          }
        }
      } else if (cmdContent.cmd === "friendDeleted") {
        WKApp.dataSource.contactsSync(); // 同步联系人
      } else if (cmdContent.cmd === "memberUpdate") {
        // 成员更新
        const channel = new Channel(
          cmdContent.param.group_no,
          ChannelTypeGroup
        );
        WKSDK.shared().channelManager.syncSubscribes(channel);
      } else if (cmdContent.cmd === "onlineStatus") {
        // 好友在线状态改变
        const channel = new Channel(cmdContent.param.uid, ChannelTypePerson);
        const online = param.online === 1;
        const onlineChannelInfo =
          WKSDK.shared().channelManager.getChannelInfo(channel);
        if (onlineChannelInfo) {
          onlineChannelInfo.online = online;
          if (!online) {
            onlineChannelInfo.lastOffline = new Date().getTime() / 1000;
          }
          WKSDK.shared().channelManager.notifyListeners(onlineChannelInfo);
        } else {
          WKSDK.shared().channelManager.fetchChannelInfo(channel);
        }
      } else if (cmdContent.cmd === "syncConversationExtra") {
        // 同步最近会话扩展
        WKSDK.shared().conversationManager.syncExtra();
      } else if (cmdContent.cmd === "syncReminders") {
        // 同步提醒项
        WKSDK.shared().reminderManager.sync();
      } else if (cmdContent.cmd === "messageRevoke") {
        // 消息撤回
        const channel = message.channel;
        const messageID = param.message_id;
        let conversation =
          WKSDK.shared().conversationManager.findConversation(channel);
        if (
          conversation &&
          conversation.lastMessage &&
          conversation.lastMessage?.messageID === messageID
        ) {
          conversation.lastMessage.remoteExtra.revoke = true;
          conversation.lastMessage.remoteExtra.revoker = message.fromUID;
          WKSDK.shared().conversationManager.notifyConversationListeners(
            conversation,
            ConversationAction.update
          );
        }
      } else if (cmdContent.cmd === "userAvatarUpdate") { // 用户头像更新
        WKApp.shared.changeChannelAvatarTag(new Channel(param.uid, ChannelTypePerson));
        WKApp.dataSource.notifyContactsChange();
      }
    });

    WKSDK.shared().chatManager.addMessageListener((message: Message) => {
      console.log("收到消息->", message);
      if (TypingManager.shared.hasTyping(message.channel)) {
        TypingManager.shared.removeTyping(message.channel);
      }
      switch (message.contentType) {
        case MessageContentTypeConst.channelUpdate:
          WKSDK.shared().channelManager.fetchChannelInfo(message.channel);
          break;
        case MessageContentTypeConst.addMembers:
        case MessageContentTypeConst.removeMembers:
          WKSDK.shared().channelManager.syncSubscribes(message.channel);
          break;
      }

      if (this.allowNotify(message)) {
        let from = "";
        if (message.channel.channelType === ChannelTypeGroup) {
          const fromChannelInfo = WKSDK.shared().channelManager.getChannelInfo(
            new Channel(message.fromUID, ChannelTypePerson)
          );
          if (fromChannelInfo) {
            from = `${fromChannelInfo?.orgData.displayName}: `;
          }
        }
        this.sendNotification(
          message,
          `${from}${message.content.conversationDigest}`
        );
        this.tipsAudio();
      }
    });

    WKSDK.shared().channelManager.addListener((channelInfo: ChannelInfo) => {
      if (channelInfo.channel.channelType === ChannelTypePerson) {
        if (WKApp.loginInfo.uid === channelInfo.channel.channelID) {
          WKApp.loginInfo.name = channelInfo.title;
          WKApp.loginInfo.shortNo = channelInfo.orgData?.short_no ?? "";
          WKApp.loginInfo.sex = channelInfo.orgData?.sex ?? 0;
          WKApp.loginInfo.save();
        }
      }
    });

    this.registerChatMenus(); // 注册开始菜单

    this.registerUserInfo(); // 注册用户资料功能

    this.registerChannelSettings(); // 注册频道设置功能
    this.registerMessageContextMenus(); // 注册消息上下文菜单

    this.registerChatToolbars(); // 注册聊天工具栏
  }

  tipsAudio() {
    // 检查音效开关
    if (!WKApp.shared.notificationSound) {
      return;
    }
    Howler.autoUnlock = false;
    if (!this.messageTone) {
      this.messageTone = new Howl({
        src: require("./assets/msg-tip.mp3"),
      });
      this.messageTone.play();
    } else {
      this.messageTone.play();
    }
  }

  allowNotify(message: Message) {
    if (WKApp.shared.notificationIsClose) {
      // 用户关闭了通知
      return false;
    }
    if (WKSDK.shared().isSystemMessage(message.contentType)) {
      // 系统消息不发通知
      return false;
    }
    if (message.fromUID === WKApp.loginInfo.uid) {
      // 自己发的消息不发通知
      return false;
    }

    return true;
  }

  async sendNotification(message: Message, description?: string) {
    await notificationUtil.sendMessageNotification(message, description);
  }

  registerChatToolbars() {
    WKApp.endpoints.registerChatToolbar("chattoolbar.emoji", (ctx) => {
      const LazyEmojiToolbar = React.lazy(() => import("./Components/EmojiToolbar").then(m => ({ default: () => <m.default icon={require("./assets/toolbars/func_face_normal.png")} conversationContext={ctx} /> })));
      return (
        <React.Suspense fallback={null}>
          <LazyEmojiToolbar />
        </React.Suspense>
      );
    });

    WKApp.endpoints.registerChatToolbar("chattoolbar.screenshot", (ctx) => {
      return (
        <IconClick
          icon={require("./assets/toolbars/func_screenshot.png")}
          onClick={() => {
            if ((window as any).__POWERED_ELECTRON__) {
              (window as any).ipc.send('screenshots-start', {})
            } else {
              window.open("https://www.snipaste.com");
            }
          }}
        ></IconClick>
      );
    });
    WKApp.endpoints.registerChatToolbar("chattoolbar.image", (ctx) => {
      return (
        <ImageToolbar
          icon={require("./assets/toolbars/func_upload_image.png")}
          conversationContext={ctx}
        ></ImageToolbar>
      );
    });
    // Note: chattoolbar.video (file transfer) has been removed as per requirement
  }

  registerChatMenus() {
    WKApp.shared.chatMenusRegister("chatmenus.startchat", (param) => {
      const isDark = WKApp.config.themeMode === ThemeMode.dark;
      return {
        title: "发起群聊",
        icon: require(`${isDark
          ? "./assets/popmenus_startchat_dark.png"
          : "./assets/popmenus_startchat.png"
          }`),
        onClick: () => {
          const channel: any = {
            channelID: "",
            channelType: 0,
          };
          WKApp.endpoints.organizationalLayer(channel);
        },
      };
    });
  }

  registerMessageContextMenus() {
    // 文本复制
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.copy",
      (message) => {
        if (message.contentType !== MessageContentType.text) {
          return null;
        }

        return {
          title: "复制",
          onClick: () => {
            (function (s) {
              document.oncopy = function (e) {
                e.clipboardData?.setData("text", s);
                e.preventDefault();
                document.oncopy = null;
              };
            })((message.content as MessageText).text || "");
            document.execCommand("Copy");
          },
        };
      },
      1000
    );

    // 图片复制
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.copyImage",
      (message) => {
        if (message.contentType !== MessageContentType.image) {
          return null;
        }

        return {
          title: "复制图片",
          onClick: () => {
            const content = message.content as ImageContent;
            const imageSrc = ImageCell.getImageSrcStatic(content);
            // 去掉 ?filename=image.png 参数，避免服务器返回 Content-Disposition 头导致下载而非图片数据
            const cleanImageSrc = imageSrc.replace(/[?&]filename=image\.png/, (m) => (m.startsWith("?") ? "?" : "")).replace(/\?$/, "").replace(/&$/, "");

            const copyImageToClipboard = async () => {
              try {
                let imageData: number[];
                let imageContentType: string;
                if (window.__POWERED_ELECTRON__ && window.ipc?.fetchImageBuffer) {
                  const result = await window.ipc.fetchImageBuffer(cleanImageSrc);
                  imageData = result.data;
                  imageContentType = result.contentType;
                } else {
                  try {
                    const response = await fetch(cleanImageSrc);
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    imageContentType = response.headers.get("content-type") || "image/png";
                    const arrayBuffer = await response.arrayBuffer();
                    imageData = Array.from(new Uint8Array(arrayBuffer));
                  } catch (fetchErr) {
                    console.error("[Module] copyImageToClipboard fetch failed:", fetchErr);
                    Toast.error("图片复制失败，请重试");
                    return;
                  }
                }

                if (window.__POWERED_ELECTRON__ && window.ipc?.copyImageToClipboard) {
                  try {
                    await window.ipc.copyImageToClipboard(imageData, imageContentType);
                    Toast.success("图片已复制到剪贴板");
                  } catch (copyErr) {
                    console.warn("[Module] copyImageToClipboard IPC failed, falling back to download:", copyErr);
                    const link = document.createElement("a");
                    link.href = imageSrc;
                    link.download = "image.png";
                    link.click();
                    Toast.warning("当前环境不支持复制图片，已转为下载");
                  }
                } else if (navigator.clipboard && navigator.clipboard.write) {
                  try {
                    const blob = new Blob([new Uint8Array(imageData)], { type: imageContentType });
                    const clipboardItem = new ClipboardItem({ [imageContentType]: blob });
                    await navigator.clipboard.write([clipboardItem]);
                    Toast.success("图片已复制到剪贴板");
                  } catch (clipErr) {
                    console.warn("[Module] ClipboardItem write failed, falling back to download:", clipErr);
                    const link = document.createElement("a");
                    link.href = imageSrc;
                    link.download = "image.png";
                    link.click();
                    Toast.warning("当前环境不支持复制图片，已转为下载");
                  }
                } else {
                  const link = document.createElement("a");
                  link.href = imageSrc;
                  link.download = "image.png";
                  link.click();
                  Toast.warning("当前环境不支持复制图片，已转为下载");
                }
              } catch (e) {
                console.error("复制图片失败", e);
                Toast.error("复制图片失败");
              }
            };

            copyImageToClipboard();
          },
        };
      },
      1100
    );

    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.forward",
      (message, context) => {
        if (WKApp.shared.notSupportForward.includes(message.contentType)) {
          return null;
        }

        return {
          title: "转发",
          onClick: () => {
            context.fowardMessageUI(message);
          },
        };
      },
      2000
    );
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.reply",
      (message, context) => {
        return {
          title: "回复",
          onClick: () => {
            context.reply(message, 1);
          },
        };
      }
    );
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.muli",
      (message, context) => {
        return {
          title: "多选",
          onClick: () => {
            context.setEditOn(true);
          },
        };
      },
      3000
    );
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.revoke",
      (message, context) => {
        if (message.messageID == "") {
          return null;
        }

        let isManager = false;
        if (message.channel.channelType == ChannelTypeGroup) {
          const sub = WKSDK.shared().channelManager.getSubscribeOfMe(
            message.channel
          );
          if (sub?.role == GroupRole.manager || sub?.role == GroupRole.owner) {
            isManager = true;
          }
        }

        if (!isManager) {
          if (!message.send) {
            return null;
          }
          const isElectronClient = !!(window as any).__POWERED_ELECTRON__;
          if (!isElectronClient) {
            let revokeSecond = WKApp.remoteConfig.revokeSecond;
            if (revokeSecond > 0) {
              const messageTime = new Date().getTime() / 1000 - message.timestamp;
              if (messageTime > revokeSecond) {
                return null;
              }
            }
          }
        }
        return {
          title: "撤回",
          onClick: () => {
            context.revokeMessage(message).catch((err) => {
              const errorMsg = err?.msg || err?.message || "撤回失败，请稍后重试";
              Toast.error(errorMsg);
            });
          },
        };
      },
      4000
    );

    // 消息已读详情菜单（仅群聊显示）
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.readed",
      (message, context) => {
        // 仅群聊显示，且仅自己发的消息可以查看已读
        if (message.channel.channelType !== ChannelTypeGroup) {
          return null;
        }
        if (message.messageID == "") {
          return null;
        }

        return {
          title: "已读",
          onClick: () => {
            context.showMessageReaded(message.messageID);
          },
        };
      },
      4500
    );

    // 置顶/取消置顶菜单（仅群聊的管理员/群主可见）
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.pinMessage",
      (message, context) => {
        if (message.channel.channelType !== ChannelTypeGroup) return null;

        const subscriberOfMe = WKSDK.shared().channelManager.getSubscribeOfMe(message.channel);
        if (!subscriberOfMe) return null;
        if (
          subscriberOfMe.role !== GroupRole.manager &&
          subscriberOfMe.role !== GroupRole.owner
        )
          return null;

        const vm = (context as any).vm;
        if (!vm) return null;

        if (message.isPinned) {
          return {
            title: "取消置顶",
            onClick: () => {
              vm.unpinMessage(message.messageSeq);
            },
          };
        } else {
          return {
            title: "置顶",
            onClick: () => {
              vm.pinMessage(message);
            },
          };
        }
      },
      3400
    );

    // 设为群公告菜单（仅群聊的管理员/群主可见）
    WKApp.endpoints.registerMessageContextMenus(
      "contextmenus.setAsGroupNotice",
      (message, context) => {
        if (message.channel.channelType !== ChannelTypeGroup) return null;

        const subscriberOfMe = WKSDK.shared().channelManager.getSubscribeOfMe(message.channel);
        if (!subscriberOfMe) return null;
        if (
          subscriberOfMe.role !== GroupRole.manager &&
          subscriberOfMe.role !== GroupRole.owner
        )
          return null;

        const vm = (context as any).vm;
        if (!vm) return null;

        return {
          title: "设为群公告",
          onClick: () => {
            const notice =
              message.content.conversationDigest || String(message.content);
            vm.setGroupNotice(notice, message.messageID, message.messageSeq);
          },
        };
      },
      3500
    );
  }

  registerUserInfo() {
    WKApp.shared.userInfoRegister(
      "userinfo.remark",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        const channelInfo = data.channelInfo;
        const fromSubscriberOfUser = data.fromSubscriberOfUser;

        if (data.isSelf) {
          return;
        }

        const rows = new Array();
        rows.push(
          new Row({
            cell: ListItem,
            properties: {
              title: "设置备注",
              onClick: () => {
                this.inputEditPush(
                  context,
                  channelInfo?.orgData?.remark,
                  async (value) => {
                    await WKApp.dataSource.commonDataSource
                      .userRemark(data.uid, value)
                      .catch((err) => {
                        Toast.error(err?.msg || err?.message || "设置备注失败");
                      });
                    return;
                  },
                  "设置备注"
                );
              },
            },
          })
        );
        if (fromSubscriberOfUser) {
          let joinDesc = `${fromSubscriberOfUser.orgData.created_at.substr(
            0,
            10
          )}`;
          if (
            fromSubscriberOfUser.orgData?.invite_uid &&
            fromSubscriberOfUser.orgData?.invite_uid !== ""
          ) {
            const inviterChannel = new Channel(
              fromSubscriberOfUser.orgData?.invite_uid,
              ChannelTypePerson
            );
            const inviteChannelInfo =
              WKSDK.shared().channelManager.getChannelInfo(inviterChannel);
            if (inviteChannelInfo) {
              joinDesc += ` ${inviteChannelInfo.title}邀请入群`;
            } else {
              WKSDK.shared().channelManager.fetchChannelInfo(inviterChannel);
            }
          } else {
            joinDesc += "加入群聊";
          }
          rows.push(
            new Row({
              cell: ListItem,
              properties: {
                title: "进群方式",
                subTitle: joinDesc,
              },
            })
          );
        }

        return new Section({
          rows: rows,
        });
      }
    );

    WKApp.shared.userInfoRegister(
      "userinfo.others",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        const channelInfo = data.channelInfo;
        const relation = channelInfo?.orgData?.follow;
        const status = channelInfo?.orgData.status;

        if (data.isSelf) {
          return;
        }

        const rows = new Array();
        if (relation === UserRelation.friend) {
          rows.push(
            new Row({
              cell: ListItem,
              properties: {
                title: "解除好友关系",
                onClick: () => {
                  WKApp.shared.baseContext.showAlert({
                    content: `将联系人“${channelInfo?.orgData?.displayName}”删除，同时删除与该联系人的聊天记录`,
                    onOk: () => {
                      WKApp.dataSource.commonDataSource
                        .deleteFriend(data.uid)
                        .then(() => {
                          const channel = new Channel(
                            data.uid,
                            ChannelTypePerson
                          );
                          const conversation =
                            WKSDK.shared().conversationManager.findConversation(
                              channel
                            );
                          if (conversation) {
                            WKApp.conversationProvider.clearConversationMessages(
                              conversation
                            );
                          }
                          WKSDK.shared().conversationManager.removeConversation(
                            channel
                          );
                          WKApp.endpointManager.invoke(
                            EndpointID.clearChannelMessages,
                            channel
                          );

                          WKSDK.shared().channelManager.fetchChannelInfo(
                            new Channel(data.uid, ChannelTypePerson)
                          );
                        })
                        .catch((err) => {
                          Toast.error(err?.msg || err?.message || String(err) || "操作失败");
                        });
                    },
                  });
                },
              },
            })
          );
        }

        rows.push(
          new Row({
            cell: ListItem,
            properties: {
              title:
                status === UserRelation.blacklist ? "拉出黑名单" : "拉入黑名单",
              onClick: () => {
                if (status === UserRelation.blacklist) {
                  WKApp.dataSource.commonDataSource
                    .blacklistRemove(data.uid)
                    .then(() => {
                      WKApp.dataSource.contactsSync();
                    })
                    .catch((err) => {
                      Toast.error(err?.msg || err?.message || String(err) || "添加联系人失败");
                    });
                } else {
                  WKApp.shared.baseContext.showAlert({
                    content: "加入黑名单，你将不再收到对方的消息。",
                    onOk: () => {
                      WKApp.dataSource.commonDataSource
                        .blacklistAdd(data.uid)
                        .then(() => {
                          WKApp.dataSource.contactsSync();
                        })
                        .catch((err) => {
                          Toast.error(err?.msg || err?.message || String(err) || "加入黑名单失败");
                        });
                    },
                  });
                }
              },
            },
          })
        );

        // rows.push(new Row({
        //     cell: ListItem,
        //     properties: {
        //         title: "投诉",
        //     }
        // }))
        return new Section({
          rows: rows,
        });
      }
    );

    WKApp.shared.userInfoRegister(
      "userinfo.source",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        const channelInfo = data.channelInfo;
        const relation = channelInfo?.orgData?.follow;
        if (data.isSelf) {
          return;
        }
        if (relation !== UserRelation.friend) {
          return;
        }
        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "来源",
                subTitle: `${channelInfo?.orgData?.source_desc}`,
              },
            }),
          ],
        });
      }
    );

    // 群内成员发言频率限制设置（仅群管理员可见）
    WKApp.shared.userInfoRegister(
      "userinfo.member.sendlimit",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        const channelInfo = data.channelInfo;
        // 仅在群聊中显示，且仅管理员可见
        if (!data.channel || data.channel.channelType !== ChannelTypeGroup) {
          return;
        }
        if (!data.isManagerOrCreatorOfMe) {
          return;
        }
        if (data.isSelf) {
          return;
        }
        // 获取成员在群内的信息
        const fromSubscriberOfUser = data.fromSubscriberOfUser;
        if (!fromSubscriberOfUser) {
          return;
        }
        const memberName = channelInfo?.orgData?.displayName || fromSubscriberOfUser.name || "";
        const currentLimit = fromSubscriberOfUser.orgData?.send_limit_per_minute || 0;
        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "发言频率限制",
                subTitle: currentLimit === 0 ? "跟随群设置" : `每分钟 ${currentLimit} 次`,
                onClick: () => {
                  WKApp.shared.baseContext.showGlobalModal({
                    body: (
                      <MemberSendLimitSetting
                        visible={true}
                        channel={data.channel}
                        memberUID={data.uid}
                        memberName={memberName}
                        currentLimit={currentLimit}
                        onClose={() => {
                          WKApp.shared.baseContext.hideGlobalModal();
                        }}
                        onSaved={() => {
                          // 刷新成员数据
                          WKSDK.shared().channelManager.syncSubscribes(data.channel);
                        }}
                      />
                    ),
                    width: "360px",
                  });
                },
              },
            }),
          ],
        });
      },
      200
    );

    WKApp.shared.userInfoRegister(
      "userinfo.blacklist.tip",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        const channelInfo = data.channelInfo;
        const status = channelInfo?.orgData?.status;
        if (data.isSelf) {
          return;
        }
        if (status !== UserRelation.blacklist) {
          return;
        }
        return new Section({
          rows: [
            new Row({
              cell: ListItemTip,
              properties: {
                tip: (
                  <div
                    style={{
                      display: "flex",
                      width: "100%",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <IconAlertCircle
                      size="small"
                      style={{ marginRight: "4px", color: "red" }}
                    />
                    已添加至黑名单，你将不再收到对方的消息
                  </div>
                ),
              },
            }),
          ],
        });
      },
      99999
    );

    // 好友设备信息展示（仅好友显示：IP、最后活跃位置、最后活跃时间）
    WKApp.shared.userInfoRegister(
      "userinfo.device",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        if (data.isSelf) {
          return;
        }
        const relation = data.channelInfo?.orgData?.follow;
        if (relation !== UserRelation.friend) {
          return;
        }
        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "设备信息",
                subTitle: "查看设备详情",
                onClick: () => {
                  WKApp.shared.baseContext.showGlobalModal({
                    body: (
                      <DeviceInfoModal uid={data.uid} />
                    ),
                    width: "900px",
                  });
                },
              },
            }),
          ],
        });
      },
      4500
    );

    // 好友余额展示（仅好友显示：可用余额、冻结金额）
    WKApp.shared.userInfoRegister(
      "userinfo.walletinfo",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        if (data.isSelf) {
          return;
        }
        const relation = data.channelInfo?.orgData?.follow;
        if (relation !== UserRelation.friend) {
          return;
        }
        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "账户余额",
                subTitle: "查看余额详情",
                onClick: () => {
                  WKApp.shared.baseContext.showGlobalModal({
                    body: (
                      <WalletInfoModal uid={data.uid} />
                    ),
                    width: "400px",
                  });
                },
              },
            }),
          ],
        });
      },
      4600
    );

    // 好友性别展示
    WKApp.shared.userInfoRegister(
      "userinfo.gender",
      (context: RouteContext<UserInfoRouteData>) => {
        const data = context.routeData();
        if (data.isSelf) {
          return;
        }

        const channelInfo = data.channelInfo;
        const sex = channelInfo?.orgData?.sex;
        if (sex === undefined || sex === null) {
          return;
        }

        const sexText = sex === 1 ? "男" : sex === 2 ? "女" : "未知";

        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "性别",
                subTitle: sexText,
              },
            }),
          ],
        });
      }
    );
  }

  inputEditPush(
    context: RouteContext<any>,
    defaultValue: string,
    onFinish: (value: string) => Promise<void>,
    placeholder?: string,
    maxCount?: number,
    allowEmpty?: boolean,
    allowWrap?: boolean
  ) {
    let value: string;
    let finishButtonContext: FinishButtonContext;
    context.push(
      <InputEdit
        defaultValue={defaultValue}
        placeholder={placeholder}
        onChange={(v, exceeded) => {
          value = v;
          if (!allowEmpty && (!value || value === "")) {
            finishButtonContext.disable(true);
          } else {
            finishButtonContext.disable(false);
          }
          if (exceeded) {
            finishButtonContext.disable(true);
          }
        }}
        maxCount={maxCount}
        allowWrap={allowWrap}
      ></InputEdit>,
      new RouteContextConfig({
        showFinishButton: true,
        onFinishContext: (finishBtnContext) => {
          finishButtonContext = finishBtnContext;
          finishBtnContext.disable(true);
        },
        onFinish: async () => {
          finishButtonContext.loading(true);
          await onFinish(value);
          finishButtonContext.loading(false);

          context.pop();
        },
      })
    );
  }

  registerChannelSettings() {
    WKApp.shared.channelSettingRegister("channel.subscribers", (context) => {
      const data = context.routeData() as ChannelSettingRouteData;
      const channel = data.channel;

      if (channel.channelType == ChannelTypeCustomerService) {
        return;
      }

      let addFinishButtonContext: FinishButtonContext;
      let removeFinishButtonContext: FinishButtonContext;
      let addSelectItems: IndexTableItem[];
      let removeSelectItems: Subscriber[];
      const disableSelectList = data.subscribers.map((subscriber) => {
        return subscriber.uid;
      });
      return new Section({
        rows: [
          new Row({
            cell: Subscribers,
            properties: {
              context: context,
              channel: channel,
              key: channel.getChannelKey(),
              onAdd: () => {
                context.push(
                  <ContactsSelect
                    onSelect={(items) => {
                      addSelectItems = items;
                      addFinishButtonContext.disable(items.length === 0);
                    }}
                    disableSelectList={disableSelectList}
                  ></ContactsSelect>,
                  {
                    title: "联系人选择",
                    showFinishButton: true,
                    onFinish: async () => {
                      addFinishButtonContext.loading(true);

                      if (channel.channelType === ChannelTypePerson) {
                        const uids = new Array();
                        const names = new Array<string>();
                        uids.push(WKApp.loginInfo.uid || "");
                        names.push(WKApp.loginInfo.name || "");
                        uids.push(channel.channelID);
                        names.push(channel.channelName || "");
                        for (const item of addSelectItems) {
                          uids.push(item.id);
                          names.push(item.name || "");
                        }

                        const groupName = names.slice(0, 3).join("、");

                        const result = await WKApp.dataSource.channelDataSource
                          .createChannel(uids, groupName, names)
                          .catch((err) => {
                            Toast.error(err?.msg || '创建群聊失败');
                          });
                        if (result && result.group_no) {
                          try {
                            await WKApp.dataSource.channelDataSource.saveGroup(result.group_no, 1);
                          } catch (e) {
                            console.error("保存群失败", e);
                            Toast.error('保存群失败');
                          }
                          WKApp.endpoints.showConversation(
                            new Channel(result.group_no, ChannelTypeGroup)
                          );
                        }
                      } else {
                        await WKApp.dataSource.channelDataSource.addSubscribers(
                          channel,
                          addSelectItems.map((item) => {
                            return item.id;
                          })
                        );
                        context.pop();
                      }
                      addFinishButtonContext.loading(false);
                    },
                    onFinishContext: (context) => {
                      addFinishButtonContext = context;
                      addFinishButtonContext.disable(true);
                    },
                  }
                );
              },
              onRemove: () => {
                context.push(
                  <SubscriberList
                    channel={channel}
                    onSelect={(items) => {
                      removeSelectItems = items;
                      removeFinishButtonContext.disable(items.length === 0);
                    }}
                    canSelect={true}

                  ></SubscriberList>,
                  {
                    title: "删除群成员",
                    showFinishButton: true,
                    onFinish: async () => {
                      removeFinishButtonContext.loading(true);
                      WKApp.dataSource.channelDataSource.removeSubscribers(
                        channel,
                        removeSelectItems.map((item) => {
                          return item.uid;
                        })
                      ).then(() => {
                        removeFinishButtonContext.loading(false);
                        context.pop();
                      }).catch((err) => {
                        Toast.error(err?.msg || err?.message || String(err) || "删除群成员失败");
                      });

                    },
                    onFinishContext: (context) => {
                      removeFinishButtonContext = context;
                      removeFinishButtonContext.disable(true);
                    },
                  }
                );
              },
            },
          }),
        ],
      });
    });

    WKApp.shared.channelSettingRegister(
      "channel.base.setting",
      (context) => {
        const data = context.routeData() as ChannelSettingRouteData;
        const channelInfo = data.channelInfo;
        const channel = data.channel;
        if (channel.channelType !== ChannelTypeGroup) {
          return undefined;
        }
        const rows = new Array();
        rows.push(
          new Row({
            cell: ListItem,
            properties: {
              title: "群聊名称",
              subTitle: channelInfo?.title,
              onClick: () => {
                if (!data.isManagerOrCreatorOfMe) {
                  Toast.warning("只有管理者才能修改群名字");
                  return;
                }
                this.inputEditPush(
                  context,
                  channelInfo?.title || "",
                  (value: string) => {
                    return WKApp.dataSource.channelDataSource
                      .updateField(channel, ChannelField.channelName, value)
                      .catch((err) => {
                        Toast.error(err?.msg || err?.message || String(err) || "修改群名称失败");
                      });
                  },
                  "群名称",
                  20
                );
              },
            },
          })
        );

        rows.push(
          new Row({
            cell: ListItemIcon,
            properties: {
              title: "群头像",
              icon: (
                <img
                  style={{ width: "24px", height: "24px", borderRadius: "50%" }}
                  src={WKApp.shared.avatarChannel(channel)}
                  alt=""
                />
              ),
              onClick: () => {
                context.push(
                  <ChannelAvatar
                    showUpload={data.isManagerOrCreatorOfMe}
                    channel={channel}
                    context={context}
                  ></ChannelAvatar>,
                  { title: "群头像" }
                );
              },
            },
          })
        );

        rows.push(
          new Row({
            cell: ListItemIcon,
            properties: {
              title: "群二维码",
              icon: (
                <img
                  style={{ width: "24px", height: "24px" }}
                  src={require("./assets/icon_qrcode.png")}
                  alt=""
                />
              ),
              onClick: () => {
                context.push(
                  <ChannelQRCode channel={channel}></ChannelQRCode>,
                  new RouteContextConfig({
                    title: "群二维码名片",
                  })
                );
              },
            },
          })
        );
        rows.push(
          new Row({
            cell: ListItemMuliteLineWithAction,
            properties: {
              title: "群公告",
              subTitle: channelInfo?.orgData?.notice || "未设置",
              onClick: () => {
                if (!data.isManagerOrCreatorOfMe) {
                  Toast.warning("只有管理者才能修改群公告");
                  return;
                }
                this.inputEditPush(
                  context,
                  channelInfo?.orgData?.notice || "",
                  (value: string) => {
                    return WKApp.dataSource.commonDataSource
                      .setGroupNotice(channel.channelID, value)
                      .then(() => {
                        if (channelInfo?.orgData) {
                          channelInfo.orgData.notice = value
                          WKSDK.shared().channelManager.notifyListeners(channelInfo);
                        }
                        WKSDK.shared().channelManager.fetchChannelInfo(channel).then(() => {
                          const latestChannelInfo = WKSDK.shared().channelManager.getChannelInfo(channel);
                          if (latestChannelInfo?.orgData) {
                            latestChannelInfo.orgData.notice = value;
                            WKSDK.shared().channelManager.notifyListeners(latestChannelInfo);
                          }
                        }).catch((err: any) => {
                          console.warn("[BaseModule] refresh group notice channelInfo failed:", err);
                        });
                      })
                      .catch((err: any) => {
                        Toast.error(err?.msg || err?.message || "修改群公告失败");
                      });
                  },
                  "群公告",
                  400,
                  false,
                  true
                );
              },
              actionIcon: channelInfo?.orgData?.noticePinned === 1
                ? <i className="icon-pinned"></i>
                : <i className="icon-pinned-slash"></i>,
              onActionClick: () => {
                if (!data.isManagerOrCreatorOfMe) {
                  Toast.warning("只有管理者才能设置置顶");
                  return;
                }
                if (!channelInfo?.orgData?.notice) {
                  Toast.warning("请先设置群公告");
                  return;
                }
                const newPinned = channelInfo?.orgData?.noticePinned === 1 ? 0 : 1
                WKApp.dataSource.commonDataSource.setGroupNoticePinned(channel.channelID, newPinned)
                  .then(() => {
                    if (channelInfo?.orgData) {
                      channelInfo.orgData.noticePinned = newPinned
                      channelInfo.orgData.notice_pinned = newPinned
                      WKSDK.shared().channelManager.notifyListeners(channelInfo);
                    }
                    WKSDK.shared().channelManager.fetchChannelInfo(channel).then(() => {
                      const latestChannelInfo = WKSDK.shared().channelManager.getChannelInfo(channel);
                      if (latestChannelInfo?.orgData) {
                        latestChannelInfo.orgData.noticePinned = newPinned;
                        latestChannelInfo.orgData.notice_pinned = newPinned;
                        WKSDK.shared().channelManager.notifyListeners(latestChannelInfo);
                      }
                    }).catch((err: any) => {
                      console.warn("[BaseModule] refresh group notice pinned channelInfo failed:", err);
                    });
                  })
                  .catch((err: any) => {
                    Toast.error(err?.msg || "设置置顶失败");
                  });
              },
              actionVisible: data.isManagerOrCreatorOfMe && !!channelInfo?.orgData?.notice,
            },
          })
        );
        rows.push(
          new Row({
            cell: ListItem,
            properties: {
              title: "备注",
              subTitle: channelInfo?.orgData?.remark,
              onClick: () => {
                this.inputEditPush(
                  context,
                  channelInfo?.orgData?.remark || "",
                  (value: string) => {
                    return ChannelSettingManager.shared.remark(value, channel).then(() => {
                      data.refresh()
                    })
                  },
                  "群聊的备注仅自己可见",
                  15,
                  true
                );
              },
            },
          })
        );

        // 发言频率限制（仅管理员可见）
        rows.push(
          new Row({
            cell: ListItem,
            properties: {
              title: "发言频率限制",
              subTitle: `每分钟 ${channelInfo?.orgData?.send_limit_per_minute || 5} 次`,
              onClick: () => {
                if (!data.isManagerOrCreatorOfMe) {
                  Toast.warning("只有管理者才能设置发言频率限制");
                  return;
                }
                WKApp.shared.baseContext.showGlobalModal({
                  body: <SendLimitSetting
                    visible={true}
                    channel={channel}
                    currentLimit={channelInfo?.orgData?.send_limit_per_minute || 5}
                    onClose={() => {
                      WKApp.shared.baseContext.hideGlobalModal();
                    }}
                    onSaved={() => {
                      WKSDK.shared().channelManager.fetchChannelInfo(channel);
                    }}
                  />,
                  width: "320px",
                });
              },
            },
          })
        );

        return new Section({
          rows: rows,
        });
      },
      1000
    );

    WKApp.shared.channelSettingRegister(
      "channel.base.settingMessageHistory",
      (context) => {
        const data = context.routeData() as ChannelSettingRouteData;
        const channel = data.channel

        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "查找聊天内容",
                onClick: () => {
                  WKApp.shared.baseContext.showGlobalModal({
                    body: <GlobalSearch channel={channel} onClick={(item: any, type: string) => {
                      handleGlobalSearchClick(item, type, () => {
                        WKApp.shared.baseContext.hideGlobalModal()
                      })
                    }} />,
                    width: "80%",
                    height: "80%",
                    onCancel: () => {
                      WKApp.shared.baseContext.hideGlobalModal()
                    }
                  })
                },
              },
            }),
          ],
        });
      },
      1100
    );

    WKApp.shared.channelSettingRegister(
      "channel.base.setting2",
      (context) => {
        const data = context.routeData() as ChannelSettingRouteData;
        const channelInfo = data.channelInfo;
        const channel = data.channel;
        const rows = new Array<Row>();

        if (channel.channelType == ChannelTypeCustomerService) {
          return;
        }

        rows.push(
          new Row({
            cell: ListItemSwitch,
            properties: {
              title: "消息免打扰",
              checked: channelInfo?.mute,
              onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
                ctx.loading = true;
                ChannelSettingManager.shared
                  .mute(v, channel)
                  .then(() => {
                    ctx.loading = false;
                    Toast.success(v ? '已开启免打扰' : '已关闭免打扰');
                    data.refresh();
                  })
                  .catch((err: any) => {
                    ctx.loading = false;
                    Toast.error(err?.msg || err?.message || '操作失败，请检查网络');
                  });
              },
            },
          })
        );

        rows.push(
          new Row({
            cell: ListItemSwitch,
            properties: {
              title: "聊天置顶",
              checked: channelInfo?.top,
              onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
                ctx.loading = true;
                ChannelSettingManager.shared
                  .top(v, channel)
                  .then(() => {
                    ctx.loading = false;
                    Toast.success(v ? '已置顶聊天' : '已取消置顶');
                    data.refresh();
                  })
                  .catch((err: any) => {
                    ctx.loading = false;
                    Toast.error(err?.msg || err?.message || '操作失败，请检查网络');
                  });
              },
            },
          })
        );

        if (channel.channelType == ChannelTypeGroup) {
          // 保存到通讯录（仅群聊）
          rows.push(
            new Row({
              cell: ListItemSwitch,
              properties: {
                title: "保存到通讯录",
                checked: channelInfo?.orgData?.save === 1,
                onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
                  ctx.loading = true;
                  ChannelSettingManager.shared
                    .save(v, channel)
                    .then(() => {
                      ctx.loading = false;
                      Toast.success(v ? '已保存到通讯录' : '已从通讯录移除');
                      data.refresh();
                    })
                    .catch((err: any) => {
                      ctx.loading = false;
                      Toast.error(err?.msg || err?.message || '操作失败，请检查网络');
                    });
                },
              },
            })
          );
        } else if (channel.channelType == ChannelTypePerson) {
          // 保存到通讯录（私聊）
          rows.push(
            new Row({
              cell: ListItemSwitch,
              properties: {
                title: "保存到通讯录",
                checked: channelInfo?.orgData?.save === 1,
                onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
                  ctx.loading = true;
                  ChannelSettingManager.shared
                    .save(v, channel)
                    .then(() => {
                      ctx.loading = false;
                      Toast.success(v ? '已保存到通讯录' : '已从通讯录移除');
                      data.refresh();
                    })
                    .catch((err: any) => {
                      ctx.loading = false;
                      Toast.error(err?.msg || err?.message || '操作失败，请检查网络');
                    });
                },
              },
            })
          );
        }

        if (channel.channelType == ChannelTypeGroup) {
          // 全员禁言（仅管理员可见）
          if (data.isManagerOrCreatorOfMe) {
            rows.push(
              new Row({
                cell: ListItemSwitch,
                properties: {
                  title: "全员禁言",
                  checked: channelInfo?.orgData?.forbidden === 1,
                  onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
                    ctx.loading = true;
                    ChannelSettingManager.shared
                      .forbidden(v, channel)
                      .then(() => {
                        ctx.loading = false;
                        Toast.success(v ? '已开启全员禁言' : '已关闭全员禁言');
                        data.refresh();
                      })
                      .catch((err: any) => {
                        ctx.loading = false;
                        Toast.error(err?.msg || err?.message || '操作失败，请检查网络');
                      });
                  },
                },
              })
            );

            // 限时全员禁言文字链接
            rows.push(
              new Row({
                cell: ListItemTextLink,
                properties: {
                  title: "限时全员禁言",
                  subTitle: "设置全员禁言时长",
                  onClick: () => {
                    WKApp.shared.baseContext.showGlobalModal({
                      body: <MuteDurationModal
                        visible={true}
                        channel={channel}
                        mode="group"
                        onClose={() => {
                          WKApp.shared.baseContext.hideGlobalModal();
                        }}
                        onSaved={() => {
                          data.refresh();
                        }}
                      />,
                    });
                  },
                },
              })
            );

            // 禁止互加好友
            rows.push(
              new Row({
                cell: ListItemSwitch,
                properties: {
                  title: "禁止互加好友",
                  checked: channelInfo?.orgData?.forbidden_add_friend === 1,
                  onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
                    ctx.loading = true;
                    ChannelSettingManager.shared
                      .forbiddenAddFriend(v, channel)
                      .then(() => {
                        ctx.loading = false;
                        Toast.success(v ? '已禁止互加好友' : '已允许互加好友');
                        data.refresh();
                      })
                      .catch((err: any) => {
                        ctx.loading = false;
                        Toast.error(err?.msg || err?.message || '操作失败，请检查网络');
                      });
                  },
                },
              })
            );
          }
        }
        return new Section({
          rows: rows,
        });
      },
      3000
    );

    WKApp.shared.channelSettingRegister(
      "channel.base.settingAdmin",
      (context) => {
        const data = context.routeData() as ChannelSettingRouteData;
        const channel = data.channel;
        if (channel.channelType !== ChannelTypeGroup) {
          return undefined;
        }
        // 仅群主可设置管理员
        if (!data.isManagerOrCreatorOfMe) {
          return undefined;
        }
        return new Section({
          rows: [
            new Row({
              cell: ListItemButton,
              properties: {
                title: "设置群管理员",
                onClick: () => {
                  context.push(
                    <SubscriberList
                      channel={channel}
                    ></SubscriberList>,
                    {
                      title: "设置群管理员",
                    }
                  );
                },
              },
            }),
          ],
        });
      },
      3500
    );

    WKApp.shared.channelSettingRegister(
      "channel.base.setting3",
      (context) => {
        const data = context.routeData() as ChannelSettingRouteData;
        if (data.channel.channelType !== ChannelTypeGroup) {
          return undefined;
        }

        let name = data.subscriberOfMe?.remark;
        if (!name || name === "") {
          name = data.subscriberOfMe?.name;
        }

        return new Section({
          rows: [
            new Row({
              cell: ListItem,
              properties: {
                title: "我在本群的昵称",
                subTitle: name,
                onClick: () => {
                  this.inputEditPush(
                    context,
                    name || "",
                    (value: string) => {
                      return WKApp.dataSource.channelDataSource.subscriberAttrUpdate(
                        data.channel,
                        WKApp.loginInfo.uid || "",
                        { remark: value }
                      );
                    },
                    "在这里可以设置你在这个群里的昵称。这个昵称只会在此群内显示。",
                    10,
                    true
                  );
                },
              },
            }),
          ],
        });
      },
      4000
    );

    // WKApp.shared.channelSettingRegister("channel.notify.setting.screen", (context) => {
    //     return new Section({
    //         subtitle: "在对话中的截屏，各方均会收到通知",
    //         rows: [
    //             new Row({
    //                 cell: ListItemSwitch,
    //                 properties: {
    //                     title: "截屏通知",
    //                 },
    //             }),
    //         ],
    //     })
    // })
    // WKApp.shared.channelSettingRegister("channel.notify.setting.revokemind", (context) => {
    //     return new Section({
    //         subtitle: "在对话中的消息撤回，各方均会收到通知",
    //         rows: [
    //             new Row({
    //                 cell: ListItemSwitch,
    //                 properties: {
    //                     title: "撤回通知",
    //                 },
    //             }),
    //         ],
    //     })
    // })
    // WKApp.shared.channelSettingRegister("channel.base.setting5", (context) => {
    //     return new Section({
    //         rows: [
    //             new Row({
    //                 cell: ListItem,
    //                 properties: {
    //                     title: "投诉",
    //                 },
    //             }),
    //         ],
    //     })
    // })

    WKApp.shared.channelSettingRegister(
      "channel.base.setting6",
      (context) => {
        const data = context.routeData() as ChannelSettingRouteData;
        if (data.channel.channelType !== ChannelTypeGroup) {
          return undefined;
        }
        return new Section({
          rows: [
            new Row({
              cell: ListItemButton,
              properties: {
                title: "清空聊天记录",
                type: ListItemButtonType.warn,
                onClick: () => {
                  WKApp.shared.baseContext.showAlert({
                    content: "是否清空此会话的所有消息？",
                    onOk: async () => {
                      const conversation =
                        WKSDK.shared().conversationManager.findConversation(
                          data.channel
                        );
                      if (!conversation) {
                        return;
                      }
                      await WKApp.conversationProvider.clearConversationMessages(
                        conversation
                      );
                      conversation.lastMessage = undefined;
                      WKApp.endpointManager.invoke(
                        EndpointID.clearChannelMessages,
                        data.channel
                      );
                    },
                  });
                },
              },
            }),
            new Row({
              cell: ListItemButton,
              properties: {
                title: "删除并退出",
                type: ListItemButtonType.warn,
                onClick: () => {
                  WKApp.shared.baseContext.showAlert({
                    content:
                      "退出后不会通知群里其他成员，且不会再接收此群聊消息",
                    onOk: async () => {
                      WKApp.dataSource.channelDataSource
                        .exitChannel(data.channel)
                        .catch((err) => {
                          Toast.error(err?.msg || err?.message || String(err) || "退出群聊失败");
                        });
                      WKApp.conversationProvider.deleteConversation(
                        data.channel
                      );
                    },
                  });
                },
              },
            }),
          ],
        });
      },
      90000
    );
  }
}
