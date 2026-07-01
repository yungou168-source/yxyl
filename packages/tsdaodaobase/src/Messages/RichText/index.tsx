import { MessageContent } from "wukongimjssdk";
import React from "react";
import WKApp from "../../App";
import MessageBase from "../Base";
import { MessageCell } from "../MessageCell";
import { MessageContentTypeConst } from "../../Service/Const";

import "./index.css";

interface RichTextContentJSON {
    text?: string;
    content?: string;
    title?: string;
    image?: string;
    imageUrl?: string;
}

export class RichTextContent extends MessageContent {
    text: string = "";
    title: string = "";
    imageUrl: string = "";

    decodeJSON(content: any): void {
        const data = (content || {}) as RichTextContentJSON;
        this.text = data.text || data.content || "";
        this.title = data.title || "";
        this.imageUrl = data.image || data.imageUrl || "";
    }

    encodeJSON(): any {
        return {
            text: this.text,
            title: this.title,
            image: this.imageUrl,
        };
    }

    get contentType(): number {
        return MessageContentTypeConst.richText;
    }

    get conversationDigest(): string {
        return "[富文本消息]";
    }
}

export class RichTextCell extends MessageCell {
    render() {
        const { message, context } = this.props;
        const content = message.content as RichTextContent;

        return (
            <MessageBase hiddeBubble={true} message={message} context={context}>
                <div className="wk-message-richtext">
                    {content.imageUrl ? (
                        <div
                            className="wk-message-richtext-image"
                            style={{ backgroundImage: `url(${WKApp.dataSource.commonDataSource.getFileURL(content.imageUrl)})` }}
                        />
                    ) : null}
                    <div className="wk-message-richtext-body">
                        {content.title ? (
                            <div className="wk-message-richtext-title">{content.title}</div>
                        ) : null}
                        {content.text ? (
                            <div className="wk-message-richtext-text">{content.text}</div>
                        ) : null}
                    </div>
                </div>
            </MessageBase>
        );
    }
}
