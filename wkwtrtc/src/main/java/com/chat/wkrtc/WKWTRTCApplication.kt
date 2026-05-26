package com.chat.wkrtc

import android.app.Application
import android.os.Handler
import android.os.Looper
import com.chat.base.endpoint.EndpointManager
import com.chat.base.endpoint.EndpointSID
import com.chat.base.utils.WKLogUtils
import com.xinbida.wukongim.WKIM
import com.xinbida.wukongim.entity.WKChannel
import com.xinbida.wukongim.entity.WKChannelType
import com.xinbida.wukongim.entity.WKSendOptions
import com.xinbida.wukongim.msgmodel.WKMessageContent
import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers
import io.reactivex.rxjava3.disposables.CompositeDisposable
import io.reactivex.rxjava3.schedulers.Schedulers
import org.json.JSONObject

/**
 * 悟空IM RTC模块初始化工具
 * 负责初始化RTC端点，由宿主App的Application调用
 */
object WKWTRTCApplication {

    private const val TAG = "WKWTRTCApplication"
    private var initialized = false

    /**
     * 初始化RTC模块，注册所有RTC相关端点
     * 在宿主App的Application.onCreate()中调用
     *
     * 示例（在TSApplication.kt中）:
     *   override fun onCreate() {
     *       super.onCreate()
     *       WKWTRTCApplication.init(this)
     *       ...
     *   }
     */
    fun init(app: Application) {
        if (initialized) return
        initialized = true

        WKLogUtils.d("WKWTRTCApplication", "Initializing RTC endpoints...")

        // 初始化 CallManager 和 RTC Engine
        CallManager.init(app)
        WKRTCEngine.init(app, "", "")

        val endpointManager = EndpointManager.getInstance()

        // 端点1: 判断当前用户是否已开通RTC功能
        // 返回 true 启用通话按钮和通话功能
        endpointManager.setMethod(EndpointSID.isRegisterRtc) {
            return@setMethod true
        }

        // 端点: 发送通话信令（通过 IM CMD 消息发送）
        endpointManager.setMethod(EndpointSID.sendRtcSignal) { param ->
            WKLogUtils.d(TAG, "sendRtcSignal endpoint HIT! param=$param")
            if (param !is JSONObject) {
                WKLogUtils.e(TAG, "sendRtcSignal: param is not JSONObject")
                return@setMethod null
            }
            val action = param.optString("action")
            val roomId = param.optString("room_id")
            val caller = param.optString("caller")
            val callerName = param.optString("caller_name")
            val callType = param.optInt("call_type")
            val channelId = param.optString("channel_id")
            val channelType = param.optInt("channel_type").toByte()
            val callee = param.optString("callee")

            if (action.isEmpty() || callee.isEmpty()) {
                WKLogUtils.e(TAG, "sendRtcSignal: action or callee is empty")
                return@setMethod null
            }

            // 构建 CMD 消息内容 JSON（扁平格式，与旧版客户端一致，供服务端转发）
            // 注意：服务端只转发 payload，接收端会从 payload.content 中解析 cmd 和 param
            val contentJson = JSONObject().apply {
                put("room_id", roomId)
                put("caller", caller)
                put("caller_name", callerName)
                put("call_type", callType)
                put("channel_id", channelId)
                put("channel_type", channelType.toInt())
                put("action", action)
                put("callee", callee)
            }

            // 构建 WKMessageContent（content 为 JSON 字符串）
            val rtcContent = WKMessageContent()
            rtcContent.type = com.chat.base.msgitem.WKContentType.WK_INSIDE_MSG
            rtcContent.content = contentJson.toString()

            // 通过 IM SDK 发送 CMD 消息到被叫方
            val channel = WKChannel(callee, WKChannelType.PERSONAL)
            val sendOptions = WKSendOptions()
            // 不存储本地，仅通过服务器转发
            WKIM.getInstance().msgManager.sendWithOptions(rtcContent, channel, sendOptions)
            WKLogUtils.d(TAG, "sendRtcSignal sent: action=$action callee=$callee roomId=$roomId")
            return@setMethod null
        }

        // 端点2: P2P 单聊语音/视频通话（由 ChatActivity p2pCall() 调用）
        endpointManager.setMethod(EndpointSID.p2pCall) { param ->
            WKLogUtils.d(TAG, "p2pCall endpoint HIT! param=$param")
            if (param is com.chat.base.endpoint.entity.RTCMenu) {
                // 权限已在 ChatActivity 中检查，这里直接发起通话
                CallManager.startP2PCall(param.iConversationContext, param.callType)
            }
            return@setMethod null
        }

        // 端点3: 发起群组视频通话（由 ChooseVideoCallMembersActivity 调用）
        endpointManager.setMethod(EndpointSID.createVideoCall) { param ->
            if (param is com.chat.base.endpoint.entity.CreateVideoCallMenu) {
                CallManager.startGroupCall(param)
            }
            return@setMethod null
        }

        // 端点4: 群组通话最大人数（由 ChooseVideoCallMembersActivity 调用）
        endpointManager.setMethod(EndpointSID.rtcMaxNumber) {
            return@setMethod 9
        }

        // 端点5: 显示通话中参与者的视图（由 ChatActivity 调用）
        endpointManager.setMethod(EndpointSID.showCallingParticipants) { param ->
            if (param is com.chat.base.endpoint.entity.CallingViewMenu) {
                return@setMethod CallManager.buildCallingView(param.context, param.callInfo)
            }
            return@setMethod null
        }

        // 端点6: 判断当前是否正在通话中（由 TSApplication 调用，防止断连）
        endpointManager.setMethod(EndpointSID.rtcIsCalling) {
            return@setMethod CallManager.isInCall
        }

        // 端点7: 显示来电通知（由 WKIMUtils 触发）
        endpointManager.setMethod(EndpointSID.showRtcNotification) { param ->
            if (param is String) {
                val ctx = app.applicationContext
                Handler(Looper.getMainLooper()).post {
                    try {
                        val intent = android.content.Intent(ctx, com.chat.wkrtc.CallActivity::class.java).apply {
                            flags = android.content.Intent.FLAG_ACTIVITY_NEW_TASK
                        }
                        ctx.startActivity(intent)
                    } catch (e: Exception) {
                        WKLogUtils.e("WKWTRTCApplication", "showRtcNotification error: ${e.message}")
                    }
                }
            }
            return@setMethod null
        }

        // 端点8: 取消通话通知
        endpointManager.setMethod(EndpointSID.cancelRtcNotification) {
            // 通知由 CallManager 内部处理
            return@setMethod null
        }

        WKLogUtils.d("WKWTRTCApplication", "RTC endpoints registered.")
    }

    private val compositeDisposable = CompositeDisposable()

    /**
     * 获取当前用户的 RTC 注册状态
     * TODO: 实际应从服务端接口拉取配置，此处先返回 true 允许通话
     */
    private fun fetchRtcConfigFromServer(callback: (Boolean) -> Unit) {
        // TODO: 从服务端获取 RTC 功能配置
        // 建议服务端实现类似 GET /common/rtc/config 接口，返回是否开通 RTC
        // 示例：
        // RetrofitUtils.getInstance().createService(RtcService::class.java)
        //     .getRtcConfig()
        //     .subscribeOn(Schedulers.io())
        //     .observeOn(AndroidSchedulers.mainThread())
        //     .subscribe({ resp -> callback(resp.is_enabled) }, { callback(true) })
        //     .addTo(compositeDisposable)
        compositeDisposable.add(
            io.reactivex.rxjava3.core.Observable.just(true)
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe({ callback(it) }, { callback(true) })
        )
    }
}
