"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  NativeSelect,
  PasswordInput,
  SegmentedControl,
  Select,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { appStrings, type RequestStatus } from "@/features/requests/strings";
import type {
  ApprovedExit,
  RequestDraft,
  RequestRecord,
} from "@/features/requests/types";
import { todayInJerusalem } from "@/lib/request-validation";
import { createBrowserSupabaseClient } from "@/lib/supabase-client";

type AppTab = "new" | "mine" | "approved" | "manager";
type Manager = { name: string };
type ManagerFilter = "pending" | "approved" | "all";

const emptyDraft: RequestDraft = {
  teacher: "",
  kind: appStrings.kinds[0],
  covered: "",
  coverDate: "",
  coverTime: "",
  exitDate: "",
  note: "",
};

function formatDate(value: string, includeWeekday = false) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("he-IL", {
    ...(includeWeekday ? { weekday: "long" as const } : {}),
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}

function groupByExitDate<T extends { exit_date: string }>(rows: T[]) {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const entries = days.get(row.exit_date) ?? [];
    entries.push(row);
    days.set(row.exit_date, entries);
  }
  return [...days.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  );
}

function responseError(responseStatus: number) {
  if (responseStatus === 401 || responseStatus === 403)
    return appStrings.messages.unauthorized;
  return appStrings.messages.saveError;
}

function StatusBadge({ status }: { status: RequestStatus }) {
  const color =
    status === "approved" ? "green" : status === "rejected" ? "red" : "yellow";
  return <Badge color={color}>{appStrings.statuses[status]}</Badge>;
}

