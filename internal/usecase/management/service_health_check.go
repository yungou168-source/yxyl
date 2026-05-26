package management

import (
	"context"
	"sort"
	"strings"
	"time"
)

// ServiceHealthCheck is the manager-facing service health check response DTO.
type ServiceHealthCheck struct {
	// GeneratedAt is the UTC time when the health check was produced.
	GeneratedAt time.Time `json:"generated_at"`
	// LocalNode is the local node identity for this manager instance.
	LocalNode ServiceHealthCheckNode `json:"local_node"`
	// Cluster summarizes cluster-wide status.
	Cluster ServiceHealthCheckCluster `json:"cluster"`
	// Services lists the status of all relevant services on this node.
	Services []ServiceHealthCheckService `json:"services"`
}

// ServiceHealthCheckNode describes the local node identity for this manager.
type ServiceHealthCheckNode struct {
	// NodeID is the cluster node identifier.
	NodeID uint64 `json:"node_id"`
	// Name is the cluster node display name.
	Name string `json:"name"`
}

// ServiceHealthCheckCluster summarizes cluster-wide health.
type ServiceHealthCheckCluster struct {
	// ControllerLeaderID is the current controller leader node ID.
	ControllerLeaderID uint64 `json:"controller_leader_id"`
	// TotalNodes is the total number of cluster nodes.
	TotalNodes int `json:"total_nodes"`
	// AliveNodes is the count of nodes in alive status.
	AliveNodes int `json:"alive_nodes"`
	// SuspectNodes is the count of nodes in suspect status.
	SuspectNodes int `json:"suspect_nodes"`
	// DeadNodes is the count of nodes in dead status.
	DeadNodes int `json:"dead_nodes"`
}

// ServiceHealthCheckService describes one service on this node.
type ServiceHealthCheckService struct {
	// Name is a short stable service identifier.
	Name string `json:"name"`
	// Type is the service category: manager, gateway, or cluster.
	Type string `json:"type"`
	// ListenAddr is the bound listen address for this service.
	ListenAddr string `json:"listen_addr"`
	// Network is the transport type: tcp, websocket, etc.
	Network string `json:"network"`
	// Protocol is the application protocol: wkproto, wsmux, http, etc.
	Protocol string `json:"protocol"`
	// Status is the derived health status: healthy, warning, unhealthy.
	Status string `json:"status"`
	// Description explains the current status.
	Description string `json:"description"`
	// PID is the process ID of the service (if available).
	PID int `json:"pid"`
	// UptimeSeconds is how long the service has been running.
	UptimeSeconds int64 `json:"uptime_seconds"`
}

