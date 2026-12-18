import { ActionIcon } from "@mantine/core";
import { appStrings } from "@/features/requests/strings";

export function DeleteExitButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionIcon
      color="red"
      variant="subtle"
      size="lg"
      aria-label={appStrings.actions.delete}
      title={appStrings.actions.delete}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
      </svg>
    </ActionIcon>
  );
}
