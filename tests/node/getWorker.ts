import { Worker } from "node:worker_threads";

export function getWorker(worker: string): Promise<Worker> {
  return new Promise((resolve, reject) => {
    try {
      const wk = new Worker(new URL(worker, import.meta.url));

      // Set up listener BEFORE posting message
      wk.on("online", () => resolve(wk));
      wk.on("error", reject);
      wk.on("exit", (code) => {
        if (code !== 0) {
          reject(new Error(`Worker stopped with exit code ${code}`));
        }
      });
    } catch (error) {
      reject(error);
    }
  });
}
