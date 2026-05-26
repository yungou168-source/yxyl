package com.chat.base.endpoint;

public class EndpointSID {
    public static final String userDetailView = "show_user_detail_activity";
    public static final String chatView = "chat_show_chat_view";
    // 选择会话
    public static final String showChooseChatView = "chat_show_choose_chat";
    public static final String chooseContacts = "choose_contacts";
    public static final String appIsRunningBackground = "app_is_running_background";
    public static final String openChatPage = "open_chat_page";
    public static final String sendMessage = "send_message";

    // ========== RTC 语音/视频通话 ==========
    /** P2P 单聊语音/视频通话，由 ChatActivity 调用 */
    public static final String p2pCall = "wk_p2p_call";
    /** 判断用户是否已开通RTC */
    public static final String isRegisterRtc = "is_register_rtc";
    /** 创建群组视频通话 */
    public static final String createVideoCall = "create_video_call";
    /** 显示通话中的参与者视图 */
    public static final String showCallingParticipants = "show_calling_participants";
    /** 显示来电/通话通知 */
    public static final String showRtcNotification = "show_rtc_notification";
    /** 取消通话通知 */
    public static final String cancelRtcNotification = "cancel_rtc_notification";
    /** 判断是否正在通话中 */
    public static final String rtcIsCalling = "rtc_is_calling";
    /** 获取群组通话最大人数 */
    public static final String rtcMaxNumber = "rtc_max_number";
    /** 发送通话信令（CMD） */
    public static final String sendRtcSignal = "send_rtc_signal";
}
