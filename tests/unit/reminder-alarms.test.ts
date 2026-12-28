import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { reconcileReminders, registerReminderAlarms } from "../../src/background/reminder-alarms";
import { listReminders, notifyReminderChange, saveReminder } from "../../src/reminders/store";
import type { Reminder } from "../../src/reminders/store";

const api = vi.hoisted(() => {
  const event = () => ({ addListener: vi.fn(), removeListener: vi.fn() });
  return {
    runtime: { onStartup: event(), onInstalled: event() },
    alarms: { onAlarm: event(), get: vi.fn(), create: vi.fn(), clear: vi.fn() },
    action: { setBadgeText: vi.fn() },
  };
});
vi.mock("wxt/browser", () => ({ browser: api }));
vi.mock("../../src/reminders/store", async (original) => ({
  ...(await original<typeof import("../../src/reminders/store")>()),
  listReminders: vi.fn(),
  notifyReminderChange: vi.fn(),
}));

const name = "chatshade.reminders.next";
const now = 1_790_000_000_000;
function reminder(offset: number, paused = false): Reminder {
  return {
    id: crypto.randomUUID(),
    label: "local label",
    draft: "private draft",
    dueAt: now + offset,
    paused,
  };
}
const list = vi.mocked(listReminders);

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(now);
  list.mockResolvedValue([]);
  api.alarms.get.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

it("counts overdue items and schedules only the next running reminder without its text", async () => {
  list.mockResolvedValue([
    reminder(-20),
    reminder(0),
    reminder(-1, true),
    reminder(30, true),
    reminder(100),
    reminder(200),
  ]);
  await reconcileReminders();
  expect(api.action.setBadgeText).toHaveBeenCalledExactlyOnceWith({ text: "2" });
  expect(api.alarms.create).toHaveBeenCalledExactlyOnceWith(name, { when: now + 100 });
});

it("reuses matching alarms, reschedules edits, and removes stale alarms and badges", async () => {
  api.alarms.get.mockResolvedValue({ scheduledTime: now + 100 });
  list
    .mockResolvedValueOnce([reminder(100)])
    .mockResolvedValueOnce([reminder(80)])
    .mockResolvedValueOnce([reminder(80, true)]);
  await reconcileReminders();
  expect(api.alarms.create).not.toHaveBeenCalled();
  await reconcileReminders();
  expect(api.alarms.create).toHaveBeenCalledExactlyOnceWith(name, { when: now + 80 });
  await reconcileReminders();
  expect(api.alarms.clear).toHaveBeenCalledExactlyOnceWith(name);
  expect(api.action.setBadgeText).toHaveBeenLastCalledWith({ text: "" });
});

it("rebuilds the schedule on worker and browser startup, safely handles duplicate delivery", async () => {
  const saved = reminder(100);
  list.mockResolvedValue([saved]);
  const stop = registerReminderAlarms();
  try {
    await vi.waitFor(() => expect(api.alarms.create).toHaveBeenCalledTimes(1));
    api.runtime.onStartup.addListener.mock.calls[0]![0]();
    api.runtime.onInstalled.addListener.mock.calls[0]![0]();
    await vi.waitFor(() => expect(api.alarms.create).toHaveBeenCalledTimes(3));
    const wake = api.alarms.onAlarm.addListener.mock.calls[0]![0];
    wake({ name: "unrelated" });
    expect(notifyReminderChange).not.toHaveBeenCalled();
    vi.mocked(Date.now).mockReturnValue(now + 200);
    wake({ name });
    wake({ name });
    await vi.waitFor(() => expect(api.action.setBadgeText).toHaveBeenCalledTimes(5));
    expect(api.action.setBadgeText.mock.calls.slice(-2)).toEqual([
      [{ text: "1" }],
      [{ text: "1" }],
    ]);
    expect(api.alarms.create).toHaveBeenCalledTimes(3);
  } finally {
    stop();
  }
  expect(api.alarms.onAlarm.removeListener).toHaveBeenCalledWith(
    api.alarms.onAlarm.addListener.mock.calls[0]![0],
  );
});

it("retries a consumed alarm once without replacing the next deadline", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const stop = registerReminderAlarms();
  try {
    await vi.waitFor(() => expect(api.action.setBadgeText).toHaveBeenCalledTimes(1));
    const wake = api.alarms.onAlarm.addListener.mock.calls[0]![0];
    const retry = "chatshade.reminders.retry";
    list.mockRejectedValueOnce(new Error("unavailable"));
    wake({ name });
    await vi.waitFor(() =>
      expect(api.alarms.create).toHaveBeenCalledExactlyOnceWith(retry, { delayInMinutes: 1 }),
    );
    list.mockRejectedValueOnce(new Error("still unavailable"));
    wake({ name: retry });
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    expect(api.alarms.create).toHaveBeenCalledTimes(1);
  } finally {
    stop();
  }
});

it("does not leave the scheduling queue broken after a read failure", async () => {
  list.mockRejectedValueOnce(new Error("unavailable")).mockResolvedValueOnce([reminder(40)]);
  const pending = reconcileReminders();
  const next = reconcileReminders();
  await expect(pending).rejects.toThrow("unavailable");
  await next;
  expect(api.alarms.create).toHaveBeenCalledExactlyOnceWith(name, { when: now + 40 });
});

it("rejects invalid input before opening the database", async () => {
  const item = reminder(60);
  for (const patch of [
    { id: "not a uuid" },
    { label: " " },
    { label: "a".repeat(61) },
    { label: "foo\nbar" },
    { draft: "a".repeat(1001) },
    { draft: "\x00" },
    { dueAt: 0 },
    { dueAt: 0.15 },
    { dueAt: NaN },
    { paused: "true" },
    { extra: "no" },
  ]) {
    await expect(saveReminder({ ...item, ...patch } as Reminder)).rejects.toThrow(
      "INVALID_REMINDER",
    );
  }
  await expect(saveReminder(item, reminder(60))).rejects.toThrow("INVALID_REMINDER");
});
