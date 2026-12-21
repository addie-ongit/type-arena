import { useEffect, useRef } from "react";

// Sends at most once per interval, and always delivers the latest value (trailing send).
export function useThrottle(fn, interval) {
  const state = useRef({ last: 0, timer: null, args: null });
  useEffect(() => () => clearTimeout(state.current.timer), []);

  return (args, immediately = false) => {
    const s = state.current;
    s.args = args;
    const run = () => {
      clearTimeout(s.timer);
      s.timer = null;
      s.last = Date.now();
      fn(s.args);
    };
    const wait = s.last + interval - Date.now();
    if (immediately || wait <= 0) run();
    else if (!s.timer) s.timer = setTimeout(run, wait);
  };
}
