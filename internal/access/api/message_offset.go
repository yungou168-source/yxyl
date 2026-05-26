package api

import (
	"net/http"

	managementusecase "github.com/WuKongIM/WuKongIM/internal/usecase/management"
	"github.com/gin-gonic/gin"
)

// MessageOffsetRequest is the request body for clearing chat history.
// It advances the retention boundary to the specified message_seq.
type MessageOffsetRequest struct {
	ChannelID   string `json:"channel_id" binding:"required"`
	ChannelType int64  `json:"channel_type" binding:"required"`
	MessageSeq  uint64 `json:"message_seq"`
}

func (s *Server) handleMessageOffset(c *gin.Context) {
	if s.messageRetention == nil {
		c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{"error": "service_unavailable", "message": "message retention not configured"})
		return
	}

	var req MessageOffsetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{"error": "bad_request", "message": "invalid request body"})
		return
	}
	if req.ChannelID == "" || req.ChannelType <= 0 {
		c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{"error": "bad_request", "message": "channel_id and channel_type are required"})
		return
	}

	// If message_seq is 0, treat it as clearing all messages (set throughSeq to 1)
	throughSeq := req.MessageSeq
	if throughSeq == 0 {
		throughSeq = 1
	}

	result, err := s.messageRetention.AdvanceMessageRetention(c.Request.Context(), managementusecase.AdvanceMessageRetentionRequest{
		ChannelID:   req.ChannelID,
		ChannelType: req.ChannelType,
		ThroughSeq:  throughSeq,
		DryRun:      false,
	})
	if err != nil {
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "internal_error", "message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, result)
}
