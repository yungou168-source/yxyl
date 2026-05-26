package manager

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func (s *Server) handleServiceHealthCheck(c *gin.Context) {
	if s == nil || s.management == nil {
		jsonError(c, http.StatusServiceUnavailable, "service_unavailable", "Manager service is not available.")
		return
	}

	result, err := s.management.GetServiceHealthCheck(c.Request.Context())
	if err != nil {
		jsonError(c, http.StatusInternalServerError, "health_check_failed", err.Error())
		return
	}

	c.JSON(http.StatusOK, result)
}
