import axios, { AxiosResponse } from "axios";


export class APIClientConfig {
    private _apiURL: string =""
    private _token:string = ""
    tokenCallback?:()=>string|undefined
    // private _apiURL: string = "/api/v1/" // 正式打包用此地址
    

    set apiURL(apiURL:string) {
        this._apiURL = apiURL;
        axios.defaults.baseURL = apiURL;
    }
    get apiURL():string {
        return this._apiURL
    }
}

export default class APIClient {
    private constructor() {
        this.initAxios()
    }
    public static shared = new APIClient()
    public config = new APIClientConfig()
    public logoutCallback?:()=>void

    initAxios() {
        const self = this
        axios.interceptors.request.use(function (config) {
            let token:string | undefined
            if(self.config.tokenCallback) {
                token = self.config.tokenCallback()
            }
            if (token && token !== "") {
                config.headers!["token"] = token;
            }
            return config;
        });

        axios.interceptors.response.use(function (response) {
            // 去除 UTF-8 BOM 字符（EF BB BF），防止 JSON 解析错误
            if (typeof response.data === 'string' && response.data.charCodeAt(0) === 0xFEFF) {
                response.data = JSON.parse(response.data.slice(1));
            }
            return response;
        }, function (error) {
            var msg = "";
            switch (error.response && error.response.status) {
                case 400:
                    msg = error.response.data.msg;
                    break;
                case 404:
                    msg = "请求地址没有找到（404）"
                    break;
                case 401:
                    if(self.logoutCallback) {
                        self.logoutCallback()
                    }
                    break;
                default:
                    msg = "未知错误"
                    break;
            }
            return Promise.reject({ error: error, msg: msg, status: error?.response?.status });
        });
    }

    private isDevPerfEnabled() {
        return typeof process !== "undefined" && process.env.NODE_ENV === "development" && typeof performance !== "undefined"
    }

    private findResourceTiming(path: string): PerformanceResourceTiming | undefined {
        if (!this.isDevPerfEnabled()) return undefined
        const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[]
        for (let i = entries.length - 1; i >= 0; i--) {
            const entry = entries[i]
            if (entry.name && (entry.name.endsWith(path) || entry.name.indexOf(path) !== -1)) {
                return entry
            }
        }
        return undefined
    }

    private logRequestTiming(method: string, path: string, startedAt: number, ok: boolean, status?: number) {
        if (!this.isDevPerfEnabled()) return
        setTimeout(() => {
            const total = performance.now() - startedAt
            const timing = this.findResourceTiming(path)
            const ttfb = timing && timing.responseStart > 0 ? timing.responseStart - timing.startTime : undefined
            const transferSize = timing ? timing.transferSize : undefined
            console.log("[LoadPerf][api]", JSON.stringify({
                method,
                path,
                ok,
                status,
                total: Math.round(total),
                ttfb: ttfb === undefined ? undefined : Math.round(ttfb),
                transferSize,
            }))
        }, 0)
    }

    private profileRequest<T>(method: string, path: string, request: Promise<AxiosResponse>, config?: RequestConfig): Promise<T|any> {
        if (!this.isDevPerfEnabled()) {
            return this.wrapResult<T>(request, config)
        }
        const startedAt = performance.now()
        let status: number | undefined
        request.then((response) => {
            status = response.status
        }).catch((err) => {
            status = err?.response?.status
        })
        return this.wrapResult<T>(request, config).then((resp) => {
            this.logRequestTiming(method, path, startedAt, true, status)
            return resp
        }).catch((err) => {
            this.logRequestTiming(method, path, startedAt, false, err?.status || err?.error?.response?.status)
            return Promise.reject(err)
        })
    }

     get<T>(path: string, config?: RequestConfig) {
       return this.profileRequest<T>("GET", path, axios.get(path, {
        params: config?.param
    }), config)
    }
    post(path: string, data?: any, config?: RequestConfig) {
        return this.profileRequest("POST", path, axios.post(path, data, {}), config)
    }

    put(path: string, data?: any, config?: RequestConfig) {
        return this.profileRequest("PUT", path, axios.put(path, data, {
            params: config?.param,
        }), config)
    }

    delete(path: string, config?: RequestConfig) {
        return this.profileRequest("DELETE", path, axios.delete(path, {
            params: config?.param,
            data: config?.data,
        }), config)
    }

    private async wrapResult<T = APIResp>(result: Promise<AxiosResponse>, config?: RequestConfig): Promise<T|any> {
        if (!result) {
            return Promise.reject()
        }
        
        return  result.then((value) => {
          
            if (!config || !config.resp) {
                // 去除 UTF-8 BOM 字符（EF BB BF），防止 JSON 解析错误
                let data = value.data;
                if (typeof data === 'string' && data.charCodeAt(0) === 0xFEFF) {
                    data = data.slice(1);
                    value.data = data;
                }
                return Promise.resolve(data)
            }
            if (value.data) {
                const results = new Array<T>()
                if (value.data instanceof Array) {
                    for (const data of value.data) {
                        var resp = config.resp()
                        resp.fill(data)
                        results.push(resp as unknown as T)
                    }
                    return results
                } else {
                    var sresp = config.resp()
                    sresp.fill(value.data)
                    return Promise.resolve(sresp)
                }
            }
            return Promise.resolve()
        })
    }
}

export class RequestConfig {
    param?: any
    data?:any
    resp?: () => APIResp
}

export interface APIResp {

    fill(data: any): void;
}
