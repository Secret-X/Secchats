import { browser } from "wxt/browser";
import { listReminders, notifyReminderChange } from "../reminders/store";

const alarmName = "chatshade.reminders.next";
const retryName = "chatshade.reminders.retry";
let pending = Promise.resolve();

async function sync() {
  const items = await listReminders();
  const alarm = await browser.alarms.get(alarmName);
  const now = Date.now();
  let due = 0;
  let next = Infinity;
  for (const item of items) {
    if (item.paused) continue;
    if (item.dueAt <= now) due++;
    else next = Math.min(next, item.dueAt);
  }
  if (next === Infinity) {
    if (alarm) await browser.alarms.clear(alarmName);
  } else if (alarm?.scheduledTime !== next) {
    await browser.alarms.create(alarmName, { when: next });
  }
  await browser.action.setBadgeText({ text: due ? String(due) : "" });
}

// Serialize alarm, startup and UI events so an older read cannot replace a later schedule.
export function reconcileReminders(): Promise<void> {
  const result = pending.then(sync);
  pending = result.catch(() => undefined);
  return result;
}

export function registerReminderAlarms() {
  const warn = () => console.warn("[SECCHATS] REMINDER_ALARM_UNAVAILABLE");
  const refresh = () => {
    void reconcileReminders().catch(warn);
  };
  const wake = (alarm: { name: string }) => {
    if (alarm.name === alarmName) {
      // The one-shot alarm is gone. Retry once without overwriting a newer deadline.
      void reconcileReminders()
        .catch(() => browser.alarms.create(retryName, { delayInMinutes: 1 }))
        .catch(warn);
    } else if (alarm.name === retryName) refresh();
    else return;
    notifyReminderChange();
  };
  browser.alarms.onAlarm.addListener(wake);
  browser.runtime.onStartup.addListener(refresh);
  browser.runtime.onInstalled.addListener(refresh);
  refresh();
  return () => {
    browser.alarms.onAlarm.removeListener(wake);
    browser.runtime.onStartup.removeListener(refresh);
    browser.runtime.onInstalled.removeListener(refresh);
  };
}
