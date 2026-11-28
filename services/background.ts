import { createBackgroundQueue } from "@/modules/principle/queue";

export const {
  enqueueBackgroundJob,
  processBackgroundJob,
  plugin: backgroundQueuePlugin,
} = createBackgroundQueue("notify-jobs", {
  drain: drainBackgroundJobs,
});

async function drainBackgroundJobs() {
  const { rawDeliverNextNotification: deliverNextNotification } = await import("@/models/notification-deliveries")
  for (let batch = 0; batch < 10; batch++) {
    const result = await deliverNextNotification()
    if (("failed" in result && result.failed) || ("status" in result && result.status === "retry_or_failed"))
      throw new Error("Background delivery deferred")
    if (!result.processed) return
  }
  await enqueueBackgroundJob()
}
