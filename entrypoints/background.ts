import { registerReminderAlarms } from "../src/background/reminder-alarms";
import { registerMessageRouter } from "../src/background/message-router";

export default defineBackground(() => {
  registerMessageRouter();
  registerReminderAlarms();
});
