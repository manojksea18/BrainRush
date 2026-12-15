// The worker plugs in BullMQ; scripts and tests plug in an inline runner.
let impl = () => {
  throw new Error('enqueue() used before setEnqueue()');
};
export const setEnqueue = (fn) => {
  impl = fn;
};
export const enqueue = (queue, data, opts) => impl(queue, data, opts);
