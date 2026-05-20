import { getSubLogger } from "../observability";

export const serpLogger = getSubLogger({ pipeline: "serp-scan" });
export const classifierLogger = getSubLogger({ pipeline: "classifier" });
export const schedulerLogger = getSubLogger({ pipeline: "scheduler" });
