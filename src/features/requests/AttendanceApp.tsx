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
  SegmentedControl,
  Select,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { DeleteExitButton } from "@/features/requests/components/DeleteExitButton";
import { EmptyState } from "@/features/requests/components/EmptyState";
import { RequestCard } from "@/features/requests/components/RequestCard";
import { useAnonymousSession } from "@/features/requests/hooks/useAnonymousSession";
import { useAttendanceData } from "@/features/requests/hooks/useAttendanceData";
import {
  clearManagerSession,
  createManagerSession,
} from "@/features/requests/services";
import { appStrings, type RequestStatus } from "@/features/requests/strings";
import type { ApprovedExit, RequestDraft } from "@/features/requests/types";
import {
  formatDate,
  groupByExitDate,
  isRequestInHistory,
} from "@/features/requests/utils";
import { resolveManagerName } from "@/lib/manager-name";
import { todayInJerusalem } from "@/lib/request-validation";

type AppTab = "new" | "mine" | "approved" | "manager" | "history";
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

export function AttendanceApp() {
  const queryClient = useQueryClient();
  const {
    client,
    session,
    configMissing,
    loading,
    error: authError,
  } = useAnonymousSession();
  const [tab, setTab] = useState<AppTab>("new");
  const [manager, setManager] = useState<Manager | null>(null);
  const [identityName, setIdentityName] = useState("");
  const [identityNameInput, setIdentityNameInput] = useState("");
  const [identifying, setIdentifying] = useState(false);
  const [managerFilter, setManagerFilter] = useState<ManagerFilter>("pending");
  const [teacherChoice, setTeacherChoice] = useState("");
  const [teacherOther, setTeacherOther] = useState("");
  const [coveredChoice, setCoveredChoice] = useState("");
  const [coveredOther, setCoveredOther] = useState("");
  const [draft, setDraft] = useState<RequestDraft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exitToDelete, setExitToDelete] = useState<ApprovedExit | null>(null);
  const [today, setToday] = useState(todayInJerusalem);

  const {
    requestsQuery,
    approvedExitsQuery,
    createMutation,
    cancelMutation,
    decideMutation,
    deleteMutation,
  } = useAttendanceData(session, identityName, manager?.name);
  const managerRequests =
    manager && requestsQuery.isSuccess ? requestsQuery.data : [];
  const mineRequests = manager ? [] : (requestsQuery.data ?? []);
  const approvedExits = approvedExitsQuery.data ?? [];
  const dataError =
    requestsQuery.error?.message ?? approvedExitsQuery.error?.message ?? null;
  const onManagerBoard = tab === "manager" && Boolean(manager);
  const visibleError = onManagerBoard
    ? (error ?? requestsQuery.error?.message)
    : (error ?? dataError ?? authError);
  const showLoader = onManagerBoard
    ? requestsQuery.isPending
    : loading ||
      (Boolean(identityName) &&
        (requestsQuery.isLoading || approvedExitsQuery.isLoading));

  const resolvedTeacher =
    teacherChoice === "__other" ? teacherOther.trim() : teacherChoice;
  const resolvedCovered =
    coveredChoice === "__other" ? coveredOther.trim() : coveredChoice;
  const requestRows = manager
    ? managerRequests.filter((request) => request.owner_id === session?.user.id)
    : mineRequests;
  const filteredManagerRequests = useMemo(() => {
    const filtered = managerRequests.filter(
      (request) =>
        !isRequestInHistory(request.exit_date, today) &&
        (managerFilter === "all" || request.status === managerFilter),
    );
    return filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [managerFilter, managerRequests, today]);
  const managerRequestsByDay = useMemo(
    () => groupByExitDate(filteredManagerRequests),
    [filteredManagerRequests],
  );
  const approvedExitsByDay = useMemo(
    () =>
      groupByExitDate(
        approvedExits.filter(
          (exit) => !isRequestInHistory(exit.exit_date, today),
        ),
      ),
    [approvedExits, today],
  );
  const activeRequestRows = requestRows.filter(
    (request) => !isRequestInHistory(request.exit_date, today),
  );
  const historyRows = (manager ? managerRequests : mineRequests)
    .filter((request) => isRequestInHistory(request.exit_date, today))
    .sort(
      (a, b) =>
        b.exit_date.localeCompare(a.exit_date) ||
        b.created_at.localeCompare(a.created_at),
    );
  const historyByDay = groupByExitDate(historyRows).reverse();

  useEffect(() => {
    const updateToday = () => setToday(todayInJerusalem());
    const timer = window.setInterval(updateToday, 60_000);
    window.addEventListener("focus", updateToday);
    document.addEventListener("visibilitychange", updateToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateToday);
      document.removeEventListener("visibilitychange", updateToday);
    };
  }, []);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    if (!client || !session) return;
    const channel = client
      .channel("approved-exits-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "approved_exits" },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ["attendance", "approved-exits", session.user.id],
          });
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void queryClient.invalidateQueries({
            queryKey: ["attendance", "approved-exits", session.user.id],
          });
        }
      });
    return () => {
      void client.removeChannel(channel);
    };
  }, [client, queryClient, session]);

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

  async function enterApp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const name = identityNameInput.trim().replace(/\s+/g, " ");
    if (name.split(" ").length < 2) {
      setError(appStrings.messages.enterName);
      return;
    }

    setIdentifying(true);
    try {
      await clearManagerSession();
      queryClient.removeQueries({ queryKey: ["attendance"] });
      setManager(null);
      const managerName = resolveManagerName(name);
      if (managerName) {
        const body = await createManagerSession(managerName);
        setManager(body.manager);
        setTab("manager");
      } else {
        setTab("new");
      }
      setIdentityName(name);
    } catch {
      setError(appStrings.messages.connectionError);
    } finally {
      setIdentifying(false);
    }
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

    try {
      await createMutation.mutateAsync(payload);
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
    }
  }

  async function cancelRequest(id: string) {
    if (!session) return;
    setError(null);
    try {
      await cancelMutation.mutateAsync(id);
      setNotice(appStrings.messages.cancelled);
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : appStrings.messages.saveError,
      );
    }
  }

  async function decideRequest(id: string, status: RequestStatus) {
    setError(null);
    try {
      await decideMutation.mutateAsync({ id, status });
      setNotice(appStrings.messages.decided);
    } catch (decisionError) {
      setError(
        decisionError instanceof Error
          ? decisionError.message
          : appStrings.messages.saveError,
      );
    }
  }

  async function confirmDeleteExit() {
    if (!exitToDelete) return;
    try {
      await deleteMutation.mutateAsync(exitToDelete.request_id);
      setExitToDelete(null);
      setNotice(appStrings.messages.deleted);
    } catch {
      // The confirmation dialog displays the mutation error.
    }
  }

  function closeDeleteDialog() {
    if (deleteMutation.isPending) return;
    setExitToDelete(null);
    deleteMutation.reset();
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
        <Text size="sm" c="dimmed">
          {identityName}
        </Text>
      </header>

      {showLoader ? (
        <Group justify="center" py="xl">
          <Loader aria-label={appStrings.messages.loading} />
        </Group>
      ) : null}
      {visibleError ? (
        <Alert color="red" mb="md" role="alert">
          {visibleError}
        </Alert>
      ) : null}
      {notice ? (
        <Alert color="green" mb="md" role="status">
          {notice}
        </Alert>
      ) : null}
      {configMissing && !onManagerBoard ? (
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
          <Tabs.Tab value="history">{appStrings.tabs.history}</Tabs.Tab>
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
                loading={createMutation.isPending}
                disabled={loading || configMissing || !session}
              >
                {appStrings.actions.submit}
              </Button>
            </form>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel value="mine" pt="md">
          <Stack gap="sm">
            {activeRequestRows.length ? (
              activeRequestRows
                .slice()
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    manager={false}
                    onCancel={cancelRequest}
                    saving={
                      cancelMutation.isPending &&
                      cancelMutation.variables === request.id
                    }
                  />
                ))
            ) : (
              <EmptyState>{appStrings.empty.activeMine}</EmptyState>
            )}
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="history" pt="md">
          <Stack gap="md">
            {historyByDay.length ? (
              historyByDay.map(([day, requests]) => (
                <section
                  key={day}
                  className="content-stack"
                  aria-label={formatDate(day, true, true)}
                >
                  <Title order={2} size="h3">
                    {formatDate(day, true, true)}
                  </Title>
                  {requests.map((request) => (
                    <RequestCard
                      key={request.id}
                      request={request}
                      manager={Boolean(manager)}
                      onDelete={
                        manager && request.status === "approved"
                          ? () => {
                              deleteMutation.reset();
                              setExitToDelete({
                                request_id: request.id,
                                teacher: request.teacher,
                                exit_date: request.exit_date,
                              });
                            }
                          : undefined
                      }
                      saving={false}
                    />
                  ))}
                </section>
              ))
            ) : requestsQuery.isSuccess ? (
              <EmptyState>{appStrings.empty.history}</EmptyState>
            ) : null}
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
                        <Group gap="xs">
                          <Badge color="green">
                            {appStrings.statuses.approved}
                          </Badge>
                          {manager ? (
                            <DeleteExitButton
                              onClick={() => {
                                deleteMutation.reset();
                                setExitToDelete(exit);
                              }}
                            />
                          ) : null}
                        </Group>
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
                        saving={
                          decideMutation.isPending &&
                          decideMutation.variables?.id === request.id
                        }
                      />
                    ))}
                  </section>
                ))
              ) : requestsQuery.isSuccess ? (
                <EmptyState>
                  {managerFilter === "pending"
                    ? appStrings.empty.pending
                    : appStrings.empty.all}
                </EmptyState>
              ) : null}
            </Stack>
          </Tabs.Panel>
        ) : null}
      </Tabs>

      <Modal
        opened={Boolean(exitToDelete)}
        onClose={closeDeleteDialog}
        title={appStrings.board.deleteTitle}
        centered
        closeOnClickOutside={!deleteMutation.isPending}
        closeOnEscape={!deleteMutation.isPending}
        withCloseButton={!deleteMutation.isPending}
      >
        {exitToDelete ? (
          <Stack>
            <Text>
              {appStrings.board.deleteConfirmation(
                exitToDelete.teacher,
                formatDate(exitToDelete.exit_date, true, true),
              )}
            </Text>
            {deleteMutation.error ? (
              <Alert color="red" role="alert">
                {deleteMutation.error.message}
              </Alert>
            ) : null}
            <Group justify="flex-end">
              <Button
                variant="default"
                onClick={closeDeleteDialog}
                disabled={deleteMutation.isPending}
              >
                {appStrings.actions.cancelDelete}
              </Button>
              <Button
                color="red"
                loading={deleteMutation.isPending}
                onClick={confirmDeleteExit}
              >
                {appStrings.actions.confirmDelete}
              </Button>
            </Group>
          </Stack>
        ) : null}
      </Modal>

      <Modal
        opened={!identityName}
        onClose={() => undefined}
        title={appStrings.identity.title}
        centered
        withCloseButton={false}
        closeOnEscape={false}
        closeOnClickOutside={false}
      >
        <form className="request-form" onSubmit={enterApp}>
          {error ? (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          ) : null}
          <Text>{appStrings.identity.prompt}</Text>
          <TextInput
            label={appStrings.identity.name}
            placeholder={appStrings.identity.placeholder}
            value={identityNameInput}
            onChange={(event) =>
              setIdentityNameInput(event.currentTarget.value)
            }
            autoComplete="name"
            autoFocus
            required
          />
          <Button type="submit" loading={identifying}>
            {appStrings.actions.enter}
          </Button>
        </form>
      </Modal>
    </main>
  );
}
