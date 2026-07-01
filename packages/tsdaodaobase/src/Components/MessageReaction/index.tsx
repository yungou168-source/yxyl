/**
 * 消息表情回应面板
 *
 * 在气泡上方显示已有反应，点击/选择表情添加反应
 */

import React, { Component, ReactNode } from "react";
import { Emoji, EmojiService } from "../../Service/EmojiService";
import { Toast } from "@douyinfe/semi-ui";
import "./index.css";

export interface ReactionItem {
  emoji: string;
  count: number;
  uids: string[];
}

export interface MessageReactionPanelProps {
  reactions: ReactionItem[];
  onAddReaction: (emoji: string) => void;
  onRemoveReaction: (emoji: string) => void;
  currentUid: string;
}

const QUICK_REACTIONS: string[] = [
  "👍", "❤️", "😀", "😮", "😢", "🙏",
];

const REACTION_EMOJI_MAP: Record<string, string> = {
  "👍": "1f44d",
  "❤️": "2764-fe0f",
  "😀": "1f600",
  "😮": "1f62e",
  "😢": "1f622",
  "🙏": "1f64f",
};

export default class MessageReactionPanel extends Component<MessageReactionPanelProps, {}> {
  render() {
    const { reactions, onAddReaction, onRemoveReaction, currentUid } = this.props;

    return (
      <div className="wk-reaction-panel">
        {/* 已有反应 */}
        {reactions.length > 0 && (
          <div className="wk-reaction-list">
            {reactions.map((r) => {
              const isMyReaction = r.uids.includes(currentUid);
              return (
                <div
                  key={r.emoji}
                  className={`wk-reaction-item ${isMyReaction ? "wk-reaction-item-active" : ""}`}
                  onClick={() => {
                    if (isMyReaction) {
                      onRemoveReaction(r.emoji);
                    } else {
                      onAddReaction(r.emoji);
                    }
                  }}
                  title={r.uids.length > 0 ? `${r.uids.length}人` : ""}
                >
                  <span className="wk-reaction-emoji">{r.emoji}</span>
                  {r.count > 1 && (
                    <span className="wk-reaction-count">{r.count}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 快速添加反应 */}
        <div className="wk-reaction-quick">
          {QUICK_REACTIONS.map((emoji) => {
            const existing = reactions.find((r) => r.emoji === emoji);
            const isMyReaction = existing?.uids.includes(currentUid);
            return (
              <div
                key={emoji}
                className={`wk-reaction-quick-item ${isMyReaction ? "wk-reaction-quick-item-active" : ""}`}
                onClick={() => {
                  if (existing) {
                    onRemoveReaction(emoji);
                  } else {
                    onAddReaction(emoji);
                  }
                }}
                title={emoji}
              >
                {emoji}
              </div>
            );
          })}
        </div>
      </div>
    );
  }
}
