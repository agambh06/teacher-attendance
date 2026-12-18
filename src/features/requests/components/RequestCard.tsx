import { Badge, Button, Card, Group, Text } from "@mantine/core";
import { DeleteExitButton } from "@/features/requests/components/DeleteExitButton";
import { appStrings, type RequestStatus } from "@/features/requests/strings";
import type { RequestRecord } from "@/features/requests/types";
import { formatDate } from "@/features/requests/utils";

function StatusBadge({ status }: { status: RequestStatus }) {
  const color =
    status === "approved" ? "green" : status === "rejected" ? "red" : "yellow";
  return <Badge color={color}>{appStrings.statuses[status]}</Badge>;
}

export function RequestCard({
  request,
  manager,
  onCancel,
  onDecide,
  onDelete,
  saving,
}: {
  request: RequestRecord;
  manager: boolean;
  onCancel?: (id: string) => void;
  onDecide?: (id: string, status: RequestStatus) => void;
  onDelete?: () => void;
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
        <Group gap="xs">
          <StatusBadge status={request.status} />
          {onDelete ? <DeleteExitButton onClick={onDelete} /> : null}
        </Group>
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
