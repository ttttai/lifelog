import type { CallToolResult } from "@modelcontextprotocol/server";
import { errorMessage } from "../lifelog/error-message";

export async function runTool(
  run: () => Promise<unknown>,
): Promise<CallToolResult> {
  try {
    const text = JSON.stringify(await run());
    return { content: [{ type: "text", text }] };
  } catch (error) {
    return {
      content: [{ type: "text", text: errorMessage(error) }],
      isError: true,
    };
  }
}
