import { Worker } from 'node:worker_threads';

// Runs every job on a few workers and returns the results in the order of the jobs, so output is reproducible
export function runJobs(jobs, { workers = 3, onProgress = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const results = Array(jobs.length);
    let next = 0;
    let done = 0;
    if (!jobs.length) resolve(results);
    for (let w = 0; w < Math.min(workers, jobs.length); w++) {
      const worker = new Worker(new URL('./worker.js', import.meta.url));
      const feed = () => {
        if (next < jobs.length) worker.postMessage({ index: next, job: jobs[next++] });
        else worker.terminate();
      };
      worker.on('message', ({ index, result, error }) => {
        if (error) { reject(new Error(`${JSON.stringify(jobs[index])}: ${error}`)); return; }
        results[index] = result;
        onProgress(++done, jobs.length);
        if (done === jobs.length) resolve(results);
        feed();
      });
      worker.on('error', reject);
      feed();
    }
  });
}
