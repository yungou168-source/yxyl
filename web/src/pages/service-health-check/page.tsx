import { useCallback, useEffect, useMemo, useState } from "react"
import { useIntl, type IntlShape } from "react-intl"

import { ResourceState } from "@/components/manager/resource-state"
import { StatusBadge } from "@/components/manager/status-badge"
import { Button } from "@/components/ui/button"
import { PageContainer } from "@/components/shell/page-container"
import { PageHeader } from "@/components/shell/page-header"
import { SectionCard } from "@/components/shell/section-card"
import { ManagerApiError, getServiceHealthCheck } from "@/lib/manager-api"
import type { ManagerServiceHealthCheckResponse } from "@/lib/manager-api.types"

type ServiceHealthCheckState = {
  data: ManagerServiceHealthCheckResponse | null
  loading: boolean
  refreshing: boolean
  error: Error | null
}

function formatTimestamp(intl: IntlShape, value: string) {
  return new Intl.DateTimeFormat(intl.locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value))
}

function formatErrorKind(error: Error | null) {
  if (!(error instanceof ManagerApiError)) {
    return "error" as const
  }
  if (error.status === 403) {
    return "forbidden" as const
  }
  if (error.status === 503) {
    return "unavailable" as const
  }
  return "error" as const
}

function getServiceTypeLabel(intl: IntlShape, typeValue: string) {
  switch (typeValue) {
    case "manager":
      return intl.formatMessage({ id: "serviceHealthCheck.type.manager" })
    case "gateway":
      return intl.formatMessage({ id: "serviceHealthCheck.type.gateway" })
    case "cluster":
      return intl.formatMessage({ id: "serviceHealthCheck.type.cluster" })
    default:
      return typeValue
  }
}

