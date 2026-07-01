
import { WKApp, ProviderListener } from "@tsdaodao/base";
import { Toast } from "@douyinfe/semi-ui";

export class LoginStatus {
    static getUUID: string = "getUUID"
    static waitScan: string = "waitScan"
    static authed: string = "authed"
    static scanned: string = "scanned"
    static expired: string = "expired"
}

export enum LoginType {
    qrcode, // 二维码登录
    phone, // 手机号登录
}

export class LoginVM extends ProviderListener {
    loginStatus: string = LoginStatus.getUUID // 登录状态
    qrcodeLoading: boolean = false // 二维码加载中
    uuid?: string
    qrcode?: string
    expireMaxTryCount: number = 5 // 过期最多次数（超过指定次数则永远显示过期，需要用户手动刷新）
    private _expireTryCount: number = 0 // 过期尝试次数

    uid?: string // 当前扫描的用户uid
    private _loginType: LoginType = LoginType.qrcode

    private _pullMaxErrCount: number = 10 //  pull登录状态请求最大错误次数，超过指定次数将不再请求
    private _pullErrCount: number = 0 // 当前pull发生错误请求次数

    private _autoRefresh: boolean = true // 是否自动刷新二维码
     loginLoading: boolean = false // 登录中
     registerLoading: boolean = false // 注册中

    // ---------- 手机登录方式 ----------
    private _username?: string
    get username(): string | undefined { return this._username }
    set username(v: string | undefined) {
        this._username = v
        this.notifyListener()
    }

    private _password?: string
    get password(): string | undefined { return this._password }
    set password(v: string | undefined) {
        this._password = v
        this.notifyListener()
    }

    // ---------- 注册方式 ----------
    registerName?: string
    registerPhone?: string
    registerPassword?: string
    registerConfirmPassword?: string
    registerInviteCode?: string

    // ---------- 手机号唯一性检查 ----------
    registerPhoneChecked: boolean = false  // 是否已检查过手机号唯一性
    registerPhoneAvailable: boolean = false  // 手机号是否可用
    private _checkPhoneTimer?: ReturnType<typeof setTimeout>  // 防抖定时器

    // ---------- 面板切换 ----------
    private _panelType: string = "login" // login | register

    // Callback when login succeeds
    onLoginSuccess?: (data?: { username?: string; password?: string }) => void
    /** 最近一次手机号登录使用的用户名和密码（用于记住密码） */
    lastLoginUsername?: string
    lastLoginPassword?: string

    set autoRefresh(v: boolean) {
        this._autoRefresh = v
        this.notifyListener()

        if (v) {
            this.reStartAdvance()
        }
    }

    get autoRefresh() {
        return this._autoRefresh
    }

    didMount(): void {
        this.advance()
    }

    set loginType(v: LoginType) {
        this._loginType = v
        if (v === LoginType.qrcode) {
            this.reStartAdvance()
        }
        this.notifyListener()
    }
    get loginType(): LoginType {
        return this._loginType
    }

    set panelType(v: string) {
        this._panelType = v
        // Clear form fields when switching panels
        if (v === "register") {
            this.username = undefined
            this.password = undefined
        } else {
            this.registerName = undefined
            this.registerPhone = undefined
            this.registerPassword = undefined
            this.registerConfirmPassword = undefined
            this.registerInviteCode = undefined
            this.registerPhoneChecked = false
            this.registerPhoneAvailable = false
            if (this._checkPhoneTimer) {
                clearTimeout(this._checkPhoneTimer)
                this._checkPhoneTimer = undefined
            }
        }
        this.notifyListener()
    }

    get panelType(): string {
        return this._panelType
    }

    reStartAdvance() {
        this.restCount()
        this.loginStatus = LoginStatus.getUUID
        this._autoRefresh = true
        this.notifyListener()
        this.advance()
    }


    advance(data?: any) {
        if (this.loginType !== LoginType.qrcode) {
            return
        }
        switch (this.loginStatus) {
            case LoginStatus.getUUID:
                this.requestUUID()
                break
            case LoginStatus.waitScan:
                this.pullLoginStatus(this.uuid)
                break
            case LoginStatus.scanned:
                this.uid = data.uid
                this.notifyListener()
                this.pullLoginStatus(this.uuid)
                break
            case LoginStatus.authed:
                this.restCount()
                this.requestLogin(data.auth_code)
                break
            case LoginStatus.expired:
                this._expireTryCount++
                if (this._expireTryCount > this.expireMaxTryCount) {
                    this.autoRefresh = false
                } else {
                    this.loginStatus = LoginStatus.getUUID
                    this.advance()
                }

        }
    }

    restCount() {
        this._expireTryCount = 0
        this._pullErrCount = 0
    }

    async requestLogin(authCode: string) {
        if (this.loginLoading) {
            return
        }
        this.loginLoading = true
        const resp = await WKApp.apiClient.post(`user/login_authcode/${authCode}`);
        if (resp) {
            this.loginSuccess(resp)
        }
        this.loginLoading = false
    }

