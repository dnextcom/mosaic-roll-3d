import { parentPort } from 'node:worker_threads';
import { playRun } from './play.js';

parentPort.on('message', ({ index, job }) => {
  try {
    parentPort.postMessage({ index, result: playRun(job.seed, job.bot, job.options) });
  } catch (error) {
    parentPort.postMessage({ index, error: error.stack });
  }
});