export function ServiceHealthCheckPage() {
  const intl = useIntl()
  const [state, setState] = useState<ServiceHealthCheckState>({
    data: null,
    loading: true,
    refreshing: false,
    error: null,
  })

  const loadData = useCallback(async (refreshing: boolean) => {
    setState((current) => ({
      ...current,
      loading: refreshing ? current.loading : true,
      refreshing,
      error: null,
    }))

    try {
      const data = await getServiceHealthCheck()
      setState({ data, loading: false, refreshing: false, error: null })
    } catch (error) {
      setState({
        data: null,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error : new Error("service health check request failed"),
      })
    }
  }, [])

  useEffect(() => {
    void loadData(false)
  }, [loadData])

  const scopeLabel = useMemo(() => {
    if (!state.data) return ""
    if (state.data.cluster.total_nodes <= 1) {
      return intl.formatMessage({ id: "serviceHealthCheck.scopeSingleNode" })
    }
    return intl.formatMessage({ id: "serviceHealthCheck.scopeMultiNode" })
  }, [intl, state.data])

  return (
    <PageContainer>
      <PageHeader
        title={intl.formatMessage({ id: "serviceHealthCheck.title" })}
        description={intl.formatMessage({ id: "serviceHealthCheck.description" })}
        actions={
          <>
            <Button
              onClick={() => {
                void loadData(true)
              }}
              size="sm"
              variant="outline"
            >
              {state.refreshing
                ? intl.formatMessage({ id: "common.refreshing" })
                : intl.formatMessage({ id: "common.refresh" })}
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <div className="rounded-md border border-border bg-background px-3 py-2">
            {scopeLabel}
          </div>
          <div className="rounded-md border border-border bg-background px-3 py-2">
            {state.data
              ? intl.formatMessage(
                  { id: "serviceHealthCheck.generatedAtValue" },
                  { value: formatTimestamp(intl, state.data.generated_at) },
                )
              : intl.formatMessage({ id: "serviceHealthCheck.generatedAtPending" })}
          </div>
        </div>
      </PageHeader>

      {state.loading ? (
        <ResourceState kind="loading" title={intl.formatMessage({ id: "serviceHealthCheck.title" })} />
      ) : null}
      {!state.loading && state.error ? (
        <ResourceState
          kind={formatErrorKind(state.error)}
          onRetry={() => {
            void loadData(false)
          }}
          title={intl.formatMessage({ id: "serviceHealthCheck.title" })}
        />
      ) : null}
      {!state.loading && !state.error && state.data ? (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <SectionCard
              description={intl.formatMessage({ id: "serviceHealthCheck.localNode" })}
              title={intl.formatMessage({ id: "serviceHealthCheck.localNodeId" })}
            >
              <div className="text-3xl font-semibold text-foreground">
                {state.data.local_node.node_id || "-"}
              </div>
              {state.data.local_node.name ? (
                <div className="mt-1 text-xs text-muted-foreground">{state.data.local_node.name}</div>
              ) : null}
            </SectionCard>

            <SectionCard
              description={intl.formatMessage({ id: "serviceHealthCheck.clusterOverview" })}
              title={intl.formatMessage({ id: "serviceHealthCheck.controllerLeader" })}
            >
              <div className="text-3xl font-semibold text-foreground">
                {state.data.cluster.controller_leader_id || "-"}
              </div>
            </SectionCard>

            <SectionCard
              description={intl.formatMessage({ id: "serviceHealthCheck.clusterOverview" })}
              title={intl.formatMessage({ id: "serviceHealthCheck.totalNodes" })}
            >
              <div className="text-3xl font-semibold text-foreground">
                {state.data.cluster.total_nodes}
              </div>
              <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
                <span>
                  {intl.formatMessage({ id: "serviceHealthCheck.aliveNodes" })}:{" "}
                  <span className="font-medium text-foreground">{state.data.cluster.alive_nodes}</span>
                </span>
                {state.data.cluster.suspect_nodes > 0 ? (
                  <span className="text-yellow-600">
                    {intl.formatMessage({ id: "serviceHealthCheck.suspectNodes" })}:{" "}
                    <span className="font-medium">{state.data.cluster.suspect_nodes}</span>
                  </span>
                ) : null}
                {state.data.cluster.dead_nodes > 0 ? (
                  <span className="text-destructive">
                    {intl.formatMessage({ id: "serviceHealthCheck.deadNodes" })}:{" "}
                    <span className="font-medium">{state.data.cluster.dead_nodes}</span>
                  </span>
                ) : null}
              </div>
            </SectionCard>

            <SectionCard
              description={intl.formatMessage({ id: "serviceHealthCheck.services" })}
              title={intl.formatMessage({ id: "serviceHealthCheck.services" })}
            >
              <div className="text-3xl font-semibold text-foreground">{state.data.services.length}</div>
              <div className="mt-2 text-xs text-muted-foreground">
                {state.data.services.filter((s) => s.status === "healthy").length} healthy /{" "}
                {state.data.services.filter((s) => s.status === "warning").length} warning /{" "}
                {state.data.services.filter((s) => s.status === "unhealthy").length} unhealthy
              </div>
            </SectionCard>
          </div>

          <SectionCard
            description={intl.formatMessage({ id: "serviceHealthCheck.description" })}
            title={intl.formatMessage({ id: "serviceHealthCheck.services" })}
          >
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse">
                <thead className="bg-muted/40 text-left text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  <tr>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.name" })}</th>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.type" })}</th>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.listenAddr" })}</th>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.network" })}</th>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.protocol" })}</th>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.status" })}</th>
                    <th className="px-3 py-3">{intl.formatMessage({ id: "serviceHealthCheck.table.description" })}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.services.length > 0 ? (
                    state.data.services.map((service) => (
                      <tr className="border-t border-border" key={service.name}>
                        <td className="px-3 py-3 text-sm font-medium text-foreground">{service.name}</td>
                        <td className="px-3 py-3 text-sm text-foreground">
                          {getServiceTypeLabel(intl, service.type)}
                        </td>
                        <td className="px-3 py-3 text-sm text-muted-foreground">
                          {service.listen_addr || "-"}
                        </td>
                        <td className="px-3 py-3 text-sm text-muted-foreground">{service.network || "-"}</td>
                        <td className="px-3 py-3 text-sm text-muted-foreground">{service.protocol || "-"}</td>
                        <td className="px-3 py-3">
                          <StatusBadge value={service.status} />
                        </td>
                        <td className="px-3 py-3 text-sm text-muted-foreground">
                          {service.description || "-"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-t border-border">
                      <td className="px-3 py-6 text-center text-sm text-muted-foreground" colSpan={7}>
                        {intl.formatMessage({ id: "resourceState.empty" })}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      ) : null}
    </PageContainer>
  )
}
