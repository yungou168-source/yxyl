import { MessageContent, MediaMessageContent, MessageText } from "wukongimjssdk";
import { ImageContent } from "../Messages/Image";
import { VideoContent } from "../Messages/Video";
import { FileContent } from "../Messages/File";
import { MessageContentTypeConst } from "../Service/Const";

/**
 * 深拷贝消息内容对象，避免转发给多个频道时共享引用导致附件丢失。
 * WKSDK 的 sendMessage 会调用 dealFile() 消费掉 MediaMessageContent 的 file 属性，
 * 同一对象发给多个频道时只有第一个能收到附件。
 */
export function cloneMessageContent(content: MessageContent): MessageContent {
    const contentType = content.contentType;

    // 图片
    if (contentType === MessageContentTypeConst.image) {
        const img = content as ImageContent;
        const cloned = new ImageContent(img.file, img.imgData, img.width, img.height);
        if (img.remoteUrl) cloned.remoteUrl = img.remoteUrl;
        if (img.url) cloned.url = img.url;
        return cloned;
    }

    // 视频
    if (contentType === MessageContentTypeConst.smallVideo) {
        const vid = content as VideoContent;
        const cloned = Object.create(VideoContent.prototype) as VideoContent;
        Object.assign(cloned, vid);
        return cloned;
    }

    // 文件
    if (contentType === MessageContentTypeConst.file) {
        const file = content as FileContent;
        const cloned = new FileContent(file.file, file.remoteUrl);
        if (file.name) cloned.name = file.name;
        if (file.size) cloned.size = file.size;
        if (file.url) cloned.url = file.url;
        return cloned;
    }

    // 文本消息 - 引用拷贝足够
    if (contentType === MessageContentTypeConst.text) {
        const text = content as MessageText;
        const cloned = new MessageText(text.text);
        return cloned;
    }

    // 其他类型尝试 JSON 序列化/反序列化克隆
    if (typeof (content as any).encodeJSON === 'function') {
        try {
            const json = (content as any).encodeJSON();
            const cloned = Object.create(Object.getPrototypeOf(content));
            Object.assign(cloned, content);
            cloned.decodeJSON(json);
            // 保留 file 引用
            if ((content as MediaMessageContent).file) {
                (cloned as MediaMessageContent).file = (content as MediaMessageContent).file;
            }
            return cloned;
        } catch {
            // 降级为浅拷贝
        }
    }

    // 无法克隆时返回浅拷贝
    const shallow = Object.create(Object.getPrototypeOf(content));
    Object.assign(shallow, content);
    return shallow;
}