// GetServiceHealthCheck returns the service health check for the local manager node.
func (a *App) GetServiceHealthCheck(ctx context.Context) (ServiceHealthCheck, error) {
	now := a.now().UTC()
	check := ServiceHealthCheck{
		GeneratedAt: now,
		Services:    []ServiceHealthCheckService{},
	}

	overview, err := a.GetOverview(ctx)
	if err == nil {
		check.Cluster.ControllerLeaderID = overview.Cluster.ControllerLeaderID
		check.Cluster.AliveNodes = overview.Nodes.Alive
		check.Cluster.SuspectNodes = overview.Nodes.Suspect
		check.Cluster.DeadNodes = overview.Nodes.Dead
		check.Cluster.TotalNodes = overview.Nodes.Total
	}

	nodes, err := a.ListNodes(ctx)
	if err == nil {
		for _, node := range nodes.Items {
			if node.NodeID == a.localNodeID {
				check.LocalNode.NodeID = node.NodeID
				check.LocalNode.Name = node.Name
				break
			}
		}
		if check.LocalNode.NodeID == 0 && nodes.ControllerLeaderID > 0 {
			check.LocalNode.NodeID = nodes.ControllerLeaderID
		}
	}

	// Cluster service (raft cluster RPC)
	clusterSvc := ServiceHealthCheckService{
		Name:        "cluster",
		Type:        "cluster",
		Network:     "tcp",
		Protocol:    "raft",
		Status:      "unhealthy",
		Description: "Cluster RPC not available",
	}
	networkSummary, err := a.ListNetworkSummary(ctx)
	if err == nil && networkSummary.Discovery.ListenAddr != "" {
		clusterSvc.ListenAddr = networkSummary.Discovery.ListenAddr
		if check.Cluster.AliveNodes > 0 || check.Cluster.TotalNodes == 1 {
			clusterSvc.Status = "healthy"
			clusterSvc.Description = "Cluster RPC operational"
		} else if check.Cluster.SuspectNodes > 0 {
			clusterSvc.Status = "warning"
			clusterSvc.Description = "Some cluster nodes are in suspect status"
		} else if check.Cluster.DeadNodes > 0 {
			clusterSvc.Status = "unhealthy"
			clusterSvc.Description = "Some cluster nodes are in dead status"
		}
	} else {
		if check.Cluster.TotalNodes > 0 {
			if check.Cluster.AliveNodes == check.Cluster.TotalNodes {
				clusterSvc.Status = "healthy"
				clusterSvc.Description = "Cluster RPC operational"
			} else if check.Cluster.SuspectNodes > 0 {
				clusterSvc.Status = "warning"
				clusterSvc.Description = "Some cluster nodes are in suspect status"
			} else if check.Cluster.DeadNodes > 0 {
				clusterSvc.Status = "unhealthy"
				clusterSvc.Description = "Some cluster nodes are in dead status"
			}
		}
	}
	check.Services = append(check.Services, clusterSvc)

	// Manager service
	managerSvc := ServiceHealthCheckService{
		Name:        "manager",
		Type:        "manager",
		Network:     "http",
		Protocol:    "jsonrpc",
		Status:      "healthy",
		Description: "Manager API operational",
	}
	managerSvc.ListenAddr = "local"
	check.Services = append(check.Services, managerSvc)

	// Gateway service
	gatewaySvc := ServiceHealthCheckService{
		Name:        "gateway",
		Type:        "gateway",
		Network:     "tcp/websocket",
		Protocol:    "wkproto/wsmux",
		Status:      "healthy",
		Description: "Gateway accepting connections",
	}
	gatewayAddr := ""
	hasGatewaySessions := false
	if len(nodes.Items) > 0 {
		for _, node := range nodes.Items {
			if node.NodeID == check.LocalNode.NodeID {
				if !node.Runtime.Unknown && node.Runtime.GatewaySessions >= 0 {
					sessionsByListener := node.Runtime.SessionsByListener
					if len(sessionsByListener) > 0 {
						var addrs []string
						for listener := range sessionsByListener {
							addrs = append(addrs, listener)
						}
						sort.Strings(addrs)
						gatewayAddr = addrs[0]
					}
					if node.Runtime.GatewaySessions > 0 {
						hasGatewaySessions = true
					}
				}
				break
			}
		}
	}
	if gatewayAddr != "" {
		gatewaySvc.ListenAddr = gatewayAddr
	}
	if !hasGatewaySessions && check.Cluster.TotalNodes > 0 {
		gatewaySvc.Status = "warning"
		gatewaySvc.Description = "No active gateway sessions"
	}
	check.Services = append(check.Services, gatewaySvc)

	// Sort services: manager -> gateway -> cluster
	sort.Slice(check.Services, func(i, j int) bool {
		order := map[string]int{
			"manager":  0,
			"gateway":   1,
			"cluster":   2,
		}
		oi := order[check.Services[i].Type]
		oj := order[check.Services[j].Type]
		if oi != oj {
			return oi < oj
		}
		return check.Services[i].Name < check.Services[j].Name
	})

	return check, nil
}

func normalizeHealthCheckAddr(addr string) string {
	addr = strings.TrimSpace(addr)
	addr = strings.TrimPrefix(addr, "tcp://")
	addr = strings.TrimPrefix(addr, "http://")
	addr = strings.TrimPrefix(addr, "https://")
	return addr
}
