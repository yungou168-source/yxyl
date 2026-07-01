package group

import (
	"time"
)

type GroupNoticeModel struct {
	Id          int64     `json:"id"`
	GroupNo     string    `json:"group_no"`
	Notice      string    `json:"notice"`
	MessageID   string    `json:"message_id"`
	MessageSeq  int64     `json:"message_seq"`
	Pinned      int       `json:"pinned"`
	OperatorUID string    `json:"operator_uid"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}