    async requestLoginWithUsernameAndPwd(username: string, password: string) {
        this.loginLoading = true
        // 记录本次登录的用户名和密码（仅在本次尝试成功后使用）
        // username 可能是原始手机号（如 "13800138000"）或已加前缀（如 "008613800138000"）
        // 为确保记住密码功能正确，尝试解析出原始手机号存入 credential
        let rawUsername = username;
        if (username.startsWith("0086") && username.length === 15) {
            rawUsername = username.substring(4); // "0086" + 11位手机号
        } else if (username.startsWith("00") && !username.startsWith("0086") && username.length > 2) {
            rawUsername = username.substring(2); // 去掉 "00" 前缀
        } else if (username.startsWith("+") && username.length > 2) {
            rawUsername = username.substring(1); // 去掉 "+" 前缀
        }
        this.lastLoginUsername = rawUsername
        this.lastLoginPassword = password
        this.notifyListener()
        const device = this.getDevice()
        let deviceFlag = 1 // web
        // if(WKApp.shared.isPC) {
        //     deviceFlag = 2 // pc

        // }
        return WKApp.apiClient.post(`user/login`, { "username": username, "password": password, "flag": deviceFlag,"device":device }).then((result)=>{
            this.loginSuccess(result)
        }).finally(()=>{
            this.loginLoading = false
            this.notifyListener()
        }) // flag 0.app 1.pc
    }

    async requestRegister(name: string, phone: string, password: string, inviteCode: string) {
        this.registerLoading = true
        this.notifyListener()
        const device = this.getDevice()
        const zone = "0086";

        try {
            const result = await WKApp.apiClient.post(`user/usernameregister`, {
                "name": name,
                "username": phone,
                "password": password,
                "zone": zone,
                "invite_code": inviteCode,
                "flag": 1,
                "device": device
            });

            if (result) {
                this.loginSuccess(result.data || result);
                Toast.success("注册成功！");
            }
        } catch (error: any) {
            throw error;
        } finally {
            this.registerLoading = false
            this.notifyListener()
        }
    }

    /** 检查用户名/手机号是否可用 */
    checkUsernameAvailable(phone: string) {
        // 清除之前的定时器
        if (this._checkPhoneTimer) {
            clearTimeout(this._checkPhoneTimer);
        }

        // 重置状态
        this.registerPhoneChecked = false;
        this.registerPhoneAvailable = false;
        this.notifyListener();

        // 非11位手机号格式不发起请求
        if (phone.length !== 11) {
            return;
        }

        // 防抖：300ms 后再发请求
        this._checkPhoneTimer = setTimeout(async () => {
            try {
                const result: any = await WKApp.apiClient.get(`user/check_username`, {
                    param: { username: phone, zone: "0086" }
                });
                this.registerPhoneChecked = true;
                this.registerPhoneAvailable = result?.available === true;
                this.notifyListener();
            } catch (err) {
                console.error("[LoginVM] checkUsernameAvailable failed:", err);
                this.registerPhoneChecked = false;
                this.registerPhoneAvailable = false;
                this.notifyListener();
            }
        }, 300);
    }

    getDevice() {
        return {
            "device_id": WKApp.shared.deviceId,
            "device_name": WKApp.shared.deviceName,
            "device_model": WKApp.shared.deviceModel,
        }
    }

    loginSuccess(data:any) {
        const loginInfo = WKApp.loginInfo
        loginInfo.appID = data.app_id
        loginInfo.uid = data.uid
        loginInfo.shortNo = data?.short_no ?? ""
        loginInfo.token = data.token
        loginInfo.name = data.name
        loginInfo.sex = data?.sex ?? 0
        loginInfo.payPasswordChanged = data.pay_password_changed || 0
        loginInfo.save()

        WKApp.endpoints.callOnLogin()

        // Notify parent component of successful login
        // 仅当通过用户名密码登录时才回传凭证；扫码登录等无密码场景不传
        const credentials = (this.lastLoginUsername && this.lastLoginPassword)
            ? { username: this.lastLoginUsername, password: this.lastLoginPassword }
            : undefined
        this.onLoginSuccess?.(credentials)

        // 消费完后清空，避免影响后续登录
        this.lastLoginUsername = undefined
        this.lastLoginPassword = undefined
    }

    requestUUID() {
        if (this.qrcodeLoading) {
            return
        }
        this.qrcodeLoading = true
        this.notifyListener()
        const device = this.getDevice()
        WKApp.apiClient.get('user/loginuuid',{
            param: device,
        }).then((result) => {
            this.uuid = result.uuid
            this.qrcodeLoading = false
            this.qrcode = result.qrcode
            this.loginStatus = LoginStatus.waitScan
            this.notifyListener()
            this.advance()
        }).catch(() => {
            this.qrcodeLoading = false
            this.notifyListener()
        })
    }

    // 轮训登录状态
    pullLoginStatus(uuid?: string) {
        if (this.loginType !== LoginType.qrcode) {
            return
        }
        if (!uuid) {
            return
        }
        if (uuid !== this.uuid) return;
        if (this._pullErrCount >= this._pullMaxErrCount) {
            this._pullErrCount = 0
            this.loginStatus = LoginStatus.getUUID
            this.advance()
            return
        }

        WKApp.apiClient.get(`user/loginstatus?uuid=${uuid}`).then((result: any) => {
            this._pullErrCount = 0
            const loginStatus = result.status;
            this.loginStatus = loginStatus
            this.advance(result)
        }).catch(() => {
            this._pullErrCount++
            this.pullLoginStatus(uuid)
        })
    }
    showAvatar() {
        return this.loginStatus === LoginStatus.scanned && this.uid
    }
}