function RequestCard({
  request,
  manager,
  onCancel,
  onDecide,
  saving,
}: {
  request: RequestRecord;
  manager: boolean;
  onCancel?: (id: string) => void;
  onDecide?: (id: string, status: RequestStatus) => void;
  saving: boolean;
}) {
  return (
    <Card withBorder radius="md" padding="md" className="request-card">
      <div className="request-card-header">
        <div>
          <Text fw={700} size="lg">
            {request.teacher}
          </Text>
          <Text c="dimmed" size="sm">
            {request.kind}
            {request.covered ? ` · ${request.covered}` : ""}
          </Text>
        </div>
        <StatusBadge status={request.status} />
      </div>
      <Text size="sm" c="dimmed">
        {formatDate(request.cover_date, true)} · {request.cover_time}
      </Text>
      <Text size="sm">
        {appStrings.board.exitFor}: {formatDate(request.exit_date, true)}
      </Text>
      {request.note ? <Text size="sm">{request.note}</Text> : null}
      {manager && request.manager_name ? (
        <Text size="xs" c="dimmed">
          {appStrings.board.changedBy}: {request.manager_name}
        </Text>
      ) : null}
      <div className="manager-actions">
        {manager && onDecide ? (
          request.status === "pending" ? (
            <>
              <Button
                color="green"
                loading={saving}
                onClick={() => onDecide(request.id, "approved")}
              >
                {appStrings.actions.approve}
              </Button>
              <Button
                color="red"
                variant="light"
                loading={saving}
                onClick={() => onDecide(request.id, "rejected")}
              >
                {appStrings.actions.reject}
              </Button>
            </>
          ) : (
            <Button
              variant="subtle"
              loading={saving}
              onClick={() => onDecide(request.id, "pending")}
            >
              {appStrings.actions.undo}
            </Button>
          )
        ) : null}
        {!manager && request.status === "pending" && onCancel ? (
          <Button
            variant="subtle"
            color="red"
            loading={saving}
            onClick={() => onCancel(request.id)}
          >
            {appStrings.actions.cancel}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function EmptyState({ children }: { children: string }) {
  return <div className="empty-state">{children}</div>;
}

export function AttendanceApp() {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [configMissing, setConfigMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AppTab>("new");
  const [manager, setManager] = useState<Manager | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [managerName, setManagerName] = useState<string>(
    appStrings.managerNames[0],
  );
  const [managerCode, setManagerCode] = useState("");
  const [managerFilter, setManagerFilter] = useState<ManagerFilter>("pending");
  const [teacherChoice, setTeacherChoice] = useState("");
  const [teacherOther, setTeacherOther] = useState("");
  const [coveredChoice, setCoveredChoice] = useState("");
  const [coveredOther, setCoveredOther] = useState("");
  const [draft, setDraft] = useState<RequestDraft>(emptyDraft);
  const [mineRequests, setMineRequests] = useState<RequestRecord[]>([]);
  const [managerRequests, setManagerRequests] = useState<RequestRecord[]>([]);
  const [approvedExits, setApprovedExits] = useState<ApprovedExit[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const resolvedTeacher =
    teacherChoice === "__other" ? teacherOther.trim() : teacherChoice;
  const resolvedCovered =
    coveredChoice === "__other" ? coveredOther.trim() : coveredChoice;
  const requestRows = manager
    ? managerRequests.filter((request) => request.owner_id === session?.user.id)
    : mineRequests;
  const filteredManagerRequests = useMemo(() => {
    const filtered = managerRequests.filter(
      (request) => managerFilter === "all" || request.status === managerFilter,
    );
    return filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [managerFilter, managerRequests]);
  const managerRequestsByDay = useMemo(
    () => groupByExitDate(filteredManagerRequests),
    [filteredManagerRequests],
  );
  const approvedExitsByDay = useMemo(
    () => groupByExitDate(approvedExits),
    [approvedExits],
  );

  const loadViews = useCallback(
    async (activeSession: Session, activeManager: Manager | null) => {
      const headers = { Authorization: `Bearer ${activeSession.access_token}` };
      const [requestsResponse, approvedResponse] = await Promise.all([
        fetch(activeManager ? "/api/manager/requests" : "/api/requests", {
          headers,
          cache: "no-store",
        }),
        fetch("/api/approved", { headers, cache: "no-store" }),
      ]);

      if (requestsResponse.ok) {
        const body = (await requestsResponse.json()) as {
          requests: RequestRecord[];
        };
        if (activeManager) setManagerRequests(body.requests ?? []);
        else setMineRequests(body.requests ?? []);
      } else {
        throw new Error(responseError(requestsResponse.status));
      }

      if (approvedResponse.ok) {
        const body = (await approvedResponse.json()) as {
          approvedExits: ApprovedExit[];
        };
        setApprovedExits(body.approvedExits ?? []);
      } else {
        throw new Error(responseError(approvedResponse.status));
      }
    },
    [],
  );

  useEffect(() => {
    const browserClient = createBrowserSupabaseClient();
    if (!browserClient) {
      setConfigMissing(true);
      setLoading(false);
      return;
    }

    setClient(browserClient);
    const savedTeacher = window.localStorage.getItem("stay_hour_teacher") ?? "";
    if (savedTeacher) {
      if ((appStrings.teachers as readonly string[]).includes(savedTeacher))
        setTeacherChoice(savedTeacher);
      else {
        setTeacherChoice("__other");
        setTeacherOther(savedTeacher);
      }
    }
    setDraft((current) => ({ ...current, coverDate: todayInJerusalem() }));

    let cancelled = false;
    void (async () => {
      try {
        const { data: sessionData } = await browserClient.auth.getSession();
        let activeSession = sessionData.session;
        if (!activeSession) {
          const { data, error: authError } =
            await browserClient.auth.signInAnonymously();
          if (authError) throw authError;
          activeSession = data.session;
        }
        if (cancelled || !activeSession) return;
        setSession(activeSession);
        await browserClient.realtime.setAuth(activeSession.access_token);

        const managerResponse = await fetch("/api/manager/session", {
          cache: "no-store",
        });
        if (managerResponse.ok) {
          const body = (await managerResponse.json()) as {
            manager: Manager | null;
          };
          if (body.manager) {
            setManager(body.manager);
            setTab("manager");
          }
        }
      } catch {
        if (!cancelled) setError(appStrings.messages.signInError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const { data: authListener } = browserClient.auth.onAuthStateChange(
      (_event, newSession) => {
        if (newSession) {
          setSession(newSession);
          void browserClient.realtime.setAuth(newSession.access_token);
        }
      },
    );

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    let active = true;
    void loadViews(session, manager).catch((loadError: unknown) => {
      if (active)
        setError(
          loadError instanceof Error
            ? loadError.message
            : appStrings.messages.connectionError,
        );
    });
    return () => {
      active = false;
    };
  }, [loadViews, manager, session]);

  useEffect(() => {
    if (!manager || !session) return;
    const timer = window.setInterval(() => {
      void loadViews(session, manager).catch(() =>
        setError(appStrings.messages.connectionError),
      );
    }, 7000);
    return () => window.clearInterval(timer);
  }, [loadViews, manager, session]);

  useEffect(() => {
    if (!client || !session) return;
    const channel = client
      .channel("approved-exits-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "approved_exits" },
        () => {
          void loadViews(session, manager).catch(() =>
            setError(appStrings.messages.connectionError),
          );
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [client, loadViews, manager, session]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function updateDraft<K extends keyof RequestDraft>(
    key: K,
    value: RequestDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!session) {
      setError(
        configMissing
          ? appStrings.messages.needsConfig
          : appStrings.messages.signInError,
      );
      return;
    }

    const payload = {
      ...draft,
      teacher: resolvedTeacher,
      covered: resolvedCovered,
    };
    if (
      !payload.teacher ||
      (payload.kind !== "איחוד 2 כיתות" && !payload.covered) ||
      !payload.coverDate ||
      !payload.coverTime ||
      !payload.exitDate
    ) {
      setError(appStrings.messages.missingFields);
      return;
    }
    if (payload.exitDate < todayInJerusalem()) {
      setError(appStrings.messages.pastExitDate);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(responseError(response.status));
      const body = (await response.json()) as { request: RequestRecord };
      if (manager) setManagerRequests((items) => [body.request, ...items]);
      else setMineRequests((items) => [body.request, ...items]);
      window.localStorage.setItem("stay_hour_teacher", payload.teacher);
      setNotice(appStrings.messages.success);
      setError(null);
      setDraft({ ...emptyDraft, coverDate: todayInJerusalem() });
      setCoveredChoice("");
      setCoveredOther("");
      setTab("mine");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : appStrings.messages.saveError,
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelRequest(id: string) {
    if (!session) return;
    setSavingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/requests/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) throw new Error(responseError(response.status));
      setMineRequests((items) => items.filter((request) => request.id !== id));
      setManagerRequests((items) =>
        items.filter((request) => request.id !== id),
      );
      setNotice(appStrings.messages.cancelled);
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : appStrings.messages.saveError,
      );
    } finally {
      setSavingId(null);
    }
  }

  async function loginManager(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const response = await fetch("/api/manager/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: managerName, code: managerCode }),
      });
      if (!response.ok) {
        setError(
          response.status === 401
            ? appStrings.messages.managerDenied
            : appStrings.messages.connectionError,
        );
        return;
      }
      const body = (await response.json()) as { manager: Manager };
      setManager(body.manager);
      setManagerCode("");
      setManagerOpen(false);
      setTab("manager");
      setNotice(appStrings.actions.openManager);
      if (session) await loadViews(session, body.manager);
    } catch {
      setError(appStrings.messages.connectionError);
    }
  }

  async function logoutManager() {
    await fetch("/api/manager/session", { method: "DELETE" });
    setManager(null);
    setManagerRequests([]);
    setTab("approved");
  }

  async function decideRequest(id: string, status: RequestStatus) {
    setSavingId(id);
    setError(null);
    try {
      const response = await fetch("/api/manager/requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!response.ok) throw new Error(responseError(response.status));
      if (session && manager) await loadViews(session, manager);
      setNotice(appStrings.messages.decided);
    } catch (decisionError) {
      setError(
        decisionError instanceof Error
          ? decisionError.message
          : appStrings.messages.saveError,
      );
    } finally {
      setSavingId(null);
    }
  }

  const extendedTeacherOptions = [
    ...appStrings.teachers.map((name) => ({ value: name, label: name })),
    {
      value: "__other",
      label: appStrings.fields.otherTeacher,
    },
  ];
  const coveredOptions = [...extendedTeacherOptions];

  return (
    <main className="app-shell" dir="rtl">
      <header className="app-header">
        <div>
          <Title order={1}>{appStrings.title}</Title>
          <p className="app-subtitle">{appStrings.subtitle}</p>
        </div>
        {manager ? (
          <Button variant="subtle" onClick={logoutManager}>
            {appStrings.actions.logout}
          </Button>
        ) : (
          <Button variant="light" onClick={() => setManagerOpen(true)}>
            {appStrings.actions.openManager}
          </Button>
        )}
      </header>

      {loading ? (
        <Group justify="center" py="xl">
          <Loader aria-label={appStrings.messages.loading} />
        </Group>
      ) : null}
      {error ? (
        <Alert color="red" mb="md" role="alert">
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert color="green" mb="md" role="status">
          {notice}
        </Alert>
      ) : null}
      {configMissing ? (
        <Alert color="yellow" mb="md">
          {appStrings.messages.needsConfig}
        </Alert>
      ) : null}

      <Tabs
        value={tab}
        onChange={(value) => value && setTab(value as AppTab)}
        keepMounted={false}
      >
        <Tabs.List grow className="main-tabs" aria-label={appStrings.title}>
          <Tabs.Tab value="new">{appStrings.tabs.new}</Tabs.Tab>
          <Tabs.Tab value="mine">{appStrings.tabs.mine}</Tabs.Tab>
          <Tabs.Tab value="approved">{appStrings.tabs.approved}</Tabs.Tab>
          {manager ? (
            <Tabs.Tab value="manager">{appStrings.tabs.manager}</Tabs.Tab>
          ) : null}
        </Tabs.List>

        <Tabs.Panel value="new" pt="md">
          <Card withBorder radius="md" padding="lg">
            <form className="request-form" onSubmit={submitRequest}>
              <Select
                label={appStrings.fields.teacher}
                placeholder={appStrings.fields.teacherPlaceholder}
                data={extendedTeacherOptions}
                value={teacherChoice || null}
                onChange={(value) => setTeacherChoice(value ?? "")}
                searchable
                required
              />
              {teacherChoice === "__other" ? (
                <TextInput
                  label={appStrings.fields.teacherOther}
                  value={teacherOther}
                  onChange={(event) =>
                    setTeacherOther(event.currentTarget.value)
                  }
                  autoComplete="name"
                  required
                />
              ) : null}
              <Select
                label={appStrings.fields.kind}
                data={[...appStrings.kinds]}
                value={draft.kind}
                onChange={(value) =>
                  updateDraft(
                    "kind",
                    (value ?? appStrings.kinds[0]) as RequestDraft["kind"],
                  )
                }
                required
              />
              <Select
                label={
                  draft.kind === "איחוד 2 כיתות"
                    ? appStrings.fields.coveredOptional
                    : appStrings.fields.covered
                }
                placeholder={appStrings.fields.coveredPlaceholder}
                data={coveredOptions}
                value={coveredChoice || null}
                onChange={(value) => setCoveredChoice(value ?? "")}
                searchable
                required={draft.kind !== "איחוד 2 כיתות"}
              />
              {coveredChoice === "__other" ? (
                <TextInput
                  label={appStrings.fields.teacherOther}
                  value={coveredOther}
                  onChange={(event) =>
                    setCoveredOther(event.currentTarget.value)
                  }
                  required={draft.kind !== "איחוד 2 כיתות"}
                />
              ) : null}
              <div className="form-two-columns">
                <TextInput
                  type="date"
                  label={appStrings.fields.coverDate}
                  value={draft.coverDate}
                  onChange={(event) =>
                    updateDraft("coverDate", event.currentTarget.value)
                  }
                  required
                />
                <NativeSelect
                  label={appStrings.fields.coverTime}
                  data={[
                    { value: "", label: appStrings.fields.lessonPlaceholder },
                    ...appStrings.lessons.map((lesson) => ({
                      value: lesson,
                      label: lesson,
                    })),
                  ]}
                  value={draft.coverTime}
                  onChange={(event) =>
                    updateDraft("coverTime", event.currentTarget.value)
                  }
                  required
                />
              </div>
              <TextInput
                type="date"
                label={appStrings.fields.exitDate}
                description={appStrings.fields.exitHint}
                min={todayInJerusalem()}
                value={draft.exitDate}
                onChange={(event) =>
                  updateDraft("exitDate", event.currentTarget.value)
                }
                required
              />
              <Textarea
                label={appStrings.fields.note}
                value={draft.note}
                onChange={(event) =>
                  updateDraft("note", event.currentTarget.value)
                }
                maxLength={1000}
                autosize
                minRows={2}
              />
              <Button
                type="submit"
                loading={submitting}
                disabled={loading || configMissing || !session}
              >
                {appStrings.actions.submit}
              </Button>
            </form>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel value="mine" pt="md">
          <Stack gap="sm">
            {requestRows.length ? (
              requestRows
                .slice()
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    manager={false}
                    onCancel={cancelRequest}
                    saving={savingId === request.id}
                  />
                ))
            ) : (
              <EmptyState>{appStrings.empty.mine}</EmptyState>
            )}
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="approved" pt="md">
          <Stack gap="sm">
            {approvedExitsByDay.length ? (
              approvedExitsByDay.map(([day, exits]) => (
                <section
                  key={day}
                  className="content-stack"
                  aria-label={formatDate(day, true)}
                >
                  <Title order={2} size="h3">
                    {formatDate(day, true)}
                  </Title>
                  {exits.map((exit) => (
                    <Card
                      key={exit.request_id}
                      withBorder
                      radius="md"
                      padding="md"
                    >
                      <Group justify="space-between" align="center">
                        <Text fw={700}>{exit.teacher}</Text>
                        <Badge color="green">
                          {appStrings.statuses.approved}
                        </Badge>
                      </Group>
                    </Card>
                  ))}
                </section>
              ))
            ) : (
              <EmptyState>{appStrings.empty.approved}</EmptyState>
            )}
          </Stack>
        </Tabs.Panel>

        {manager ? (
          <Tabs.Panel value="manager" pt="md">
            <Stack gap="md">
              <SegmentedControl
                fullWidth
                value={managerFilter}
                onChange={(value) => setManagerFilter(value as ManagerFilter)}
                data={[
                  { label: appStrings.board.pending, value: "pending" },
                  { label: appStrings.board.approved, value: "approved" },
                  { label: appStrings.board.all, value: "all" },
                ]}
              />
              {managerRequestsByDay.length ? (
                managerRequestsByDay.map(([day, requests]) => (
                  <section
                    key={day}
                    className="content-stack"
                    aria-label={formatDate(day, true)}
                  >
                    <Group justify="space-between" align="baseline">
                      <Title order={2} size="h3">
                        {formatDate(day, true)}
                      </Title>
                      <Text size="sm" c="dimmed">
                        {appStrings.board.approvedSummary(
                          requests.filter(
                            (request) => request.status === "approved",
                          ).length,
                          requests.length,
                        )}
                      </Text>
                    </Group>
                    {requests.map((request) => (
                      <RequestCard
                        key={request.id}
                        request={request}
                        manager
                        onDecide={decideRequest}
                        saving={savingId === request.id}
                      />
                    ))}
                  </section>
                ))
              ) : (
                <EmptyState>
                  {managerFilter === "pending"
                    ? appStrings.empty.pending
                    : appStrings.empty.all}
                </EmptyState>
              )}
            </Stack>
          </Tabs.Panel>
        ) : null}
      </Tabs>

      <Modal
        opened={managerOpen}
        onClose={() => setManagerOpen(false)}
        title={appStrings.actions.openManager}
        centered
      >
        <form className="request-form" onSubmit={loginManager}>
          <Select
            label={appStrings.actions.managerName}
            data={appStrings.managerNames.map((name) => ({
              value: name,
              label: name,
            }))}
            value={managerName}
            onChange={(value) => value && setManagerName(value)}
            required
          />
          <PasswordInput
            label={appStrings.actions.managerCode}
            description={appStrings.actions.managerCodeHint}
            value={managerCode}
            onChange={(event) => setManagerCode(event.currentTarget.value)}
            autoComplete="current-password"
            required
          />
          <Button type="submit">{appStrings.actions.unlock}</Button>
        </form>
      </Modal>
    </main>
  );
}
