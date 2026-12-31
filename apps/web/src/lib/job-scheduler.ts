import { GENERATE_REPORT_QUEUE, REPORT_JOB_OPTIONS } from "@workspace/lib/queues/report-jobs";
import { SCHEDULE_PROMPTS_QUEUE } from "@workspace/lib/queues/target-jobs";
import { getBoss } from "@/lib/boss-client";

/**
 * Has the worker look for due prompts now rather than at its next pass, for a change someone is
 * waiting to see. Call it once the change is committed. It never fails the caller, because the next
 * pass is at most a minute away.
 */
export async function wakeScheduler(): Promise<void> {
	try {
		const boss = await getBoss();
		await boss.send(SCHEDULE_PROMPTS_QUEUE, {});
	} catch (error) {
		console.error("Failed to wake the scheduler:", error);
	}
}

export async function sendReportJob(data: {
	reportId: string;
	brandName: string;
	brandAliases: string[];
	brandWebsite: string;
	manualPrompts?: string[];
}): Promise<boolean> {
	const { reportId } = data;
	try {
		const boss = await getBoss();

		await boss.send(GENERATE_REPORT_QUEUE, data, REPORT_JOB_OPTIONS);

		console.log(`Sent report job for report ${reportId}`);
		return true;
	} catch (error) {
		console.error(`Failed to send report job for report ${reportId}:`, error);
		return false;
	}
}
