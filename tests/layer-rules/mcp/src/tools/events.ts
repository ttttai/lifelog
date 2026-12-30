import { McpServer } from "@modelcontextprotocol/server";
import { api } from "../lifelog/api";
import { record } from "../records/valid";
import { dateRange } from "./date-range";
import { toolResult } from "./tool-result";

export const events = [McpServer, api, record, dateRange, toolResult];
