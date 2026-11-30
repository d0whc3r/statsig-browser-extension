/**
 * Build stamp shared by the popup and the background script of one build. A background that
 * answers with another stamp (or none) is an older copy the browser kept running.
 */
export const BUILD_ID = __BUILD_ID__

/** Logs only in development builds (`pnpm dev`); production bundles and tests stay quiet. */
export const devLog = (scope: string, message: string, details?: unknown) => {
  if (import.meta.env.DEV && import.meta.env.MODE !== 'test') {
    console.info(`[statsig-ext:${scope}] ${message}`, ...(details === undefined ? [] : [details]))
  }
}

/** Flattens an error and its `cause` chain so the console shows what the UI only summarizes. */
export const describeError = (error: unknown): unknown[] => {
  const chain: unknown[] = []
  let current: unknown = error
  while (current !== undefined && chain.length < 5) {
    chain.push(
      current instanceof Error ? { message: current.message, name: current.name, stack: current.stack } : current,
    )
    current = current instanceof Error ? current.cause : undefined
  }
  return chain
}
