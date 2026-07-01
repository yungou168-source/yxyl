/**
 * 草稿服务 - 管理每个频道的输入草稿
 * 草稿以 channelKey 为键存储在 localStorage 中
 */

const DRAFT_PREFIX = "msg_draft_";

export class DraftService {
    private static readonly instance = new DraftService();

    static get shared(): DraftService {
        return DraftService.instance;
    }

    private constructor() {}

    /**
     * 保存草稿
     * @param channelKey 频道的唯一标识（如 "uid_123" 或 "group_456"）
     * @param text 草稿文本
     */
    saveDraft(channelKey: string, text: string): void {
        if (!channelKey) return;
        try {
            if (text && text.trim().length > 0) {
                localStorage.setItem(`${DRAFT_PREFIX}${channelKey}`, text);
            } else {
                localStorage.removeItem(`${DRAFT_PREFIX}${channelKey}`);
            }
        } catch (e) {
            console.warn("[DraftService] Failed to save draft:", e);
        }
    }

    /**
     * 获取草稿
     * @param channelKey 频道的唯一标识
     * @returns 草稿文本，无则返回空字符串
     */
    getDraft(channelKey: string): string {
        if (!channelKey) return "";
        try {
            return localStorage.getItem(`${DRAFT_PREFIX}${channelKey}`) || "";
        } catch (e) {
            console.warn("[DraftService] Failed to get draft:", e);
            return "";
        }
    }

    /**
     * 清除草稿
     * @param channelKey 频道的唯一标识
     */
    clearDraft(channelKey: string): void {
        if (!channelKey) return;
        try {
            localStorage.removeItem(`${DRAFT_PREFIX}${channelKey}`);
        } catch (e) {
            console.warn("[DraftService] Failed to clear draft:", e);
        }
    }

    /**
     * 检查是否有草稿
     * @param channelKey 频道的唯一标识
     */
    hasDraft(channelKey: string): boolean {
        return this.getDraft(channelKey).length > 0;
    }
}

export const draftService = DraftService.shared;
