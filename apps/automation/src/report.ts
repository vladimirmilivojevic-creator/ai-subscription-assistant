import type { Traversal } from "./funnel";
import type { Classifier } from "./screens";

export type RunReport = Omit<Traversal, "steps"> & {
  trigger: "schedule" | "ci" | "manual";
  targetUrl: string;
  funnelVariant: "a" | "b";
  workerVersion: string;
  retries: number;
  steps: Traversal["steps"];
};

const headers = (key: string) => ({
  "content-type": "application/json",
  authorization: `Bearer ${key}`,
});

/** Screen classification by the API's model, used when a page has no stable marker. */
export function apiClassifier(api: string, key: string): Classifier {
  return async (text) => {
    const response = await fetch(`${api}/v1/automation/classify-screen`, {
      method: "POST",
      headers: headers(key),
      body: JSON.stringify({ text: text.slice(0, 5000) }),
    });
    if (!response.ok) throw new Error(`classify-screen: ${response.status}`);
    return (await response.json()) as Awaited<ReturnType<Classifier>>;
  };
}

export async function postReport(api: string, key: string, report: RunReport): Promise<void> {
  const response = await fetch(`${api}/v1/automation/runs`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify(report),
  });
  if (!response.ok)
    throw new Error(`Posting the run failed: ${response.status} ${await response.text()}`);
}
