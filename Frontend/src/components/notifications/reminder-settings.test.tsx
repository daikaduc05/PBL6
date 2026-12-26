import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ReminderSettings } from "@/components/notifications/reminder-settings";

const mutateAsync = vi.fn();

vi.mock("@/hooks/use-notifications", () => ({
  useNotificationSettings: () => ({
    data: {
      enable_daily_reminder: true,
      reminder_hour: 7,
      reminder_minute: 30,
      device_token: null,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useUpdateNotificationSettings: () => ({ mutateAsync, isPending: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

describe("ReminderSettings", () => {
  beforeEach(() => mutateAsync.mockReset().mockResolvedValue(undefined));

  it("saves hour and minute together, only when asked to", async () => {
    render(<ReminderSettings />);
    expect(screen.queryByRole("button", { name: /Lưu giờ/ })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Giờ"), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText("Phút"), { target: { value: "45" } });
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Lưu giờ 20:45" }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
        enable_daily_reminder: true,
        reminder_hour: 20,
        reminder_minute: 45,
      }),
    );
  });

  it("does not save a half-picked time when the switch is flipped", async () => {
    render(<ReminderSettings />);
    fireEvent.change(screen.getByLabelText("Giờ"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("switch"));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
        enable_daily_reminder: false,
        reminder_hour: 7,
        reminder_minute: 30,
      }),
    );
  });
});
