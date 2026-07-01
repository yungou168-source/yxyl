import { WKApp } from "@tsdaodao/base";
import axios, { Canceler } from "axios";
import { MediaMessageContent } from "wukongimjssdk";
import {  MessageTask, TaskStatus } from "wukongimjssdk";
import { Toast } from "@douyinfe/semi-ui";



export class MediaMessageUploadTask extends MessageTask {
    private _progress?:number
    private canceler: Canceler | undefined
    getUUID(){
        var len=32;//32长度
        var radix=16;//16进制
        var chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('');var uuid=[],i;radix=radix||chars.length;if(len){for(i=0;i<len;i++)uuid[i]=chars[0|Math.random()*radix];}else{var r;uuid[8]=uuid[13]=uuid[18]=uuid[23]='-';uuid[14]='4';for(i=0;i<36;i++){if(!uuid[i]){r=0|Math.random()*16;uuid[i]=chars[(i===19)?(r&0x3)|0x8:r];}}}
        return uuid.join('');
      }

    async start(): Promise<void> {
        const mediaContent = this.message.content as MediaMessageContent
        const uploadSource = this.resolveUploadSource(mediaContent)
        if(uploadSource) {
            const fileName = this.getUUID();
            const extension = mediaContent.extension || uploadSource.extension
            const path = `/${this.message.channel.channelType}/${this.message.channel.channelID}/${fileName}${extension??""}`
            const uploadURL = await  this.getUploadURL(path)
            if(uploadURL) {
                this.uploadFile(uploadSource.file, uploadSource.filename, uploadURL, path)

            }else{
                console.error('获取上传地址失败');
                Toast.error('上传失败，请检查网络连接');
                this.status = TaskStatus.fail
                this.update()
            }
        }else {
            console.error('多媒体消息不存在附件');
            Toast.error('消息附件缺失，请重新发送');
            if (mediaContent.remoteUrl && mediaContent.remoteUrl !== "") {
                this.status = TaskStatus.success
                this.update()
            } else {
                this.status = TaskStatus.fail
                this.update()
            }
        }
    }

   resolveUploadSource(mediaContent: MediaMessageContent): { file: Blob, filename: string, extension: string } | undefined {
        const file = mediaContent.file as any
        if (file instanceof Blob) {
            const filename = file.name || `upload${mediaContent.extension || this.extensionForType(file.type)}`
            return {
                file,
                filename,
                extension: mediaContent.extension || this.extensionFromName(filename) || this.extensionForType(file.type),
            }
        }
        const imgData = (mediaContent as any).imgData
        if (typeof imgData === "string" && imgData.startsWith("data:")) {
            const blob = this.dataURLToBlob(imgData)
            if (blob) {
                const extension = mediaContent.extension || this.extensionForType(blob.type)
                return {
                    file: blob,
                    filename: `upload${extension}`,
                    extension,
                }
            }
        }
        return undefined
   }

   dataURLToBlob(dataURL: string): Blob | undefined {
        const matched = dataURL.match(/^data:([^;,]+)?(;base64)?,(.*)$/)
        if (!matched) {
            return undefined
        }
        const contentType = matched[1] || "application/octet-stream"
        const isBase64 = !!matched[2]
        const raw = isBase64 ? atob(matched[3]) : decodeURIComponent(matched[3])
        const bytes = new Uint8Array(raw.length)
        for (let i = 0; i < raw.length; i++) {
            bytes[i] = raw.charCodeAt(i)
        }
        return new Blob([bytes], { type: contentType })
   }

   extensionFromName(name?: string): string {
        const matched = (name || "").match(/\.[^./\\]+$/)
        return matched ? matched[0].toLowerCase() : ""
   }

   extensionForType(type?: string): string {
        if (type === "image/jpeg") return ".jpg"
        if (type === "image/png") return ".png"
        if (type === "image/gif") return ".gif"
        if (type === "image/webp") return ".webp"
        if (type === "video/quicktime") return ".mov"
        if (type === "video/webm") return ".webm"
        if (type === "video/ogg") return ".ogv"
        if (type && type.startsWith("video/")) return ".mp4"
        return ".dat"
   }

   async uploadFile(file:Blob, filename:string, uploadURL:string, path:string) {
        const param = new FormData();
        param.append("file", file, filename);
        const resp = await axios.post(uploadURL,param,{
            cancelToken: new axios.CancelToken((c: Canceler) => {
                this.canceler = c
            }),
            onUploadProgress: e => {
                var completeProgress = e.total ? (e.loaded / e.total) : 0;
                this._progress = completeProgress
                this.update()
            }
        }).catch(error => {
            console.error('文件上传失败', error);
            Toast.error('上传失败，请检查网络');
            this.status = TaskStatus.fail
            this.update()
        })
        if(resp) {
            const mediaContent = this.message.content as MediaMessageContent
            const uploadedPath = resp.data?.path || resp.data?.url
            if(uploadedPath) {
                mediaContent.remoteUrl = uploadedPath
            } else {
                console.warn("[MediaMessageUploadTask] 服务器未返回path，使用存储路径作为备选")
                mediaContent.remoteUrl = path
            }
            this.status = TaskStatus.success
            this.update()
        }
    }

    // 获取上传路径
    async getUploadURL(path:string) :Promise<string|undefined> {
       const result = await WKApp.apiClient.get(`file/upload?path=${path}&type=chat`)
       if(result) {
           return result.url
       }
    }

    suspend(): void {
    }
    resume(): void {
       
    }
    cancel(): void {
        this.status = TaskStatus.cancel
        if(this.canceler) {
            this.canceler()
        }
        this.update()
    }
    progress(): number {
        return this._progress??0
    }

}
