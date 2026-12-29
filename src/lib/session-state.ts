import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const maxAge = 7 * 24 * 60 * 60 * 1000;

function accountDirectory(userId: string) {
  const key = createHash("sha256").update(userId).digest("hex");
  return resolve(process.env.SESSION_STATE_DIR || join(process.env.UPLOAD_DIR || "uploads", ".auth"), key);
}

async function ignoreMissing<T>(operation: () => Promise<T>): Promise<T | undefined> {
  try {
    return await operation();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return undefined;
  }
}

async function accountState(userId: string): Promise<{ enabled: boolean; generation: string }> {
  const record = await ignoreMissing(() => readFile(join(accountDirectory(userId), "state"), "utf8"));
  if (!record) return { enabled: true, generation: "initial" };
  const state = JSON.parse(record);
  if (typeof state.enabled !== "boolean" || !uuid.test(state.generation)) throw new Error("Invalid account state");
  return state;
}

export async function accountEnabled(userId: string) {
  return (await accountState(userId)).enabled;
}

export async function setAccountEnabled(userId: string, enabled: boolean) {
  const directory = accountDirectory(userId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const generation = randomUUID();
  const temporary = join(directory, generation + ".tmp");
  await writeFile(temporary, JSON.stringify({ enabled, generation }), { flag: "wx", mode: 0o600 });
  try {
    await rename(temporary, join(directory, "state"));
  } finally {
    await ignoreMissing(() => unlink(temporary));
  }
}

export async function openSession(userId: string) {
  const state = await accountState(userId);
  if (!state.enabled) return null;
  const directory = accountDirectory(userId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const cutoff = Date.now() - maxAge;
  for (const entry of await readdir(directory)) {
    if (!uuid.test(entry)) continue;
    const path = join(directory, entry);
    const metadata = await ignoreMissing(() => stat(path));
    if (metadata && metadata.mtimeMs <= cutoff) await ignoreMissing(() => unlink(path));
  }
  const id = randomUUID();
  await writeFile(join(directory, id), state.generation, { flag: "wx", mode: 0o600 });
  return id;
}

export async function sessionActive(userId: string, id: unknown) {
  if (typeof id !== "string" || !uuid.test(id)) return false;
  const state = await accountState(userId);
  if (!state.enabled) return false;
  const generation = await ignoreMissing(() => readFile(join(accountDirectory(userId), id), "utf8"));
  return generation === state.generation;
}

export async function closeSession(userId: string, id: unknown) {
  if (typeof id !== "string" || !uuid.test(id)) return;
  await ignoreMissing(() => unlink(join(accountDirectory(userId), id)));
}
