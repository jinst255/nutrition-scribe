import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.hourly("prune old usage rows", { minuteUTC: 7 }, internal.usage.prune, {});
export default crons;
